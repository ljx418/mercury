"""Private preview request boundary; the original Runtime app still owns auth/API."""
import json
import logging
import os
from pathlib import Path
import stat
import time
from datetime import datetime

RUNTIME_LOGGER = "navia_runtime.modules.agent_loop.runtime.llm_direct_provider"
# The events that ATTRIBUTE a turn. They are only believed when they carry
# the session and the request of the turn that is observed.
ATTRIBUTION_EVENT_TYPES = frozenset({"intent.detected", "state.transition"})
# The Runtime reports its own local capability boundary with this provider.
DEFERRED_EVENT_PROVIDER = "runtime_profile"
ERROR_FAMILIES = {"ConnectError", "ConnectTimeout", "ReadTimeout", "WriteTimeout", "PoolTimeout",
                  "RemoteProtocolError", "LocalProtocolError", "ProxyError", "SSLError", "RuntimeError", "ValueError", "KeyError"}


class _RuntimeSignalHandler(logging.Handler):
    def __init__(self, boundary):
        super().__init__()
        self.boundary = boundary

    def emit(self, record):
        if record.name != RUNTIME_LOGGER or type(record.args) is not tuple:
            return
        signal = None
        if record.msg == "LLM provider rejected request: status=%s type=%s code=%s" and len(record.args) == 3:
            status = record.args[0]
            if type(status) is int and 100 <= status <= 599:
                signal = {"httpStatus": status, "errorFamily": None}
        elif record.msg == "LLM provider call failed: %s" and len(record.args) == 1:
            name = record.args[0]
            signal = {"httpStatus": None, "errorFamily": name if type(name) is str and name in ERROR_FAMILIES else "UNKNOWN"}
        if signal is None or len(self.boundary.runtime_signals) >= 6:
            return
        self.boundary.runtime_signals.append(signal)
        try:
            self.boundary._record("runtime-signals", {
                "schemaVersion": "navia-preview-runtime-log-signals/v1", "runId": self.boundary.run_id,
                "signals": self.boundary.runtime_signals,
            })
        except Exception:
            self.boundary.diagnostic_unavailable = True
            self.boundary.stopped = True


class PreviewBoundary:
    def __init__(self, app, *, root, run_id, provider_id, model, maximum=6, deadline_utc=None):
        self.root = Path(root)
        info = self.root.lstat()
        if (not stat.S_ISDIR(info.st_mode) or self.root.resolve() != self.root
                or info.st_uid != os.getuid() or info.st_mode & 0o077):
            raise ValueError("preview_root_refused")
        self.private = self.root / "private"
        info = self.private.lstat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or info.st_mode & 0o077:
            raise ValueError("preview_private_refused")
        if not isinstance(maximum, int) or isinstance(maximum, bool) or not 1 <= maximum <= 6:
            raise ValueError("preview_budget_refused")
        self.app, self.run_id = app, run_id
        self.provider_id, self.model, self.maximum = provider_id, model, maximum
        self.admitted = 0
        self.request_ids = set()
        self.stopped = False
        self.in_flight = False
        self.refusals = 0
        self.runtime_signals = []
        self.diagnostic_unavailable = False
        self._runtime_handler = None
        self.deadline = None
        from navia_runtime.contracts import AgentEventType
        self.event_types = {item.value for item in AgentEventType}
        if deadline_utc is not None:
            if not isinstance(deadline_utc, str) or not deadline_utc.endswith("Z"):
                raise ValueError("preview_deadline_refused")
            self.deadline = datetime.fromisoformat(deadline_utc[:-1] + "+00:00").timestamp()

    def _read_permit(self):
        fd = os.open(self.private / "chat-permit.json", os.O_RDONLY | os.O_NOFOLLOW)
        try:
            if self.stopped or self.in_flight or (self.deadline is not None and time.time() >= self.deadline):
                raise ValueError("preview_stopped")
            info = os.fstat(fd)
            if not stat.S_ISREG(info.st_mode) or info.st_uid != os.getuid() or info.st_size > 16384:
                raise ValueError("preview_permit_refused")
            with os.fdopen(fd, "r", encoding="utf-8", closefd=False) as stream:
                return json.load(stream)
        finally:
            os.close(fd)

    def _record(self, sequence, value):
        target = self.private / f"chat-observation-{sequence}.json"
        temporary = target.with_suffix(".tmp")
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        try:
            with os.fdopen(fd, "w", encoding="utf-8", closefd=False) as stream:
                json.dump(value, stream, separators=(",", ":"))
                stream.flush()
                os.fsync(fd)
            os.replace(temporary, target)
        finally:
            os.close(fd)

    async def _reject(self, send, status=403, *, reason=None, checks=None):
        if reason is not None:
            self.stopped = True
            self.refusals += 1
            if self.refusals <= 32:
                self._record("refusal", {"schemaVersion": "navia-web-chat-refusal/v1", "runId": self.run_id,
                                          "sequence": self.admitted + 1, "code": reason,
                                          "checks": checks, "count": self.refusals})
        await send({"type": "http.response.start", "status": status,
                    "headers": [(b"content-type", b"application/json")]})
        await send({"type": "http.response.body", "body": b'{"ok":false,"error":{"code":"preview_request_not_admitted"}}'})

    async def __call__(self, scope, receive, send):
        if scope["type"] == "lifespan":
            try:
                return await self.app(scope, receive, send)
            finally:
                if self._runtime_handler is not None:
                    logging.getLogger(RUNTIME_LOGGER).removeHandler(self._runtime_handler)
                    self._runtime_handler.close()
        if scope["type"] == "websocket":
            return await send({"type": "websocket.close", "code": 1008})
        if scope["type"] != "http":
            raise ValueError("preview_scope_refused")
        method, path = scope.get("method"), scope.get("path", "")
        if path.startswith(("/v1/media/", "/v2/media/")):
            return await self._reject(send)
        allowed_writes = {"/v1/companion/sessions", "/v1/page/context", "/v1/sessions",
                          "/v1/chat/sessions", "/v1/chat/stream"}
        if method not in {"GET", "HEAD", "OPTIONS"} and path not in allowed_writes:
            return await self._reject(send)
        if method != "POST" or path != "/v1/chat/stream":
            return await self.app(scope, receive, send)

        body = bytearray()
        while True:
            message = await receive()
            if message["type"] != "http.request":
                return await self._reject(send, reason="chat_body_invalid")
            body.extend(message.get("body", b""))
            if len(body) > 65536:
                return await self._reject(send, 413, reason="chat_body_invalid")
            if not message.get("more_body", False):
                break
        checks = None
        try:
            value, permit = json.loads(body), self._read_permit()
            if not isinstance(value, dict) or not isinstance(permit, dict):
                raise ValueError("preview_shape_refused")
            if set(permit) != {"runId", "sequence", "sessionId", "intent", "message"}:
                raise ValueError("preview_permit_shape_refused")
            sequence = permit["sequence"]
            request_id = value.get("request_id")
            checks = {
                "profileMatched": value.get("profile") == "chat" and value.get("coreProvider") == "llm_direct",
                "selectionMatched": value.get("llmProviderId") == self.provider_id and value.get("model") == self.model,
                "contextMatched": value.get("session_id") == permit["sessionId"] and value.get("intentHint") == permit["intent"] and value.get("message") == permit["message"],
            }
            if (type(sequence) is not int or sequence != self.admitted + 1 or sequence > self.maximum
                    or permit["runId"] != self.run_id
                    or not isinstance(request_id, str) or not 1 <= len(request_id) <= 128
                    or request_id in self.request_ids
                    or not all(checks.values())
                    or not isinstance(permit["message"], str) or not 1 <= len(permit["message"]) <= 8192
                    or permit["intent"] not in {"summarize_page", "page_qa"}):
                raise ValueError("preview_request_refused")
            fd = os.open(self.private / f"chat-permit-{sequence}.used", os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
            os.close(fd)
        except (OSError, ValueError, TypeError, KeyError) as error:
            code = {"preview_stopped": "chat_stopped", "preview_shape_refused": "chat_shape_invalid",
                    "preview_request_refused": "chat_request_mismatch"}.get(str(error), "chat_permit_invalid")
            return await self._reject(send, reason=code, checks=checks)

        self.admitted += 1
        self.in_flight = True
        self.request_ids.add(request_id)
        fact = {"schemaVersion": "navia-web-chat-observation/v2", "runId": self.run_id,
                "sequence": sequence, "phase": "forwarded", "httpStatus": None,
                "done": False, "error": False, "fallback": False, "deferredStatus": None,
                "deltaCharacters": 0, "invalidStream": False, "providerHttpAttempts": "UNKNOWN", "errorCode": None}
        try:
            self._record(sequence, fact)
        except BaseException:
            self.stopped = True
            self.in_flight = False
            raise
        first = True
        buffer = bytearray()
        frame_lines = []
        stream_bytes = 0

        async def replay_receive():
            nonlocal first
            if first:
                first = False
                return {"type": "http.request", "body": bytes(body), "more_body": False}
            return await receive()

        def consume_frame():
            try:
                event_lines = [line[6:].strip() for line in frame_lines if line.startswith(b"event:")]
                data_lines = [line[5:].strip() for line in frame_lines if line.startswith(b"data:")]
                if (len(event_lines) != 1 or len(data_lines) != 1
                        or any(not line.startswith((b"event:", b"data:", b":")) for line in frame_lines)):
                    raise ValueError("invalid_frame")
                event = json.loads(data_lines[0])
                data = event.get("data", {})
                kind = event.get("type")
                if not isinstance(data, dict) or kind not in self.event_types or event_lines[0].decode("utf-8") != kind:
                    raise ValueError("invalid_event")
                if kind in {"response.delta", "response.done", "error"} and (
                        event.get("session_id") != permit["sessionId"] or event.get("request_id") != request_id):
                    fact["invalidStream"] = True
                    return
                if kind in ATTRIBUTION_EVENT_TYPES and (
                        event.get("session_id") != permit["sessionId"] or event.get("request_id") != request_id):
                    # An attribution event of ANOTHER session or request can
                    # never attribute THIS turn. Unknown attribution fails
                    # closed.
                    fact["invalidStream"] = True
                    return
                if kind == "intent.detected" and data.get("status") == "deferred":
                    # The local capability boundary is a STRUCTURED Runtime
                    # event. The answer TEXT is never scanned: the same text
                    # produced by a real model is not a local response.
                    fact["deferredStatus"] = ("deferred" if data.get("provider") == DEFERRED_EVENT_PROVIDER
                                              else "unknown_attribution")
                if kind == "state.transition" and data.get("to") == "capability_boundary" \
                        and fact["deferredStatus"] is None:
                    fact["deferredStatus"] = "deferred"
                if kind == "response.done":
                    fact["done"] = True
                if kind == "error":
                    fact["error"] = True
                    code = data.get("code")
                    fact["errorCode"] = code if code in {
                        "llm_provider_missing", "provider_call_failed", "provider_content_policy_rejected",
                        "provider_secret_unavailable", "provider_secret_missing", "llm_model_invalid"
                    } else "UNKNOWN"
                if isinstance(data, dict):
                    fact["fallback"] |= bool(data.get("fallback"))
                    if kind == "response.delta" and isinstance(data.get("text"), str):
                        fact["deltaCharacters"] += len(data["text"])
            except (ValueError, TypeError, AttributeError):
                fact["invalidStream"] = True

        async def observed_send(message):
            nonlocal stream_bytes
            if message["type"] == "http.response.start":
                status = message.get("status")
                fact["httpStatus"] = status if type(status) is int and 100 <= status <= 599 else None
            elif message["type"] == "http.response.body":
                stream_bytes += len(message.get("body", b""))
                buffer.extend(message.get("body", b""))
                if stream_bytes > 2 * 1024 * 1024:
                    fact["invalidStream"] = True
                    buffer.clear()
                    frame_lines.clear()
                while b"\n" in buffer:
                    line, _, rest = buffer.partition(b"\n")
                    buffer[:] = rest
                    line = line.rstrip(b"\r")
                    if line:
                        frame_lines.append(line)
                    elif frame_lines:
                        consume_frame()
                        frame_lines.clear()
                if not message.get("more_body", False):
                    if buffer or frame_lines:
                        fact["invalidStream"] = True
                    buffer.clear()
                    frame_lines.clear()
                    fact["phase"] = "finished"
            await send(message)

        try:
            # Auth, session identity, Provider resolution and all payloads stay original.
            await self.app(scope, replay_receive, observed_send)
        except BaseException:
            self.stopped = True
            fact["invalidStream"] = True
            raise
        finally:
            if fact["phase"] != "finished":
                fact["invalidStream"] = True
            self.stopped |= not (fact["phase"] == "finished" and fact["httpStatus"] == 200
                                 and fact["done"] and fact["deltaCharacters"] > 0
                                 and not fact["error"] and not fact["fallback"] and not fact["invalidStream"]
                                 and fact["deferredStatus"] is None)
            fact["paidStopped"] = self.stopped
            fact["runtimeDiagnosticUnavailable"] = self.diagnostic_unavailable
            try:
                self._record(sequence, fact)
            except BaseException:
                self.stopped = True
                raise
            finally:
                self.in_flight = False


def create_app():
    root = Path(os.environ["NAVIA_WEB_PREVIEW_ROOT"])
    owner = json.loads((root / "owner.json").read_text())
    selected = json.loads((root / "chat-metadata.json").read_text())
    from navia_runtime.app import app
    boundary = PreviewBoundary(app, root=root, run_id=owner["runId"],
                               provider_id=selected["providerId"], model=selected["model"],
                               deadline_utc=owner["deleteByUtc"])
    boundary._runtime_handler = _RuntimeSignalHandler(boundary)
    logging.getLogger(RUNTIME_LOGGER).addHandler(boundary._runtime_handler)
    return boundary
