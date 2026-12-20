"""托盘托管（managed）模式的 Navia Companion Runtime 入口。

托管模式与手动模式共用同一套授权、配置格式与单实例锁语义，但由托盘进程
监督，因此额外保证：

* 只使用独立托管配置 `~/.navia/navia-managed.json`（由安装程序用现有
  `--config ... --install-extension-id ...` 写好），绝不读写真实的旧配置；
* 沿用原锁 `~/.navia/navia-human-preview.lock` 与原端口 17861；
* 先校验配置身份，再预绑定 loopback socket：端口被占用时报告
  `port_conflict`，绝不连接或探测别人的服务；
* uvicorn.Server 与状态机同进程运行，`ready` 只在真实
  `server.started` 之后推送；
* stdout 只出现受信任状态行，其余输出全部改道 stderr；
* 退出只走 ASGI 门：停机期间拒绝新请求，在途业务请求或后台工作未清空
  （或状态未知）时绝不退出。

手动模式（`navia_runtime.companion`）的既有 API 与行为保持不变。
"""

from __future__ import annotations

import argparse
import asyncio
import contextlib
import json
import linecache
import logging
import os
import re
import secrets
import signal
import socket
import sys
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Callable, Iterable, Iterator

from navia_runtime.companion import read_config, single_instance_lock


MANAGED_FLAG = "--managed"
EXPECTED_EXTENSION_ID_FLAG = "--expected-extension-id"

MANAGED_CONFIG_NAME = "navia-managed.json"
MANAGED_LOCK_NAME = "navia-human-preview.lock"
MANAGED_HOST = "127.0.0.1"
MANAGED_PORT = 17861

STATE_PREFIX = "NAVIA_STATE"
STATE_READY = "ready"
STATE_BUSY = "busy"
STATE_PAIRING_REQUIRED = "pairing_required"
STATE_PORT_CONFLICT = "port_conflict"
STATE_FAILED = "failed"
STATE_STARTING = "starting"
STATE_STOPPING = "stopping"

#: 只有 ready/busy 允许（且必须）携带 runtime_<32hex> 实例 ID。
STATES_WITH_INSTANCE = frozenset({STATE_READY, STATE_BUSY})
#: 其余状态一律不带实例 ID。
STATES_WITHOUT_INSTANCE = frozenset({
    STATE_PAIRING_REQUIRED,
    STATE_PORT_CONFLICT,
    STATE_FAILED,
    STATE_STARTING,
    STATE_STOPPING,
})

EXIT_OK = 0
EXIT_FAILED = 1
EXIT_USAGE = 2
EXIT_LOCKED = 3
EXIT_PORT_CONFLICT = 4

WORK_IDLE = "idle"
WORK_BUSY = "busy"
WORK_UNKNOWN = "unknown"

#: 这些路径只是探活/状态查询，不算在途业务请求。
CONTROL_PATHS = frozenset({"/v1/health", "/v1/companion/status"})

STOP_REJECTION_BODY = {
    "ok": False,
    "data": None,
    "error": {
        "code": "V3_MANAGED_STOPPING",
        "message": "The managed Runtime is stopping and accepts no new requests.",
    },
}

_RUNTIME_INSTANCE_ID = re.compile(r"^runtime_[0-9a-f]{32}$")
_EXTENSION_ID = re.compile(r"^[a-p]{32}$")

#: 这些模块的 asyncio 任务属于服务基础设施（连接、协议、事件循环），不算后台工作。
_INFRASTRUCTURE_MODULES = frozenset({
    "asyncio",
    "anyio",
    "concurrent",
    "h11",
    "httptools",
    "starlette",
    "uvicorn",
    "websockets",
})

MANAGED_LOG_CONFIG = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {"default": {"format": "%(levelname)s %(name)s %(message)s"}},
    "handlers": {
        "stderr": {
            "class": "logging.StreamHandler",
            "formatter": "default",
            "stream": "ext://sys.stderr",
        },
    },
    "loggers": {
        "uvicorn": {"handlers": ["stderr"], "level": "INFO", "propagate": False},
        "uvicorn.error": {"handlers": ["stderr"], "level": "INFO", "propagate": False},
        "uvicorn.access": {"handlers": ["stderr"], "level": "INFO", "propagate": False},
    },
}


class ManagedRefusal(RuntimeError):
    """一次拒绝启动的托管判定，携带必须推送的受信任状态。"""

    def __init__(self, state: str, message: str, exit_code: int = EXIT_FAILED) -> None:
        super().__init__(message)
        self.state = state
        self.exit_code = exit_code


def managed_config_path() -> Path:
    """独立托管配置路径；绝不读取 `NAVIA_COMPANION_CONFIG` 或旧配置。"""
    return Path.home() / ".navia" / MANAGED_CONFIG_NAME


def managed_lock_path() -> Path:
    """沿用原人工预览锁，保证托管与手动不会同时占用同一端口。"""
    return Path.home() / ".navia" / MANAGED_LOCK_NAME


def verify_managed_config(path: Path, expected_extension_id: str) -> dict[str, object]:
    """校验托管配置身份；缺失即需要配对，存在但不匹配即拒绝。"""
    if not isinstance(expected_extension_id, str) or not _EXTENSION_ID.fullmatch(expected_extension_id):
        raise ManagedRefusal(STATE_FAILED, "expected extension id must contain exactly 32 characters from a-p")
    if not path.exists():
        raise ManagedRefusal(
            STATE_PAIRING_REQUIRED,
            f"managed config {path} is absent; pairing must write it first",
            EXIT_OK,
        )
    try:
        config = read_config(path)
    except (OSError, ValueError, json.JSONDecodeError) as error:
        raise ManagedRefusal(STATE_FAILED, f"managed config is unusable: {error}") from error
    if config["extensionId"] != expected_extension_id:
        raise ManagedRefusal(STATE_FAILED, "managed config identity does not match the expected extension id")
    if config["host"] != MANAGED_HOST or config["port"] != MANAGED_PORT:
        raise ManagedRefusal(
            STATE_FAILED,
            f"managed config must keep {MANAGED_HOST}:{MANAGED_PORT}",
        )
    return config


def format_state_line(state: str, runtime_instance_id: str | None = None) -> str:
    """构造唯一允许的 stdout 状态行；任何越界组合都直接报错而不是输出。"""
    if state in STATES_WITH_INSTANCE:
        if runtime_instance_id is None or not _RUNTIME_INSTANCE_ID.fullmatch(runtime_instance_id):
            raise ValueError(f"{state} requires a runtime_<32hex> instance id")
        return f"{STATE_PREFIX} {state} {runtime_instance_id}"
    if state in STATES_WITHOUT_INSTANCE:
        if runtime_instance_id is not None:
            raise ValueError(f"{state} must not carry a runtime instance id")
        return f"{STATE_PREFIX} {state}"
    raise ValueError(f"unsupported managed state: {state!r}")


class StateChannel:
    """受信任状态行的唯一出口：一次一行、立即 flush、语法封闭。"""

    def __init__(self, stream: Any) -> None:
        self._stream = stream
        self._lock = threading.Lock()
        self._last: str | None = None

    @property
    def last(self) -> str | None:
        return self._last

    def publish(self, state: str, runtime_instance_id: str | None = None) -> str:
        line = format_state_line(state, runtime_instance_id)
        with self._lock:
            self._stream.write(line + "\n")
            self._stream.flush()
            self._last = line
        return line


def bind_managed_socket(port: int = MANAGED_PORT, *, socket_factory: Callable[..., Any] | None = None) -> Any:
    """预绑定 loopback socket：先占有端口，再启动服务，绝不误连别人的实例。"""
    factory = socket_factory or socket.socket
    candidate = factory(socket.AF_INET, socket.SOCK_STREAM)
    try:
        if os.name == "nt":
            exclusive = getattr(socket, "SO_EXCLUSIVEADDRUSE", None)
            if exclusive is not None:
                candidate.setsockopt(socket.SOL_SOCKET, exclusive, 1)
        else:
            candidate.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        candidate.bind((MANAGED_HOST, port))
    except OSError as error:
        _close_quietly(candidate)
        raise ManagedRefusal(
            STATE_PORT_CONFLICT,
            f"loopback port {port} is already in use: {error}",
            EXIT_PORT_CONFLICT,
        ) from error
    except BaseException:
        _close_quietly(candidate)
        raise
    return candidate


class ManagedRequestGate:
    """ASGI 门：统计在途业务请求，停机期间拒绝任何新请求。

    * lifespan 等非 http/websocket 作用域永远直通，门不能拦启动与关闭；
    * 业务请求在整段响应（含流式响应）期间计数；
    * `begin_stop()` 之后到达的新请求一律 503 / websocket close，
      已经在途的请求继续跑完。
    """

    def __init__(self, app: Any, *, control_paths: Iterable[str] = CONTROL_PATHS) -> None:
        self._app = app
        self._control_paths = frozenset(control_paths)
        self._lock = threading.Lock()
        self._stopping = False
        self._inflight_total = 0
        self._inflight_business = 0
        self._loop: Any | None = None

    @property
    def stopping(self) -> bool:
        with self._lock:
            return self._stopping

    @property
    def inflight_total(self) -> int:
        with self._lock:
            return self._inflight_total

    @property
    def inflight_business(self) -> int:
        with self._lock:
            return self._inflight_business

    @property
    def loop(self) -> Any | None:
        return self._loop

    def begin_stop(self) -> None:
        with self._lock:
            self._stopping = True

    def _is_business(self, scope: dict[str, Any]) -> bool:
        return str(scope.get("path") or "") not in self._control_paths

    def _enter(self, business: bool) -> bool:
        with self._lock:
            if self._stopping:
                return False
            self._inflight_total += 1
            if business:
                self._inflight_business += 1
            return True

    def _leave(self, business: bool) -> None:
        with self._lock:
            self._inflight_total -= 1
            if business:
                self._inflight_business -= 1

    def _remember_loop(self) -> None:
        if self._loop is not None:
            return
        try:
            self._loop = asyncio.get_running_loop()
        except RuntimeError:
            return

    async def __call__(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        self._remember_loop()
        if scope.get("type") not in ("http", "websocket"):
            await self._app(scope, receive, send)
            return
        business = self._is_business(scope)
        if not self._enter(business):
            await self._reject(scope, receive, send)
            return
        try:
            await self._app(scope, receive, send)
        finally:
            self._leave(business)

    async def _reject(self, scope: dict[str, Any], receive: Any, send: Any) -> None:
        if scope.get("type") == "websocket":
            try:
                message = await receive()
            except Exception:  # noqa: BLE001 - 拒绝路径不得因客户端行为而崩
                message = {"type": "websocket.connect"}
            if isinstance(message, dict) and message.get("type") == "websocket.connect":
                await send({"type": "websocket.close", "code": 1013})
            return
        body = json.dumps(STOP_REJECTION_BODY, separators=(",", ":")).encode("utf-8")
        await send({
            "type": "http.response.start",
            "status": 503,
            "headers": [
                (b"content-type", b"application/json"),
                (b"cache-control", b"no-store"),
                (b"content-length", str(len(body)).encode("ascii")),
            ],
        })
        await send({"type": "http.response.body", "body": body})


def _task_module(task: Any) -> str | None:
    """任务所属模块；无法判定时返回 None（按未知处理）。"""
    try:
        coro = task.get_coro()
    except Exception:  # noqa: BLE001
        return None
    frame = getattr(coro, "cr_frame", None) or getattr(coro, "gi_frame", None)
    if frame is None:
        try:
            frames = task.get_stack(limit=1)
        except Exception:  # noqa: BLE001
            return None
        if not frames:
            return None
        frame = frames[0]
    module = frame.f_globals.get("__name__")
    return module if isinstance(module, str) else None


async def _collect_task_modules() -> list[str | None]:
    modules: list[str | None] = []
    for task in asyncio.all_tasks():
        if task.done():
            continue
        modules.append(_task_module(task))
    return modules


def _is_idle_pool_worker(frame: Any) -> bool:
    """只认线程池本身在取下一个任务，不能把业务代码中的队列等待当作空闲。"""
    try:
        innermost_file = ""
        current = frame
        first = True
        while current is not None:
            code = current.f_code
            filename = code.co_filename.replace("\\", "/")
            if first:
                innermost_file = filename
                first = False
                # CPython SimpleQueue.get blocks in C, leaving _worker as
                # the top frame. Never exempt a running job or queued work.
                if filename.endswith("/concurrent/futures/thread.py") and code.co_name == "_worker":
                    line = linecache.getline(code.co_filename, current.f_lineno).strip()
                    return (
                        line == "work_item = work_queue.get(block=True)"
                        and current.f_locals["work_queue"].empty()
                    )
            if filename.endswith("/queue.py") and code.co_name == "get":
                caller = current.f_back.f_code
                path = caller.co_filename.replace("\\", "/")
                return innermost_file.endswith(("/queue.py", "/threading.py")) and (
                    (path.endswith("/concurrent/futures/thread.py") and caller.co_name == "_worker")
                    or (path.endswith("/anyio/_backends/_asyncio.py") and caller.co_name == "run")
                )
            current = current.f_back
        return False
    except Exception:  # noqa: BLE001 - 看不清就当作在干活
        return False


class ManagedWorkProbe:
    """在途业务请求 + 后台工作检测，返回 idle / busy / unknown。

    判定保守：任何看不清的情况都返回 unknown，调用方不得据此退出。
    """

    def __init__(
        self,
        gate: ManagedRequestGate,
        *,
        baseline_threads: Iterable[int] = (),
        thread_enumerator: Callable[[], Iterable[Any]] | None = None,
        frame_provider: Callable[[], dict[int, Any]] | None = None,
        task_modules: Callable[[], Iterable[str | None]] | None = None,
        loop_timeout: float = 1.0,
    ) -> None:
        self._gate = gate
        self._baseline = frozenset(baseline_threads)
        self._owned: list[Any] = []
        self._thread_enumerator = thread_enumerator or threading.enumerate
        self._frame_provider = frame_provider or sys._current_frames
        self._task_modules = task_modules
        self._loop_timeout = loop_timeout

    def register_owned_thread(self, thread: Any) -> None:
        # The supervisor registers before start(); identifiers are absent then
        # and can be reused by unrelated workers after the reader exits.
        self._owned.append(thread)

    def state(self) -> str:
        try:
            if self._gate.inflight_business > 0:
                return WORK_BUSY
            thread_state = self._thread_state()
            if thread_state != WORK_IDLE:
                return thread_state
            return self._task_state()
        except Exception:  # noqa: BLE001 - 检测失败必须表现为未知，而不是空闲
            return WORK_UNKNOWN

    def _thread_state(self) -> str:
        frames = self._frame_provider()
        main = threading.main_thread()
        for thread in self._thread_enumerator():
            if thread is main:
                continue
            ident = getattr(thread, "ident", None)
            if ident is None or ident in self._baseline or any(thread is t for t in self._owned):
                continue
            if not thread.is_alive():
                continue
            frame = frames.get(ident)
            if frame is None:
                return WORK_UNKNOWN
            if _is_idle_pool_worker(frame):
                continue
            return WORK_BUSY
        return WORK_IDLE

    def _task_state(self) -> str:
        modules = list(self._task_modules() if self._task_modules is not None else self._loop_task_modules())
        for module in modules:
            if module is None:
                return WORK_UNKNOWN
            if module == __name__ or module.startswith(__name__ + "."):
                continue
            if module.split(".", 1)[0] in _INFRASTRUCTURE_MODULES:
                continue
            if module == "navia_runtime" or module.startswith("navia_runtime."):
                return WORK_BUSY
            return WORK_UNKNOWN
        return WORK_IDLE

    def _loop_task_modules(self) -> list[str | None]:
        loop = self._gate.loop
        if loop is None or not loop.is_running():
            raise RuntimeError("the managed event loop is not observable yet")
        collecting = _collect_task_modules()
        try:
            future = asyncio.run_coroutine_threadsafe(collecting, loop)
        except RuntimeError:
            collecting.close()
            raise
        return list(future.result(timeout=self._loop_timeout))


def _retarget_stdout_handlers(original: Any, replacement: Any) -> list[Any]:
    """把已经绑定到原 stdout 的 logging handler 改道，避免污染状态行。"""
    changed: list[Any] = []
    try:
        loggers: list[Any] = [logging.getLogger()]
        for candidate in list(logging.Logger.manager.loggerDict.values()):
            if isinstance(candidate, logging.Logger):
                loggers.append(candidate)
        for logger in loggers:
            for handler in list(getattr(logger, "handlers", [])):
                if isinstance(handler, logging.StreamHandler) and getattr(handler, "stream", None) is original:
                    handler.stream = replacement
                    changed.append(handler)
    except Exception:  # noqa: BLE001 - 改道失败不得阻断启动
        return changed
    return changed


@contextmanager
def _stdout_to_stderr() -> Iterator[None]:
    """运行期间把进程 stdout 改道 stderr；状态行只走 StateChannel 的原句柄。"""
    original = sys.stdout
    replacement = sys.stderr
    sys.stdout = replacement
    changed = _retarget_stdout_handlers(original, replacement)
    try:
        yield
    finally:
        for handler in changed:
            with contextlib.suppress(Exception):
                handler.stream = original
        sys.stdout = original


def _default_app_loader() -> Any:
    import importlib

    return importlib.import_module("navia_runtime.app")


def _managed_uvicorn_server(config: Any) -> Any:
    import uvicorn

    class _ManagedUvicornServer(uvicorn.Server):
        @contextmanager
        def capture_signals(self) -> Iterator[None]:  # type: ignore[override]
            # 托管模式独占信号：uvicorn 不得绕过 ASGI 门直接退出。
            yield

    return _ManagedUvicornServer(config)


def _default_server_factory(app: Any, *, port: int) -> Any:
    import uvicorn

    config = uvicorn.Config(
        app=app,
        host=MANAGED_HOST,
        port=port,
        log_level="info",
        timeout_graceful_shutdown=3,
        log_config=MANAGED_LOG_CONFIG,
    )
    return _managed_uvicorn_server(config)


def _install_signal_handlers(handler: Callable[..., None]) -> dict[int, Any]:
    previous: dict[int, Any] = {}
    for name in ("SIGTERM", "SIGINT"):
        signum = getattr(signal, name, None)
        if signum is None:
            continue
        try:
            previous[signum] = signal.signal(signum, handler)
        except (ValueError, OSError):
            continue
    return previous


def _restore_signal_handlers(previous: dict[int, Any]) -> None:
    for signum, handler in previous.items():
        with contextlib.suppress(ValueError, OSError, TypeError):
            signal.signal(signum, handler)


def _read_stdin(stream: Any, stop_requested: threading.Event) -> None:
    """stdin 只认 `stop` 一行；EOF 与其他内容一律不打断工作。"""
    try:
        while True:
            line = stream.readline()
            if not line:
                return
            if str(line).strip() == "stop":
                stop_requested.set()
                return
    except Exception:  # noqa: BLE001 - stdin 异常同样不得影响运行
        return


def _close_quietly(candidate: Any) -> None:
    with contextlib.suppress(Exception):
        candidate.close()


def _refuse(channel: StateChannel, refusal: ManagedRefusal) -> int:
    channel.publish(refusal.state)
    print(f"Navia managed companion refused: {refusal}", file=sys.stderr)
    return refusal.exit_code


def _supervise(
    *,
    channel: StateChannel,
    server: Any,
    gate: ManagedRequestGate,
    probe: Any,
    bound_socket: Any,
    runtime_instance_id: str,
    stdin_stream: Any,
    push_interval: float,
    poll_interval: float,
) -> int:
    stop_requested = threading.Event()
    failures: list[BaseException] = []

    def _serve() -> None:
        try:
            server.run(sockets=[bound_socket])
        except BaseException as error:  # noqa: BLE001 - 任何线程异常都必须变成 failed
            failures.append(error)

    server_thread = threading.Thread(target=_serve, name="navia-managed-uvicorn")
    stdin_thread = threading.Thread(
        target=_read_stdin,
        args=(stdin_stream, stop_requested),
        name="navia-managed-stdin",
        daemon=True,
    )
    probe.register_owned_thread(server_thread)
    probe.register_owned_thread(stdin_thread)

    previous_handlers = _install_signal_handlers(lambda *_args: stop_requested.set())
    try:
        server_thread.start()
        stdin_thread.start()
        started = False
        last_key: tuple[str, str | None] | None = None
        last_push = 0.0
        channel_open = True
        while True:
            if failures:
                return _refuse(channel, ManagedRefusal(STATE_FAILED, f"runtime server failed: {failures[0]!r}"))
            if not started and bool(getattr(server, "started", False)):
                started = True
            if stop_requested.is_set():
                if not gate.stopping:
                    gate.begin_stop()
                key: tuple[str, str | None] = (STATE_STOPPING, None)
                # 忙或未知一律不退出；只有确证空闲才允许优雅关闭。
                if started and not server.should_exit and probe.state() == WORK_IDLE:
                    server.should_exit = True
            elif not started:
                key = (STATE_STARTING, None)
            else:
                work = probe.state()
                key = (
                    (STATE_READY if work == WORK_IDLE else STATE_BUSY, runtime_instance_id)
                )
            now = time.monotonic()
            if channel_open and (key != last_key or (now - last_push) >= push_interval):
                try:
                    channel.publish(key[0], key[1])
                except (OSError, ValueError):
                    # The tray owns this pipe. Drain active work before releasing the lock.
                    channel_open = False
                    stop_requested.set()
                last_key = key
                last_push = now
            if not server_thread.is_alive():
                if stop_requested.is_set() and not failures:
                    return EXIT_OK
                return _refuse(
                    channel,
                    ManagedRefusal(STATE_FAILED, "runtime server exited without a managed stop"),
                )
            time.sleep(poll_interval)
    finally:
        _restore_signal_handlers(previous_handlers)


def run_managed(
    expected_extension_id: str,
    *,
    config_path: Path | None = None,
    lock_path: Path | None = None,
    stream: Any | None = None,
    stdin: Any | None = None,
    environ: dict[str, str] | None = None,
    socket_factory: Callable[..., Any] | None = None,
    app_loader: Callable[[], Any] | None = None,
    server_factory: Callable[..., Any] | None = None,
    probe_factory: Callable[[Any], Any] | None = None,
    push_interval: float = 5.0,
    poll_interval: float = 0.05,
    loop_probe_timeout: float = 1.0,
) -> int:
    """托管启动一次 Runtime，返回进程退出码。

    依赖全部可注入（socket / app / server / probe / stdin / stdout），因此
    离线纯合成测试不需要真实 Runtime、真实端口或真实 uvicorn。
    """
    channel = StateChannel(stream if stream is not None else sys.stdout)
    env = os.environ if environ is None else environ
    config_file = Path(config_path) if config_path is not None else managed_config_path()
    lock_file = Path(lock_path) if lock_path is not None else managed_lock_path()
    stdin_stream = stdin if stdin is not None else sys.stdin

    try:
        config = verify_managed_config(config_file, expected_extension_id)
    except ManagedRefusal as refusal:
        return _refuse(channel, refusal)

    # 基线在线程创建之前采集：Runtime 之后新建的任何线程都算后台工作。
    baseline_threads = frozenset(
        ident for ident in (thread.ident for thread in threading.enumerate()) if ident is not None
    )

    stack = contextlib.ExitStack()
    bound_socket: Any | None = None
    try:
        try:
            stack.enter_context(single_instance_lock(lock_file))
        except RuntimeError as error:
            return _refuse(channel, ManagedRefusal(STATE_FAILED, str(error), EXIT_LOCKED))
        except OSError as error:
            return _refuse(channel, ManagedRefusal(STATE_FAILED, f"single instance lock unavailable: {error}"))

        try:
            bound_socket = bind_managed_socket(MANAGED_PORT, socket_factory=socket_factory)
        except ManagedRefusal as refusal:
            return _refuse(channel, refusal)

        # 从这里起（含 Runtime 导入期间）stdout 全部改道 stderr，只有状态行
        # 走 StateChannel 持有的原句柄。
        stack.enter_context(_stdout_to_stderr())

        env["NAVIA_LOCAL_FILES_EXTENSION_ID"] = str(config["extensionId"])
        env["NAVIA_LOCAL_FILES_TOKEN"] = secrets.token_urlsafe(48)
        # 托管模式屏蔽绕过安全退出的 HTTP 停机端点。
        env.pop("NAVIA_COMPANION_ALLOW_STOP", None)

        loader = app_loader or _default_app_loader
        try:
            app_module = loader()
            runtime_instance_id = str(app_module.companion_session_broker.runtime_instance_id)
        except Exception as error:  # noqa: BLE001 - 导入失败必须表现为 failed
            return _refuse(channel, ManagedRefusal(STATE_FAILED, f"runtime import failed: {error!r}"))
        if not _RUNTIME_INSTANCE_ID.fullmatch(runtime_instance_id):
            return _refuse(
                channel,
                ManagedRefusal(STATE_FAILED, "runtime instance id is not runtime_<32hex>"),
            )

        gate = ManagedRequestGate(app_module.app)
        probe = (
            probe_factory(gate)
            if probe_factory is not None
            else ManagedWorkProbe(gate, baseline_threads=baseline_threads, loop_timeout=loop_probe_timeout)
        )
        factory = server_factory or _default_server_factory
        server = factory(gate, port=MANAGED_PORT)

        return _supervise(
            channel=channel,
            server=server,
            gate=gate,
            probe=probe,
            bound_socket=bound_socket,
            runtime_instance_id=runtime_instance_id,
            stdin_stream=stdin_stream,
            push_interval=push_interval,
            poll_interval=poll_interval,
        )
    finally:
        if bound_socket is not None:
            try:
                if bound_socket.fileno() != -1:
                    _close_quietly(bound_socket)
            except Exception:  # noqa: BLE001
                _close_quietly(bound_socket)
        stack.close()


def managed_parser() -> argparse.ArgumentParser:
    """托管模式专用解析器；不改动手动模式的 `companion.parser()`。"""
    result = argparse.ArgumentParser(
        prog="navia_runtime.companion --managed",
        description="Start the tray-managed Navia local companion Runtime.",
        add_help=False,
    )
    result.add_argument(MANAGED_FLAG, action="store_true")
    result.add_argument(EXPECTED_EXTENSION_ID_FLAG)
    result.add_argument("--help", "-h", action="store_true")
    return result


def main(argv: list[str] | None = None) -> int:
    arguments = list(sys.argv[1:] if argv is None else argv)
    parsed, extras = managed_parser().parse_known_args(arguments)
    if parsed.help:
        managed_parser().print_help(sys.stderr)
        return EXIT_OK
    channel = StateChannel(sys.stdout)
    if extras:
        channel.publish(STATE_FAILED)
        print(f"Navia managed companion received unsupported arguments: {extras}", file=sys.stderr)
        return EXIT_USAGE
    return run_managed(parsed.expected_extension_id or "")


if __name__ == "__main__":
    raise SystemExit(main())
