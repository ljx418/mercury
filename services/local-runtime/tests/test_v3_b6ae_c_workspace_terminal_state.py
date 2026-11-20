"""Original OPERATION-03: terminal operation state in the authenticated workspace.

Use the existing real ready-task/source fixture and normal failure/cancel
owners. No selector replacement, fabricated operation row or state transition
is injected. Historical receipt identity remains current after cache faults.
"""

from __future__ import annotations

from datetime import datetime, timedelta

import pytest

from test_v3_b6ae_c_terminal_display_delete import display_body, ready_display  # noqa: F401
from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError


@pytest.mark.parametrize("cause,terminal_state,failure_code,display_state", [
    ("cache-lifetime-drift", "stale", "DISPLAY_SOURCE_DRIFT", "unavailable"),
    ("cache-revoked-before-borrow", "failed", "DISPLAY_SOURCE_UNAVAILABLE", "failed"),
    ("dedicated-cancel", "cancelled", None, "cancelled"),
])
def test_authenticated_workspace_retains_terminal_operation_without_generation(
    ready_display, monkeypatch, cause, terminal_state, failure_code, display_state,
):
    owned = ready_display
    service, store, task_id = owned.service, owned.store, owned.task_id
    original_task = store.get(task_id)
    expected = service.current_binding(task_id)
    head = store.head(task_id)
    semantic = store.semantic_generation(task_id, head["semanticGenerationId"])
    derivative_path = owned.private_root / semantic["relativePath"]
    derivative_bytes = derivative_path.read_bytes()
    receipt_before = service._input_authority.load_source_consumption(task_id)
    baseline_usage = owned.accountant.usage()
    calls = {"borrow": 0, "decoder": 0, "execute": 0}
    real_borrow, real_factory, real_execute = (
        owned.cache.borrow_exact, service._sandbox_factory, service.execute,
    )

    def borrow(*args, **kwargs):
        calls["borrow"] += 1
        return real_borrow(*args, **kwargs)

    def factory():
        calls["decoder"] += 1
        return real_factory()

    def execute(*args, **kwargs):
        calls["execute"] += 1
        return real_execute(*args, **kwargs)

    monkeypatch.setattr(owned.cache, "borrow_exact", borrow)
    monkeypatch.setattr(service, "_sandbox_factory", factory)
    monkeypatch.setattr(service, "execute", execute)
    request = service.request(task_id, display_body(owned))
    operation_id = request["operationId"]
    assert request["state"] == "reserved"
    assert request["binding"] == expected

    if cause == "cache-lifetime-drift":
        # An unexpired changed lifetime is detected AFTER actual descriptor
        # verification, rather than failing admission or hiding the binding.
        expires = datetime.fromisoformat(receipt_before["expiresAtUtc"].replace("Z", "+00:00"))
        changed_expiry = (expires + timedelta(seconds=1)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
        owned.cache._conn.execute(
            "UPDATE media_download_cache SET expires_at=? WHERE source_identity=?",
            (changed_expiry, owned.source_identity),
        )
        owned.cache._conn.commit()
    elif cause == "cache-revoked-before-borrow":
        owned.cache.revoke_source(owned.source_identity)

    # Raw cache eligibility is not the historical receipt or semantic identity.
    assert service._input_authority.load_source_consumption(task_id) == receipt_before
    assert service.current_binding(task_id) == expected
    if cause == "dedicated-cancel":
        response = owned.client.delete(
            f"/v2/media/tasks/{task_id}/display-operations/{operation_id}", headers=owned.headers,
        )
        assert response.status_code == 200, response.text
        assert response.json()["data"]["operation"]["state"] == "cancelled"
    else:
        with pytest.raises(DisplayOperationError) as failed:
            service.execute(task_id, operation_id)
        assert failed.value.code == failure_code

    terminal = store.display_operation(operation_id)
    assert terminal["state"] == terminal_state
    assert terminal["failureCode"] == failure_code
    assert terminal["cleanupState"] == "complete"
    assert terminal["binding"] == expected
    assert terminal["displayGenerationId"] is None and terminal["manifestSha256"] is None
    assert service.current_binding(task_id) == expected
    assert store.head(task_id) == head
    assert owned.cache.active_leases(owned.source_identity) == []
    assert service._workers == {}
    assert not (owned.private_root / "display-generations" / task_id / operation_id).exists()
    counters = terminal["counters"]
    assert counters["sourceBorrowAttempts"] == (0 if cause == "dedicated-cancel" else 1)
    if cause == "cache-lifetime-drift":
        assert counters["inputBytesRead"] > 0
    else:
        assert counters["inputBytesRead"] == 0
    for key in ("decodeAttempts", "decodedFrames", "pngCount", "pngBytes", "providerCalls", "ocrCalls", "vlmCalls"):
        assert counters[key] == 0, key
    assert calls["borrow"] == (0 if cause == "dedicated-cancel" else 1)
    assert calls["decoder"] == 0
    assert calls["execute"] == (0 if cause == "dedicated-cancel" else 1)
    assert owned.accountant.usage() == baseline_usage
    events = store.display_events(operation_id)
    assert sum(event["count"] for event in events if event["event"] == "displayOperation") == 1
    assert not any(event["event"] in {"decodeAttempt", "pngPublished"} for event in events)

    calls_before = dict(calls)
    sql_changes = (store._conn.total_changes, owned.cache._conn.total_changes)
    for _read in range(2):
        response = owned.client.get(f"/v2/media/tasks/{task_id}/workspace", headers=owned.headers)
        assert response.status_code == 200, response.text
        workspace = response.json()["data"]["workspace"]
        assert workspace["semanticState"] == "current"
        assert workspace["binding"] == expected
        assert workspace["display"] == {
            "state": display_state, "operationId": operation_id,
            "generationId": None, "manifestSha256": None,
        }
    assert calls == calls_before
    assert (store._conn.total_changes, owned.cache._conn.total_changes) == sql_changes
    assert store.display_operation(operation_id) == terminal
    assert store.display_events(operation_id) == events
    assert owned.accountant.usage() == baseline_usage
    assert derivative_path.read_bytes() == derivative_bytes
    assert store.get(task_id) == original_task
    assert service._input_authority.load_source_consumption(task_id) == receipt_before

    with pytest.raises(DisplayOperationError) as spent:
        service.request(task_id, display_body(owned))
    assert spent.value.code == "DISPLAY_OPERATION_CONFLICT" and spent.value.status == 409
    assert store.latest_display_operation(task_id)["operationId"] == operation_id
    assert store.display_events(operation_id) == events
