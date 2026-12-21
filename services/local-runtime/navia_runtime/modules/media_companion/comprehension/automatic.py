from __future__ import annotations

import json
import os
import re
import threading
from pathlib import Path
from typing import Any

from .service import MediaComprehensionService

# The persisted opt-in is a single preference of ONE verified extension app.
# It never carries a credential, an endpoint, a recipient body or any evidence:
# only the mode, the already-verified provider-config digest and the origin.
SCHEMA_VERSION = "v3-media-automatic-reading-preference/v1"
PREFERENCE_FILENAME = "automatic-reading.json"
EXTENSION_ORIGIN_ENV = "NAVIA_LOCAL_FILES_EXTENSION_ID"
MODES = ("manual", "local", "auto")
_EXTENSION_ID = re.compile(r"^[a-p]{32}$")
_SHA256 = re.compile(r"[a-f0-9]{64}$")


def verified_extension_origin(value: Any) -> str | None:
    """The ONE fixed extension app whose origin this preference may belong to."""

    if not isinstance(value, str):
        return None
    candidate = value.strip()
    if candidate.startswith("chrome-extension://"):
        candidate = candidate[len("chrome-extension://"):]
    if not _EXTENSION_ID.fullmatch(candidate):
        return None
    return f"chrome-extension://{candidate}"


class AutomaticReading:
    """The per-origin opt-in for automatic comprehension, and its single-shot queue.

    Authorization is never cached: the preference is re-read and the current
    recipient re-verified at EXECUTION time, so a revoked opt-in or a changed
    provider configuration stops the queued work before any Provider call.
    There is no historical sweep and no retry: one queued item is attempted at
    most once, and a refusal is a refusal.
    """

    def __init__(
        self, root: Path, service: MediaComprehensionService, *, extension_origin: str | None = None,
        on_published=None,
    ) -> None:
        self._root = Path(root)
        self._service = service
        self._on_published = on_published
        self._origin = verified_extension_origin(extension_origin) or verified_extension_origin(
            os.environ.get(EXTENSION_ORIGIN_ENV)
        )
        self._condition = threading.Condition(threading.Lock())
        self._writes = threading.Lock()
        self._queue: list[tuple[str, int, str]] = []
        self._pending: set[tuple[str, int]] = set()
        self._active = False
        self._worker: threading.Thread | None = None

    @property
    def extension_origin(self) -> str | None:
        return self._origin

    # ------------------------------------------------------------------
    # preference
    # ------------------------------------------------------------------
    def _path(self) -> Path:
        return self._root / PREFERENCE_FILENAME

    def _read_preference(self) -> dict[str, Any] | None:
        if self._origin is None:
            return None
        try:
            raw = self._path().read_bytes()
        except OSError:
            return None
        try:
            value = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, ValueError):
            return None
        if not isinstance(value, dict) or value.get("schemaVersion") != SCHEMA_VERSION:
            return None
        if value.get("extensionOrigin") != self._origin:
            # A preference of another origin is never adopted and never rewritten.
            return None
        mode = value.get("mode")
        digest = value.get("providerConfigSha256")
        if mode not in MODES:
            return None
        if mode == "auto":
            if not isinstance(digest, str) or not _SHA256.fullmatch(digest):
                return None
        elif digest is not None:
            return None
        return {"mode": mode, "providerConfigSha256": digest}

    def _write_preference(self, mode: str, digest: str | None) -> None:
        payload = {
            "schemaVersion": SCHEMA_VERSION,
            "extensionOrigin": self._origin,
            "mode": mode,
            "providerConfigSha256": digest,
        }
        data = json.dumps(payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
        self._root.mkdir(parents=True, exist_ok=True, mode=0o700)
        path = self._path()
        temporary = path.with_name(path.name + ".tmp")
        descriptor = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_TRUNC | os.O_NOFOLLOW, 0o600)
        try:
            view = memoryview(data)
            while view:
                view = view[os.write(descriptor, view):]
            os.fsync(descriptor)
        finally:
            os.close(descriptor)
        os.replace(temporary, path)
        directory = os.open(self._root, os.O_RDONLY)
        try:
            os.fsync(directory)
        finally:
            os.close(directory)

    def get(self) -> dict[str, Any]:
        preference = self._read_preference()
        if preference is None:
            return {"mode": "manual", "providerConfigSha256": None, "configured": False}
        return {
            "mode": preference["mode"],
            "providerConfigSha256": preference["providerConfigSha256"],
            "configured": True,
        }

    def set(self, mode: str, digest: str | None = None) -> dict[str, Any]:
        if mode not in MODES:
            raise ValueError("unsupported automatic reading mode")
        if self._origin is None:
            raise ValueError("no verified extension origin")
        if digest is not None and (not isinstance(digest, str) or not _SHA256.fullmatch(digest)):
            raise ValueError("invalid provider configuration digest")
        stored: str | None = None
        if mode == "auto":
            recipient = self._current_recipient()
            if digest is None or recipient is None or recipient.get("providerConfigSha256") != digest:
                raise ValueError("the authorized recipient is not the current recipient")
            stored = digest
        with self._writes:
            self._write_preference(mode, stored)
            return self.get()

    # ------------------------------------------------------------------
    # authorization and execution
    # ------------------------------------------------------------------
    def _current_recipient(self) -> dict[str, str] | None:
        try:
            recipient = self._service._synthesis_recipient()
        except Exception:  # noqa: BLE001 - an unreadable recipient is never an authorization
            return None
        if not isinstance(recipient, dict):
            return None
        digest = recipient.get("providerConfigSha256")
        if not isinstance(digest, str) or not _SHA256.fullmatch(digest):
            return None
        return recipient

    def _authorized_digest(self) -> str | None:
        """The digest authorized RIGHT NOW by the persisted opt-in, or None."""

        preference = self._read_preference()
        if preference is None or preference["mode"] != "auto":
            return None
        digest = preference["providerConfigSha256"]
        recipient = self._current_recipient()
        if recipient is None or recipient.get("providerConfigSha256") != digest:
            return None
        return digest

    def pending(self, task_id: str, revision: int) -> bool:
        with self._condition:
            return (task_id, revision) in self._pending

    def schedule(self, task_id: str, revision: int, *, expected_digest: str | None = None) -> bool:
        if not isinstance(task_id, str) or not task_id.strip() or type(revision) is not int:
            return False
        digest = self._authorized_digest()
        if digest is None or (expected_digest is not None and digest != expected_digest):
            return False
        key = (task_id, revision)
        with self._condition:
            if key in self._pending:
                return False
            self._pending.add(key)
            self._queue.append((*key, digest))
            if self._worker is None or not self._worker.is_alive():
                self._worker = threading.Thread(
                    target=self._run, name="navia-automatic-reading", daemon=True,
                )
                try:
                    self._worker.start()
                except RuntimeError:
                    self._worker = None
                    self._queue.pop()
                    self._pending.discard(key)
                    return False
            self._condition.notify_all()
        return True

    def _run(self) -> None:
        while True:
            with self._condition:
                if not self._queue:
                    self._worker = None
                    self._condition.notify_all()
                    return
                task_id, revision, digest = self._queue.pop(0)
                self._active = True
            try:
                self._execute(task_id, revision, digest)
            except Exception:  # noqa: BLE001 - a refusal is final; never a retry, never a detail
                pass
            finally:
                with self._condition:
                    self._pending.discard((task_id, revision))
                    self._active = False
                    self._condition.notify_all()

    def _execute(self, task_id: str, revision: int, digest: str) -> None:
        if digest != self._authorized_digest():
            return
        try:
            status = self._service.synthesis_status(task_id, revision)
        except Exception:  # noqa: BLE001
            return
        if not isinstance(status, dict) or status.get("state") != "eligible":
            return
        recipient = status.get("recipient")
        if not isinstance(recipient, dict) or recipient.get("providerConfigSha256") != digest or self._authorized_digest() != digest:
            return
        try:
            self._service.synthesize(
                task_id, revision, True, "structured",
                automatic=True, provider_config_sha256=digest,
            )
            if self._on_published:
                self._on_published(task_id, revision)
        except Exception:  # noqa: BLE001 - one attempt, no replay
            return

    def busy(self) -> bool:
        with self._condition:
            return bool(self._queue) or self._active

    def wait_idle(self, timeout: float = 5.0) -> bool:
        with self._condition:
            return self._condition.wait_for(lambda: not self._queue and not self._active, timeout)
