"""托管（托盘）模式的离线纯合成测试。

不导入 navia_runtime.app、不绑定真实端口、不启动真实 uvicorn：socket、app、
server、probe、stdin 与 stdout 全部是测试替身。
"""

from __future__ import annotations

import asyncio
import json
import os
import queue
import re
import signal
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest

from navia_runtime import companion, managed_companion as managed
from navia_runtime.companion import read_config, single_instance_lock, write_config


EXTENSION_ID = "a" * 32
OTHER_EXTENSION_ID = "b" * 32
RUNTIME_ID = "runtime_" + "0123456789abcdef" * 2

STATE_LINE = re.compile(
    r"NAVIA_STATE (?:(?:ready|busy) runtime_[0-9a-f]{32}"
    r"|pairing_required|port_conflict|failed|starting|stopping)\n"
)


class RecordingStream:
    def __init__(self) -> None:
        self.writes: list[str] = []
        self.times: list[float] = []
        self.flushes = 0

    def write(self, text: str) -> int:
        self.writes.append(text)
        self.times.append(time.monotonic())
        return len(text)

    def flush(self) -> None:
        self.flushes += 1

    def states(self) -> list[str]:
        return [write.split(" ")[1].strip() for write in self.writes]

    def has_state(self, state: str) -> bool:
        return any(write.split(" ")[1].strip() == state for write in self.writes)


class FakeStdin:
    def __init__(self) -> None:
        self._queue: queue.Queue[str | None] = queue.Queue()

    def feed(self, line: str) -> None:
        self._queue.put(line)

    def feed_eof(self) -> None:
        self._queue.put(None)

    def readline(self) -> str:
        item = self._queue.get()
        return "" if item is None else item


class FakeSocket:
    def __init__(self, family: object = None, kind: object = None, *, conflict: bool = False) -> None:
        self.bound: tuple[str, int] | None = None
        self.closed = False
        self.options: list[tuple[object, ...]] = []
        self._conflict = conflict

    def setsockopt(self, *args: object) -> None:
        self.options.append(args)

    def bind(self, address: tuple[str, int]) -> None:
        if self._conflict:
            raise OSError(98, "Address already in use")
        self.bound = address

    def fileno(self) -> int:
        return -1 if self.closed else 7

    def close(self) -> None:
        self.closed = True


class FakeServer:
    def __init__(self, start_delay: float = 0.0, noise: str | None = None) -> None:
        self.started = False
        self.should_exit = False
        self.sockets: list[object] | None = None
        self.run_calls = 0
        self.started_at: float | None = None
        self._start_delay = start_delay
        self._noise = noise

    def run(self, sockets: list[object] | None = None) -> None:
        self.run_calls += 1
        self.sockets = sockets
        if self._noise:
            print(self._noise)
        if self._start_delay:
            time.sleep(self._start_delay)
        self.started = True
        self.started_at = time.monotonic()
        while not self.should_exit:
            time.sleep(0.005)


class FakeProbe:
    def __init__(self, state: str = managed.WORK_IDLE) -> None:
        self.gate: object | None = None
        self.current = state
        self.owned: list[object] = []
        self.calls = 0

    def register_owned_thread(self, thread: object) -> None:
        self.owned.append(thread)

    def state(self) -> str:
        self.calls += 1
        return self.current

    def force_idle(self) -> None:
        self.current = managed.WORK_IDLE


class FakeBroker:
    def __init__(self, runtime_instance_id: str) -> None:
        self.runtime_instance_id = runtime_instance_id


class FakeAppModule:
    def __init__(self, runtime_instance_id: str) -> None:
        self.companion_session_broker = FakeBroker(runtime_instance_id)
        self.app = object()


class StubGate:
    def __init__(self, inflight_business: int = 0) -> None:
        self.inflight_business = inflight_business
        self.loop = None


class FakeCode:
    def __init__(self, filename: str, name: str) -> None:
        self.co_filename = filename
        self.co_name = name


class FakeFrame:
    def __init__(self, filename: str, name: str, back: "FakeFrame | None" = None) -> None:
        self.f_code = FakeCode(filename, name)
        self.f_back = back


class FakeThread:
    def __init__(self, ident: int, alive: bool = True) -> None:
        self.ident = ident
        self._alive = alive

    def is_alive(self) -> bool:
        return self._alive


class Harness:
    """一次托管运行所需的全部替身；绝不触碰真实 ~/.navia。"""

    def __init__(
        self,
        tmp_path: Path,
        *,
        write: bool = True,
        config_id: str = EXTENSION_ID,
        port: int = managed.MANAGED_PORT,
        probe_state: str = managed.WORK_IDLE,
        conflict: bool = False,
        start_delay: float = 0.0,
        noise: str | None = None,
        loader_error: Exception | None = None,
        runtime_id: str = RUNTIME_ID,
    ) -> None:
        self.config_path = tmp_path / managed.MANAGED_CONFIG_NAME
        self.lock_path = tmp_path / managed.MANAGED_LOCK_NAME
        self.old_config_path = tmp_path / "companion.json"
        if write:
            write_config(self.config_path, config_id, port)
        self.config_bytes = self.config_path.read_bytes() if write else None
        self.stream = RecordingStream()
        self.stdin = FakeStdin()
        self.environ = {"NAVIA_COMPANION_ALLOW_STOP": "1"}
        self.socket = FakeSocket(conflict=conflict)
        self.server = FakeServer(start_delay=start_delay, noise=noise)
        self.probe = FakeProbe(probe_state)
        self.loader_calls = 0
        self.loader_error = loader_error
        self.runtime_id = runtime_id

    def loader(self) -> FakeAppModule:
        self.loader_calls += 1
        if self.loader_error is not None:
            raise self.loader_error
        return FakeAppModule(self.runtime_id)

    def probe_factory(self, gate: object) -> FakeProbe:
        self.probe.gate = gate
        return self.probe

    def run(self, expected_extension_id: str = EXTENSION_ID, **overrides: object) -> int:
        kwargs: dict[str, object] = {
            "config_path": self.config_path,
            "lock_path": self.lock_path,
            "stream": self.stream,
            "stdin": self.stdin,
            "environ": self.environ,
            "socket_factory": lambda family, kind: self.socket,
            "app_loader": self.loader,
            "server_factory": lambda app, *, port: self.server,
            "probe_factory": self.probe_factory,
            "push_interval": 0.01,
            "poll_interval": 0.005,
        }
        kwargs.update(overrides)
        return managed.run_managed(expected_extension_id, **kwargs)  # type: ignore[arg-type]

    def start(self, expected_extension_id: str = EXTENSION_ID) -> tuple[threading.Thread, dict[str, int]]:
        result: dict[str, int] = {}
        thread = threading.Thread(
            target=lambda: result.update(code=self.run(expected_extension_id)),
            daemon=True,
        )
        thread.start()
        return thread, result


def _wait(predicate, timeout: float = 5.0) -> bool:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.005)
    return False


# --------------------------------------------------------------------------
# 路径、配置身份与状态行语法
# --------------------------------------------------------------------------


def test_managed_paths_keep_the_original_lock_and_port(monkeypatch, tmp_path):
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("NAVIA_COMPANION_CONFIG", str(tmp_path / "decoy.json"))
    assert managed.managed_config_path() == tmp_path / ".navia" / "navia-managed.json"
    assert managed.managed_lock_path() == tmp_path / ".navia" / "navia-human-preview.lock"
    assert managed.MANAGED_PORT == 17861
    assert managed.MANAGED_HOST == "127.0.0.1"


def test_verify_managed_config_reports_pairing_and_identity_states(tmp_path):
    path = tmp_path / managed.MANAGED_CONFIG_NAME

    with pytest.raises(managed.ManagedRefusal) as missing:
        managed.verify_managed_config(path, EXTENSION_ID)
    assert missing.value.state == managed.STATE_PAIRING_REQUIRED

    write_config(path, OTHER_EXTENSION_ID, managed.MANAGED_PORT)
    with pytest.raises(managed.ManagedRefusal) as mismatch:
        managed.verify_managed_config(path, EXTENSION_ID)
    assert mismatch.value.state == managed.STATE_FAILED

    write_config(path, EXTENSION_ID, 17862)
    with pytest.raises(managed.ManagedRefusal) as wrong_port:
        managed.verify_managed_config(path, EXTENSION_ID)
    assert wrong_port.value.state == managed.STATE_FAILED

    path.write_text("{ not json", encoding="utf-8")
    with pytest.raises(managed.ManagedRefusal) as broken:
        managed.verify_managed_config(path, EXTENSION_ID)
    assert broken.value.state == managed.STATE_FAILED

    write_config(path, EXTENSION_ID, managed.MANAGED_PORT)
    assert managed.verify_managed_config(path, EXTENSION_ID)["extensionId"] == EXTENSION_ID

    with pytest.raises(managed.ManagedRefusal) as bad_flag:
        managed.verify_managed_config(path, "not-an-extension-id")
    assert bad_flag.value.state == managed.STATE_FAILED


def test_state_line_grammar_is_closed():
    assert managed.format_state_line(managed.STATE_READY, RUNTIME_ID) == f"NAVIA_STATE ready {RUNTIME_ID}"
    assert managed.format_state_line(managed.STATE_BUSY, RUNTIME_ID) == f"NAVIA_STATE busy {RUNTIME_ID}"
    for state in ("pairing_required", "port_conflict", "failed", "starting", "stopping"):
        assert managed.format_state_line(state) == f"NAVIA_STATE {state}"
        with pytest.raises(ValueError):
            managed.format_state_line(state, RUNTIME_ID)
    for state in ("ready", "busy"):
        with pytest.raises(ValueError):
            managed.format_state_line(state)
        with pytest.raises(ValueError):
            managed.format_state_line(state, "runtime_not_hex")
    with pytest.raises(ValueError):
        managed.format_state_line("online", RUNTIME_ID)


def test_state_channel_writes_one_flushed_line_per_publish():
    stream = RecordingStream()
    channel = managed.StateChannel(stream)
    channel.publish(managed.STATE_STARTING)
    channel.publish(managed.STATE_READY, RUNTIME_ID)
    assert stream.writes == ["NAVIA_STATE starting\n", f"NAVIA_STATE ready {RUNTIME_ID}\n"]
    assert stream.flushes == 2
    assert all(STATE_LINE.fullmatch(write) for write in stream.writes)


# --------------------------------------------------------------------------
# ASGI 门
# --------------------------------------------------------------------------


def test_gate_counts_business_requests_and_releases_them_on_error():
    holder: dict[str, object] = {}

    class App:
        async def __call__(self, scope, receive, send):
            holder["seen"].append(holder["gate"].inflight_business)  # type: ignore[index]
            if scope.get("type") != "http":
                return
            if scope["path"] == "/boom":
                raise RuntimeError("boom")
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b"ok"})

    app = App()
    gate = managed.ManagedRequestGate(app)
    holder["gate"] = gate
    holder["seen"] = []
    sent: list[dict[str, object]] = []

    async def send(message):
        sent.append(message)

    async def scenario():
        await gate({"type": "lifespan"}, None, None)
        await gate({"type": "http", "path": "/v1/health"}, None, send)
        await gate({"type": "http", "path": "/v1/media/tasks"}, None, send)
        with pytest.raises(RuntimeError):
            await gate({"type": "http", "path": "/boom"}, None, send)

    asyncio.run(scenario())

    assert holder["seen"] == [0, 0, 1, 1]
    assert gate.inflight_total == 0
    assert gate.inflight_business == 0
    assert len(sent) == 4


def test_gate_rejects_new_requests_once_stopping_but_keeps_inflight_work():
    started = asyncio.Event()
    release = asyncio.Event()
    calls: list[str] = []

    class App:
        async def __call__(self, scope, receive, send):
            calls.append(scope["path"])
            if scope["path"] == "/v1/media/tasks":
                started.set()
                await release.wait()
            await send({"type": "http.response.start", "status": 200, "headers": []})
            await send({"type": "http.response.body", "body": b"ok"})

    gate = managed.ManagedRequestGate(App())
    rejected: list[dict[str, object]] = []
    closed: list[dict[str, object]] = []

    async def rejected_send(message):
        rejected.append(message)

    async def closed_send(message):
        closed.append(message)

    async def connect_receive():
        return {"type": "websocket.connect"}

    async def scenario():
        task = asyncio.create_task(gate({"type": "http", "path": "/v1/media/tasks"}, None, rejected_send))
        await started.wait()
        gate.begin_stop()
        assert gate.stopping is True
        assert gate.inflight_business == 1
        await gate({"type": "http", "path": "/v1/media/tasks"}, None, rejected_send)
        await gate({"type": "websocket", "path": "/v1/stream"}, connect_receive, closed_send)
        assert gate.inflight_business == 1
        release.set()
        await task

    asyncio.run(scenario())

    assert calls == ["/v1/media/tasks"]
    assert rejected[0]["type"] == "http.response.start"
    assert rejected[0]["status"] == 503
    assert (b"cache-control", b"no-store") in rejected[0]["headers"]  # type: ignore[operator]
    body = json.loads(rejected[1]["body"])  # type: ignore[arg-type]
    assert body["error"]["code"] == "V3_MANAGED_STOPPING"
    assert closed == [{"type": "websocket.close", "code": 1013}]
    assert gate.inflight_business == 0


# --------------------------------------------------------------------------
# 在途 / 后台工作检测
# --------------------------------------------------------------------------


def test_supervisor_reader_registered_before_start_does_not_keep_tray_busy():
    done = threading.Event()
    reader = threading.Thread(target=done.wait)
    probe = _probe(thread_enumerator=lambda: [reader], task_modules=lambda: [])
    probe.register_owned_thread(reader)
    reader.start()
    try:
        assert probe.state() == managed.WORK_IDLE
    finally:
        done.set()
        reader.join()


def _probe(**kwargs) -> managed.ManagedWorkProbe:
    kwargs.setdefault("thread_enumerator", lambda: [])
    kwargs.setdefault("frame_provider", lambda: {})
    kwargs.setdefault("task_modules", lambda: [])
    return managed.ManagedWorkProbe(StubGate(), **kwargs)


def test_probe_reports_inflight_business_requests_as_busy():
    probe = managed.ManagedWorkProbe(
        StubGate(inflight_business=2),
        thread_enumerator=lambda: [],
        frame_provider=lambda: {},
        task_modules=lambda: [],
    )
    assert probe.state() == managed.WORK_BUSY


def test_probe_classifies_background_tasks():
    assert _probe().state() == managed.WORK_IDLE
    assert _probe(task_modules=lambda: ["uvicorn.server", managed.__name__]).state() == managed.WORK_IDLE
    assert _probe(task_modules=lambda: ["navia_runtime.modules.media_companion"]).state() == managed.WORK_BUSY
    assert _probe(task_modules=lambda: ["uvicorn.server", None]).state() == managed.WORK_UNKNOWN
    assert _probe(task_modules=lambda: ["some_third_party.worker"]).state() == managed.WORK_UNKNOWN


def test_probe_classifies_threads_conservatively():
    idle_worker = FakeFrame(
        "/usr/lib/python3.12/threading.py",
        "wait",
        FakeFrame(
            "/usr/lib/python3.12/queue.py",
            "get",
            FakeFrame("/usr/lib/python3.12/concurrent/futures/thread.py", "_worker"),
        ),
    )
    working = FakeFrame("/opt/navia/job.py", "run")
    baseline = FakeThread(11)
    owned = FakeThread(12)
    busy_thread = FakeThread(13)
    idle_thread = FakeThread(14)
    blind_thread = FakeThread(15)

    frames = {13: working, 14: idle_worker}
    probe = managed.ManagedWorkProbe(
        StubGate(),
        baseline_threads=[11],
        thread_enumerator=lambda: [baseline, owned, busy_thread, idle_thread],
        frame_provider=lambda: frames,
        task_modules=lambda: [],
    )
    probe.register_owned_thread(owned)
    assert probe.state() == managed.WORK_BUSY

    blind = managed.ManagedWorkProbe(
        StubGate(),
        thread_enumerator=lambda: [blind_thread],
        frame_provider=lambda: {},
        task_modules=lambda: [],
    )
    assert blind.state() == managed.WORK_UNKNOWN


def test_probe_returns_unknown_when_detection_fails():
    def broken_frames():
        raise RuntimeError("frames unavailable")

    probe = managed.ManagedWorkProbe(
        StubGate(),
        thread_enumerator=lambda: [FakeThread(21)],
        frame_provider=broken_frames,
        task_modules=lambda: [],
    )
    assert probe.state() == managed.WORK_UNKNOWN


# --------------------------------------------------------------------------
# 端到端（全部替身）
# --------------------------------------------------------------------------


def test_managed_run_publishes_only_trusted_state_lines(tmp_path):
    harness = Harness(tmp_path, start_delay=0.05, noise="server noise")
    original_stdout = sys.stdout
    thread, result = harness.start()

    assert _wait(lambda: sum(1 for w in harness.stream.writes if w.startswith("NAVIA_STATE ready")) >= 2)
    harness.stdin.feed("stop\n")
    thread.join(timeout=5)

    assert not thread.is_alive()
    assert result["code"] == managed.EXIT_OK
    assert all(STATE_LINE.fullmatch(write) for write in harness.stream.writes)
    assert harness.stream.states()[0] == managed.STATE_STARTING
    assert harness.stream.has_state(managed.STATE_STOPPING)
    assert not any("server noise" in write for write in harness.stream.writes)
    assert sys.stdout is original_stdout

    ready_index = next(i for i, write in enumerate(harness.stream.writes) if write.startswith("NAVIA_STATE ready"))
    assert harness.server.started_at is not None
    assert harness.stream.times[ready_index] >= harness.server.started_at

    assert harness.socket.bound == ("127.0.0.1", 17861)
    assert harness.server.sockets == [harness.socket]
    assert harness.loader_calls == 1
    assert harness.environ["NAVIA_LOCAL_FILES_EXTENSION_ID"] == EXTENSION_ID
    assert harness.environ["NAVIA_LOCAL_FILES_TOKEN"]
    assert "NAVIA_COMPANION_ALLOW_STOP" not in harness.environ
    assert harness.config_path.read_bytes() == harness.config_bytes
    assert not harness.old_config_path.exists()


def test_runtime_import_noise_never_reaches_stdout(tmp_path, capsys):
    harness = Harness(tmp_path)

    def noisy_loader() -> FakeAppModule:
        print("import noise")
        return harness.loader()

    result: dict[str, int] = {}
    thread = threading.Thread(target=lambda: result.update(code=harness.run(app_loader=noisy_loader)), daemon=True)
    thread.start()
    assert _wait(lambda: harness.stream.has_state(managed.STATE_READY))
    harness.stdin.feed("stop\n")
    thread.join(timeout=5)

    captured = capsys.readouterr()
    assert result["code"] == managed.EXIT_OK
    assert not any("import noise" in write for write in harness.stream.writes)
    assert "import noise" not in captured.out
    assert "import noise" in captured.err


def test_managed_run_ignores_everything_but_a_stop_line(tmp_path):
    harness = Harness(tmp_path)
    thread, result = harness.start()
    assert _wait(lambda: harness.stream.has_state(managed.STATE_READY))

    for line in ("restart\n", "STOP\n", "stop now\n", "\n"):
        harness.stdin.feed(line)
    time.sleep(0.15)
    assert thread.is_alive()
    assert not harness.stream.has_state(managed.STATE_STOPPING)
    assert harness.server.should_exit is False

    harness.stdin.feed("stop\n")
    thread.join(timeout=5)
    assert result["code"] == managed.EXIT_OK


def test_stdin_eof_never_interrupts_work(tmp_path):
    harness = Harness(tmp_path)
    thread, result = harness.start()
    assert _wait(lambda: harness.stream.has_state(managed.STATE_READY))

    harness.stdin.feed_eof()
    time.sleep(0.2)
    assert thread.is_alive()
    assert not harness.stream.has_state(managed.STATE_STOPPING)
    assert harness.server.should_exit is False

    # 仅用于收尾：外部强制结束服务，托管必须把它报告为 failed 而不是安全退出。
    harness.server.should_exit = True
    thread.join(timeout=5)
    assert result["code"] == managed.EXIT_FAILED
    assert harness.stream.writes[-1] == "NAVIA_STATE failed\n"


def test_broken_tray_pipe_drains_work_before_return(tmp_path):
    harness = Harness(tmp_path, probe_state=managed.WORK_BUSY)
    broken = threading.Event()
    def fail_write(_):
        broken.set()
        raise BrokenPipeError()
    harness.stream.write = fail_write
    thread, result = harness.start()
    try:
        assert broken.wait(2)
        assert _wait(lambda: harness.probe.gate.stopping)
        assert thread.is_alive() and not harness.socket.closed
    finally:
        harness.probe.force_idle()
        harness.stdin.feed("stop\n")
        thread.join(timeout=5)
    assert result["code"] == managed.EXIT_OK and harness.socket.closed


def test_native_thread_pool_distinguishes_idle_and_busy():
    finish = threading.Event()
    started = threading.Event()
    def job():
        started.set()
        finish.wait()
    with ThreadPoolExecutor(1) as pool:
        tid = pool.submit(threading.get_ident).result()
        probe = managed.ManagedWorkProbe(
            StubGate(), task_modules=lambda: [],
            thread_enumerator=lambda: [t for t in threading.enumerate() if t.ident == tid],
        )
        assert _wait(lambda: probe.state() == managed.WORK_IDLE)
        future = pool.submit(job)
        try:
            assert started.wait(2)
            assert probe.state() == managed.WORK_BUSY
        finally:
            finish.set()
        future.result()
        assert _wait(lambda: probe.state() == managed.WORK_IDLE)


def test_idle_anyio_pool_is_not_a_waiting_job():
    def waiting(caller):
        return FakeFrame("/usr/lib/threading.py", "wait", FakeFrame("/usr/lib/queue.py", "get", caller))
    worker = FakeFrame("/lib/anyio/_backends/_asyncio.py", "run")
    assert managed._is_idle_pool_worker(waiting(worker))
    assert not managed._is_idle_pool_worker(waiting(FakeFrame("/app/job.py", "run", worker)))


def test_managed_run_never_exits_while_busy(tmp_path):
    harness = Harness(tmp_path, probe_state=managed.WORK_BUSY)
    thread, result = harness.start()
    assert _wait(lambda: harness.stream.has_state(managed.STATE_BUSY))

    harness.stdin.feed("stop\n")
    assert _wait(lambda: harness.stream.has_state(managed.STATE_STOPPING))
    time.sleep(0.15)
    assert thread.is_alive()
    assert harness.server.should_exit is False

    harness.probe.force_idle()
    thread.join(timeout=5)
    assert result["code"] == managed.EXIT_OK
    assert harness.server.should_exit is True


def test_managed_run_never_exits_while_unknown(tmp_path):
    harness = Harness(tmp_path, probe_state=managed.WORK_UNKNOWN)
    thread, result = harness.start()
    assert _wait(lambda: harness.stream.has_state(managed.STATE_BUSY))

    harness.stdin.feed("stop\n")
    assert _wait(lambda: harness.stream.has_state(managed.STATE_STOPPING))
    time.sleep(0.15)
    assert thread.is_alive()
    assert harness.server.should_exit is False

    harness.probe.force_idle()
    thread.join(timeout=5)
    assert result["code"] == managed.EXIT_OK


def test_managed_run_reports_port_conflict_without_importing_the_runtime(tmp_path):
    harness = Harness(tmp_path, conflict=True)
    assert harness.run() == managed.EXIT_PORT_CONFLICT
    assert harness.stream.writes == ["NAVIA_STATE port_conflict\n"]
    assert harness.loader_calls == 0
    assert harness.socket.bound is None
    assert harness.socket.closed is True


def test_managed_run_reports_pairing_required_for_a_missing_config(tmp_path):
    harness = Harness(tmp_path, write=False)
    assert harness.run() == managed.EXIT_OK
    assert harness.stream.writes == ["NAVIA_STATE pairing_required\n"]
    assert harness.loader_calls == 0
    assert harness.socket.bound is None


def test_managed_run_refuses_a_foreign_extension_identity(tmp_path):
    harness = Harness(tmp_path, config_id=OTHER_EXTENSION_ID)
    assert harness.run(EXTENSION_ID) == managed.EXIT_FAILED
    assert harness.stream.writes == ["NAVIA_STATE failed\n"]
    assert harness.loader_calls == 0
    assert harness.socket.bound is None


def test_managed_run_refuses_when_the_original_lock_is_held(tmp_path):
    harness = Harness(tmp_path)
    with single_instance_lock(harness.lock_path):
        assert harness.run() == managed.EXIT_LOCKED
    assert harness.stream.writes == ["NAVIA_STATE failed\n"]
    assert harness.loader_calls == 0
    assert harness.socket.bound is None


def test_managed_run_reports_a_failed_runtime_import(tmp_path):
    harness = Harness(tmp_path, loader_error=RuntimeError("no runtime"))
    assert harness.run() == managed.EXIT_FAILED
    assert harness.stream.writes == ["NAVIA_STATE failed\n"]


def test_managed_run_rejects_a_malformed_instance_id(tmp_path):
    harness = Harness(tmp_path, runtime_id="runtime_not_hex")
    assert harness.run() == managed.EXIT_FAILED
    assert harness.stream.writes == ["NAVIA_STATE failed\n"]
    assert harness.server.run_calls == 0


def test_sigterm_is_routed_into_the_managed_gate(tmp_path):
    harness = Harness(tmp_path, probe_state=managed.WORK_BUSY)
    previous = signal.getsignal(signal.SIGTERM)
    observed: dict[str, object] = {}
    errors: list[BaseException] = []

    def feeder() -> None:
        try:
            assert _wait(lambda: harness.stream.has_state(managed.STATE_BUSY))
            handler = signal.getsignal(signal.SIGTERM)
            if handler in (signal.SIG_DFL, signal.SIG_IGN):
                raise AssertionError("managed mode must own SIGTERM before publishing state")
            os.kill(os.getpid(), signal.SIGTERM)
            assert _wait(lambda: harness.stream.has_state(managed.STATE_STOPPING))
            time.sleep(0.15)
            observed["alive_while_busy"] = harness.server.should_exit is False
            harness.probe.force_idle()
        except BaseException as error:  # noqa: BLE001 - 交回主线程断言
            errors.append(error)
            harness.probe.force_idle()
            harness.stdin.feed("stop\n")

    feeder_thread = threading.Thread(target=feeder, daemon=True)
    feeder_thread.start()
    code = harness.run()
    feeder_thread.join(timeout=5)

    assert not errors, errors
    assert code == managed.EXIT_OK
    assert observed["alive_while_busy"] is True
    assert signal.getsignal(signal.SIGTERM) is previous


def test_managed_uvicorn_server_never_captures_signals():
    uvicorn = pytest.importorskip("uvicorn")
    config = uvicorn.Config(app=object(), host="127.0.0.1", port=managed.MANAGED_PORT)
    server = managed._managed_uvicorn_server(config)
    previous = signal.getsignal(signal.SIGTERM)
    with server.capture_signals():
        assert signal.getsignal(signal.SIGTERM) is previous


# --------------------------------------------------------------------------
# 手动模式 API 与分发
# --------------------------------------------------------------------------


def test_companion_main_dispatches_managed_without_changing_the_manual_api(monkeypatch, tmp_path):
    seen: dict[str, list[str]] = {}

    def fake_managed_main(argv: list[str]) -> int:
        seen["argv"] = argv
        return 7

    monkeypatch.setattr(managed, "main", fake_managed_main)
    assert companion.main(["--managed", "--expected-extension-id", EXTENSION_ID]) == 7
    assert seen["argv"] == ["--managed", "--expected-extension-id", EXTENSION_ID]

    parsed = companion.parser().parse_args([])
    assert parsed.port == 17861
    assert parsed.install_extension_id is None
    assert parsed.config == companion.default_config_path()

    manual_config = tmp_path / "companion.json"
    assert companion.main(["--config", str(manual_config), "--install-extension-id", EXTENSION_ID]) == 0
    assert read_config(manual_config)["extensionId"] == EXTENSION_ID
    assert companion.main(["--config", str(tmp_path / "missing.json")]) == 2


def test_managed_main_rejects_unsupported_arguments(capsys):
    code = managed.main(["--managed", "--expected-extension-id", EXTENSION_ID, "--port", "1"])
    assert code == managed.EXIT_USAGE
    captured = capsys.readouterr()
    assert captured.out == "NAVIA_STATE failed\n"
