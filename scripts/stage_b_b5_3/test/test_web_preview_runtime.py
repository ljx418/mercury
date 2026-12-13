import asyncio
import importlib.util
import json
import logging
import os
from pathlib import Path
import subprocess
import sys

import pytest


sys.path.insert(0, str(Path(__file__).parents[3] / "services/local-runtime"))
sys.path.insert(0, str(Path(__file__).parents[3] / "services/local-runtime/tests"))

# The observer test runs STANDALONE: no conftest owns the Runtime roots.  The
# shared test-only protocol therefore binds a NEW owned root BEFORE the app
# is imported, so the default user database and the native credentials are
# never touched.  When another owner already exists (a shared collection),
# that owner is REUSED and verified and the environment is never rebound.
from runtime_test_isolation import ensure_runtime_isolation, remove_runtime_isolation, run_isolated_child  # noqa: E402

RUNTIME_ISOLATION = ensure_runtime_isolation(
    prefix="navia-web-preview-isolation-", label="test_web_preview_runtime")


@pytest.fixture(scope="session", autouse=True)
def _the_owned_root_is_removed():
    """The owned root of THIS module is removed without ignoring failures."""
    yield
    remove_runtime_isolation(RUNTIME_ISOLATION, label="test_web_preview_runtime")

import navia_runtime.app as runtime_app_module  # noqa: E402
from navia_runtime.modules.agent_loop.runtime import provider_factory  # noqa: E402
from navia_runtime.modules.agent_loop.runtime.pi_sidecar_client import PiSidecarError  # noqa: E402
from navia_runtime.runtime_profile import DEFERRED_MESSAGE  # noqa: E402

SPEC = importlib.util.spec_from_file_location("web_preview_runtime", Path(__file__).parents[1] / "web_preview_runtime.py")
MODULE = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(MODULE)

REPO_ROOT = Path(__file__).parents[3]


def setup_boundary(root, *, status=200, events=None, maximum=6):
    (root / "private").mkdir(mode=0o700)
    calls = []
    frames = events if events is not None else [
        {"type": "response.delta", "data": {"text": "synthetic confidential body"}},
        {"type": "response.done", "data": {}},
    ]

    async def app(scope, receive, send):
        incoming = await receive()
        calls.append((scope, incoming))
        await send({"type": "http.response.start", "status": status, "headers": []})
        identity = json.loads(incoming["body"])
        bound = [{**event, "session_id": event.get("session_id", identity.get("session_id")),
                  "request_id": event.get("request_id", identity.get("request_id"))} for event in frames]
        encoded = b"".join(b"event: " + event["type"].encode() + b"\ndata:" + json.dumps(event, ensure_ascii=False).encode() + b"\n\n" for event in bound)
        cuts = sorted({0, 13, 29, len(encoded), *[index + 1 for index, byte in enumerate(encoded) if byte >= 0xC0]})
        for start, end in zip(cuts, cuts[1:]):
            piece = encoded[start:end]
            await send({"type": "http.response.body", "body": piece, "more_body": True})
        await send({"type": "http.response.body", "body": b"", "more_body": False})

    boundary = MODULE.PreviewBoundary(app, root=root, run_id="test-run", provider_id="selected", model="unchanged", maximum=maximum)
    return boundary, calls


def permit(root, sequence=1, **changes):
    value = {"runId": "test-run", "sequence": sequence, "sessionId": "session-1", "intent": "summarize_page", "message": "summarize this public page"}
    value.update(changes)
    (root / "private" / "chat-permit.json").write_text(json.dumps(value))
    return value


def request(sequence=1, **changes):
    value = {"request_id": f"request-{sequence}", "profile": "chat", "coreProvider": "llm_direct",
             "llmProviderId": "selected", "model": "unchanged", "session_id": "session-1",
             "intentHint": "summarize_page", "message": "summarize this public page"}
    value.update(changes)
    return value


def invoke(boundary, value=None, *, method="POST", path="/v1/chat/stream", raw=None):
    sent = []
    body = raw if raw is not None else json.dumps(value or {}).encode()

    async def run():
        async def receive():
            return {"type": "http.request", "body": body, "more_body": False}

        async def send(message):
            sent.append(message)

        await boundary({"type": "http", "method": method, "path": path, "headers": [(b"authorization", b"opaque-original-header")]}, receive, send)
    asyncio.run(run())
    return sent


def test_actual_boundary_preserves_original_body_auth_and_sse_but_records_no_content(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    permit(tmp_path)
    expected = request()
    sent = invoke(boundary, expected)
    assert len(calls) == 1
    assert json.loads(calls[0][1]["body"]) == expected
    assert calls[0][0]["headers"] == [(b"authorization", b"opaque-original-header")]
    assert b"synthetic confidential body" in b"".join(event.get("body", b"") for event in sent)
    raw = (tmp_path / "private/chat-observation-1.json").read_text()
    fact = json.loads(raw)
    assert fact["phase"] == "finished" and fact["done"] is True
    assert fact["deltaCharacters"] == len("synthetic confidential body")
    assert fact["providerHttpAttempts"] == "UNKNOWN"
    assert "confidential" not in raw and "opaque-original-header" not in raw


@pytest.mark.parametrize("field,value", [("model", "other"), ("llmProviderId", "other"), ("coreProvider", "agent"),
    ("profile", "agent"), ("session_id", "other"), ("intentHint", "other"), ("message", "other")])
def test_mismatched_request_is_never_forwarded(tmp_path, field, value):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    permit(tmp_path)
    assert invoke(boundary, request(**{field: value}))[0]["status"] == 403
    assert calls == [] and boundary.admitted == 0


def test_one_use_and_six_stream_ceiling_are_at_actual_asgi_entry(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    for sequence in range(1, 7):
        permit(tmp_path, sequence)
        assert invoke(boundary, request(sequence))[0]["status"] == 200
    permit(tmp_path, 7)
    assert invoke(boundary, request(7))[0]["status"] == 403
    assert len(calls) == 6 and boundary.admitted == 6


def test_replayed_request_is_not_forwarded_and_closes_later_permits(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    permit(tmp_path)
    assert invoke(boundary, request())[0]["status"] == 200
    assert invoke(boundary, request())[0]["status"] == 403
    permit(tmp_path, 2)
    assert invoke(boundary, request(2))[0]["status"] == 403
    assert len(calls) == 1 and boundary.stopped


@pytest.mark.parametrize("path,method", [("/v1/media/tasks", "POST"), ("/v2/media/tasks", "GET"), ("/v1/settings", "PATCH")])
def test_media_and_unadmitted_writes_never_reach_original_app(tmp_path, path, method):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    assert invoke(boundary, path=path, method=method)[0]["status"] == 403
    assert calls == []


def test_original_auth_rejection_is_not_upgraded(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path, status=401, events=[])
    permit(tmp_path)
    assert invoke(boundary, request())[0]["status"] == 401
    fact = json.loads((tmp_path / "private/chat-observation-1.json").read_text())
    assert fact["httpStatus"] == 401 and fact["done"] is False and len(calls) == 1


@pytest.mark.parametrize("event,field", [({"type": "error", "data": {"message": "Bearer synthetic /private/error"}}, "error"),
    ({"type": "response.delta", "data": {"text": "private", "fallback": "local_page_summary"}}, "fallback")])
def test_error_or_fallback_remains_distinct_from_model_completion(tmp_path, event, field):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path, events=[event, {"type": "response.done", "data": {}}])
    permit(tmp_path)
    invoke(boundary, request())
    raw = (tmp_path / "private/chat-observation-1.json").read_text()
    assert json.loads(raw)[field] is True
    assert "Bearer" not in raw and "/private" not in raw and "local_page_summary" not in raw


def test_missing_permit_oversized_body_and_symlink_are_rejected(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    assert invoke(boundary, request())[0]["status"] == 403
    assert invoke(boundary, raw=b"x" * 65537)[0]["status"] == 413
    (tmp_path / "private/chat-permit.json").symlink_to(tmp_path / "foreign")
    assert invoke(boundary, request())[0]["status"] == 403
    assert calls == []


@pytest.mark.parametrize("events", [
    [{"type": "error", "data": {}}],
    [{"type": "response.done", "data": {}}],
    [{"type": "response.delta", "data": {"text": "local"}}, {"type": "response.done", "data": {"fallback": "local_page_summary"}}],
    [{"type": "response.delta", "request_id": "foreign", "data": {"text": "wrong"}}, {"type": "response.done", "data": {}}],
])
def test_failure_empty_fallback_or_cross_request_stream_latches_next_permit_closed(tmp_path, events):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path, events=events)
    permit(tmp_path)
    invoke(boundary, request())
    permit(tmp_path, 2)
    assert invoke(boundary, request(2))[0]["status"] == 403
    assert len(calls) == 1 and boundary.stopped


def test_split_utf8_frames_are_counted_without_persisting_text(tmp_path):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path, events=[{"type": "response.delta", "data": {"text": "雪😀"}}, {"type": "response.done", "data": {}}])
    permit(tmp_path)
    invoke(boundary, request())
    raw = (tmp_path / "private/chat-observation-1.json").read_text()
    fact = json.loads(raw)
    assert fact["deltaCharacters"] == 2 and not fact["invalidStream"] and not fact["paidStopped"]
    assert "雪" not in raw and "😀" not in raw


def test_expired_deadline_refuses_before_original_app(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    boundary.deadline = 0
    permit(tmp_path)
    assert invoke(boundary, request())[0]["status"] == 403
    assert calls == []


def test_websocket_is_denied_and_lifespan_passes_through(tmp_path):
    tmp_path.chmod(0o700)
    (tmp_path / "private").mkdir(mode=0o700)
    calls, sent = [], []

    async def app(scope, receive, send):
        calls.append(scope["type"])
        await send({"type": "lifespan.startup.complete"})

    boundary = MODULE.PreviewBoundary(app, root=tmp_path, run_id="test-run", provider_id="selected", model="unchanged")

    async def run():
        async def receive():
            return {"type": "websocket.connect"}

        async def send(message):
            sent.append(message)

        await boundary({"type": "websocket", "path": "/v1/media/capture-stream"}, receive, send)
        await boundary({"type": "lifespan"}, receive, send)
    asyncio.run(run())
    assert sent[0] == {"type": "websocket.close", "code": 1008}
    assert calls == ["lifespan"]


def test_exception_after_response_done_still_closes_paid_lane(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    original = boundary.app

    async def fail_after_complete(scope, receive, send):
        await original(scope, receive, send)
        raise RuntimeError("synthetic tail failure")
    boundary.app = fail_after_complete
    permit(tmp_path)
    with pytest.raises(RuntimeError, match="tail failure"):
        invoke(boundary, request())
    permit(tmp_path, 2)
    assert invoke(boundary, request(2))[0]["status"] == 403
    fact = json.loads((tmp_path / "private/chat-observation-1.json").read_text())
    assert fact["paidStopped"] and fact["invalidStream"] and len(calls) == 1


def test_terminal_receipt_write_failure_latches_closed_before_admission_reopens(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path)
    original = boundary._record
    writes = 0

    def fail_terminal(sequence, value):
        nonlocal writes
        writes += 1
        if writes == 2:
            raise OSError("synthetic storage failure")
        original(sequence, value)
    boundary._record = fail_terminal
    permit(tmp_path)
    with pytest.raises(OSError, match="storage failure"):
        invoke(boundary, request())
    permit(tmp_path, 2)
    assert invoke(boundary, request(2))[0]["status"] == 403
    assert boundary.stopped and not boundary.in_flight and len(calls) == 1


@pytest.mark.parametrize("suffix", [b"", b"event: unknown\ndata: {\"type\":\"unknown\"}\n\n"])
def test_unfinished_or_unknown_sse_frame_cannot_finish_successfully(tmp_path, suffix):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path)
    permit(tmp_path)

    async def app(scope, receive, send):
        await receive()
        await send({"type": "http.response.start", "status": 200, "headers": []})
        def frame(kind, data):
            return b"event: " + kind.encode() + b"\ndata: " + json.dumps({"type": kind, "session_id": "session-1", "request_id": "request-1", "data": data}).encode() + b"\n\n"
        body = frame("response.delta", {"text": "text"}) + frame("response.done", {})
        body = body[:-1] if not suffix else body + suffix
        await send({"type": "http.response.body", "body": body, "more_body": False})
    boundary.app = app
    invoke(boundary, request())
    fact = json.loads((tmp_path / "private/chat-observation-1.json").read_text())
    assert fact["invalidStream"] and fact["paidStopped"]


@pytest.mark.parametrize("code,expected", [
    ("llm_provider_missing", "llm_provider_missing"),
    ("provider_call_failed", "provider_call_failed"),
    ("provider_secret_unavailable", "provider_secret_unavailable"),
    ("provider_secret_missing", "provider_secret_missing"),
    ("llm_model_invalid", "llm_model_invalid"),
    ("Bearer synthetic /private/forbidden", "UNKNOWN"),
])
def test_error_code_projection_is_closed_and_never_copies_message(tmp_path, code, expected):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path, events=[{
        "type": "error", "data": {"code": code, "message": "Bearer synthetic /private/forbidden"}
    }])
    permit(tmp_path)
    invoke(boundary, request())
    text = (tmp_path / "private/chat-observation-1.json").read_text()
    fact = json.loads(text)
    assert fact["errorCode"] == expected and fact["paidStopped"]
    assert "Bearer" not in text and "forbidden" not in text


@pytest.mark.parametrize("failure", [401, 429, "ConnectError", "private"])
def test_original_provider_logs_yield_only_run_level_signal_without_network(tmp_path, failure):
    import httpx
    from navia_runtime.modules.agent_loop.runtime.llm_direct_provider import LLMDirectProvider
    from navia_runtime.modules.agent_loop.runtime.core_types import CoreTurnInput
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path)

    class PrivateCategory(Exception):
        pass

    def respond(request):
        if failure == "ConnectError":
            raise httpx.ConnectError("Bearer synthetic /private/forbidden", request=request)
        if failure == "private":
            raise PrivateCategory("Bearer synthetic /private/forbidden")
        return httpx.Response(failure, json={"error": {"message": "Bearer synthetic /private/forbidden"}})

    direct = LLMDirectProvider({"apiKey": "synthetic", "baseUrl": "https://example.invalid", "model": "synthetic"},
                               client_factory=lambda: httpx.Client(transport=httpx.MockTransport(respond)))
    turn = CoreTurnInput("session-1", "turn-1", "trace-1", "request-1", "synthetic question", None, [], {}, [], "chat", {})
    handler = MODULE._RuntimeSignalHandler(boundary)
    logger = logging.getLogger(MODULE.RUNTIME_LOGGER)
    logger.addHandler(handler)
    try:
        async def collect():
            return [event async for event in direct.run_turn(turn)]
        events = asyncio.run(collect())
    finally:
        logger.removeHandler(handler)
    assert events[-1].data["code"] == "provider_call_failed"
    text = (tmp_path / "private/chat-observation-runtime-signals.json").read_text()
    record = json.loads(text)
    expected = {"httpStatus": failure, "errorFamily": None} if type(failure) is int else {
        "httpStatus": None, "errorFamily": "ConnectError" if failure == "ConnectError" else "UNKNOWN"}
    assert record["signals"] == [expected]
    assert "Bearer" not in text and "forbidden" not in text and "PrivateCategory" not in text


def test_signal_persistence_failure_does_not_escape_original_logger_and_stops_paid(tmp_path):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path)
    boundary._record = lambda *args: (_ for _ in ()).throw(OSError("synthetic write failure"))
    handler = MODULE._RuntimeSignalHandler(boundary)
    record = logging.LogRecord(MODULE.RUNTIME_LOGGER, logging.WARNING, "synthetic", 1,
        "LLM provider rejected request: status=%s type=%s code=%s", (429, "private", "private"), None)
    handler.emit(record)
    assert boundary.stopped and boundary.diagnostic_unavailable
    boundary._record = lambda *args: None
    permit(tmp_path)
    assert invoke(boundary, request())[0]["status"] == 403


# The ORIGINAL local capability boundary of the Runtime. It is a STRUCTURED
# event sequence, never a text pattern.
DEFERRED_EVENTS = [
    {"type": "intent.detected", "data": {"provider": "runtime_profile", "adapter_id": "realtime_news",
                                         "confidence": 1.0, "status": "deferred"}},
    {"type": "state.transition", "data": {"from": "intent_detecting", "to": "capability_boundary",
                                          "reason": "realtime_news"}},
    {"type": "response.delta", "data": {"text": DEFERRED_MESSAGE}},
    {"type": "response.done", "data": {"status": "done"}},
]


def observation(root, sequence=1):
    return json.loads((root / f"private/chat-observation-{sequence}.json").read_text())


def test_local_deferred_sequence_is_never_a_model_stream_and_closes_the_paid_lane(tmp_path):
    tmp_path.chmod(0o700)
    boundary, calls = setup_boundary(tmp_path, events=DEFERRED_EVENTS)
    permit(tmp_path)
    assert invoke(boundary, request())[0]["status"] == 200
    fact = observation(tmp_path)
    assert fact["deferredStatus"] == "deferred"
    assert fact["done"] is True and fact["deltaCharacters"] > 0
    assert fact["paidStopped"] is True
    # The FIRST deferred turn closes every later admission.
    permit(tmp_path, 2)
    assert invoke(boundary, request(2))[0]["status"] == 403
    assert len(calls) == 1


def test_model_text_equal_to_the_deferred_message_is_not_a_local_response(tmp_path):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path, events=[
        {"type": "response.delta", "data": {"text": DEFERRED_MESSAGE}},
        {"type": "response.done", "data": {}},
    ])
    permit(tmp_path)
    invoke(boundary, request())
    fact = observation(tmp_path)
    assert fact["deferredStatus"] is None
    assert fact["paidStopped"] is False
    assert fact["deltaCharacters"] == len(DEFERRED_MESSAGE)


def test_attribution_event_of_another_request_fails_closed(tmp_path):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path, events=[
        {"type": "intent.detected", "request_id": "foreign",
         "data": {"provider": "runtime_profile", "adapter_id": "realtime_news", "status": "deferred"}},
        {"type": "response.delta", "data": {"text": "text"}},
        {"type": "response.done", "data": {}},
    ])
    permit(tmp_path)
    invoke(boundary, request())
    fact = observation(tmp_path)
    assert fact["invalidStream"] is True
    assert fact["deferredStatus"] is None
    assert fact["paidStopped"] is True


def test_unknown_deferred_attribution_fails_closed(tmp_path):
    tmp_path.chmod(0o700)
    boundary, _ = setup_boundary(tmp_path, events=[
        {"type": "intent.detected",
         "data": {"provider": "foreign-provider", "adapter_id": "realtime_news", "status": "deferred"}},
        {"type": "response.delta", "data": {"text": "text"}},
        {"type": "response.done", "data": {}},
    ])
    permit(tmp_path)
    invoke(boundary, request())
    fact = observation(tmp_path)
    assert fact["deferredStatus"] == "unknown_attribution"
    assert fact["paidStopped"] is True


def build_scope(method, path, headers=()):
    return {
        "type": "http",
        "asgi": {"version": "3.0", "spec_version": "2.3"},
        "http_version": "1.1",
        "method": method,
        "scheme": "http",
        "path": path,
        "raw_path": path.encode(),
        "query_string": b"",
        "root_path": "",
        "headers": list(headers),
        "client": ("127.0.0.1", 51234),
        "server": ("127.0.0.1", 17861),
    }


def call(boundary, method, path, payload=None):
    body = json.dumps(payload).encode() if payload is not None else b""
    sent = []

    delivered = {"body": False}
    connected = asyncio.Event()

    async def receive():
        # The body is delivered ONCE. Every later receive waits for a client
        # that stays connected: an early disconnect would cancel the
        # response before its body is sent.
        if not delivered["body"]:
            delivered["body"] = True
            return {"type": "http.request", "body": body, "more_body": False}
        await connected.wait()
        return {"type": "http.disconnect"}

    async def send(message):
        sent.append(message)

    asyncio.run(boundary(build_scope(method, path), receive, send))
    status, chunks = None, []
    for message in sent:
        if message["type"] == "http.response.start":
            status = message.get("status")
        elif message["type"] == "http.response.body":
            chunks.append(message.get("body", b""))
    return status, b"".join(chunks)


def build_real_boundary(tmp_path, monkeypatch, answers):
    """The REAL Runtime route behind the REAL preview observer.

    The llm_direct boundary receives a LOCAL http stub only: no network, no
    Provider, no credential, no media. The call counter proves whether the
    model was really reached.
    """
    import httpx

    (tmp_path / "private").mkdir(mode=0o700)
    monkeypatch.setattr(runtime_app_module.pi_sidecar_client, "health",
                        lambda: (_ for _ in ()).throw(PiSidecarError("sidecar down")))
    calls = []

    def handler(request):
        calls.append(json.loads(request.content.decode("utf-8")))
        text = answers[min(len(calls) - 1, len(answers) - 1)]
        stream = ("data: " + json.dumps({"choices": [{"delta": {"content": text}}]}, ensure_ascii=False)
                  + "\n\ndata: [DONE]\n\n")
        return httpx.Response(200, content=stream.encode("utf-8"),
                              headers={"content-type": "text/event-stream"})

    transport = httpx.MockTransport(handler)
    original_provider = provider_factory.LLMDirectProvider

    def local_provider(model_provider=None):
        return original_provider(model_provider=model_provider,
                                 client_factory=lambda: httpx.Client(transport=transport))

    monkeypatch.setattr(provider_factory, "LLMDirectProvider", local_provider)

    def synthetic_config(body, *, session_id=None, request_id=None):
        return {"provider": "llm_direct", "llmProviderId": "selected", "model": "unchanged",
                "options": {"modelProvider": {"apiKey": "synthetic-local-key",
                                              "baseUrl": "https://local.invalid/v1",
                                              "model": "unchanged"}}}

    monkeypatch.setattr(runtime_app_module, "resolve_core_config", synthetic_config)
    boundary = MODULE.PreviewBoundary(runtime_app_module.app, root=tmp_path, run_id="test-run",
                                      provider_id="selected", model="unchanged")
    status, body = call(boundary, "POST", "/v1/sessions",
                         {"client": "chrome-extension", "metadata": {"source": "test"}})
    assert status == 200
    session_id = json.loads(body)["data"]["session_id"]
    sample = json.loads((REPO_ROOT / "docs/active/project/contracts/samples/page-context-article.json").read_text())
    sample["session_id"] = session_id
    status, body = call(boundary, "POST", "/v1/page/context", sample)
    assert status == 200 and json.loads(body)["data"]["status"] == "accepted"

    def chat(sequence, message, request_id):
        permit_value = {"runId": "test-run", "sequence": sequence, "sessionId": session_id,
                        "intent": "page_qa", "message": message}
        (tmp_path / "private" / "chat-permit.json").write_text(json.dumps(permit_value))
        return call(boundary, "POST", "/v1/chat/stream",
                    {"request_id": request_id, "profile": "chat", "coreProvider": "llm_direct",
                     "llmProviderId": "selected", "model": "unchanged", "session_id": session_id,
                     "intentHint": "page_qa", "message": message})

    return {"calls": calls, "chat": chat, "session_id": session_id}


def test_real_route_and_real_observer_keep_the_model_answer_and_the_local_boundary_apart(tmp_path, monkeypatch):
    tmp_path.chmod(0o700)
    real = build_real_boundary(tmp_path, monkeypatch, ["旅行者一号达到了里程碑。", DEFERRED_MESSAGE])
    calls, chat = real["calls"], real["chat"]

    # 1. The question about the BOUND page reaches the model stub.
    status, _ = chat(1, "根据当前新闻，旅行者一号达到了什么里程碑？只依据本页回答。", "request-1")
    assert status == 200
    assert len(calls) == 1
    assert any(str(message.get("content", "")).startswith("PAGE_CONTEXT:") for message in calls[0]["messages"])
    fact = observation(tmp_path, 1)
    assert fact["deferredStatus"] is None
    assert fact["done"] is True and fact["deltaCharacters"] > 0
    assert fact["paidStopped"] is False

    # 2. The SAME text produced by the model is NOT a local boundary.
    status, _ = chat(2, "根据当前新闻，旅行者一号达到了什么里程碑？只依据本页回答。", "request-2")
    assert status == 200
    assert len(calls) == 2
    fact = observation(tmp_path, 2)
    assert fact["deferredStatus"] is None
    assert fact["deltaCharacters"] == len(DEFERRED_MESSAGE)
    assert fact["paidStopped"] is False

    # 3. A REAL live capability request never reaches the model stub.
    status, _ = chat(3, "根据当前页面，请实时查询北京天气", "request-3")
    assert status == 200
    assert len(calls) == 2
    fact = observation(tmp_path, 3)
    assert fact["deferredStatus"] == "deferred"
    assert fact["paidStopped"] is True

    # 4. The deferred turn closed every later admission.
    status, _ = chat(4, "根据当前新闻，旅行者一号达到了什么里程碑？只依据本页回答。", "request-4")
    assert status == 403
    assert len(calls) == 2
    refusal = json.loads((tmp_path / "private/chat-observation-refusal.json").read_text())
    assert refusal["code"] == "chat_stopped"


def test_real_route_never_releases_a_real_capability_behind_a_page_topic(tmp_path, monkeypatch):
    tmp_path.chmod(0o700)
    real = build_real_boundary(tmp_path, monkeypatch, ["synthetic answer"])
    calls, chat = real["calls"], real["chat"]

    # A REAL capability request behind the topic of the bound page: the
    # model stub is never reached and the turn stays a local boundary.
    status, _ = chat(1, "根据当前新闻，帮我生成PPT", "request-1")
    assert status == 200
    assert len(calls) == 0
    fact = observation(tmp_path, 1)
    assert fact["deferredStatus"] == "deferred"
    assert fact["paidStopped"] is True

    # The same page topic without the capability request still reaches the
    # model: the refusal was the capability, not the topic.
    status, _ = chat(2, "根据当前新闻，旅行者一号达到了什么里程碑？只依据本页回答。", "request-2")
    assert status == 403
    assert len(calls) == 0
    refusal = json.loads((tmp_path / "private/chat-observation-refusal.json").read_text())
    assert refusal["code"] == "chat_stopped"


def test_real_route_never_releases_a_code_request_behind_a_page_topic(tmp_path, monkeypatch):
    tmp_path.chmod(0o700)
    real = build_real_boundary(tmp_path, monkeypatch, ["synthetic answer"])
    calls, chat = real["calls"], real["chat"]

    status, _ = chat(1, "只依据本页新闻，帮我改代码", "request-1")
    assert status == 200
    assert len(calls) == 0
    fact = observation(tmp_path, 1)
    assert fact["deferredStatus"] == "deferred"
    assert fact["paidStopped"] is True


# The child program of the standalone control.  It runs through the APPROVED
# guarded entry of the coordinator, inside the control root that the PARENT
# created and owns: the observer test still isolates BEFORE the app is
# imported and the ambient decoy is never trusted as the owner.
CHILD_STANDALONE = """
import os, sys
from pathlib import Path
sys.path.insert(0, "services/local-runtime")
sys.path.insert(0, "services/local-runtime/tests")
sys.path.insert(0, "scripts/stage_b_b5_3/test")
control = Path(os.environ["NAVIA_TEST_CONTROL_ROOT"])
# The standalone script mode has NO canonical conftest: the owner is the
# qualified guard's own declaration, which lives inside the parent's owned
# control root.  The default repository database is never touched.
import test_web_preview_runtime as module
record = module.RUNTIME_ISOLATION
assert record["owner"] == "guard", record
import navia_runtime.app as app_module
actual = str(app_module.settings_store.db_path)
default = os.path.abspath("services/local-runtime/.navia/navia.sqlite3")
assert actual != default, actual
assert actual.startswith(str(control)), actual
assert type(app_module.vision_secret_store).__name__ == "MemorySecretStore", type(app_module.vision_secret_store).__name__
print("owned-root-bound")
"""


def test_the_standalone_observer_run_binds_an_owned_root_and_never_touches_the_default_database() -> None:
    """The standalone script mode has NO canonical conftest.

    The observer test still isolates BEFORE the app is imported, an ambient
    decoy is never trusted as the owner and the default repository database
    is never touched.
    """
    holder: dict = {}
    completed = run_isolated_child(kind="code", payload=CHILD_STANDALONE, tail=[],
        orig_argv=["-B", "-c", "observer-standalone"], cwd=REPO_ROOT, label="observer-standalone",
        control_root_out=holder)
    assert completed.returncode == 0, completed.stdout + completed.stderr
    assert "owned-root-bound" in completed.stdout, completed.stdout
    assert not os.path.exists(holder["path"]), holder["path"]


def test_this_module_and_the_imported_app_share_one_database_owner() -> None:
    """The declaration and the ACTUAL owner of the app are the same path."""
    declared = os.environ["NAVIA_DB_PATH"]
    assert str(runtime_app_module.settings_store.db_path) == declared
