"""Parent side launcher and capability probe for the GC-B6AE decode sandbox.

The Runtime never decodes media in its own process.  It hands a read-only
descriptor to a short lived, kernel isolated child (see
``sandbox_bootstrap.py``) and reads the staged PNG bytes back.

Everything the launcher does is *bounded*: it owns the staging directory it
creates, it closes every descriptor it does not pass on, it applies a wall
clock deadline and it removes only the objects it created.
"""

from __future__ import annotations

import hashlib
import json
import os
import secrets
import shutil
import signal
import stat
import subprocess
import tempfile
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence

from .phase_watchdog import PhaseError, PhaseReader, PhaseTimeout

__all__ = [
    "SandboxError",
    "SandboxLimits",
    "DecodeWindow",
    "SandboxOutcome",
    "DecodeSandbox",
    "probe_sandbox_capabilities",
    "UNSHARE_BINARY",
]

UNSHARE_BINARY = "/usr/bin/unshare"

#: The sandbox environment is intentionally minimal: no HOME, no TMPDIR and no
#: ``NAVIA_*`` variable that could carry a credential into the child.
_SANDBOX_ENV = {
    "PATH": "/usr/bin:/bin",
    "LC_ALL": "C.UTF-8",
    "LANG": "C.UTF-8",
    "NAVIA_DISPLAY_WORK_DIR": "/work",
    # A deterministic single threaded BLAS keeps the worker inside its
    # measured CPU and memory budget on every host.
    "OPENBLAS_NUM_THREADS": "1",
    "OMP_NUM_THREADS": "1",
    "MKL_NUM_THREADS": "1",
}


class SandboxError(RuntimeError):
    """Raised when the sandbox cannot be established or violated its contract."""

    def __init__(self, code: str, message: str, *, counters: Optional[Dict[str, int]] = None,
                 counters_complete: bool = False):
        super().__init__(message)
        self.code = code
        self.message = message
        self.counters = dict(counters or {})
        self.counters_complete = counters_complete


@dataclass(frozen=True)
class SandboxLimits:
    """Hard resource limits applied to the decode worker."""

    address_space_bytes: int = 1073741824
    cpu_seconds: int = 60
    file_size_bytes: int = 8388608
    open_files: int = 64
    processes: int = 65536
    source_bytes: int = 2147483648
    input_bytes_read: int = 8589934592
    chapter_decoded_frames: int = 4096
    total_decoded_frames: int = 32768
    chapter_decode_milliseconds: int = 30000
    png_bytes: int = 8388608
    input_width_px: int = 7680
    input_height_px: int = 4320
    probe_milliseconds: int = 10000

    def __post_init__(self) -> None:
        for name, maximum, minimum in (
            ("input_width_px", 7680, 1), ("input_height_px", 4320, 1), ("probe_milliseconds", 10000, 0),
        ):
            value = getattr(self, name)
            if type(value) is not int or not minimum <= value <= maximum:
                raise ValueError(f"{name} cannot exceed the frozen resource policy")

    def as_payload(self) -> Dict[str, int]:
        return {
            "addressSpaceBytes": self.address_space_bytes,
            "cpuSeconds": self.cpu_seconds,
            "fileSizeBytes": self.file_size_bytes,
            "openFiles": self.open_files,
            "processes": self.processes,
            "sourceBytes": self.source_bytes,
            "inputBytesRead": self.input_bytes_read,
            "chapterDecodedFrames": self.chapter_decoded_frames,
            "totalDecodedFrames": self.total_decoded_frames,
            "chapterDecodeMilliseconds": self.chapter_decode_milliseconds,
            "pngBytes": self.png_bytes,
            "inputWidthPx": self.input_width_px,
            "inputHeightPx": self.input_height_px,
            "probeMilliseconds": self.probe_milliseconds,
        }


@dataclass(frozen=True)
class DecodeWindow:
    """One chapter window that needs a real frame."""

    chapter_index: int
    start_ms: int
    end_ms: int
    frame_id: Optional[str] = None

    def as_payload(self) -> Dict[str, Any]:
        return {
            "chapterIndex": self.chapter_index,
            "startMs": self.start_ms,
            "endMs": self.end_ms,
            "frameId": self.frame_id,
        }


@dataclass
class SandboxOutcome:
    """The machine readable result of one sandboxed decode."""

    status: str
    frames: List[Dict[str, Any]] = field(default_factory=list)
    counters: Dict[str, int] = field(default_factory=dict)
    elapsed_ms: int = 0
    error_code: Optional[str] = None
    detail: Optional[str] = None
    exit_code: Optional[int] = None
    probe: Optional[Dict[str, Any]] = None
    # Private only: set only after the final phase and worker reply agree.
    counters_complete: bool = False

    @property
    def ok(self) -> bool:
        return self.status == "ok"


def _package_dir() -> Path:
    return Path(__file__).resolve().parent


def _bootstrap_script() -> Path:
    return _package_dir() / "sandbox_bootstrap.py"


def _worker_script() -> Path:
    return _package_dir() / "worker.py"


def _venv_root() -> Optional[Path]:
    """Return the virtual environment that owns the running interpreter.

    The interpreter path is *not* resolved: the environment's ``bin/python``
    is a symlink to the system interpreter, so resolving it would lose the
    environment root and seal the wrong library tree.
    """

    executable = Path(sys_executable())
    for candidate in (executable.parent, executable.parent.parent):
        if (candidate / "pyvenv.cfg").is_file():
            return candidate
    return None


def _venv_lib_dir() -> Path:
    """The sealed interpreter environment that supplies the decoder libraries."""

    root = _venv_root()
    if root is None:
        raise SandboxError(
            "DISPLAY_DECODE_FAILED",
            "the running interpreter is not inside a declared virtual environment",
        )
    return root / "lib"


def sys_executable() -> str:
    import sys

    return sys.executable


class DecodeSandbox:
    """Owns one decode operation: staging directory, child process, cleanup."""

    def __init__(
        self,
        *,
        work_root: Optional[Path] = None,
        limits: Optional[SandboxLimits] = None,
        timeout_ms: int = 120000,
        cleanup_reserved_milliseconds: int = 5000,
        interpreter_source: Optional[str] = None,
        venv_lib_dir: Optional[Path] = None,
        tool_root: Optional[Path] = None,
    ) -> None:
        self._limits = limits or SandboxLimits()
        self._timeout_ms = int(timeout_ms)
        self._cleanup_reserved_milliseconds = max(0, int(cleanup_reserved_milliseconds))
        self._work_root = Path(work_root) if work_root else None
        self._interpreter_source = interpreter_source or "/usr/bin/python3.12"
        self._venv_lib_dir = Path(venv_lib_dir) if venv_lib_dir else _venv_lib_dir()
        self._tool_root = Path(tool_root) if tool_root else None
        self._process: Optional[subprocess.Popen] = None
        self._cancelled = False
        self._owned_scratch: Optional[Path] = None
        self._cleanup_complete: Optional[bool] = None
        self._cancel_check: Optional[Callable[[], bool]] = None
        self._input_read_charge = 0

    # ------------------------------------------------------------------
    # public API
    # ------------------------------------------------------------------
    def bind_owned_work_root(self, root: Path) -> None:
        """Place future random scratch children under the caller's durable root.

        The caller owns the parent and its recovery/accounting. Only the exact
        random child is removed here. Bind before decode/probe, never during an
        operation or while a previous child still requires recovery.
        """

        if self.running or self._cleanup_complete is False:
            raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox scratch is still owned")
        self._work_root = Path(root).absolute()

    def bind_cancel_check(self, callback: Callable[[], bool]) -> None:
        """Poll the owner's durable cancellation flag during the child wait.

        Bind before decode/probe. The callback is synchronous and must be
        bounded; a failed flag read fails closed rather than allowing success.
        """

        if self.running or self._cleanup_complete is False:
            raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox scratch is still owned")
        if not callable(callback):
            raise TypeError("cancel check must be callable")
        self._cancel_check = callback

    def bind_input_read_charge(self, count: int) -> None:
        """Deduct already verified source reads from the original allowance.

        Bind an absolute count before decode. Worker counters remain decode
        only; the service owns addition of the durable verification charge.
        """

        if self.running or self._cleanup_complete is False:
            raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox scratch is still owned")
        if type(count) is not int or count < 0:
            raise ValueError("input read charge must be a nonnegative integer")
        if count > self._limits.input_bytes_read:
            raise SandboxError("DISPLAY_BUDGET_EXHAUSTED", "verified source reads exceeded the operation budget")
        self._input_read_charge = count

    @property
    def owned_scratch(self) -> Optional[Path]:
        """Actual most recent scratch path, retained even if cleanup fails."""

        return self._owned_scratch

    @property
    def cleanup_complete(self) -> Optional[bool]:
        """None before creation; true only after the exact child is absent."""

        return self._cleanup_complete

    def decode(
        self,
        *,
        source_path: Optional[Path] = None,
        source_fd: Optional[int] = None,
        windows: Sequence[DecodeWindow],
        timeline: Dict[str, Any],
        container_format: Optional[str] = None,
        output_dir: Optional[Path] = None,
        deadline_monotonic: Optional[float] = None,
    ) -> SandboxOutcome:
        """Run one sandboxed decode and return the outcome.

        The source is read through the descriptor the caller verified: when
        ``source_fd`` is given the sandbox never re-opens the source by
        path, so it cannot read a file that replaced the verified one
        between the borrow and the decode.

        When ``output_dir`` is given the staged PNG bytes are verified and
        moved into it on the same filesystem, without a second disk copy.
        """

        owned_descriptor: Optional[int] = None
        if source_fd is not None:
            try:
                metadata = os.fstat(source_fd)
            except OSError as error:
                raise SandboxError(
                    "DISPLAY_SOURCE_UNAVAILABLE", "the source descriptor is unusable"
                ) from error
            if not stat.S_ISREG(metadata.st_mode):
                raise SandboxError(
                    "DISPLAY_SOURCE_UNAVAILABLE", "the source descriptor is not a regular file"
                )
            descriptor = int(source_fd)
        else:
            if source_path is None:
                raise SandboxError("DISPLAY_SOURCE_UNAVAILABLE", "no source was provided")
            source_path = Path(source_path)
            if not source_path.is_file():
                raise SandboxError("DISPLAY_SOURCE_UNAVAILABLE", "source file is absent")
            descriptor = os.open(str(source_path), os.O_RDONLY)
            owned_descriptor = descriptor
        if not windows:
            if owned_descriptor is not None:
                os.close(owned_descriptor)
            raise SandboxError("DISPLAY_WINDOW_UNCOVERED", "no chapter window was requested")

        try:
            owned_root = self._create_owned_root()
        except BaseException:
            if owned_descriptor is not None:
                os.close(owned_descriptor)
            raise
        outcome: Optional[SandboxOutcome] = None
        failure: Optional[SandboxError] = None
        try:
            staging = owned_root / "out"
            staging.mkdir(parents=True, exist_ok=True)
            limits = self._limits.as_payload()
            limits["inputBytesRead"] -= self._input_read_charge
            payload = {
                "mode": "decode",
                "sourceFd": descriptor,
                "requests": [window.as_payload() for window in windows],
                "timeline": timeline,
                "outputDir": "/work/out",
                "limits": limits,
                "containerFormat": container_format,
            }
            outcome = self._run_child(
                owned_root, payload, descriptor, deadline_monotonic=deadline_monotonic
            )
            if outcome.ok and output_dir is not None:
                self._collect_frames(outcome, staging, Path(output_dir))
            return outcome
        except SandboxError as error:
            failure = error
            if outcome is not None:
                error.counters = dict(outcome.counters)
                error.counters_complete = outcome.counters_complete
            raise
        finally:
            try:
                if owned_descriptor is not None:
                    os.close(owned_descriptor)
            finally:
                try:
                    self._cleanup_owned_root(owned_root)
                except SandboxError as error:
                    if outcome is not None:
                        error.counters = dict(outcome.counters)
                        error.counters_complete = outcome.counters_complete
                    elif failure is not None:
                        error.counters = dict(failure.counters)
                        error.counters_complete = failure.counters_complete
                    raise

    def cancel(self) -> bool:
        """Stop a running worker.

        The worker and its whole process group are killed, so the owner can
        really claim that no decoder survived the cancellation.
        """

        self._cancelled = True
        process = self._process
        if process is None or process.poll() is not None:
            return False
        try:
            os.killpg(os.getpgid(process.pid), signal.SIGKILL)
        except (ProcessLookupError, PermissionError, OSError):
            try:
                process.kill()
            except (ProcessLookupError, OSError):
                pass
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:  # pragma: no cover - defensive
            pass
        return True

    @property
    def cancelled(self) -> bool:
        return self._cancelled

    @property
    def running(self) -> bool:
        return self._process is not None and self._process.poll() is None

    def _collect_frames(self, outcome: SandboxOutcome, staging: Path, output_dir: Path) -> None:
        """Verify and transfer owned PNG inodes without duplicating storage."""

        output_dir.mkdir(parents=True, exist_ok=True)
        for frame in outcome.frames:
            if self._cancel_requested():
                self.cancel()
                raise SandboxError("DISPLAY_OPERATION_STALE", "sandbox operation was cancelled")
            filename = str(frame["pngFilename"])
            if not filename or Path(filename).name != filename or filename in {".", ".."}:
                raise SandboxError("DISPLAY_DECODE_FAILED", "a staged frame name is not owned")
            staged = staging / filename
            target = output_dir / filename
            try:
                try:
                    target.lstat()
                except FileNotFoundError:
                    pass
                else:
                    raise SandboxError("DISPLAY_DECODE_FAILED", "a frame destination already exists")
                descriptor = os.open(staged, os.O_RDONLY | os.O_NOFOLLOW)
                with os.fdopen(descriptor, "rb") as source:
                    metadata = os.fstat(source.fileno())
                    if (not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1
                        or metadata.st_size != int(frame.get("byteLength", -1))
                        or metadata.st_size > self._limits.png_bytes):
                        raise SandboxError("DISPLAY_DECODE_FAILED", "a staged frame has an unexpected length or type")
                    if hashlib.file_digest(source, "sha256").hexdigest() != frame.get("pngSha256"):
                        raise SandboxError("DISPLAY_DECODE_FAILED", "a staged frame does not match its reported digest")
                    os.fsync(source.fileno())
                    # EXDEV is terminal: a copy fallback would exceed the one
                    # existing reservation while both PNG trees are present.
                    os.replace(staged, target)
                    moved = target.lstat()
                    if (moved.st_dev, moved.st_ino, moved.st_size) != (
                        metadata.st_dev, metadata.st_ino, metadata.st_size
                    ):
                        raise SandboxError("DISPLAY_DECODE_FAILED", "the moved frame identity changed")
                for directory in (staging, output_dir):
                    descriptor = os.open(directory, os.O_RDONLY | os.O_DIRECTORY)
                    try:
                        os.fsync(descriptor)
                    finally:
                        os.close(descriptor)
            except OSError as error:
                raise SandboxError("DISPLAY_DECODE_FAILED", "the owned frame transfer failed") from error
            frame["pngPath"] = str(target)

    def probe(
        self,
        external_media_paths: Optional[Sequence[Path]] = None,
        *,
        probe_case: str = "",
        probe_hold_seconds: float = 1.0,
    ) -> SandboxOutcome:
        """Run the sandbox self-test and return the measured capabilities."""

        owned_root = self._create_owned_root()
        try:
            (owned_root / "out").mkdir(parents=True, exist_ok=True)
            payload = {
                "mode": "probe",
                "sourceFd": None,
                "requests": [],
                "timeline": {},
                "outputDir": "/work/out",
                "limits": self._limits.as_payload(),
                "containerFormat": None,
                "probeExternalPaths": [str(path) for path in (external_media_paths or [])],
                "probeCase": probe_case,
                "probeHoldSeconds": probe_hold_seconds,
            }
            return self._run_child(owned_root, payload, None)
        finally:
            self._cleanup_owned_root(owned_root)

    # ------------------------------------------------------------------
    # internals
    # ------------------------------------------------------------------
    def _create_owned_root(self) -> Path:
        if self._cleanup_complete is False:
            raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox scratch is still owned")
        if self._work_root is not None:
            self._work_root.mkdir(parents=True, exist_ok=True)
            root = Path(tempfile.mkdtemp(prefix="display-op-", dir=str(self._work_root)))
        else:
            root = Path(tempfile.mkdtemp(prefix="navia-display-op-"))
        self._owned_scratch = root
        self._cleanup_complete = False
        return root

    def _cleanup_owned_root(self, root: Path) -> None:
        if self.running:
            raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox child is not closed")
        try:
            shutil.rmtree(root)
        except FileNotFoundError:
            pass
        except OSError as error:
            raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox scratch removal failed") from error
        try:
            root.lstat()
        except FileNotFoundError:
            self._cleanup_complete = True
            return
        except OSError as error:
            raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox scratch absence is unverified") from error
        raise SandboxError("DISPLAY_CLEANUP_FAILED", "sandbox scratch remains after removal")

    def _build_config(self, owned_root: Path) -> Dict[str, Any]:
        return {
            "sandboxRoot": str(owned_root / "root"),
            "workDir": str(owned_root),
            "packageDir": str(_package_dir()),
            "venvLibDir": str(self._venv_lib_dir),
            "interpreterSource": self._interpreter_source,
            "interpreterTarget": "/venv/bin/python3",
            "pyvenvCfg": "home = /usr/bin\ninclude-system-site-packages = false\nversion = 3.12.3\n",
            "rlimits": {
                "addressSpaceBytes": self._limits.address_space_bytes,
                "cpuSeconds": self._limits.cpu_seconds,
                "fileSizeBytes": self._limits.file_size_bytes,
                "openFiles": self._limits.open_files,
                "processes": self._limits.processes,
            },
            "seccomp": True,
            "execArgv": ["/venv/bin/python3", "/dp/worker.py"],
        }

    def _run_child(
        self,
        owned_root: Path,
        payload: Dict[str, Any],
        source_fd: Optional[int],
        *,
        deadline_monotonic: Optional[float] = None,
    ) -> SandboxOutcome:
        deadline = (
            time.monotonic() + (self._timeout_ms / 1000.0)
            if deadline_monotonic is None else float(deadline_monotonic)
        )
        decode_deadline = deadline - (self._cleanup_reserved_milliseconds / 1000.0)
        phase = None
        if payload.get("mode") == "decode":
            if not 1 <= len(payload["requests"]) <= 12:
                raise SandboxError("DISPLAY_BUDGET_EXHAUSTED", "the chapter count exceeds the frozen policy")
            token = secrets.token_hex(16)
            payload = {**payload, "phaseToken": token}
            phase = PhaseReader(
                owned_root, token, len(payload["requests"]),
                probe_ns=min(int(payload["limits"].get("probeMilliseconds", 10000)), 10000) * 1000000,
                chapter_ns=min(int(payload["limits"]["chapterDecodeMilliseconds"]), 30000) * 1000000,
            )
        elif payload.get("mode") != "probe":
            raise SandboxError("DISPLAY_DECODE_FAILED", "the sandbox mode is unsupported")
        config_path = owned_root / "sandbox-config.json"
        config_path.write_text(json.dumps(self._build_config(owned_root), ensure_ascii=False), encoding="utf-8")
        (owned_root / "payload.json").write_text(
            json.dumps(payload, ensure_ascii=False), encoding="utf-8"
        )

        command = [
            sys_executable(),
            "-I",
            str(_package_dir() / "sandbox_launcher.py"),
            str(os.getpid()),
            str(config_path),
        ]
        pass_fds = (source_fd,) if source_fd is not None else ()
        admission = self._acquire_decoder_slot(
            deadline_monotonic=decode_deadline, cancel_check=self._cancel_requested
        )
        try:
            admission.__enter__()
            if self._cancel_requested():
                self.cancel()
                raise SandboxError("DISPLAY_OPERATION_STALE", "sandbox operation was cancelled")
            if time.monotonic() >= decode_deadline:
                raise SandboxError("DISPLAY_BUDGET_EXHAUSTED", "sandbox deadline expired before launch")
            try:
                process = subprocess.Popen(  # noqa: S603 - fixed argument vector
                    command,
                    stdin=subprocess.DEVNULL,
                    stdout=subprocess.PIPE,
                    stderr=subprocess.PIPE,
                    env=dict(_SANDBOX_ENV),
                    close_fds=True,
                    pass_fds=pass_fds,
                    start_new_session=True,
                )
            except FileNotFoundError as error:
                raise SandboxError("DISPLAY_DECODE_FAILED", "sandbox launcher is unavailable") from error
            self._process = process

            # The wall clock deadline covers the WHOLE operation: the decode
            # is stopped early enough that the reserved cleanup window is
            # still available for the worker, its descriptors and its staged
            # bytes.
            stdout = b""
            stderr = b""

            def phase_failure(error):
                code = "DISPLAY_BUDGET_EXHAUSTED" if isinstance(error, PhaseTimeout) else "DISPLAY_DECODE_FAILED"
                if phase is not None:
                    try:
                        phase.check(time.monotonic_ns())
                    except PhaseTimeout:
                        code = "DISPLAY_BUDGET_EXHAUSTED"
                if process.poll() is None:
                    self._terminate(process)
                # Once reaped the writer is quiescent. Recover any final
                # confirmed checkpoint, but never claim an exact killed total.
                if phase is not None:
                    try:
                        phase.refresh(time.monotonic_ns())
                    except PhaseError:
                        pass
                return SandboxOutcome(
                    status="error", error_code=code, detail=str(error), exit_code=process.returncode,
                    counters={} if phase is None else phase.counters, counters_complete=False,
                )

            while True:
                if phase is not None:
                    try:
                        phase.refresh(time.monotonic_ns())
                    except PhaseError as error:
                        return phase_failure(error)
                if self._cancel_requested():
                    self.cancel()
                    return SandboxOutcome(
                        status="error",
                        error_code="DISPLAY_OPERATION_STALE",
                        detail="sandbox operation was cancelled",
                        exit_code=process.returncode,
                        counters={} if phase is None else phase.counters, counters_complete=False,
                    )
                active_deadline = decode_deadline
                if phase is not None and phase.deadline_ns() is not None:
                    active_deadline = min(active_deadline, phase.deadline_ns() / 1000000000)
                remaining = active_deadline - time.monotonic()
                if remaining <= 0:
                    return phase_failure(PhaseTimeout("sandbox exceeded its active work deadline"))
                try:
                    # communicate retains its pipe buffers across retries;
                    # never append TimeoutExpired.output or reset the deadline.
                    stdout, stderr = process.communicate(timeout=min(0.05, remaining))
                except subprocess.TimeoutExpired:
                    continue
                if self._cancel_requested():
                    self.cancel()
                    return SandboxOutcome(
                        status="error",
                        error_code="DISPLAY_OPERATION_STALE",
                        detail="sandbox operation was cancelled",
                        exit_code=process.returncode,
                        counters={} if phase is None else phase.counters, counters_complete=False,
                    )
                break
            if time.monotonic() > decode_deadline:
                return phase_failure(PhaseTimeout("sandbox exceeded its original work deadline"))
            outcome = self._read_outcome(owned_root, process.returncode, stdout, stderr)
            if phase is not None:
                try:
                    phase.finalize(outcome.counters, success=outcome.ok, now_ns=time.monotonic_ns())
                except PhaseError as error:
                    return phase_failure(error)
                outcome.counters_complete = True
            return outcome
        except SandboxError as error:
            if phase is not None:
                error.counters = phase.counters
                error.counters_complete = False
            raise
        finally:
            try:
                process = self._process
                if process is not None:
                    if process.poll() is None:
                        self._terminate(process)
                    if process.poll() is None:
                        raise SandboxError(
                            "DISPLAY_CLEANUP_FAILED", "sandbox child is not closed",
                            counters={} if phase is None else phase.counters, counters_complete=False,
                        )
                    for stream in (process.stdout, process.stderr):
                        if stream is not None:
                            try:
                                stream.close()
                            except OSError as error:
                                raise SandboxError(
                                    "DISPLAY_CLEANUP_FAILED", "sandbox pipe closure is uncertain",
                                    counters={} if phase is None else phase.counters, counters_complete=False,
                                ) from error
                    self._process = None
            finally:
                try:
                    admission.release()
                except OSError as error:
                    raise SandboxError(
                        "DISPLAY_CLEANUP_FAILED", "sandbox admission closure is uncertain",
                        counters={} if phase is None else phase.counters, counters_complete=False,
                    ) from error

    def _cancel_requested(self) -> bool:
        if self._cancelled:
            return True
        if self._cancel_check is None:
            return False
        try:
            return bool(self._cancel_check())
        except Exception as error:
            self.cancel()
            raise SandboxError(
                "DISPLAY_OPERATION_STALE", "sandbox cancellation state is unavailable"
            ) from error

    def _acquire_decoder_slot(
        self,
        *,
        deadline_monotonic: Optional[float] = None,
        cancel_check: Optional[Callable[[], bool]] = None,
    ) -> "_DecoderSlot":
        """Take the ONE shared decoder slot of the tool root.

        The decoder capacity of a tool root is a property of the tool root,
        not of one Runtime: two Runtimes on the same root must never decode
        at the same time.
        """

        if self._tool_root is None:
            return _DecoderSlot(None, deadline_monotonic=deadline_monotonic, cancel_check=cancel_check)
        try:
            self._tool_root.mkdir(parents=True, exist_ok=True)
        except OSError as error:
            raise SandboxError(
                "DISPLAY_DECODE_FAILED", "the tool root is unavailable"
            ) from error
        return _DecoderSlot(
            self._tool_root / "display-decoder.slot",
            deadline_monotonic=deadline_monotonic,
            cancel_check=cancel_check,
        )

    def _terminate(self, process: subprocess.Popen) -> None:
        try:
            os.killpg(os.getpgid(process.pid), signal.SIGKILL)
        except (ProcessLookupError, PermissionError):
            try:
                process.kill()
            except ProcessLookupError:
                pass
        try:
            process.wait(timeout=10)
        except subprocess.TimeoutExpired:  # pragma: no cover - defensive
            pass

    def _read_outcome(
        self, owned_root: Path, exit_code: int, stdout: bytes, stderr: bytes
    ) -> SandboxOutcome:
        result_path = owned_root / "result.json"
        if not result_path.is_file():
            detail = stderr.decode("utf-8", "replace").strip()[-400:] or "no sandbox result"
            return SandboxOutcome(
                status="error",
                error_code="DISPLAY_DECODE_FAILED",
                detail=detail,
                exit_code=exit_code,
            )
        try:
            result = json.loads(result_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return SandboxOutcome(
                status="error",
                error_code="DISPLAY_DECODE_FAILED",
                detail="sandbox result is unreadable",
                exit_code=exit_code,
            )
        if result.get("status") == "ok":
            return SandboxOutcome(
                status="ok",
                frames=list(result.get("frames", [])),
                counters=dict(result.get("counters", {})),
                elapsed_ms=int(result.get("elapsedMs", 0)),
                exit_code=exit_code,
                probe=result.get("probe"),
            )
        return SandboxOutcome(
            status="error",
            error_code=str(result.get("errorCode") or "DISPLAY_DECODE_FAILED"),
            detail=str(result.get("detail") or "")[:400],
            exit_code=exit_code,
            counters=dict(result.get("counters", {})),
        )


def probe_sandbox_capabilities(
    *, work_root: Optional[Path] = None, timeout_ms: int = 60000
) -> SandboxOutcome:
    """Measure the real isolation capabilities of this host."""

    sandbox = DecodeSandbox(work_root=work_root, timeout_ms=timeout_ms)
    return sandbox.probe()


class _DecoderSlot:
    """The exclusive, cross-process decoder slot of one tool root.

    The slot is an advisory lock on a file under the tool root: two
    Runtimes that share the root can never decode at the same time.  A
    waiter that cannot take the slot within the bound is refused with a
    stable code instead of queueing without a limit.
    """

    def __init__(
        self,
        path: Optional[Path],
        *,
        deadline_monotonic: Optional[float] = None,
        cancel_check: Optional[Callable[[], bool]] = None,
    ) -> None:
        self._path = path
        self._descriptor: Optional[int] = None
        self._deadline_monotonic = deadline_monotonic
        self._cancel_check = cancel_check

    def __enter__(self) -> "_DecoderSlot":
        import errno
        import fcntl

        deadline = time.monotonic() + 30.0
        if self._deadline_monotonic is not None:
            deadline = min(deadline, self._deadline_monotonic)
        descriptor = None
        try:
            while True:
                if self._cancel_check is not None and self._cancel_check():
                    raise SandboxError("DISPLAY_OPERATION_STALE", "sandbox operation was cancelled")
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    raise SandboxError(
                        "DISPLAY_BUDGET_EXHAUSTED",
                        "the tool root decoder slot is busy",
                    )
                if self._path is None:
                    return self
                if descriptor is None:
                    descriptor = os.open(self._path, os.O_RDWR | os.O_CREAT, 0o600)
                try:
                    fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    self._descriptor = descriptor
                    return self
                except OSError as error:
                    if error.errno not in (errno.EACCES, errno.EAGAIN):
                        raise
                time.sleep(min(0.05, max(0.0, deadline - time.monotonic())))
        except BaseException:
            if descriptor is not None:
                os.close(descriptor)
            raise

    def __exit__(self, exc_type, exc_value, traceback) -> bool:
        if self._descriptor is not None:
            try:
                import fcntl

                fcntl.flock(self._descriptor, fcntl.LOCK_UN)
            finally:
                os.close(self._descriptor)
                self._descriptor = None
        return False

    def release(self) -> None:
        """Release the slot; the call is idempotent."""

        if self._descriptor is not None:
            try:
                import fcntl

                fcntl.flock(self._descriptor, fcntl.LOCK_UN)
            finally:
                os.close(self._descriptor)
                self._descriptor = None
