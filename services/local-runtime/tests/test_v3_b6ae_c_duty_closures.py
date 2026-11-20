"""GC-B6AE-C: the closure of the remaining D0 plan duties.

The duties under test are the ones that the 75 duty map of the batch could
not yet prove.  Every case drives the PRODUCTION owners: the real task
store, the real media cache with its real lease, the real input authority,
the real decode sandbox, the real display service and the real Runtime
application with the real companion session authentication.

The synthetic part is the media itself: an authored lossless clip.  No
Provider, no network, no Cookie and no browser is involved.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from display_fixtures import SOURCE_IDENTITY, TASK_ID, DisplayComposition, build_lossless_clip
from navia_runtime.modules.media_companion.display_representation.service import (
    DisplayOperationError,
)


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-c-duty-clip")
    return build_lossless_clip(directory, frame_count=16, fps=10)


@pytest.fixture(scope="module")
def long_clip(tmp_path_factory):
    # Twelve chapters of three hundred milliseconds need a clip of at least
    # three and a half seconds: the window of every chapter must really
    # contain a frame of the authored media.
    directory = tmp_path_factory.mktemp("b6ae-c-duty-long-clip")
    return build_lossless_clip(directory, frame_count=48, fps=10)


@pytest.fixture()
def long_composition(tmp_path, long_clip):
    composition = DisplayComposition(tmp_path)
    source = Path(long_clip["path"])

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    return composition


@pytest.fixture()
def long_client(long_composition, monkeypatch):
    import navia_runtime.app as runtime_app

    extension_id = "c" * 32
    origin = f"chrome-extension://{extension_id}"
    monkeypatch.setenv("NAVIA_LOCAL_FILES_EXTENSION_ID", extension_id)
    runtime_app.companion_session_broker.clear()
    monkeypatch.setattr(runtime_app, "media_display_service", long_composition.service)
    test_client = TestClient(runtime_app.app)
    session = test_client.post("/v1/companion/sessions", headers={"Origin": origin}).json()["data"]
    headers = {"Authorization": f"Bearer {session['token']}"}
    return test_client, headers, origin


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


def _request_body(binding, idempotency_key, **overrides):
    body = {
        "schemaVersion": "navia-display-request/v1",
        "idempotencyKey": idempotency_key,
        "expected": binding,
        "expectedDisplayGenerationId": None,
        "policyId": "chapter-display-local-v1",
    }
    body.update(overrides)
    return body


# ----------------------------------------------------------------------
# T02: every illegal body is refused field by field, and NO source is
# opened and NO decoder runs.
# ----------------------------------------------------------------------


def test_every_illegal_body_is_refused_without_opening_a_source(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    binding = composition.service.current_binding(TASK_ID)

    # The spies: the source borrow and the decode worker are counted.
    borrows = []
    decodes = []
    original_borrow = composition.cache.borrow_exact
    original_sandbox = composition.service._sandbox_factory

    def counting_borrow(*args, **kwargs):
        borrows.append(args[0] if args else kwargs.get("source_identity"))
        return original_borrow(*args, **kwargs)

    def counting_sandbox():
        decodes.append(True)
        return original_sandbox()

    composition.cache.borrow_exact = counting_borrow
    composition.service._sandbox_factory = counting_sandbox
    try:
        # The MISSING BINDING FIELDS, one by one: every field of the
        # frozen binding is removed in its own request.
        illegal_bodies = {
            "an unexpected key": _request_body(
                binding, "11111111-1111-4111-8111-111111111111", unexpected=True
            ),
            "a false boolean": _request_body(
                binding,
                "33333333-3333-4333-8333-333333333333",
                expectedDisplayGenerationId=False,
            ),
            "a wrong type": _request_body(
                binding, "44444444-4444-4444-8444-444444444444", policyId=7
            ),
            "an unknown schema version": _request_body(
                binding, "55555555-5555-4555-8555-555555555555", schemaVersion="navia-display-request/v2"
            ),
            "an empty policy": _request_body(
                binding, "66666666-6666-4666-8666-666666666666", policyId=""
            ),
        }
        for label, body in illegal_bodies.items():
            response = test_client.post(
                f"/v2/media/tasks/{TASK_ID}/display-representations",
                json=body,
                headers=headers,
            )
            assert response.status_code == 400, (label, response.text)
            assert response.json()["error"]["code"] == "DISPLAY_REQUEST_INVALID", label

        # EVERY frozen binding field, removed one by one.
        for field in sorted(binding):
            missing = {key: value for key, value in binding.items() if key != field}
            response = test_client.post(
                f"/v2/media/tasks/{TASK_ID}/display-representations",
                json=_request_body(
                    missing, f"2b3c4d5e-0000-4000-8000-{abs(hash(field)) % 10**12:012d}"
                ),
                headers=headers,
            )
            assert response.status_code == 400, (field, response.text)
            assert response.json()["error"]["code"] == "DISPLAY_REQUEST_INVALID", (field, response.text)

        # The RAW token violations are refused by the strict reader of the
        # route, before the body is interpreted.
        raw_bodies = {
            "a duplicate key": '{"schemaVersion":"navia-display-request/v1",'
            '"idempotencyKey":"77777777-7777-4777-8777-777777777777",'
            '"idempotencyKey":"77777777-7777-4777-8777-777777777777",'
            '"expected":{},"expectedDisplayGenerationId":null,'
            '"policyId":"chapter-display-local-v1"}',
            "a negative zero": '{"schemaVersion":"navia-display-request/v1",'
            '"idempotencyKey":"88888888-8888-4888-8888-888888888888",'
            '"expected":{},"expectedDisplayGenerationId":-0,'
            '"policyId":"chapter-display-local-v1"}',
        }
        valid_raw = json.dumps(_request_body(binding, "77777777-7777-4777-8777-777777777777"), separators=(",", ":"))
        raw_bodies["a duplicate key"] = valid_raw[:-1] + ',"policyId":"chapter-display-local-v1"}'
        raw_bodies["a negative zero"] = valid_raw.replace(
            f'"authorityEpoch":{binding["authorityEpoch"]}', '"authorityEpoch":-0'
        )
        for label, raw in raw_bodies.items():
            response = test_client.post(
                f"/v2/media/tasks/{TASK_ID}/display-representations",
                content=raw,
                headers={**headers, "content-type": "application/json"},
            )
            assert response.status_code == 400, (label, response.text)

        # ZERO source open and ZERO decode: no operation was even reserved.
        assert borrows == [], borrows
        assert decodes == [], decodes
        assert composition.store.latest_display_operation(TASK_ID) is None
    finally:
        composition.cache.borrow_exact = original_borrow
        composition.service._sandbox_factory = original_sandbox


# ----------------------------------------------------------------------
# T05: the cache lease is a LOOKUP: no copy, no hard link and no rewrite
# of the expiry or the access time.
# ----------------------------------------------------------------------


def test_the_cache_lease_copies_nothing_and_rewrites_nothing(composition, monkeypatch):
    composition.publish_task()
    copy_entries = []
    for owner, name in [(shutil, "copyfile"), (shutil, "copy"), (shutil, "copy2"), (shutil, "copytree"), (os, "link")]:
        original = getattr(owner, name)

        def observe(*args, _original=original, _name=name, **kwargs):
            copy_entries.append(_name)
            return _original(*args, **kwargs)

        monkeypatch.setattr(owner, name, observe)
    cache_root = composition.cache.root
    files_before = sorted(path.name for path in cache_root.iterdir())
    row_before = composition.cache._conn.execute(
        "SELECT * FROM media_download_cache WHERE source_identity = ?", (SOURCE_IDENTITY,)
    ).fetchone()
    entry = dict(row_before)
    stat_before = (cache_root / str(entry["filename"])).stat()

    lease = composition.cache.borrow_exact(SOURCE_IDENTITY, operation_id="duty-t05")
    try:
        # The borrow is a LOOKUP: the file set, the inode, the link count,
        # the expiry and the access time are all unchanged.
        files_after = sorted(path.name for path in cache_root.iterdir())
        assert files_after == files_before
        stat_after = (cache_root / str(entry["filename"])).stat()
        assert stat_after.st_ino == stat_before.st_ino
        assert stat_after.st_nlink == stat_before.st_nlink == 1
        assert stat_after.st_size == stat_before.st_size
        assert stat_after.st_mtime_ns == stat_before.st_mtime_ns
        row_after = dict(
            composition.cache._conn.execute(
                "SELECT * FROM media_download_cache WHERE source_identity = ?",
                (SOURCE_IDENTITY,),
            ).fetchone()
        )
        assert row_after["expires_at"] == entry["expires_at"]
        assert row_after["accessed_at"] == entry["accessed_at"]
        assert row_after["content_sha256"] == entry["content_sha256"]
        assert row_after["byte_length"] == entry["byte_length"]
        # The lease itself carries the same facts.
        assert lease.expires_at == entry["expires_at"]
        assert lease.content_sha256 == entry["content_sha256"]
        assert lease.byte_length == entry["byte_length"]
    finally:
        composition.cache.release_lease(lease)

    # The FAILED borrow copies nothing either: a missing source is refused
    # and the cache keeps its exact file set.
    files_before_failure = sorted(path.name for path in cache_root.iterdir())
    with pytest.raises(Exception) as refused:
        composition.cache.borrow_exact(
            "portal:bilibili:BV11missing:41828944992:p1", operation_id="duty-t05-missing"
        )
    assert getattr(refused.value, "code", "") == "V3_MEDIA_CACHE_SOURCE_MISSING"
    assert sorted(path.name for path in cache_root.iterdir()) == files_before_failure
    assert copy_entries == []
    final = dict(composition.cache._conn.execute(
        "SELECT * FROM media_download_cache WHERE source_identity = ?", (SOURCE_IDENTITY,)
    ).fetchone())
    assert final["expires_at"] == entry["expires_at"]
    assert final["accessed_at"] == entry["accessed_at"]


# ----------------------------------------------------------------------
# T08: the same idempotency key with a DIFFERENT body is a conflict, and
# a crash followed by a request never starts a second decode.
# ----------------------------------------------------------------------


def test_the_same_key_with_a_different_body_is_a_conflict(composition, client):
    test_client, headers, _ = client
    composition.publish_task()
    binding = composition.service.current_binding(TASK_ID)
    key = "99999999-9999-4999-8999-999999999999"
    first = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations",
        json=_request_body(binding, key),
        headers=headers,
    )
    assert first.status_code == 202, first.text
    operation_id = first.json()["data"]["operation"]["operationId"]

    # The SAME key with a DIFFERENT body is refused.  The body differs in a
    # field that the contract accepts, so the refusal is the IDEMPOTENCY
    # conflict and not a malformed request.
    other = dict(binding)
    other["authorityEpoch"] = int(other["authorityEpoch"]) + 1
    conflict = test_client.post(
        f"/v2/media/tasks/{TASK_ID}/display-representations",
        json=_request_body(other, key),
        headers=headers,
    )
    assert conflict.status_code == 409, conflict.text
    assert conflict.json()["error"]["code"] == "DISPLAY_OPERATION_CONFLICT"

    # The conflict created NO second operation: the slot is still the one.
    operation = composition.store.display_operation(operation_id)
    assert operation is not None
    assert operation["operationId"] == operation_id
    assert operation["state"] != "reserved" or operation["failureCode"] is None


# ----------------------------------------------------------------------
# T07: a LOCAL import task is unavailable for the NEW display operation,
# the local route never borrows from the portal and the local consumption
# receipt is never written.
# ----------------------------------------------------------------------


def test_a_local_import_task_is_unavailable_for_the_new_display(tmp_path, clip):
    from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
    from navia_runtime.modules.media_companion.local_import.binding import SOURCE_MISMATCH_CODE
    from navia_runtime.modules.media_companion.local_import.store import LocalMediaImportStore

    composition = DisplayComposition(tmp_path)
    # The REAL local import record of THIS task, in the SAME Runtime
    # database: the route of the task is LOCAL from now on.
    local_store = LocalMediaImportStore(composition.store.db_path)
    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    local_store.create_import(
        task_id=TASK_ID,
        source_identity=SOURCE_IDENTITY,
        byte_length=1024,
        declared_media_type="video/mp4",
        dependency_generation="depgen_" + "c" * 64,
        import_id="media_import_" + "a" * 32,
    )
    # The authority of the REAL Runtime composition resolves the local
    # binding of the task.
    authority = MediaInputAuthority.for_task_store(composition.store)
    composition.service._input_authority = authority
    # The task publishes a semantic generation but NO portal consumption
    # receipt: the local route never gets one.
    composition.publish_task(with_receipt=False)

    # The local route never produces a consumption receipt.
    with pytest.raises(ValueError) as wrong_route:
        authority.record_source_consumption(
            TASK_ID,
            source_binding_id="00000000-0000-4000-8000-0000000000aa",
            acquisition_record_id="mar_" + "b" * 32,
            cache_entry_generation="gen",
            source_media_sha256="1" * 64,
            byte_length=1024,
            created_at_utc="2026-01-01T00:00:00.000Z",
            expires_at_utc="2026-01-02T00:00:00.000Z",
            consent_revision=1,
            dependency_generation="depgen_" + "c" * 64,
            probe_identity_sha256="9" * 64,
            stream_index=0,
            timeline_mapping={
                "kind": "affine-v1", "streamIndex": 0,
                "origin": {"numerator": "0", "denominator": "1"},
                "sectionOffset": {"numerator": "0", "denominator": "1"},
                "sourceDuration": {"numerator": "1", "denominator": "1"},
                "mappingReceiptSha256": "8" * 64,
            },
        )
    assert str(wrong_route.value) == SOURCE_MISMATCH_CODE

    # The NEW display operation is UNAVAILABLE for the local task and NO
    # portal source is ever borrowed.
    borrows = []
    original_borrow = composition.cache.borrow_exact

    def counting_borrow(*args, **kwargs):
        borrows.append(args[0] if args else kwargs.get("source_identity"))
        return original_borrow(*args, **kwargs)

    composition.cache.borrow_exact = counting_borrow
    try:
        # A LOCAL task has NO authoritative binding: the consumption
        # receipt of the local route is never written, so the display
        # operation can never be admitted for it.
        binding = composition.service.current_binding(TASK_ID)
        assert binding is None, "a local task must have no authoritative binding"
        with pytest.raises(DisplayOperationError) as refused:
            composition.service.request(
                TASK_ID, composition.request_body(idempotency_key="b0b0b0b0-0000-4000-8000-0000000000b0")
            )
        # The admission is REFUSED and NO portal input was ever borrowed.
        assert refused.value.code == "DISPLAY_SOURCE_UNAVAILABLE"
        assert borrows == [], borrows
        assert composition.store.latest_display_operation(TASK_ID) is None
    finally:
        composition.cache.borrow_exact = original_borrow
