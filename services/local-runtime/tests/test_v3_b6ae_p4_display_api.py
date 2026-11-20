"""GC-B6AE P4: the normal product path of the display representation.

The routes are exercised through the real Runtime application with the real
companion session authentication, exactly like the extension calls them.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from display_fixtures import SOURCE_IDENTITY, TASK_ID, DisplayComposition, build_lossless_clip


def test_request_transport_parser_keeps_finite_ratios_and_integral_float_domain():
    from navia_runtime.modules.media_companion.display_representation.contracts import (
        DisplayContractError, strict_json_loads, strict_request_json_loads,
    )

    body = strict_request_json_loads('{"ratio":0.5,"integer":1.0,"text":"\\ud83d\\ude00"}')
    assert body == {"ratio": 0.5, "integer": 1.0, "text": "\U0001f600"}
    assert type(body["integer"]) is float
    assert strict_json_loads('{"ratio":0.5}') == {"ratio": 0.5}
    for raw in ('{"epoch":-0}', '{"value":-0e0}', '{"value":1e999}',
                '{"value":9007199254740992}', '{"value":"\\ud800"}'):
        with pytest.raises(DisplayContractError):
            strict_request_json_loads(raw)


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-p4-clip")
    return build_lossless_clip(directory, frame_count=16, fps=10)


@pytest.fixture()
def composition(tmp_path, clip):
    composition = DisplayComposition(tmp_path)
    source = Path(clip["path"])

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    return composition


@pytest.fixture()
def client(composition, monkeypatch):
    import navia_runtime.app as runtime_app

    extension_id = "c" * 32
    origin = f"chrome-extension://{extension_id}"
    monkeypatch.setenv("NAVIA_LOCAL_FILES_EXTENSION_ID", extension_id)
    runtime_app.companion_session_broker.clear()
    monkeypatch.setattr(runtime_app, "media_display_service", composition.service)
    test_client = TestClient(runtime_app.app)
    session = test_client.post("/v1/companion/sessions", headers={"Origin": origin}).json()["data"]
    headers = {"Authorization": f"Bearer {session['token']}"}
    return test_client, headers, origin


def test_the_display_api_requires_a_companion_session(composition, client):
    test_client, _, _ = client
    composition.publish_task()
    response = test_client.get(f"/v2/media/tasks/{TASK_ID}/workspace")
    assert response.status_code == 401


@pytest.mark.parametrize("payload", [
    '{"policyId":"chapter-display-local-v1","policyId":"chapter-display-local-v1"}',
    '{"expected":{"taskId":"a","taskId":"b"}}',
    '{"value":NaN}', '{"value":Infinity}', '{"value":-Infinity}',
    '{"expected":{"authorityEpoch":-0}}', '{"value":-0.0}',
    '{"value":9007199254740992}', '{"value":1e999}',
    '{"value":"\\ud800"}', '{"\\udfff":"value"}',
])
def test_json_admission_refuses_duplicates_and_nonfinite_before_service(client, monkeypatch, payload):
    import navia_runtime.app as runtime_app

    test_client, headers, _ = client

    def not_entered(*args, **kwargs):
        pytest.fail("ambiguous JSON must be rejected before operation lookup or reservation")

    monkeypatch.setattr(runtime_app.media_display_service, "existing_operation", not_entered)
    monkeypatch.setattr(runtime_app.media_display_service, "request", not_entered)
    response = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations",
        content=payload, headers={**headers, "Content-Type": "application/json"},
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "DISPLAY_REQUEST_INVALID"
    assert response.json()["error"]["message"] == "Display operation unavailable."


def test_schema_failure_never_echoes_caller_values(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    body = {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": "33333333-4444-4555-8666-777777777777",
        "expected": composition.service.current_binding(TASK_ID),
        "expectedDisplayGenerationId": None,
        "policyId": "private-caller-value-must-not-escape",
    }
    response = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json=body, headers=headers,
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "DISPLAY_REQUEST_INVALID"
    assert response.json()["error"]["message"] == "Display operation unavailable."
    assert body["policyId"] not in json.dumps(response.json())
    assert composition.store.latest_display_operation(TASK_ID) is None


@pytest.mark.parametrize("code", ["DISPLAY_DECODE_FAILED", "DISPLAY_SOURCE_DRIFT"])
def test_public_display_error_copy_never_forwards_internal_exception(client, monkeypatch, code):
    import navia_runtime.app as runtime_app
    from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError

    test_client, headers, _ = client

    def refuse(*args, **kwargs):
        raise DisplayOperationError(code, "synthetic-private-caller-content", status=409)

    monkeypatch.setattr(runtime_app.media_display_service, "request", refuse)
    response = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json={}, headers=headers,
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == code
    assert response.json()["error"]["message"] == "Display operation unavailable."
    assert "synthetic-private-caller-content" not in response.text
    assert response.headers["cache-control"] == "private, no-store"


def test_the_normal_path_publishes_and_serves_a_generation(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    binding = composition.service.current_binding(TASK_ID)
    body = {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": "33333333-4444-4555-8666-777777777777",
        "expected": binding,
        "expectedDisplayGenerationId": None,
        "policyId": "chapter-display-local-v1",
    }
    response = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json=body, headers=headers
    )
    assert response.status_code == 202, response.text
    operation = response.json()["data"]["operation"]
    assert operation["state"] in {"reserved", "committed"}
    operation_id = operation["operationId"]

    # The background execution closes the operation.
    status = test_client.get(
        f"/v2/media/tasks/{TASK_ID}/display-operations/{operation_id}", headers=headers
    )
    assert status.status_code == 200
    final = status.json()["data"]["operation"]
    assert final["state"] == "committed"
    assert final["counters"]["providerCalls"] == 0
    generation_id = final["displayGenerationId"]

    manifest_response = test_client.get(
        f"/v2/media/tasks/{TASK_ID}/display-generations/{generation_id}", headers=headers
    )
    assert manifest_response.status_code == 200
    manifest = manifest_response.json()["data"]["manifest"]
    assert len(manifest["frames"]) == 3
    assert manifest_response.headers["cache-control"] == "private, no-store"

    frame = manifest["frames"][0]
    frame_response = test_client.get(
        f"/v2/media/tasks/{TASK_ID}/display-generations/{generation_id}/frames/{frame['frameId']}",
        headers=headers,
    )
    assert frame_response.status_code == 200
    assert frame_response.headers["content-type"] == "image/png"
    assert frame_response.headers["x-content-type-options"] == "nosniff"
    assert frame_response.headers["etag"] == '"' + frame["pngSha256"] + '"'
    assert hashlib.sha256(frame_response.content).hexdigest() == frame["pngSha256"]

    derivative_response = test_client.get(
        f"/v2/media/tasks/{TASK_ID}/semantic-generations/{binding['semanticGenerationId']}/derivative",
        headers=headers,
    )
    assert derivative_response.status_code == 200
    assert derivative_response.headers["etag"] == '"' + binding["derivativeSha256"] + '"'
    assert derivative_response.content == composition.service.derivative_bytes(
        TASK_ID, binding["semanticGenerationId"]
    )

    workspace_response = test_client.get(
        f"/v2/media/tasks/{TASK_ID}/workspace", headers=headers
    )
    assert workspace_response.status_code == 200
    workspace = workspace_response.json()["data"]["workspace"]
    assert workspace["display"]["state"] == "committed"
    assert workspace["semanticState"] == "current"


def test_a_read_never_starts_an_operation(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    for _ in range(3):
        response = test_client.get(f"/v2/media/tasks/{TASK_ID}/workspace", headers=headers)
        assert response.status_code == 200
    assert composition.store.latest_display_operation(TASK_ID) is None


def test_the_operation_is_replayed_not_repeated(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    binding = composition.service.current_binding(TASK_ID)
    body = {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": "44444444-5555-4666-8777-888888888888",
        "expected": binding,
        "expectedDisplayGenerationId": None,
        "policyId": "chapter-display-local-v1",
    }
    first = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json=body, headers=headers
    )
    assert first.status_code == 202
    second = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json=body, headers=headers
    )
    assert second.status_code == 200
    assert (
        second.json()["data"]["operation"]["operationId"]
        == first.json()["data"]["operation"]["operationId"]
    )


def test_a_stale_binding_is_refused_by_the_api(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    binding = dict(composition.service.current_binding(TASK_ID))
    binding["authorityEpoch"] = binding["authorityEpoch"] + 1
    body = {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": "55555555-6666-4777-8888-999999999999",
        "expected": binding,
        "expectedDisplayGenerationId": None,
        "policyId": "chapter-display-local-v1",
    }
    response = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json=body, headers=headers
    )
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "DISPLAY_STALE_BINDING"


def test_an_illegal_body_is_refused_with_a_stable_code(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    body = {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": "66666666-7777-4888-8999-aaaaaaaaaaaa",
        "expected": composition.service.current_binding(TASK_ID),
        "expectedDisplayGenerationId": None,
        "policyId": "chapter-display-local-v1",
        "unexpected": True,
    }
    response = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json=body, headers=headers
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "DISPLAY_REQUEST_INVALID"


def test_the_operation_can_be_cancelled(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    body = {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": "77777777-8888-4999-aaaa-bbbbbbbbbbbb",
        "expected": composition.service.current_binding(TASK_ID),
        "expectedDisplayGenerationId": None,
        "policyId": "chapter-display-local-v1",
    }
    created = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations", json=body, headers=headers
    )
    operation_id = created.json()["data"]["operation"]["operationId"]
    cancelled = test_client.delete(
        f"/v2/media/tasks/{TASK_ID}/display-operations/{operation_id}", headers=headers
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["data"]["operation"]["state"] in {"cancelled", "committed"}
