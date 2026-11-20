"""Lightweight scratch ownership/cleanup tests, not decoder capability proof."""

import os
import json
import signal
import subprocess
import sys
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

from navia_runtime.modules.media_companion.display_representation import isolation
from navia_runtime.modules.media_companion.display_representation import sandbox_launcher
from navia_runtime.modules.media_companion.display_representation.isolation import (
    DecodeSandbox,
    DecodeWindow,
    SandboxError,
    SandboxOutcome,
)


def sandbox_at(tmp_path):
    return DecodeSandbox(venv_lib_dir=tmp_path / "lib")


def invoke(sandbox, source, mode):
    if mode == "probe":
        return sandbox.probe()
    return sandbox.decode(
        source_path=source,
        windows=[DecodeWindow(0, 0, 1000)],
        timeline={},
    )


@pytest.mark.parametrize("mode", ["decode", "probe"])
@pytest.mark.parametrize("fault", ["raises", "silent"])
def test_failed_removal_dominates_success_and_retains_actual_scratch(
    tmp_path, monkeypatch, mode, fault
):
    sandbox = sandbox_at(tmp_path)
    durable = tmp_path / "operation"
    sandbox.bind_owned_work_root(durable)
    source = tmp_path / "source"
    source.write_bytes(b"owned synthetic source")

    def child(root, *args, **kwargs):
        (root / "out" / "bytes").write_bytes(b"retained chargeable bytes")
        return SandboxOutcome(status="ok")

    def failed_remove(root):
        assert root == sandbox.owned_scratch
        if fault == "raises":
            raise PermissionError("owned removal fault")

    monkeypatch.setattr(sandbox, "_run_child", child)
    monkeypatch.setattr(isolation.shutil, "rmtree", failed_remove)
    with pytest.raises(SandboxError) as raised:
        invoke(sandbox, source, mode)
    assert raised.value.code == "DISPLAY_CLEANUP_FAILED"
    assert sandbox.cleanup_complete is False
    assert sandbox.owned_scratch.parent == durable
    assert (sandbox.owned_scratch / "out" / "bytes").read_bytes() == b"retained chargeable bytes"
    with pytest.raises(SandboxError):
        sandbox.bind_owned_work_root(tmp_path / "alternate")


@pytest.mark.parametrize("mode", ["decode", "probe"])
def test_real_child_closed_before_exact_scratch_removal(tmp_path, monkeypatch, mode):
    sandbox = sandbox_at(tmp_path)
    durable = tmp_path / "operation"
    sandbox.bind_owned_work_root(durable)
    durable.mkdir()
    sibling = durable / "other-owner"
    sibling.write_bytes(b"do not remove")
    source = tmp_path / "source"
    source.write_bytes(b"owned synthetic source")
    popen = subprocess.Popen
    rmtree = isolation.shutil.rmtree
    children = []

    def launch(command, **kwargs):
        # Replace only the OS launch boundary; this tests real process/pipe
        # closeout, not isolation, ffmpeg or decoder success.
        assert command == [
            isolation.sys_executable(), "-I",
            str(isolation._package_dir() / "sandbox_launcher.py"),
            str(os.getpid()), str(sandbox.owned_scratch / "sandbox-config.json"),
        ]
        assert "preexec_fn" not in kwargs
        assert kwargs["env"] == isolation._SANDBOX_ENV
        assert kwargs["close_fds"] is True
        assert kwargs["start_new_session"] is True
        result = str(sandbox.owned_scratch / "result.json")
        child = popen(
            [sys.executable, "-c", "import pathlib,sys; pathlib.Path(sys.argv[1]).write_text('{\"status\":\"ok\"}')", result],
            **kwargs,
        )
        children.append(child)
        return child

    def remove(root):
        assert root == sandbox.owned_scratch
        assert children[0].poll() == 0
        assert children[0].stdout.closed
        assert children[0].stderr.closed
        rmtree(root)

    monkeypatch.setattr(isolation.subprocess, "Popen", launch)
    monkeypatch.setattr(isolation.shutil, "rmtree", remove)
    outcome = invoke(sandbox, source, mode)
    if mode == "probe":
        assert outcome.ok
    else:
        # The OS double exits normally but supplies no decoder attestation.
        assert not outcome.ok
        assert outcome.error_code == "DISPLAY_DECODE_FAILED"
        assert outcome.counters_complete is False
        assert outcome.exit_code == 0
    assert sandbox.cleanup_complete is True
    assert not os.path.lexists(sandbox.owned_scratch)
    assert sibling.read_bytes() == b"do not remove"
    assert source.is_file()
    sandbox.bind_owned_work_root(tmp_path / "next-operation")


def test_launcher_constructs_only_fixed_unshare_bootstrap_argv(tmp_path):
    config = tmp_path / "sandbox-config.json"
    assert sandbox_launcher.unshare_command(str(config)) == [
        "/usr/bin/unshare", "--user", "--map-root-user", "--mount", "--net", "--pid",
        "--fork", "--kill-child=SIGKILL", "--mount-proc", "--propagation", "private",
        sys.executable, "-I",
        str(Path(sandbox_launcher.__file__).with_name("sandbox_bootstrap.py")),
        str(config),
    ]
    with pytest.raises(sandbox_launcher.LauncherError):
        sandbox_launcher.unshare_command("--caller-program")


@pytest.mark.parametrize("case", ["before", "after", "prctl-failure"])
def test_launcher_parent_race_and_prctl_failure_never_exec(tmp_path, monkeypatch, case):
    parents = iter([456 if case == "before" else 123, 456 if case == "after" else 123])
    calls = []

    def prctl(*args):
        calls.append(args)
        return -1 if case == "prctl-failure" else 0

    monkeypatch.setattr(sandbox_launcher.os, "getppid", lambda: next(parents))
    monkeypatch.setattr(sandbox_launcher.ctypes, "CDLL", lambda *args, **kwargs: SimpleNamespace(prctl=prctl))
    monkeypatch.setattr(sandbox_launcher.os, "execv", lambda *args: pytest.fail("failed boundary must not exec"))
    assert sandbox_launcher.main([
        "sandbox_launcher.py", "123", str(tmp_path / "sandbox-config.json")
    ]) == 1
    assert len(calls) == (0 if case == "before" else 1)
    if calls:
        assert calls[0] == (1, int(signal.SIGKILL), 0, 0, 0)


@pytest.mark.parametrize("args", [[], ["123"], ["123", "config", "/bin/true"], ["+123", "/sandbox-config.json"]])
def test_launcher_rejects_extra_or_noncanonical_arguments(args, monkeypatch):
    monkeypatch.setattr(sandbox_launcher, "arm_parent_death", lambda *args: pytest.fail("invalid arguments"))
    monkeypatch.setattr(sandbox_launcher.os, "execv", lambda *args: pytest.fail("caller program must not exec"))
    assert sandbox_launcher.main(["sandbox_launcher.py", *args]) == 1


_MULTITHREADED_SANDBOX_PARENT = r"""
import json, sys, threading
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox
stop = threading.Event()
background = [threading.Thread(target=stop.wait, daemon=True) for _ in range(4)]
for thread in background:
    thread.start()
def run():
    try:
        sandbox = DecodeSandbox(work_root=Path(sys.argv[2]), timeout_ms=180000)
        outcome = sandbox.probe(probe_case='hold' if sys.argv[3] == 'death' else 'descriptors',
                                probe_hold_seconds=120)
        print(json.dumps({'ok': outcome.ok, 'code': outcome.error_code,
                          'probe': outcome.probe, 'cleanup': sandbox.cleanup_complete}), flush=True)
    finally:
        stop.set()
worker = threading.Thread(target=run)
worker.start()
worker.join()
for thread in background:
    thread.join()
"""


def _owned_descendants(pid):
    found = set()
    pending = [pid]
    while pending:
        current = pending.pop()
        for task in Path(f"/proc/{current}/task").glob("*/children"):
            try:
                children = [int(value) for value in task.read_text().split()]
            except (OSError, ValueError):
                continue
            for child in children:
                if child not in found:
                    found.add(child)
                    pending.append(child)
    return found


def _process_identity(pid):
    try:
        fields = Path(f"/proc/{pid}/stat").read_text().rsplit(")", 1)[1].split()
        return fields[19], fields[0]
    except (OSError, IndexError):
        return None


@pytest.mark.parametrize("mode", ["progress", "death"])
def test_real_multithreaded_launcher_and_owned_namespace_parent_death(tmp_path, mode):
    """Real P1 namespace capability: absence fails, never skips or substitutes."""

    process = subprocess.Popen(
        [sys.executable, "-I", "-c", _MULTITHREADED_SANDBOX_PARENT,
         str(Path(__file__).resolve().parents[1]), str(tmp_path / "sandbox"), mode],
        stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True,
        env=dict(isolation._SANDBOX_ENV), close_fds=True,
    )
    owned = {}
    try:
        if mode == "progress":
            stdout, stderr = process.communicate(timeout=60)
            assert process.returncode == 0, stderr.decode("utf-8", "replace")
            result = json.loads(stdout)
            assert result["ok"], result
            assert result["cleanup"] is True
            assert result["probe"]["pidNamespaceInitPid"] == 1
            assert result["probe"]["socketCreated"] is False
            assert set(result["probe"]["inheritedDescriptors"]) <= {0, 1, 2}
        else:
            deadline = time.monotonic() + 60
            worker_seen = False
            while time.monotonic() < deadline and process.poll() is None:
                for pid in _owned_descendants(process.pid):
                    identity = _process_identity(pid)
                    if identity is not None:
                        owned[pid] = identity[0]
                    try:
                        argv = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")
                    except OSError:
                        continue
                    if b"/dp/worker.py" in argv:
                        worker_seen = True
                if worker_seen:
                    break
                time.sleep(0.02)
            assert worker_seen, "owned real namespace worker did not start"
            assert len(owned) >= 2, "supervisor/namespace chain was not observed"
            process.kill()  # Exact owned Runtime surrogate, not its process group.
            process.wait(timeout=10)
            deadline = time.monotonic() + 10
            alive = dict(owned)
            while alive and time.monotonic() < deadline:
                alive = {
                    pid: start for pid, start in owned.items()
                    if (identity := _process_identity(pid)) is not None
                    and identity[0] == start and identity[1] != "Z"
                }
                if alive:
                    time.sleep(0.02)
            assert not alive, f"owned namespace descendants outlived Runtime: {sorted(alive)}"
            process.communicate(timeout=10)
    finally:
        # On any assertion/timeout, close only descendants discovered beneath
        # this owned parent, guarded against PID reuse by kernel start time.
        for pid in _owned_descendants(process.pid):
            identity = _process_identity(pid)
            if identity is not None:
                owned[pid] = identity[0]
        if process.poll() is None:
            process.kill()
        for pid, start in owned.items():
            identity = _process_identity(pid)
            if identity is not None and identity[0] == start and identity[1] != "Z":
                try:
                    os.kill(pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
        process.communicate(timeout=10)


@pytest.mark.parametrize("case", ["default-cap", "operation-cutoff", "cancel", "flag-read-failure"])
def test_contended_real_slot_uses_one_deadline_and_closes_waiter_fd(
    tmp_path, monkeypatch, case
):
    sandbox = DecodeSandbox(venv_lib_dir=tmp_path / "lib", tool_root=tmp_path / "tool")
    holder = sandbox._acquire_decoder_slot()
    holder.__enter__()
    clock = {"now": 100.0}
    sleeps = []
    opened = []
    real_open = os.open

    def sleep(seconds):
        sleeps.append(seconds)
        clock["now"] += seconds

    def tracked_open(*args, **kwargs):
        descriptor = real_open(*args, **kwargs)
        opened.append(descriptor)
        return descriptor

    def check():
        if case == "flag-read-failure" and sleeps:
            raise OSError("owned flag read fault")
        return case == "cancel" and bool(sleeps)

    monkeypatch.setattr(isolation.time, "monotonic", lambda: clock["now"])
    monkeypatch.setattr(isolation.time, "sleep", sleep)
    monkeypatch.setattr(isolation.os, "open", tracked_open)
    kwargs = {} if case == "default-cap" else {
        "deadline_monotonic": 100.12, "cancel_check": check
    }
    waiter = sandbox._acquire_decoder_slot(**kwargs)
    try:
        expected_error = OSError if case == "flag-read-failure" else SandboxError
        with pytest.raises(expected_error) as raised:
            waiter.__enter__()
        if isinstance(raised.value, SandboxError):
            assert raised.value.code == (
                "DISPLAY_OPERATION_STALE" if case == "cancel" else "DISPLAY_BUDGET_EXHAUSTED"
            )
        elapsed = clock["now"] - 100.0
        assert elapsed == pytest.approx({
            "default-cap": 30.0, "operation-cutoff": 0.12,
            "cancel": 0.05, "flag-read-failure": 0.05,
        }[case])
        assert sleeps and all(0 < seconds <= 0.05 for seconds in sleeps)
        assert len(opened) == 1
        with pytest.raises(OSError):
            os.fstat(opened[0])
    finally:
        holder.release()
        waiter.release()


@pytest.mark.parametrize("case", ["expired", "cancelled", "expires-after-lock", "cancel-after-lock"])
def test_admission_rejects_without_spawn_and_cleans_exact_scratch(
    tmp_path, monkeypatch, case
):
    sandbox = DecodeSandbox(
        venv_lib_dir=tmp_path / "lib", tool_root=tmp_path / "tool",
        cleanup_reserved_milliseconds=100,
    )
    sandbox.bind_owned_work_root(tmp_path / "operation")
    source = tmp_path / "source"
    source.write_bytes(b"owned synthetic source")
    clock = {"now": 100.0}
    flags = {"cancel": case == "cancelled"}
    acquired = []
    sandbox.bind_cancel_check(lambda: flags["cancel"])
    acquire = sandbox._acquire_decoder_slot

    def slot(**kwargs):
        assert kwargs["deadline_monotonic"] == pytest.approx(
            100.0 if case == "expired" else 100.9
        )
        owner = acquire(**kwargs)

        class Admission:
            def __enter__(self):
                owner.__enter__()
                acquired.append(owner)
                if case == "expires-after-lock":
                    clock["now"] = 100.9
                if case == "cancel-after-lock":
                    flags["cancel"] = True

            def release(self):
                owner.release()

        return Admission()

    def no_spawn(*args, **kwargs):
        pytest.fail("expired/cancelled operation must not spawn")

    monkeypatch.setattr(isolation.time, "monotonic", lambda: clock["now"])
    monkeypatch.setattr(isolation.subprocess, "Popen", no_spawn)
    monkeypatch.setattr(sandbox, "_acquire_decoder_slot", slot)
    with pytest.raises(SandboxError) as raised:
        sandbox.decode(
            source_path=source, windows=[DecodeWindow(0, 0, 1000)], timeline={},
            deadline_monotonic=100.1 if case == "expired" else 101.0,
        )
    assert raised.value.code == (
        "DISPLAY_OPERATION_STALE" if "cancel" in case else "DISPLAY_BUDGET_EXHAUSTED"
    )
    assert sandbox.cleanup_complete is True
    assert not os.path.lexists(sandbox.owned_scratch)
    assert all(owner._descriptor is None for owner in acquired)


def test_default_root_remains_supported(tmp_path, monkeypatch):
    sandbox = sandbox_at(tmp_path)
    assert sandbox.owned_scratch is None
    assert sandbox.cleanup_complete is None
    monkeypatch.setattr(sandbox, "_run_child", lambda *args: SandboxOutcome(status="ok"))
    assert sandbox.probe().ok
    assert sandbox.owned_scratch.name.startswith("navia-display-op-")
    assert sandbox.cleanup_complete is True
    assert not os.path.lexists(sandbox.owned_scratch)


def test_cleanup_failure_dominates_child_error(tmp_path, monkeypatch):
    sandbox = sandbox_at(tmp_path)
    sandbox.bind_owned_work_root(tmp_path / "operation")

    def child(*args):
        raise SandboxError("DISPLAY_DECODE_FAILED", "owned child fault")

    monkeypatch.setattr(sandbox, "_run_child", child)
    monkeypatch.setattr(isolation.shutil, "rmtree", lambda root: None)
    with pytest.raises(SandboxError) as raised:
        sandbox.probe()
    assert raised.value.code == "DISPLAY_CLEANUP_FAILED"
    assert isinstance(raised.value.__context__, SandboxError)
    assert raised.value.__context__.code == "DISPLAY_DECODE_FAILED"
    assert sandbox.owned_scratch.is_dir()
    assert sandbox.cleanup_complete is False


@pytest.mark.parametrize("case", ["cancel", "flag-read-failure", "deadline", "success"])
def test_shared_cancel_poll_reaps_real_child_and_preserves_deadline(
    tmp_path, monkeypatch, case
):
    sandbox = DecodeSandbox(
        venv_lib_dir=tmp_path / "lib",
        timeout_ms=90 if case == "deadline" else 2000,
        cleanup_reserved_milliseconds=0,
    )
    sandbox.bind_owned_work_root(tmp_path / "operation")
    source = tmp_path / "source"
    source.write_bytes(b"owned synthetic source")
    children = []
    slices = []
    checks = []
    cancels = []
    popen = subprocess.Popen
    cancel = sandbox.cancel
    read_outcome = sandbox._read_outcome
    rmtree = isolation.shutil.rmtree

    def check():
        checks.append(True)
        if case == "flag-read-failure" and slices:
            raise OSError("owned durable flag read fault")
        return case == "cancel" and bool(slices)

    def observed_cancel():
        cancels.append(True)
        return cancel()

    def launch(command, **kwargs):
        # Real owned process/pipe lifecycle; no decoder or isolation claim.
        hold = "0.12" if case == "success" else "30"
        child = popen(
            [sys.executable, "-c",
             "import pathlib,sys,time; print('head', flush=True); "
             f"time.sleep({hold}); "
             "pathlib.Path(sys.argv[1]).write_text('{\"status\":\"ok\"}'); "
             "print('tail', flush=True)",
             str(sandbox.owned_scratch / "result.json")],
            **kwargs,
        )
        communicate = child.communicate

        def bounded_communicate(*args, **kwargs):
            slices.append(kwargs["timeout"])
            return communicate(*args, **kwargs)

        child.communicate = bounded_communicate
        children.append(child)
        return child

    def observed_result(root, exit_code, stdout, stderr):
        assert case == "success"
        assert stdout == b"head\ntail\n"
        assert stderr == b""
        return read_outcome(root, exit_code, stdout, stderr)

    def remove(root):
        assert children[0].poll() is not None
        assert children[0].stdout.closed and children[0].stderr.closed
        rmtree(root)

    sandbox.bind_cancel_check(check)
    monkeypatch.setattr(sandbox, "cancel", observed_cancel)
    monkeypatch.setattr(sandbox, "_read_outcome", observed_result)
    monkeypatch.setattr(isolation.subprocess, "Popen", launch)
    monkeypatch.setattr(isolation.shutil, "rmtree", remove)
    if case == "flag-read-failure":
        with pytest.raises(SandboxError) as raised:
            invoke(sandbox, source, "decode")
        assert raised.value.code == "DISPLAY_OPERATION_STALE"
    else:
        outcome = invoke(sandbox, source, "decode")
        expected = {
            "cancel": "DISPLAY_OPERATION_STALE",
            "deadline": "DISPLAY_BUDGET_EXHAUSTED",
            "success": "DISPLAY_DECODE_FAILED",
        }[case]
        assert outcome.error_code == expected
        assert not outcome.ok
        if case == "success":
            assert outcome.exit_code == 0
            assert outcome.counters_complete is False
            assert outcome.detail == "worker result has no matching final private phase"
    assert len(checks) >= 2
    assert slices and all(0 < value <= 0.05 for value in slices)
    if case == "deadline":
        assert slices[-1] < 0.05
    assert bool(cancels) == (case in {"cancel", "flag-read-failure"})
    assert sandbox.cancelled == bool(cancels)
    assert not sandbox.running
    assert sandbox.cleanup_complete is True
    assert not os.path.lexists(sandbox.owned_scratch)
