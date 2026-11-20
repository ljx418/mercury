"""GC-B6AE P2/P3: the real display operation, composed from the real owners.

The test drives the production composition: the real task store, the real
media cache with a real lease, the real source consumption receipt, the real
storage accountant and the real decode sandbox.  The only synthetic part is
the media itself, which is an authored lossless clip.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import time
import uuid
from pathlib import Path

import pytest

from display_fixtures import (
    SOURCE_IDENTITY,
    TASK_ID,
    DisplayComposition,
    acquisition_observations,
    authored_derivative,
    build_lossless_clip,
)
from navia_runtime.modules.media_companion import task_store as task_store_module
from navia_runtime.modules.media_companion.display_representation import contracts
from navia_runtime.modules.media_companion.display_representation.identity import derive_generation_id
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox
from navia_runtime.modules.media_companion.display_representation.service import (
    DisplayOperationError,
    DisplayRepresentationService,
)
from navia_runtime.modules.media_companion.display_representation.storage import (
    DisplayStorageAccountant,
)
from navia_runtime.modules.media_companion.input_authority import MediaInputAuthority
from navia_runtime.modules.media_companion.media_cache import MediaCacheError, MediaDownloadCache
from navia_runtime.modules.media_companion.task_store import MediaTaskStore



@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-p2-clip")
    return build_lossless_clip(directory, frame_count=16, fps=10)


@pytest.fixture()
def composition(tmp_path, clip):
    root = tmp_path
    composition = DisplayComposition(root)
    source = Path(clip["path"])

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    return composition


def test_display_operation_publishes_a_real_generation(composition, clip):
    """The whole chain runs against the production owners."""

    derivative = composition.publish_task()
    original_bytes = (
        composition.private_root
        / "grounded-comprehension-v2.1"
        / TASK_ID
        / "revision-1"
        / ("6" * 64 + ".json")
    ).read_bytes()

    request = composition.service.request(TASK_ID, composition.request_body())
    assert request["state"] == "reserved"
    assert request["failureCode"] is None
    assert request["counters"]["providerCalls"] == 0

    operation = composition.service.execute(TASK_ID, request["operationId"])
    assert operation["state"] == "committed"
    assert operation["failureCode"] is None
    assert operation["cleanupState"] == "complete"
    assert operation["displayGenerationId"]
    assert operation["counters"]["pngCount"] == 3
    assert operation["counters"]["providerCalls"] == 0
    assert operation["counters"]["uploads"] == 0
    assert operation["counters"]["downloads"] == 0
    assert operation["counters"]["inputBytesRead"] > 0

    manifest = composition.service.display_generation(TASK_ID, operation["displayGenerationId"])
    contracts.package().validate(
        contracts.CONTRACT_SCHEMA_IDS["manifest"], manifest
    )
    assert len(manifest["chapters"]) == 3
    assert len(manifest["frames"]) == 3
    assert [chapter["order"] for chapter in manifest["chapters"]] == [0, 1, 2]
    for index, chapter in enumerate(manifest["chapters"]):
        source_chapter = derivative["chapters"][index]
        assert chapter["chapterId"] == source_chapter["chapterId"]
        assert chapter["startMs"] == source_chapter["startMs"]
        assert chapter["endMs"] == source_chapter["endMs"]
        assert chapter["evidenceIds"] == source_chapter["evidenceIds"]
        frame = manifest["frames"][index]
        assert frame["frameId"] == chapter["frameId"]
        assert frame["sourceEvidenceId"] is None
        assert frame["pixelTransformId"] == "navia-rgb24-fit1280-png-v1"
        # The seek target is the exact decoded presentation time.
        assert frame["timelineTime"] == chapter["seekTarget"]

    for index, frame in enumerate(manifest["frames"]):
        payload = composition.service.frame_bytes(
            TASK_ID, operation["displayGenerationId"], frame["frameId"]
        )
        assert hashlib.sha256(payload).hexdigest() == frame["pngSha256"]
        assert len(payload) == frame["byteLength"]

    # The original semantic bytes are untouched.
    assert (
        composition.private_root
        / "grounded-comprehension-v2.1"
        / TASK_ID
        / "revision-1"
        / ("6" * 64 + ".json")
    ).read_bytes() == original_bytes
    assert composition.service.derivative_bytes(
        TASK_ID, composition.store.head(TASK_ID)["semanticGenerationId"]
    ) == original_bytes


def test_workspace_reports_the_committed_display(composition):
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    composition.service.execute(TASK_ID, request["operationId"])
    workspace = composition.service.workspace(TASK_ID)
    contracts.package().validate(contracts.CONTRACT_SCHEMA_IDS["workspace"], workspace)
    assert workspace["semanticState"] == "current"
    assert workspace["display"]["state"] == "committed"
    assert workspace["display"]["generationId"]
    assert workspace["display"]["manifestSha256"]
    assert workspace["binding"]["taskId"] == TASK_ID


def test_the_operation_slot_is_single_and_permanent(composition):
    composition.publish_task()
    body = composition.request_body()
    first = composition.service.request(TASK_ID, body)
    composition.service.execute(TASK_ID, first["operationId"])
    replay = composition.service.request(TASK_ID, body)
    assert replay["operationId"] == first["operationId"]
    assert replay["state"] == "committed"

    other = composition.request_body(idempotency_key="22222222-2222-4333-8444-555555555555")
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, other)
    assert raised.value.status == 409
    assert raised.value.code == "DISPLAY_OPERATION_CONFLICT"


def test_the_same_key_with_a_different_body_conflicts(composition):
    composition.publish_task()
    body = composition.request_body()
    composition.service.request(TASK_ID, body)
    changed = dict(body)
    changed["expected"] = dict(body["expected"])
    changed["expected"]["authorityEpoch"] = body["expected"]["authorityEpoch"] + 1
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, changed)
    assert raised.value.status == 409
    assert raised.value.code == "DISPLAY_OPERATION_CONFLICT"


def test_a_stale_binding_is_refused_before_any_decode(composition):
    composition.publish_task()
    body = composition.request_body()
    body["expected"] = dict(body["expected"])
    body["expected"]["semanticGenerationId"] = "00000000-0000-4000-8000-0000000000ff"
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, body)
    assert raised.value.status == 409
    assert raised.value.code == "DISPLAY_STALE_BINDING"


def test_a_task_without_a_source_receipt_is_refused(composition):
    composition.publish_task(with_receipt=False)
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, composition.request_body())
    assert raised.value.status == 422
    assert raised.value.code == "DISPLAY_SOURCE_UNAVAILABLE"


def test_an_illegal_request_body_is_refused(composition):
    composition.publish_task()
    body = composition.request_body()
    body["unexpected"] = "value"
    with pytest.raises(contracts.DisplayContractError):
        composition.service.request(TASK_ID, body)
    body = composition.request_body()
    body["expected"]["authorityEpoch"] = "0"
    with pytest.raises(contracts.DisplayContractError):
        composition.service.request(TASK_ID, body)


def test_the_cache_lease_does_not_extend_the_source(composition):
    composition.publish_task()
    before = composition.cache.status()
    lease = composition.cache.borrow_exact(SOURCE_IDENTITY, operation_id="test")
    try:
        after = composition.cache.status()
        assert after["oldestCreatedAt"] == before["oldestCreatedAt"]
        assert after["nextExpiryAt"] == before["nextExpiryAt"]
        assert after["usedBytes"] == before["usedBytes"]
    finally:
        composition.cache.release_lease(lease)


def test_a_revoked_source_cannot_publish(composition):
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    lease = composition.cache.borrow_exact(SOURCE_IDENTITY, operation_id=request["operationId"])
    try:
        with pytest.raises(MediaCacheError) as busy:
            composition.cache.remove(
                SOURCE_IDENTITY, deadline_monotonic=time.monotonic() + 0.05,
            )
        assert busy.value.code == "V3_MEDIA_CACHE_FILE_INVALID"
        assert busy.value.status == 409
        assert composition.cache.is_revoked(SOURCE_IDENTITY, lease.cache_entry_generation)
        assert lease.released is False
        assert os.fstat(lease.descriptor).st_size == lease.byte_length
        assert lease.path.exists()
    finally:
        composition.cache.release_lease(lease)
    assert lease.released is True
    composition.cache.remove(SOURCE_IDENTITY)
    assert not lease.path.exists()
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.execute(TASK_ID, request["operationId"])
    assert raised.value.code == "DISPLAY_SOURCE_UNAVAILABLE"
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "failed"


def test_the_storage_accountant_refuses_an_exhausted_quota(tmp_path):
    from navia_runtime.modules.media_companion.display_representation.storage import (
        StorageLimits,
        StorageQuotaError,
    )

    accountant = DisplayStorageAccountant(
        tmp_path / "tool-root",
        StorageLimits(
            persistent_tool_root_bytes=1000,
            persistent_task_bytes=1000,
            semantic_reservation_bytes=512,
            display_reservation_bytes=512,
        ),
    )
    accountant.reserve(scope="display", task_id="task-a")
    with pytest.raises(StorageQuotaError):
        accountant.reserve(scope="display", task_id="task-a")
    usage = accountant.usage()
    assert usage["toolRootBytes"] == 512


def test_the_recovery_aborts_an_unfinished_operation(composition):
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    composition.store._conn.execute(
        "UPDATE media_display_operations SET operation_owner_pid=-1, operation_owner_start='dead' WHERE operation_id=?",
        (request["operationId"],),
    )
    recovered = composition.store.recover_display_operations()
    assert any(entry["operationId"] == request["operationId"] for entry in recovered)
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "failed"
    assert operation["failureCode"] == "DISPLAY_RECOVERY_ABORTED"


def test_the_acquisition_records_the_consumption_receipt(tmp_path, clip):
    """The receipt is written from the ACTUAL consumed file."""

    from navia_runtime.modules.media_companion.acquisition import timeline_provenance as provenance
    from navia_runtime.modules.media_companion.acquisition.contracts import MediaIdentity
    from navia_runtime.modules.media_companion.acquisition.proof_context import finalize_acquisition_proof

    source = Path(clip["path"])
    probe_sha256 = provenance.probe_identity()
    budget = provenance.start_observation_budget()
    initial = provenance.export_observation_budget(budget)
    pre_input = provenance.observe_container(source, _budget=budget)
    input_document = provenance.serialize_mapping_observation(pre_input, _budget=budget)
    completed = provenance.export_observation_budget(budget)
    composition = DisplayComposition(tmp_path)

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    entry = composition.cache.lookup_exact(SOURCE_IDENTITY)
    observations = acquisition_observations(
        source_identity=SOURCE_IDENTITY,
        output_video_sha256=str(entry["contentSha256"]),
        input_observation=pre_input,
        observed_transform_class="identity",
        audio_representation_id=None,
        audio_codec=None,
        probe_identity_sha256=probe_sha256,
    )
    context = {
        "acquisitionRecordId": observations.acquisition_record_id,
        "dependencyGeneration": observations.dependency_generation,
        "consentRevision": observations.consent_revision,
    }
    proved, final_budget = finalize_acquisition_proof(
        pending={
            "sourceIdentity": SOURCE_IDENTITY, "context": context, "entry": entry,
            "identity": MediaIdentity(
                "bilibili", observations.bvid, observations.playback_unit, observations.part,
                1, 1, float(pre_input.movie_duration),
            ),
            "lineage": {
                "transformClass": "identity",
                "transport": {
                    "inputObservation": input_document, "inputAudioObservation": None,
                    "configuration": {"mode": "identity", "remux": False},
                    "initialBudget": initial, "completedBudget": completed,
                },
            },
        },
        source_path=composition.cache.root / entry["filename"],
        selected={"video": {
            "formatId": observations.video_representation_id, "videoCodec": pre_input.codec,
            "width": pre_input.width, "height": pre_input.height,
        }},
        wav_path=None, wav_sha256=None, audio_output_pts=None,
        probe_sha256=probe_sha256, ffmpeg_sha256=probe_sha256,
    )
    assert composition.cache.bind_acquisition_receipt(
        SOURCE_IDENTITY, content_sha256=entry["contentSha256"],
        cache_entry_generation=entry["cacheEntryGeneration"], byte_length=entry["byteLength"],
        task_id=TASK_ID, acquisition_record_id=observations.acquisition_record_id,
        dependency_generation=observations.dependency_generation,
        consent_revision=observations.consent_revision, receipt=proved,
        deadline_check=final_budget.check,
    )
    composition.store.reserve_source_authority(
        SOURCE_IDENTITY, TASK_ID, "bilibili", "owned-consumption-fixture", observations.consent_revision,
    )
    authority = MediaInputAuthority(
        task_store=composition.store, private_root=composition.private_root,
        generation_resolver=lambda task_id: observations.dependency_generation if task_id == TASK_ID else None,
    )
    receipt = authority.record_portal_consumption(
        TASK_ID,
        source_identity=SOURCE_IDENTITY,
        cache=composition.cache,
        mapping_receipt=proved,
        acquisition_record_id=observations.acquisition_record_id,
        dependency_generation=observations.dependency_generation,
        consent_revision=observations.consent_revision,
        probe_identity_sha256=probe_sha256,
    )
    assert receipt is not None
    assert receipt["route"] == "portal_cache"
    assert receipt["byteLength"] > 0
    assert receipt["timelineMapping"]["kind"] == "affine-v1"
    assert receipt["timelineMapping"]["origin"]["numerator"] == "0"
    assert receipt["acquisitionRecordId"] == observations.acquisition_record_id
    assert receipt["dependencyGeneration"] == observations.dependency_generation
    assert receipt["probeIdentitySha256"] == observations.probe_identity_sha256
    loaded = authority.load_source_consumption(TASK_ID)
    assert loaded["sourceBindingId"] == receipt["sourceBindingId"]
    assert loaded["sourceMediaSha256"] == receipt["sourceMediaSha256"]
    assert loaded["sourceMediaSha256"] == hashlib.sha256(source.read_bytes()).hexdigest()
    assert authority.load_mapping_receipt(TASK_ID) == proved


def test_a_consumption_without_observations_writes_no_receipt(composition):
    """A receipt without the observed identities is never written."""

    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    receipt = composition.input_authority.record_portal_consumption(
        TASK_ID,
        source_identity=SOURCE_IDENTITY,
        cache=composition.cache,
    )
    assert receipt is None
    assert composition.input_authority.load_source_consumption(TASK_ID) is None


def test_an_unproved_source_has_no_receipt(composition, tmp_path):
    """A source that cannot be observed leaves the task without a receipt."""

    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    other = tmp_path / "not-a-media-file.mp4"
    other.write_bytes(b"this is not a media file")
    import shutil as _shutil

    _shutil.copyfile(other, composition.cache.root / ("media_" + "0" * 32 + ".mp4"))
    receipt = composition.input_authority.record_portal_consumption(
        TASK_ID,
        source_identity="portal:bilibili:BV11other:1:p1",
        cache=composition.cache,
        dependency_generation="depgen_" + "c" * 64,
    )
    assert receipt is None


def test_the_mapping_observation_refuses_an_unreadable_container(tmp_path):
    from navia_runtime.modules.media_companion.acquisition.timeline_provenance import (
        TimelineProvenanceError,
        observe_container,
    )

    broken = tmp_path / "broken.mkv"
    broken.write_bytes(b"not a container")
    with pytest.raises(TimelineProvenanceError):
        observe_container(broken)


def test_every_binding_field_is_compared(composition):
    """A substituted identity is refused field by field, never by truthiness."""

    composition.publish_task()
    binding = composition.service.current_binding(TASK_ID)
    mutations = {
        "taskId": "media_task_" + "f" * 32,
        "taskRevision": binding["taskRevision"] + 1,
        "sourceIdentity": "portal:bilibili:BV11other:1:p1",
        "sourceBindingId": "00000000-0000-4000-8000-0000000000ff",
        "sourceMediaSha256": "9" * 64,
        "dependencyGeneration": "depgen_" + "9" * 64,
        "semanticGenerationId": "00000000-0000-4000-8000-0000000000ff",
        "evidenceCatalogSha256": "8" * 64,
        "derivativeSha256": "7" * 64,
        "providerReceiptSha256": "6" * 64,
        "authorityEpoch": binding["authorityEpoch"] + 1,
    }
    for field, value in mutations.items():
        body = composition.request_body()
        body["expected"] = dict(body["expected"])
        body["expected"][field] = value
        body["idempotencyKey"] = str(uuid.uuid4())
        with pytest.raises(DisplayOperationError) as raised:
            composition.service.request(TASK_ID, body)
        assert raised.value.status == 409, field
        assert raised.value.code == "DISPLAY_STALE_BINDING", field


def test_an_expired_cache_entry_is_refused(composition):
    """An expired entry is refused; it is never renewed by a borrow."""

    composition.publish_task()
    import sqlite3

    connection = sqlite3.connect(composition.store.db_path)
    connection.execute(
        "UPDATE media_download_cache SET expires_at = ? WHERE source_identity = ?",
        ("2000-01-01T00:00:00.000Z", SOURCE_IDENTITY),
    )
    connection.commit()
    connection.close()
    with pytest.raises(Exception) as raised:
        composition.cache.borrow_exact(SOURCE_IDENTITY, operation_id="probe")
    assert getattr(raised.value, "code", "") == "V3_MEDIA_CACHE_EXPIRED"


def test_a_local_import_task_is_refused_before_any_borrow(composition):
    """The new display operation does not support a local import."""

    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    composition.store.publish_semantic_generation(
        TASK_ID,
        generation_id="00000000-0000-4000-8000-0000000000ee",
        task_revision=1,
        evidence_catalog_sha256="6" * 64,
        derivative_sha256="2" * 64,
        provider_receipt_sha256="3" * 64,
        relative_path="grounded-comprehension-v2.1/x.json",
        byte_length=2,
    )
    composition.input_authority.record_source_consumption = lambda *args, **kwargs: None
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, composition.request_body())
    assert raised.value.status == 422
    assert raised.value.code == "DISPLAY_SOURCE_UNAVAILABLE"


def test_a_new_semantic_generation_retires_the_display_head(composition):
    """A republished semantic generation never keeps the old display head."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    composition.service.execute(TASK_ID, request["operationId"])
    head = composition.store.head(TASK_ID)
    assert head["displayGenerationId"]

    composition.store.publish_semantic_generation(
        TASK_ID,
        generation_id="00000000-0000-4000-8000-0000000000ee",
        task_revision=1,
        evidence_catalog_sha256="6" * 64,
        derivative_sha256="2" * 64,
        provider_receipt_sha256="3" * 64,
        relative_path="grounded-comprehension-v2.1/x.json",
        byte_length=2,
    )
    refreshed = composition.store.head(TASK_ID)
    assert refreshed["semanticGenerationId"] == "00000000-0000-4000-8000-0000000000ee"
    assert refreshed["displayGenerationId"] is None
    assert refreshed["authorityEpoch"] > head["authorityEpoch"]


def test_the_frame_read_holds_a_bounded_reader_lease(composition):
    """A frame read opens and closes a bounded reader lease."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation_id = operation["displayGenerationId"]
    manifest = composition.service.display_generation(TASK_ID, generation_id)
    frame_id = manifest["frames"][0]["frameId"]
    payload = composition.service.frame_bytes(TASK_ID, generation_id, frame_id)
    assert payload
    assert composition.store.active_read_leases(TASK_ID) == []


def test_a_task_without_a_provenance_is_legacy_read_only(composition):
    """A published semantic generation without a receipt is legacy read only."""

    composition.publish_task(with_receipt=False)
    workspace = composition.service.workspace(TASK_ID)
    contracts.package().validate(contracts.CONTRACT_SCHEMA_IDS["workspace"], workspace)
    assert workspace["semanticState"] == "legacy_readonly"
    assert workspace["binding"] is None
    assert workspace["semanticProjection"] is None
    assert workspace["display"]["state"] == "unavailable"


def test_a_task_without_a_publication_is_before_publication(composition):
    """A task without a semantic generation is before its publication."""

    composition.store.create(TASK_ID, SOURCE_IDENTITY)
    workspace = composition.service.workspace(TASK_ID)
    contracts.package().validate(contracts.CONTRACT_SCHEMA_IDS["workspace"], workspace)
    assert workspace["semanticState"] == "before_publication"
    assert workspace["binding"] is None
    assert workspace["display"]["state"] == "unavailable"


def test_a_full_tool_root_is_refused_before_the_operation_slot(composition):
    """A full capacity never consumes the single operation of a generation."""

    from navia_runtime.modules.media_companion.display_representation.storage import (
        DisplayStorageAccountant,
        StorageLimits,
    )

    composition.publish_task()
    full = DisplayStorageAccountant(
        composition.tool_root,
        StorageLimits(
            persistent_tool_root_bytes=1024,
            persistent_task_bytes=1024,
            semantic_reservation_bytes=16,
            display_reservation_bytes=1024,
        ),
    )
    full.reserve(scope="display", task_id="other-task")
    composition.service._accountant = full
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, composition.request_body())
    assert raised.value.status == 507
    assert raised.value.code == "DISPLAY_STORAGE_QUOTA_EXCEEDED"
    assert composition.store.latest_display_operation(TASK_ID) is None


def test_a_failed_operation_releases_its_capacity(composition):
    """The capacity of a failed operation is free again."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    composition.cache.remove(SOURCE_IDENTITY)
    with pytest.raises(DisplayOperationError):
        composition.service.execute(TASK_ID, request["operationId"])
    usage = composition.accountant.usage()
    assert usage["toolRootBytes"] == 0
