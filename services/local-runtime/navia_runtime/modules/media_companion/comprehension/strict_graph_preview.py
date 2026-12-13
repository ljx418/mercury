"""One task-scoped C3 route installed by the owned H-PREVIEW parent."""

from __future__ import annotations

import hashlib
import hmac
import os
import re
import socket
import struct
import threading
from datetime import UTC, datetime

import httpx

from .concept_graph_contracts import strict_json_bytes
from .service import recipient_snapshot
from .synthesis import DeepSeekStrictGroundedSynthesisProvider


STRICT_PREVIEW_PROVIDER_ID = "hpreview-deepseek-graph"
_CONFIG = {"id": STRICT_PREVIEW_PROVIDER_ID, "model": "deepseek-flash", "baseUrl": "https://api.deepseek.com"}
_SOURCE_PREFIX = "portal:bilibili:BV1HTbi6LERi:"
_MAX_MESSAGE = 4096


class StrictGraphPreview:
    """No HTTP authority surface, and no restoration of an in-memory grant."""

    def __init__(self, scope_json: str, service, store) -> None:
        if len(scope_json.encode()) > _MAX_MESSAGE:
            raise ValueError("Invalid strict graph preview scope.")
        scope = strict_json_bytes(scope_json.encode())
        recipient = recipient_snapshot(DeepSeekStrictGroundedSynthesisProvider(dict(_CONFIG)))
        if (not isinstance(scope, dict) or set(scope) != {"runId", "stopAtMs", "recipient", "synthesisRecipientSha256"}
                or not isinstance(scope["runId"], str) or not re.fullmatch(r"gc-b6b-[0-9]{8}T[0-9]{6}Z", scope["runId"])
                or not isinstance(scope["synthesisRecipientSha256"], str)
                or not re.fullmatch(r"[a-f0-9]{64}", scope["synthesisRecipientSha256"])
                or scope["synthesisRecipientSha256"] == recipient["providerConfigSha256"]
                or type(scope["stopAtMs"]) is not int or scope["recipient"] != recipient):
            raise ValueError("Invalid strict graph preview scope.")
        self._expires_at = datetime.fromtimestamp(scope["stopAtMs"] / 1000, UTC)
        if not 0 < (self._expires_at - datetime.now(UTC)).total_seconds() <= 3600:
            raise ValueError("Invalid strict graph preview window.")
        self._run_id = scope["runId"]
        self._synthesis_recipient_sha256 = scope["synthesisRecipientSha256"]
        self._service = service
        self._store = store
        self._recipient = recipient
        self._lock = threading.Lock()
        self._key: str | None = None
        self._post_digest: bytes | None = None
        self._task: str | None = None
        self._expected: dict | None = None

    def install(self, message: bytes) -> None:
        if len(message) > _MAX_MESSAGE:
            raise ValueError("Invalid strict graph preview handoff.")
        value = strict_json_bytes(message)
        if (not isinstance(value, dict) or set(value) != {
                "runId", "expectedInput", "synthesisRecipientSha256", "apiKey", "postApprovalToken"}
                or value["runId"] != self._run_id or not isinstance(value["expectedInput"], dict)
                or value["synthesisRecipientSha256"] != self._synthesis_recipient_sha256
                or not isinstance(value["postApprovalToken"], str)
                or not re.fullmatch(r"[a-f0-9]{64}", value["postApprovalToken"])
                or not isinstance(value["apiKey"], str) or not re.fullmatch(r"sk-[A-Za-z0-9_-]{16,256}", value["apiKey"])):
            raise ValueError("Invalid strict graph preview handoff.")
        expected = value["expectedInput"]
        task = expected.get("taskId")
        if (not isinstance(task, str) or not re.fullmatch(r"media_task_[a-f0-9]{32}", task)
                or not isinstance(expected.get("sourceIdentity"), str)
                or not expected["sourceIdentity"].startswith(_SOURCE_PREFIX)
                or type(expected.get("taskRevision")) is not int
                or self._service.expected_input(task) != expected):
            raise ValueError("The graph preview task is not the owned primary publication.")
        with self._lock:
            if self._key is not None:
                raise ValueError("The graph preview handoff is already consumed.")
            self._store.authorize_strict_concept_route(
                task, source_identity=expected["sourceIdentity"], generation_id=expected["semanticGenerationId"],
                evidence_sha256=expected["evidenceCatalogSha256"], derivative_sha256=expected["derivativeSha256"],
                synthesis_recipient_sha256=value["synthesisRecipientSha256"], recipient=self._recipient,
                expires_at=self._expires_at,
            )
            self._key = value["apiKey"]
            self._post_digest = hashlib.sha256(value["postApprovalToken"].encode()).digest()
            self._task = task
            self._expected = dict(expected)

    def consume_post(self, task: str, token: str | None, body) -> bool:
        """Require the browser operator's one-shot release, not just an extension session."""
        if not isinstance(token, str) or not re.fullmatch(r"[a-f0-9]{64}", token) or not isinstance(body, dict):
            return False
        confirmation = body.get("confirmation")
        if (not isinstance(confirmation, dict) or body.get("consent") is not True
                or body.get("policyId") != "concept-graph-grounded-v1"
                or confirmation.get("purposeId") != "concept-graph-grounded-v1"
                or confirmation.get("recipientConfigSha256") != self._recipient["providerConfigSha256"]):
            return False
        with self._lock:
            if (self._post_digest is None or self._task != task or self._expected != body.get("expected")
                    or datetime.now(UTC) >= self._expires_at
                    or not hmac.compare_digest(self._post_digest, hashlib.sha256(token.encode()).digest())):
                return False
            self._post_digest = None
            return True

    def configuration(self, recipient: dict) -> dict | None:
        with self._lock:
            if self._key is None or recipient != self._recipient or datetime.now(UTC) >= self._expires_at:
                return None
            return dict(self._recipient)

    def adapter(self, recipient: dict) -> DeepSeekStrictGroundedSynthesisProvider | None:
        with self._lock:
            if self._key is None or recipient != self._recipient or datetime.now(UTC) >= self._expires_at:
                return None
            adapter = DeepSeekStrictGroundedSynthesisProvider({**_CONFIG, "apiKey": self._key})
            adapter.async_client_factory = lambda timeout: httpx.AsyncClient(
                timeout=timeout, follow_redirects=False, trust_env=False,
            )
            return adapter

    def start(self, fd: int, *, parent_pid: int) -> None:
        """Accept one bounded message over the inherited Unix socket and close it."""
        channel = socket.socket(fileno=fd)
        try:
            if channel.family != socket.AF_UNIX or channel.getsockopt(socket.SOL_SOCKET, socket.SO_TYPE) != socket.SOCK_STREAM:
                raise ValueError("Invalid strict graph preview channel.")
            pid, uid, _ = struct.unpack("3i", channel.getsockopt(socket.SOL_SOCKET, socket.SO_PEERCRED, 12))
            if (pid, uid) != (parent_pid, os.getuid()):
                raise ValueError("Invalid strict graph preview owner.")
        except Exception:
            channel.close()
            raise
        threading.Thread(target=self._receive, args=(channel,), daemon=True).start()

    def _receive(self, channel: socket.socket) -> None:
        with channel:
            ok = False
            try:
                data = bytearray()
                while len(data) < _MAX_MESSAGE and b"\n" not in data:
                    remaining = (self._expires_at - datetime.now(UTC)).total_seconds()
                    if remaining <= 0:
                        break
                    channel.settimeout(remaining)
                    chunk = channel.recv(_MAX_MESSAGE - len(data))
                    if not chunk:
                        break
                    data.extend(chunk)
                if data.endswith(b"\n") and data.count(b"\n") == 1:
                    self.install(bytes(data[:-1]))
                    ok = True
            except (OSError, TypeError, ValueError, KeyError, RuntimeError):
                pass  # Only a safe boolean crosses the channel; no credential or payload is logged.
            try:
                channel.sendall(b'{"installed":true}\n' if ok else b'{"installed":false}\n')
            except OSError:
                pass
