"""Private, single-task handoff from an admitted operator to media transport."""
from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import math
import os
import re
import select
import shutil
import socket
import stat
import struct
import subprocess
import sys
import tempfile
import time
from collections.abc import Callable
from contextlib import ExitStack
from dataclasses import dataclass
from pathlib import Path
from threading import Thread
from typing import Any, Literal

from ..credential_transport import CredentialAccessOwner, MediaCredentialFailure
from ..processing_handoff import ProcessingHandoffOwner
from ..task_store import MediaTaskStore, process_start_token
from .contracts import MediaIdentity
from .coordinator import MediaAcquisitionCoordinator, MediaAcquisitionError, MediaAcquisitionRequest, _Order6AcquisitionResult
from .downloaders.yt_dlp import (
    YtDlpMediaDownloader,
    _ORDER6_CHILD_OUTCOMES,
    _ORDER6_CHILD_TEARDOWN_SECONDS,
    _Order6PhaseFacts,
    _Order6Process,
    _Order6SelectionStage,
    _Order6TransportResult,
    _sha256_file,
)
from .task_artifacts import TASK_ID_RE, TaskArtifactSandbox


_BVID = "BV1qM9fB8Eb2"
_SCHEMA = "navia-order6-diagnostic/internal-v1"
_LOCAL_QUALIFICATION_SCHEMA = "navia-order6-qualification/internal-v1"
_CONTROLLER_SCHEMA = "navia-order6-controller/internal-v1"
_FRAME_MAX = 4096
_PORT = 17861
_LEASE_ID = re.compile(r"pcl_[a-f0-9]{32}")
_BOOT_FIELDS = {"root", "rootIdentity", "listenerIdentity", "parent", "extensionId", "deadlineEpochMs", "identity"}
_COMMON_FIELDS = {"schemaVersion", "kind", "nonce", "runId", "buildSha256", "taskId"}
_SHA256 = re.compile(r"[a-f0-9]{64}")
_TRANSPORT_FAILURES = frozenset({
    "http_failed", "request_refused", "response_invalid", "response_read_failed", "native_download_failed",
})
_OBSERVATIONS = frozenset({
    "complete", "not_entered", "descriptor_unproved", "selection_unproved", "postprocessor_unproved",
    "output_unproved", "direct_video_refused", "direct_audio_refused", "direct_serialization_refused",
    "remux_missing", "remux_invalid", "remux_failure", "size_exhausted", "time_exhausted",
    "child_exit_unproved", "cancelled", "deadline",
})


_Order6StartupCode = Literal[
    "confinement_refused", "peer_refused", "frame_refused", "listener_refused", "binding_refused",
    "root_refused", "app_import_refused", "vault_refused", "downloader_refused", "build_refused",
    "task_refused", "server_refused", "ready_refused", "ready_sent",
]


@dataclass
class _Order6Startup:
    observer: Callable[[_Order6StartupCode], None] | None
    stage: _Order6StartupCode = "confinement_refused"
    reported: bool = False

    def report(self, code: _Order6StartupCode | None = None) -> None:
        if self.reported:
            return
        self.reported = True
        if self.observer is not None:
            try:
                self.observer(self.stage if code is None else code)
            except Exception:
                # Loss of private observation must not change ownership or cleanup.
                pass


@dataclass(frozen=True)
class Order6DiagnosticAdmission:
    """Private binding; it is not itself permission or a bearer token."""

    task_id: str
    identity: MediaIdentity
    root: Path
    deadline: float
    build_sha256: str
    lease_id: str


@dataclass(frozen=True)
class _Order6Bootstrap:
    common: dict[str, Any]
    root: Path
    root_identity: tuple[int, int]
    listener_identity: tuple[int, int]
    parent_pid: int
    parent_start: str
    extension_id: str
    deadline_epoch_ms: int
    deadline: float
    identity: MediaIdentity

    @property
    def task_id(self) -> str:
        return self.common["taskId"]


def _file_identity(value: Any) -> tuple[int, int]:
    if (type(value) is not dict or value.keys() != {"device", "inode"}
            or any(type(s) is not str or re.fullmatch(r"(0|[1-9][0-9]{0,19})", s) is None for s in value.values())):
        raise ValueError("invalid inherited file identity")
    return int(value["device"]), int(value["inode"])


def _parse_order6_bootstrap(doc: dict, parent_pid: int) -> _Order6Bootstrap:
    if (doc.keys() != _COMMON_FIELDS | _BOOT_FIELDS or doc["schemaVersion"] != _CONTROLLER_SCHEMA
            or doc["kind"] != "bootstrap"
            or any(type(doc[k]) is not str or re.fullmatch(p, doc[k]) is None for k, p in (
                ("nonce", r"[a-f0-9]{32}"), ("runId", r"[A-Za-z0-9_-]{1,96}"),
                ("buildSha256", r"[a-f0-9]{64}"), ("extensionId", r"[a-p]{32}"),
                ("taskId", TASK_ID_RE),
            )) or type(doc["root"]) is not str or type(doc["deadlineEpochMs"]) is not int):
        raise ValueError("invalid inherited bootstrap")
    remaining = doc["deadlineEpochMs"] / 1000 - time.time()
    parent, identity = doc["parent"], doc["identity"]
    if (not 0 < remaining <= 900 or type(parent) is not dict or parent.keys() != {"pid", "start"}
            or type(parent["pid"]) is not int or parent["pid"] != parent_pid
            or type(parent["start"]) is not str or re.fullmatch(r"[1-9][0-9]{0,24}", parent["start"]) is None
            or process_start_token(parent_pid) != parent["start"]
            or type(identity) is not dict
            or identity.keys() != {"bvid", "cid", "partIndex", "partCount", "durationSeconds"}
            or identity["bvid"] != _BVID or type(identity["cid"]) is not str
            or re.fullmatch(r"[1-9][0-9]{0,15}", identity["cid"]) is None
            or type(identity["partIndex"]) is not int or identity["partIndex"] != 1
            or type(identity["partCount"]) is not int or not 1 <= identity["partCount"] <= 65536
            or type(identity["durationSeconds"]) not in (int, float)
            or not 0 < identity["durationSeconds"] <= sys.float_info.max):
        raise ValueError("invalid inherited owner or source")
    return _Order6Bootstrap(
        {k: doc[k] for k in _COMMON_FIELDS}, Path(doc["root"]), _file_identity(doc["rootIdentity"]),
        _file_identity(doc["listenerIdentity"]), parent_pid, parent["start"], doc["extensionId"],
        doc["deadlineEpochMs"], time.monotonic() + remaining,
        MediaIdentity("bilibili", _BVID, identity["cid"], "p1", 1, identity["partCount"], identity["durationSeconds"]),
    )


def _check_runtime_root(boot: _Order6Bootstrap, *, fresh: bool) -> None:
    root = boot.root
    info = root.lstat()
    if (not root.is_absolute() or root.resolve(strict=True) != root or not stat.S_ISDIR(info.st_mode)
            or stat.S_IMODE(info.st_mode) != 0o700 or info.st_uid != os.getuid()
            or (info.st_dev, info.st_ino) != boot.root_identity or (fresh and any(root.iterdir()))):
        raise ValueError("order-6 Runtime root is not freshly owned")


def _load_order6_runtime(boot: _Order6Bootstrap, *, startup: _Order6Startup | None = None):
    """The sole App import, after validating the exact new process-owned roots."""
    if startup is not None:
        startup.stage = "app_import_refused"
    if "navia_runtime.app" in sys.modules or time.monotonic() >= boot.deadline:
        raise ValueError("order-6 Runtime import boundary is unavailable")
    if startup is not None:
        startup.stage = "vault_refused"
    if "keyring" in sys.modules:
        raise ValueError("order-6 Runtime vault was initialized before isolation")
    if startup is not None:
        startup.stage = "root_refused"
    _check_runtime_root(boot, fresh=True)
    root = boot.root
    os.umask(0o077)
    os.environ.clear()
    os.environ.update({
        "PATH": "/usr/bin:/bin",
        "PYTHON_KEYRING_BACKEND": "keyring.backends.null.Keyring",
        "NAVIA_KNOWLEDGE_ADAPTER": "mock",
        "NAVIA_LOCAL_FILES_EXTENSION_ID": boot.extension_id,
        "NAVIA_DB_PATH": str(root / "navia.sqlite3"),
        "NAVIA_VISION_PROVIDER_DB_PATH": str(root / "vision.sqlite3"),
        "NAVIA_MEDIA_TASK_ROOT": str(root / "media-tasks"),
        "NAVIA_MEDIA_ASR_TASK_ROOT": str(root / "asr-tasks"),
        "NAVIA_ASR_TASK_ROOT": str(root / "asr-tasks"),
        "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT": str(root / "media-cache"),
        "HOME": str(root / "home"),
        "XDG_CACHE_HOME": str(root / "cache"),
        "XDG_CONFIG_HOME": str(root / "config"),
        "XDG_DATA_HOME": str(root / "data"),
        "XDG_RUNTIME_DIR": str(root / "runtime"),
        "TMPDIR": str(root / "scratch"),
    })
    if startup is not None:
        startup.stage = "vault_refused"
    if shutil.which("powershell.exe") is not None:
        raise ValueError("Windows host credential path is not isolated")
    if startup is not None:
        startup.stage = "root_refused"
    (root / "scratch").mkdir(mode=0o700)
    tempfile.tempdir = str(root / "scratch")
    _check_runtime_root(boot, fresh=False)
    if startup is not None:
        startup.stage = "app_import_refused"
    from navia_runtime import app as runtime

    if startup is not None:
        startup.stage = "vault_refused"
    if runtime.vision_secret_store.storage_kind != "unavailable":
        raise ValueError("order-6 Runtime vault isolation was not proved")
    return runtime


async def _read_order6_frame(channel: socket.socket, deadline: float, *, eof: bool = False) -> dict:
    from ..display_representation.contracts import strict_json_loads

    loop = asyncio.get_running_loop()

    async def receive(n: int) -> bytes:
        data = bytearray()
        while len(data) < n:
            chunk = await asyncio.wait_for(loop.sock_recv(channel, n - len(data)), max(0, deadline - time.monotonic()))
            if not chunk:
                raise ValueError("missing inherited frame")
            data.extend(chunk)
        return bytes(data)

    size = int.from_bytes(await receive(4), "big")
    if not 0 < size <= _FRAME_MAX:
        raise ValueError("inherited frame size refused")
    body = await receive(size)
    if any(byte < 32 or byte > 126 for byte in body):
        raise ValueError("inherited frame must be printable ASCII")
    doc = strict_json_loads(body.decode("ascii"))
    if type(doc) is not dict:
        raise ValueError("invalid inherited frame")
    if eof and await asyncio.wait_for(loop.sock_recv(channel, 1), max(0, deadline - time.monotonic())):
        raise ValueError("repeated inherited frame")
    return doc


async def _write_order6_frame(channel: socket.socket, value: dict, deadline: float) -> None:
    body = json.dumps(value, ensure_ascii=True, separators=(",", ":"), allow_nan=False).encode("ascii")
    if not 0 < len(body) <= _FRAME_MAX:
        raise ValueError("invalid inherited receipt")
    await asyncio.wait_for(asyncio.get_running_loop().sock_sendall(channel, len(body).to_bytes(4, "big") + body),
                           max(0, deadline - time.monotonic()))


class _Order6CredentialApp:
    """Only the official credential endpoints, in the same App instance."""

    def __init__(self, app, boot: _Order6Bootstrap):
        self.app, self.task_id = app, boot.task_id
        self.origin = f"chrome-extension://{boot.extension_id}".encode("ascii")
        self.used_posts: set[str] = set()

    async def __call__(self, scope, receive, send):
        from starlette.responses import Response
        from ..display_representation.contracts import strict_json_loads

        if scope["type"] != "http":
            if scope["type"] == "websocket":
                await send({"type": "websocket.close", "code": 1008})
            return
        method, path = scope["method"], scope["path"]
        headers = scope["headers"]
        def values(name):
            return [value for key, value in headers if key == name]

        posts = {"/v1/companion/sessions", "/v1/media/credential-channels", "/v1/media/credential-leases"}
        deletes = path == "/v1/companion/sessions/current" or re.fullmatch(
            r"/v1/media/credential-leases/pcl_[a-f0-9]{32}", path,
        ) is not None
        target = "POST" if path in posts else "DELETE" if deletes else None
        expected_method = values(b"access-control-request-method")
        if (
            target is None or not (method == target or method == "OPTIONS" and expected_method == [target.encode("ascii")])
            or scope.get("query_string") or scope.get("raw_path") != path.encode("utf-8")
            or not scope.get("client") or scope["client"][0] != "127.0.0.1"
            or values(b"host") != [b"127.0.0.1:17861"] or values(b"origin") != [self.origin]
        ):
            await Response(status_code=404)(scope, receive, send)
            return
        if method == "POST":
            if path in self.used_posts:
                await Response(status_code=409)(scope, receive, send)
                return
            self.used_posts.add(path)
        if path == "/v1/media/credential-channels" and method == "POST":
            # Bind only the channel metadata, never intercept a credential envelope.
            body = bytearray()
            original_receive = receive
            try:
                while True:
                    message = await original_receive()
                    if message["type"] != "http.request" or len(body) + len(message.get("body", b"")) > 4096:
                        raise ValueError
                    body.extend(message.get("body", b""))
                    if not message.get("more_body"):
                        break
                doc = strict_json_loads(body.decode("utf-8"))
                if type(doc) is not dict or doc.get("taskId") != self.task_id:
                    raise ValueError
            except (ValueError, RecursionError):
                await Response(status_code=404)(scope, original_receive, send)
                return
            replayed = False

            async def receive():
                nonlocal replayed
                if replayed:
                    return await original_receive()
                replayed = True
                return {"type": "http.request", "body": bytes(body), "more_body": False}
        await self.app(scope, receive, send)


def _prepare_order6_task(
    boot: _Order6Bootstrap, runtime, downloader: YtDlpMediaDownloader, *, startup: _Order6Startup | None = None,
) -> None:
    if startup is not None:
        startup.stage = "build_refused"
    if not hmac.compare_digest(boot.common["buildSha256"], diagnostic_build_sha256(downloader)):
        raise ValueError("order-6 build refused")
    if startup is not None:
        startup.stage = "task_refused"
    identity = boot.identity
    source = f"portal:bilibili:{identity.media_id}:{identity.playback_unit_id}:p1"
    runtime.media_outline_task_store.create(boot.task_id, source)
    runtime.media_acquisition_coordinator.create(MediaAcquisitionRequest(
        boot.task_id, source, "bilibili", identity.media_id, identity.playback_unit_id, "p1",
        "bilibili-media-consent/v1", 2,
    ))


def _order6_background(action: Callable[[], Any]) -> asyncio.Future:
    # A timed-out thread is not stopped. Keep it out of asyncio.run()'s
    # default executor, so the outer owned-process custodian can regain control.
    loop = asyncio.get_running_loop()
    done = loop.create_future()

    def finish(outcome):
        if not done.done():
            done.set_result(outcome)

    def invoke():
        try:
            outcome = (action(), None)
        except BaseException as exc:
            outcome = (None, exc)
        try:
            loop.call_soon_threadsafe(finish, outcome)
        except RuntimeError:
            pass  # The private Runtime loop already closed, not proof of native exit.

    Thread(target=invoke, name="order6-private-owner", daemon=True).start()
    return done


async def _join_order6_worker(worker: asyncio.Future, alive: Callable[[], bool], cancel: Callable[[], Any]):
    cancelling = None
    teardown_deadline = None
    while True:
        if cancelling is None and not alive() and not worker.done():
            teardown_deadline = time.monotonic() + _ORDER6_CHILD_TEARDOWN_SECONDS
            cancelling = _order6_background(cancel)
        left = 0.05 if teardown_deadline is None else teardown_deadline - time.monotonic()
        if left <= 0:
            return None
        if worker.done() and (cancelling is None or cancelling.done()):
            receipt, worker_error = worker.result()
            _, cancel_error = cancelling.result() if cancelling is not None else (None, None)
            if worker_error is not None or (cancel_error is not None and not (
                isinstance(cancel_error, MediaAcquisitionError) and cancel_error.code == "V3_MEDIA_ACQUISITION_IN_PROGRESS"
            )):
                return None
            return receipt
        pending = {future for future in (worker, cancelling) if future is not None and not future.done()}
        if pending:
            await asyncio.wait(pending, timeout=min(0.05, left), return_when=asyncio.FIRST_COMPLETED)


async def _serve_order6_claim(
    channel, boot, runtime, downloader, claim_admission, *, qualification=False, startup: _Order6Startup | None = None,
) -> bool:
    """One claim, in the owning App, without blocking its credential routes."""
    runtime_id = runtime.companion_session_broker.runtime_instance_id
    if re.fullmatch(r"runtime_[a-f0-9]{32}", runtime_id) is None:
        return False
    common = {**boot.common, "runtimeInstanceId": runtime_id}
    coordinator = runtime.media_acquisition_coordinator

    def alive() -> bool:
        return _order6_parent_alive(channel, boot)

    if not alive():
        return False
    await _write_order6_frame(channel, {**common, "kind": "ready"}, boot.deadline)
    if startup is not None:
        startup.report("ready_sent")
    request = await _read_order6_frame(channel, boot.deadline, eof=True)
    echo = {**common, "kind": "claim"}
    if (
        request.keys() == echo.keys() | {"leaseId", "leaseExpiresAt"}
        and all(type(request[k]) is type(v) and request[k] == v for k, v in echo.items())
        and type(request["leaseId"]) is str and _LEASE_ID.fullmatch(request["leaseId"])
        and type(request["leaseExpiresAt"]) is str and alive()
    ):
        lease_id = request["leaseId"]
        try:
            lease = runtime.media_credential_lease_store.lease_authority(lease_id, boot.task_id)
        except MediaCredentialFailure:
            lease = {}
        if lease.get("adapterId") == "bilibili" and lease.get("expiresAt") == request["leaseExpiresAt"]:
            admission = Order6DiagnosticAdmission(
                boot.task_id, boot.identity, boot.root, boot.deadline, boot.common["buildSha256"], lease_id,
            )
            # Exact same-thread coordinator work runs on this one worker,
            # while the App loop remains free to handle official revocation.
            checked_claim = lambda value: alive() and claim_admission(value) is True
            consume = _consume_order6_local_fixture if qualification else run_order6_diagnostic
            worker = _order6_background(lambda: consume(
                admission=admission,
                claim_admission=checked_claim,
                coordinator=coordinator, downloader=downloader,
                **({"nonce": boot.common["nonce"]} if qualification else {}),
            ))
            receipt = await _join_order6_worker(worker, alive, lambda: coordinator.cancel(boot.task_id))
            if receipt is None:
                return False
        else:
            receipt = (_local_qualification_receipt("lease_refused", lease_matched=False)
                       if qualification else _refusal("lease_refused"))
    else:
        return False
    if not alive():
        return False
    await _write_order6_frame(channel, {**common, "kind": "result", "receipt": receipt}, boot.deadline)
    channel.shutdown(socket.SHUT_WR)
    return True


def _order6_parent_alive(channel: socket.socket, boot: _Order6Bootstrap) -> bool:
    peer = select.poll()
    peer.register(channel, select.POLLHUP | select.POLLERR)
    return (not peer.poll(0) and process_start_token(boot.parent_pid) == boot.parent_start
            and time.monotonic() < boot.deadline)


def _adopt_order6_listener(listener: socket.socket, boot: _Order6Bootstrap) -> None:
    descriptor = os.fstat(listener.fileno())
    if (listener.family != socket.AF_INET or listener.type != socket.SOCK_STREAM
            or listener.getsockname() != ("127.0.0.1", _PORT)
            or listener.getsockopt(socket.SOL_SOCKET, socket.SO_ACCEPTCONN) != 1
            or (descriptor.st_dev, descriptor.st_ino) != boot.listener_identity):
        raise ValueError("inherited credential listener refused")
    # The socket's kernel namespace must differ from this Runtime's. This
    # is not proof of Chrome, CDP, capability drops or worker containment.
    sockopt = getattr(socket, "SO_NETNS_COOKIE", 71)
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as local:
        actual = listener.getsockopt(socket.SOL_SOCKET, sockopt, 8)
        if actual == b"\0" * 8 or actual == local.getsockopt(socket.SOL_SOCKET, sockopt, 8):
            raise ValueError("credential listener namespace refused")
    listener.set_inheritable(False)


async def _run_inherited_order6(
    control_fd: int, listener_fd: int, *, yt_dlp_path: Path,
    verify_browser_isolation: Callable[[_Order6Bootstrap, socket.socket], bool],
    claim_admission: Callable[[Order6DiagnosticAdmission], bool],
) -> bool:
    """Private only: there is no CLI, default listener or live proof supplier.

    A false result proves no exit. The caller must stop/reap its exact process
    tree and retain the owned root unless that tree's finality is proved.
    """
    return await _serve_inherited_order6(
        control_fd, listener_fd, yt_dlp_path=yt_dlp_path,
        verify_bootstrap_listener=verify_browser_isolation, claim_admission=claim_admission,
    )


async def _serve_inherited_order6(
    control_fd: int, listener_fd: int, *, yt_dlp_path: Path,
    verify_bootstrap_listener: Callable[[_Order6Bootstrap, socket.socket], bool],
    claim_admission: Callable[[Order6DiagnosticAdmission], bool],
    qualification: bool = False,
    expected_listener_cookie: bytes | None = None,
    startup_observer: Callable[[_Order6StartupCode], None] | None = None,
) -> bool:
    startup = _Order6Startup(startup_observer)
    try:
        if not sys.platform.startswith("linux"):
            return False
        startup.stage = "binding_refused"
        if not callable(verify_bootstrap_listener) or not callable(claim_admission):
            return False
        with ExitStack() as sockets:
            startup.stage = "peer_refused"
            if type(control_fd) is not int or control_fd < 3 or control_fd == listener_fd:
                return False
            channel = sockets.enter_context(socket.socket(fileno=control_fd))
            startup.stage = "listener_refused"
            if type(listener_fd) is not int or listener_fd < 3:
                return False
            listener = sockets.enter_context(socket.socket(fileno=listener_fd))
            startup.stage = "peer_refused"
            if channel.family != socket.AF_UNIX or channel.type != socket.SOCK_STREAM or channel.getpeername():
                return False
            parent_pid, uid, _ = struct.unpack("3i", channel.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
            if parent_pid != os.getppid() or uid != os.getuid():
                return False
            channel.set_inheritable(False)
            channel.setblocking(False)
            startup.stage = "frame_refused"
            boot = _parse_order6_bootstrap(await _read_order6_frame(channel, time.monotonic() + 5), parent_pid)
            startup.stage = "listener_refused"
            _adopt_order6_listener(listener, boot)
            if expected_listener_cookie is not None:
                sockopt = getattr(socket, "SO_NETNS_COOKIE", 71)
                if listener.getsockopt(socket.SOL_SOCKET, sockopt, 8) != expected_listener_cookie:
                    return False
            startup.stage = "confinement_refused"
            if qualification and not _local_order6_has_no_egress():
                return False
            startup.stage = "binding_refused"
            if (verify_bootstrap_listener(boot, listener) is not True or os.getppid() != parent_pid
                    or not _order6_parent_alive(channel, boot)):
                return False
            runtime = _load_order6_runtime(boot, startup=startup)
            startup.stage = "downloader_refused"
            coordinator = runtime.media_acquisition_coordinator
            downloader = runtime.build_media_downloader(coordinator.sandbox, yt_dlp_path=yt_dlp_path, strict=True)
            _prepare_order6_task(boot, runtime, downloader, startup=startup)
            startup.stage = "server_refused"
            import uvicorn

            server = uvicorn.Server(uvicorn.Config(
                _Order6CredentialApp(runtime.app, boot), proxy_headers=False, access_log=False,
                lifespan="off", log_level="critical", timeout_graceful_shutdown=1,
            ))
            serving = asyncio.create_task(server.serve(sockets=[listener]))
            try:
                while not server.started:
                    if serving.done() or time.monotonic() >= boot.deadline:
                        return False
                    await asyncio.sleep(0.01)
                startup.stage = "ready_refused"
                return await _serve_order6_claim(channel, boot, runtime, downloader, claim_admission,
                                                 qualification=qualification, startup=startup)
            finally:
                startup.report()
                server.should_exit = True
                await serving
    except Exception:
        # Neither unexpected input nor production exceptions expose raw wire data.
        return False
    finally:
        startup.report()


def _local_order6_has_no_egress() -> bool:
    """This Runtime must itself be non-root and in a loopback-only namespace."""
    try:
        status = dict(line.split(":", 1) for line in Path("/proc/self/status").read_text().splitlines() if ":" in line)
        if (os.geteuid() == 0 or status.get("NoNewPrivs", "").strip() != "1"
                or any(int(status[key], 16) for key in ("CapEff", "CapPrm", "CapAmb"))
                or {name for _, name in socket.if_nameindex()} != {"lo"}):
            return False
        # The procfs view can be headerless at this rootless boundary.
        # Verify an empty all-table IPv4 result through rtnetlink instead.
        routes = subprocess.run(
            ["/usr/sbin/ip", "-4", "-j", "route", "show", "table", "all"],
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            env={"PATH": "/usr/bin:/bin", "LC_ALL": "C"}, timeout=1.0, check=True,
        )
        if routes.returncode != 0 or type(routes.stdout) is not bytes or len(routes.stdout) > 256:
            return False
        if json.loads(routes.stdout) != []:
            return False
        ipv6 = Path("/proc/net/ipv6_route")
        for route in ipv6.read_text().splitlines() if ipv6.exists() else ():
            fields = route.split()
            if len(fields) != 10 or fields[-1] != "lo":
                return False
            if fields[0] != "0" * 31 + "1" and not int(fields[-2], 16) & 0x0200:
                return False
        return True
    except (OSError, ValueError, KeyError, RecursionError, subprocess.SubprocessError):
        return False


async def _run_inherited_order6_local_qualification(
    control_fd: int, listener_fd: int, *, yt_dlp_path: Path, expected_listener_cookie: bytes,
    verify_bootstrap: Callable[[_Order6Bootstrap], bool],
    claim_qualification: Callable[[Order6DiagnosticAdmission], bool],
    startup_observer: Callable[[_Order6StartupCode], None] | None = None,
) -> bool:
    """Qualification only. False is not process or root cleanup proof."""
    startup = _Order6Startup(startup_observer)
    if (type(expected_listener_cookie) is not bytes or len(expected_listener_cookie) != 8
            or expected_listener_cookie == b"\0" * 8):
        startup.report("listener_refused")
        return False
    if not callable(verify_bootstrap) or not callable(claim_qualification):
        startup.report("binding_refused")
        return False
    if not sys.platform.startswith("linux") or not _local_order6_has_no_egress():
        startup.report()
        return False

    def verified(boot: _Order6Bootstrap, listener: socket.socket) -> bool:
        return verify_bootstrap(boot) is True

    return await _serve_inherited_order6(
        control_fd, listener_fd, yt_dlp_path=yt_dlp_path, verify_bootstrap_listener=verified,
        claim_admission=claim_qualification, qualification=True, expected_listener_cookie=expected_listener_cookie,
        startup_observer=startup_observer,
    )


def _local_qualification_receipt(phase, *, lease_matched=None, fixture_matched=None, diagnostic_reached=None,
                                 lease_credentials_released=None, task_cleanup_proved=None) -> dict:
    return {
        "schemaVersion": _LOCAL_QUALIFICATION_SCHEMA, "phase": phase, "leaseMatched": lease_matched,
        "fixtureMatched": fixture_matched, "diagnosticReached": diagnostic_reached,
        "leaseCredentialsReleased": lease_credentials_released, "taskCleanupProved": task_cleanup_proved,
    }


def _consume_order6_local_fixture(
    *, admission: Order6DiagnosticAdmission, claim_admission: Callable, coordinator: MediaAcquisitionCoordinator,
    downloader: YtDlpMediaDownloader, nonce: str,
) -> dict:
    """Exercise the actual diagnostic owners up to an explicit no-spawn boundary."""
    if type(downloader) is not YtDlpMediaDownloader or re.fullmatch(r"[a-f0-9]{32}", nonce) is None:
        return _local_qualification_receipt("binding_refused")
    names = ("_netscape_cookiefile", "_run", "_spawn_process")
    if any(name in vars(downloader) for name in names):
        return _local_qualification_receipt("binding_refused")
    fixture_matched = None
    run_calls = boundary_calls = spawn_calls = 0
    marker = "navia-order6-local-fixture-" + nonce

    def fixture_header(credentials):
        nonlocal fixture_matched
        fixture_matched = (
            type(credentials) is list and len(credentials) == 1 and type(credentials[0]) is dict
            and credentials[0].get("name") == "SESSDATA"
            and type(credentials[0].get("value")) is str and credentials[0]["value"].isascii()
            and hmac.compare_digest(credentials[0]["value"], marker)
        )
        if not fixture_matched:
            raise ValueError("qualification fixture refused")
        # The normal diagnostic still owns and closes the file, but no
        # credential value is ever written to it in this qualification.
        return "# Netscape HTTP Cookie File\n"

    def never_spawn(*args, **kwargs):
        nonlocal spawn_calls
        spawn_calls += 1
        raise ValueError("qualification has no media subprocess")

    def block_media(command, *, capture_text=False, timeout=None, stop_event=None, order6_process=None):
        nonlocal run_calls, boundary_calls
        run_calls += 1
        if (fixture_matched is True and type(order6_process) is _Order6Process
                and order6_process.finality == "not_started" and order6_process.selection is not None
                and capture_text is True and "transport_main" in command[2] and "--selection-fd" in command
                and stop_event is not None and not stop_event.is_set()
                and time.monotonic() < order6_process.work_deadline):
            boundary_calls += 1
        raise ValueError("qualification media boundary blocked")

    downloader._netscape_cookiefile = fixture_header
    downloader._run = block_media
    downloader._spawn_process = never_spawn
    try:
        receipt = run_order6_diagnostic(admission=admission, claim_admission=claim_admission,
                                        coordinator=coordinator, downloader=downloader)
    finally:
        for name in names:
            delattr(downloader, name)
    facts = receipt.get("diagnostic") or {}
    released, cleaned = facts.get("leaseCredentialsReleased"), receipt.get("taskCleanupProved")
    reached = run_calls == boundary_calls == 1 and spawn_calls == 0
    if cleaned is False:
        phase = "cleanup_incomplete"
    elif fixture_matched is False:
        phase = "fixture_refused"
    elif (receipt.get("phase") == "unknown" and reached and released is True and cleaned is True
          and facts.get("childExitObserved") is False
          and facts.get("requestFacts") is None and facts.get("parentSelection") == "no_candidate"):
        phase = "fixture_consumed"
    elif receipt.get("phase") in {"binding_refused", "admission_refused", "lease_refused", "deadline", "cancelled"}:
        phase = receipt["phase"]
    else:
        phase = "unknown"
    return _local_qualification_receipt(
        phase, lease_matched=receipt.get("phase") != "lease_refused",
        fixture_matched=fixture_matched, diagnostic_reached=reached,
        lease_credentials_released=released, task_cleanup_proved=cleaned,
    )


def diagnostic_build_sha256(downloader: YtDlpMediaDownloader) -> str:
    """Bind the transport implementation and actual pinned tool contents."""
    here = Path(__file__).resolve().parent
    sources = (here / "order6_diagnostic.py", here / "coordinator.py",
               here / "selected_download.py", here.parent / "processing_handoff.py",
               here / "downloaders/yt_dlp.py")
    tools = (downloader._yt_dlp, downloader._ffmpeg)
    tool_hashes = tuple(_sha256_file(path) for path in tools)
    if tool_hashes != (downloader._yt_dlp_sha256, downloader._ffmpeg_sha256):
        raise ValueError("order6 diagnostic tool identity mismatch")
    material = "\n".join([_SCHEMA, *(_sha256_file(path) for path in sources), *tool_hashes])
    return hashlib.sha256(material.encode("ascii")).hexdigest()


def _is_owned_member(path: Path, root: Path, *, directory: bool) -> bool:
    path_stat = path.lstat()
    return (path != root and path.is_relative_to(root) and path.resolve(strict=True) == path
            and path_stat.st_uid == os.getuid()
            and (stat.S_ISDIR(path_stat.st_mode) if directory else
                 stat.S_ISREG(path_stat.st_mode) and path_stat.st_nlink == 1))


def _validate_binding(admission, coordinator, downloader):
    if (
        type(admission) is not Order6DiagnosticAdmission
        or type(coordinator) is not MediaAcquisitionCoordinator
        or type(downloader) is not YtDlpMediaDownloader
        or type(admission.lease_id) is not str or re.fullmatch(r"pcl_[a-f0-9]{32}", admission.lease_id) is None
        or type(admission.task_id) is not str or TASK_ID_RE.fullmatch(admission.task_id) is None
        or type(admission.deadline) not in (int, float) or not math.isfinite(admission.deadline)
        or time.monotonic() >= admission.deadline
        or type(admission.build_sha256) is not str or _SHA256.fullmatch(admission.build_sha256) is None
    ):
        return False
    identity = admission.identity
    if (
        type(identity) is not MediaIdentity or identity.adapter_id != "bilibili" or identity.media_id != _BVID
        or type(identity.playback_unit_id) is not str
        or re.fullmatch(r"[1-9][0-9]{0,15}", identity.playback_unit_id) is None
        or type(identity.part_index) is not int or identity.part_index != 1 or identity.part_id != "p1"
        or type(identity.part_count) is not int or not 1 <= identity.part_count <= 65536
        or type(identity.duration_seconds) not in (int, float) or not math.isfinite(identity.duration_seconds)
        or identity.duration_seconds <= 0
    ):
        return False
    root, sandbox = admission.root, coordinator.sandbox
    owner, handoff, store = coordinator._access_owner, downloader._handoff_owner, coordinator._authority_store
    if (
        not isinstance(root, Path) or not root.is_absolute() or root.resolve(strict=True) != root
        or type(sandbox) is not TaskArtifactSandbox or downloader._sandbox is not sandbox
        or type(owner) is not CredentialAccessOwner or downloader._access_owner is not owner
        or type(store) is not MediaTaskStore or type(handoff) is not ProcessingHandoffOwner
        or handoff._store is not store or handoff._access is not owner or handoff._leases is not owner._leases
    ):
        return False
    info = root.lstat()
    if (not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or stat.S_IMODE(info.st_mode) != 0o700
            or not _is_owned_member(sandbox.root, root, directory=True)
            or not _is_owned_member(store.db_path.absolute(), root, directory=False)):
        return False
    task = coordinator.get(admission.task_id)
    source = f"portal:bilibili:{_BVID}:{identity.playback_unit_id}:p1"
    return (
        task.get("state") == "created" and task.get("sourceIdentity") == source
        and task.get("credentialLeaseId") is None and task.get("captureGrantId") is None
        and hmac.compare_digest(diagnostic_build_sha256(downloader), admission.build_sha256)
    )


def run_order6_diagnostic(
    *,
    admission: Order6DiagnosticAdmission,
    claim_admission: Callable[[Order6DiagnosticAdmission], bool],
    coordinator: MediaAcquisitionCoordinator,
    downloader: YtDlpMediaDownloader,
) -> dict[str, Any]:
    """Use the operation controller's verified, one-use authority.

    The controller owns identity collection, lease issuance and operation-root
    teardown. This entry neither bootstraps the app nor supplies credentials.
    """
    try:
        if not _validate_binding(admission, coordinator, downloader):
            return _refusal("binding_refused")
    except (OSError, ValueError, OverflowError, MediaAcquisitionError):
        return _refusal("binding_refused")
    if time.monotonic() >= admission.deadline:
        return _refusal("deadline")
    try:
        if claim_admission(admission) is not True:
            return _refusal("admission_refused")
    except Exception:
        return _refusal("admission_refused")
    if time.monotonic() >= admission.deadline:
        return _refusal("deadline")
    try:
        access = coordinator._access_owner.select(
            task_id=admission.task_id, adapter_id="bilibili", lease_id=admission.lease_id,
        )
    except MediaCredentialFailure:
        return _refusal("lease_refused")
    try:
        result = coordinator._diagnose_order6_transport(
            task_id=admission.task_id, identity=admission.identity,
            expected_format_ids=None, selection_policy="frozen-ingress/v1",
            access=access, downloader=downloader, handoff_owner=downloader._handoff_owner,
            work_deadline=admission.deadline,
        )
    except MediaAcquisitionError:
        return _refusal("coordinator_refused")
    return _receipt(result)


def _refusal(reason: str) -> dict[str, Any]:
    return {"schemaVersion": _SCHEMA, "phase": reason, "diagnostic": None, "taskCleanupProved": None}


def _receipt(result: _Order6AcquisitionResult) -> dict[str, Any]:
    transport = result.transport
    if type(transport) is not _Order6TransportResult:
        phase = result.outcome if result.outcome in {"binding_refused", "cleanup_incomplete", "cancelled"} else "unknown"
        receipt = _refusal(phase)
        if result.outcome == "cleanup_incomplete":
            receipt["taskCleanupProved"] = False
        return receipt
    stage, facts = transport.selection_stage, transport.phase_facts
    cleaned = (
        result.outcome in {"closed", "cancelled"}
        and result.sandbox_removed is True and result.callback_closed is True
        and result.binding_closed is True and transport.local_cleanup_proved
    )
    phase = _classify(transport)
    if not cleaned:
        phase = "cleanup_incomplete"
    elif result.outcome == "cancelled":
        phase = "cancelled"
    return {
        "schemaVersion": _SCHEMA,
        "phase": phase,
        "diagnostic": {
            "parentSelection": stage.value if type(stage) is _Order6SelectionStage else None,
            "requestFacts": {
                "candidateSubmitted": facts.candidate_submitted,
                "permitAccepted": facts.permit_accepted,
                "metadataSends": facts.metadata_sends,
                "mediaSends": facts.media_sends,
                "railsCompleted": facts.rails_completed,
            } if transport.process == "exit_observed" and type(facts) is _Order6PhaseFacts else None,
            "transport": transport.outcome if transport.outcome in _ORDER6_CHILD_OUTCOMES else None,
            "observation": transport.observation if transport.observation in _OBSERVATIONS else None,
            "childExitObserved": transport.process == "exit_observed",
            "leaseCredentialsReleased": transport.lease_credentials_released,
        },
        "taskCleanupProved": cleaned,
    }


def _classify(transport: _Order6TransportResult) -> str:
    outcome, stage, facts = transport.outcome, transport.selection_stage, transport.phase_facts
    if outcome in {"cancelled", "deadline"}:
        return outcome
    if transport.process != "exit_observed":
        return "unknown"
    if outcome == "selection_exchange_refused":
        if stage is _Order6SelectionStage.RANKING_REFUSED:
            return "candidate_ranking_refused"
        if stage is _Order6SelectionStage.CANDIDATE_VALIDATED:
            return "candidate_validated_without_permit"
        if stage is _Order6SelectionStage.VERIFIED_PERMIT_NOT_SENT:
            return "permit_not_sent"
        if stage is _Order6SelectionStage.FRAME_REJECTED:
            return "ipc_frame_refused"
        return "unknown"
    if type(facts) is not _Order6PhaseFacts:
        return "unknown"
    if not facts.candidate_submitted and outcome == "selection_refused":
        return "source_or_projection_refused"
    if not facts.permit_accepted and outcome in _TRANSPORT_FAILURES:
        return "pre_permit_transport_refused"
    if facts.permit_accepted and outcome in _TRANSPORT_FAILURES:
        return "transport_failed_after_permit"
    if facts.permit_accepted and outcome == "remux_failed":
        return "remux_failed"
    if facts.permit_accepted and outcome == "complete":
        if transport.observation == "complete":
            return "observation_complete"
        return "direct_observation_unproved" if facts.rails_completed == 1 else "remux_observation_unproved"
    return "unknown"
