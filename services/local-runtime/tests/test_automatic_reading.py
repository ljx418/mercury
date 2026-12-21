from __future__ import annotations

import json
import os
import stat
from threading import Event
from pathlib import Path
from typing import Any

import pytest

from navia_runtime.modules.media_companion.comprehension.automatic import (
    PREFERENCE_FILENAME,
    AutomaticReading,
    verified_extension_origin,
)

ORIGIN = "chrome-extension://" + "a" * 32
DIGEST = "b" * 64
OTHER_DIGEST = "c" * 64
TASK = "media_task_" + "5" * 32


class ServiceDouble:
    def __init__(self, digest: str | None = DIGEST, state: str = "eligible") -> None:
        self.release = Event()
        self.release.set()
        self.digest = digest
        self.state = state
        self.status_calls: list[tuple[str, int]] = []
        self.synthesize_calls: list[dict[str, Any]] = []
        self.status_error: Exception | None = None
        self.synthesize_error: Exception | None = None

    def _synthesis_recipient(self) -> dict[str, str] | None:
        if self.digest is None:
            return None
        return {"providerId": "p", "modelId": "m", "providerConfigSha256": self.digest}

    def synthesis_status(self, task_id: str, expected_revision: int) -> dict[str, Any]:
        assert self.release.wait(3)
        self.status_calls.append((task_id, expected_revision))
        if self.status_error is not None:
            raise self.status_error
        recipient = self._synthesis_recipient() if self.state == "eligible" else None
        return {"state": self.state, "recipient": recipient}

    def synthesize(self, task_id, expected_revision, consent, style="structured", **kwargs):  # noqa: ANN001
        self.synthesize_calls.append({
            "taskId": task_id,
            "revision": expected_revision,
            "consent": consent,
            "style": style,
            **kwargs,
        })
        if self.synthesize_error is not None:
            raise self.synthesize_error
        return {"state": "published"}


def build(tmp_path: Path, service: ServiceDouble | None = None) -> tuple[AutomaticReading, ServiceDouble]:
    service = service or ServiceDouble()
    return AutomaticReading(tmp_path / "prefs", service, extension_origin=ORIGIN), service


def settle(reading: AutomaticReading) -> None:
    assert reading.wait_idle(5.0)
    assert not reading.busy()


def test_verified_extension_origin_accepts_only_one_fixed_extension_app():
    assert verified_extension_origin(ORIGIN) == ORIGIN
    assert verified_extension_origin("a" * 32) == ORIGIN
    assert verified_extension_origin("chrome-extension://" + "A" * 32) is None
    assert verified_extension_origin("https://example.com") is None
    assert verified_extension_origin(None) is None


def test_default_is_manual_and_unconfigured(tmp_path: Path):
    reading, _ = build(tmp_path)
    assert reading.get() == {"mode": "manual", "providerConfigSha256": None, "configured": False}


def test_auto_requires_the_current_verified_recipient_digest(tmp_path: Path):
    reading, _ = build(tmp_path)
    with pytest.raises(ValueError):
        reading.set("auto", OTHER_DIGEST)
    with pytest.raises(ValueError):
        reading.set("auto", None)
    with pytest.raises(ValueError):
        reading.set("auto", "not-a-digest")
    with pytest.raises(ValueError):
        reading.set("elsewhere", None)
    assert reading.get()["configured"] is False


def test_set_persists_one_secret_free_preference_atomically(tmp_path: Path):
    reading, _ = build(tmp_path)
    assert reading.set("auto", DIGEST) == {
        "mode": "auto", "providerConfigSha256": DIGEST, "configured": True,
    }
    path = tmp_path / "prefs" / PREFERENCE_FILENAME
    payload = json.loads(path.read_text(encoding="utf-8"))
    assert set(payload) == {"schemaVersion", "extensionOrigin", "mode", "providerConfigSha256"}
    assert payload["extensionOrigin"] == ORIGIN
    assert payload["providerConfigSha256"] == DIGEST
    assert stat.S_IMODE(os.stat(path).st_mode) == 0o600
    assert not list(path.parent.glob("*.tmp"))
    # A fresh instance over the SAME root reads the SAME authorized preference.
    again, _ = build(tmp_path)
    assert again.get() == {"mode": "auto", "providerConfigSha256": DIGEST, "configured": True}


def test_manual_revocation_clears_the_digest(tmp_path: Path):
    reading, _ = build(tmp_path)
    reading.set("auto", DIGEST)
    assert reading.set("manual", None) == {
        "mode": "manual", "providerConfigSha256": None, "configured": True,
    }


def test_preference_of_another_origin_is_never_adopted(tmp_path: Path):
    reading, _ = build(tmp_path)
    reading.set("auto", DIGEST)
    other = AutomaticReading(
        tmp_path / "prefs", ServiceDouble(), extension_origin="chrome-extension://" + "b" * 32,
    )
    assert other.get()["configured"] is False
    assert other.schedule(TASK, 1) is False


def test_unverified_origin_refuses_to_persist(tmp_path: Path):
    reading = AutomaticReading(tmp_path, ServiceDouble())
    with pytest.raises(ValueError):
        reading.set("auto", DIGEST)
    assert reading.get()["configured"] is False


def test_schedule_requires_authorization_and_validates_arguments(tmp_path: Path):
    reading, service = build(tmp_path)
    assert reading.schedule(TASK, 1) is False
    reading.set("auto", DIGEST)
    assert reading.schedule("", 1) is False
    assert reading.schedule(TASK, "1") is False
    assert reading.schedule(TASK, True) is False
    assert service.synthesize_calls == []


def test_authorized_schedule_sends_once_with_the_authorized_digest(tmp_path: Path):
    reading, service = build(tmp_path)
    reading.set("auto", DIGEST)
    assert reading.schedule(TASK, 3) is True
    settle(reading)
    assert service.status_calls == [(TASK, 3)]
    assert service.synthesize_calls == [{
        "taskId": TASK, "revision": 3, "consent": True, "style": "structured",
        "automatic": True, "provider_config_sha256": DIGEST,
    }]


def test_duplicate_schedule_is_refused_while_pending(tmp_path: Path):
    service = ServiceDouble()
    reading, service = build(tmp_path, service)
    reading.set("auto", DIGEST)
    service.release.clear()
    assert reading.schedule(TASK, 3) is True
    assert reading.schedule(TASK, 3) is False
    service.release.set()
    settle(reading)
    assert len(service.synthesize_calls) == 1


def test_consent_is_rechecked_at_execution(tmp_path: Path):
    reading, service = build(tmp_path)
    reading.set("auto", DIGEST)
    service.release.clear()
    assert reading.schedule(TASK, 3) is True
    reading.set("manual", None)
    service.release.set()
    settle(reading)
    assert service.synthesize_calls == []


def test_changed_recipient_stops_the_queued_work(tmp_path: Path):
    service = ServiceDouble()
    reading, service = build(tmp_path, service)
    reading.set("auto", DIGEST)
    service.release.clear()
    assert reading.schedule(TASK, 3) is True
    service.digest = OTHER_DIGEST
    service.release.set()
    settle(reading)
    assert service.synthesize_calls == []


def test_ineligible_status_never_sends(tmp_path: Path):
    reading, service = build(tmp_path, ServiceDouble(state="blocked"))
    reading.set("auto", DIGEST)
    assert reading.schedule(TASK, 3) is True
    settle(reading)
    assert service.status_calls == [(TASK, 3)]
    assert service.synthesize_calls == []


def test_status_failure_is_final_without_retry(tmp_path: Path):
    service = ServiceDouble()
    service.status_error = RuntimeError("refused")
    reading, service = build(tmp_path, service)
    reading.set("auto", DIGEST)
    assert reading.schedule(TASK, 3) is True
    settle(reading)
    assert service.status_calls == [(TASK, 3)]
    assert service.synthesize_calls == []


def test_failed_send_is_never_replayed(tmp_path: Path):
    service = ServiceDouble()
    service.synthesize_error = RuntimeError("provider refused")
    reading, service = build(tmp_path, service)
    reading.set("auto", DIGEST)
    assert reading.schedule(TASK, 3) is True
    settle(reading)
    assert len(service.synthesize_calls) == 1


def test_no_historical_sweep_of_other_revisions(tmp_path: Path):
    reading, service = build(tmp_path)
    reading.set("auto", DIGEST)
    assert reading.schedule(TASK, 3) is True
    settle(reading)
    assert service.status_calls == [(TASK, 3)]
    assert reading.busy() is False


@pytest.mark.parametrize("existing", [False, True])
def test_consent_to_materialization_without_open_detail(tmp_path, monkeypatch, existing):
    from fastapi.testclient import TestClient
    import navia_runtime.app as runtime

    monkeypatch.setenv("NAVIA_LOCAL_FILES_EXTENSION_ID", "a" * 32)
    monkeypatch.setenv("NAVIA_LOCAL_FILES_TOKEN", "f" * 64)
    reading, service = build(tmp_path)
    monkeypatch.setattr(runtime, "automatic_reading", reading)
    monkeypatch.setattr(runtime, "media_comprehension_service", service)
    monkeypatch.setattr(runtime.media_product_materializer, "materialize", lambda task_id: {
        "taskId": task_id, "revision": 3, "state": "ready"
    })
    client = TestClient(runtime.app)
    session = client.post("/v1/companion/sessions", headers={"Origin": ORIGIN})
    client.headers["Authorization"] = "Bearer " + session.json()["data"]["token"]
    path = "/v1/media/automatic-reading"
    action = f"/v1/media/outline-tasks/{TASK}/materialize"
    payload = {"automaticRecipient": DIGEST}
    if existing:
        action = f"/v1/media/tasks/{TASK}/comprehension/queue"
        payload = {"expectedRevision": 3, "providerConfigSha256": DIGEST}
        assert client.post(action, json=payload).status_code == 403
    assert client.get(path).json()["data"]["preference"]["configured"] is False
    assert client.patch(path, json={"mode": "auto", "providerConfigSha256": DIGEST}).status_code == 403
    client.headers["Origin"] = ORIGIN
    assert client.patch(path, json={"mode": "auto", "providerConfigSha256": DIGEST}).status_code == 200
    if existing:
        assert client.post(action, json={**payload, "providerConfigSha256": OTHER_DIGEST}).status_code == 409
    assert client.post(action, json=payload).status_code == 200
    settle(reading)
    assert len(service.synthesize_calls) == 1
    assert client.patch(path, json={"mode": "local", "providerConfigSha256": None}).status_code == 200
    assert client.post(action, json=payload).status_code == (409 if existing else 200)
    settle(reading)
    assert len(service.synthesize_calls) == 1
