"""Original F1 regressions for current workspace identity and durable work counts."""

import hashlib
import json
import os
import shutil

import pytest

from display_fixtures import DisplayComposition, SOURCE_IDENTITY, TASK_ID, build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import contracts
from navia_runtime.modules.media_companion.display_representation.identity import derive_generation_id
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox, SandboxError
from navia_runtime.modules.media_companion.display_representation.journal import EVENT_STAGE, read_display_journal
from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("workspace-counters-clip"), frame_count=16, fps=10)


@pytest.fixture
def composition(tmp_path, clip):
    value = DisplayComposition(tmp_path)

    def produce(destination):
        shutil.copyfile(clip["path"], destination)
        destination.chmod(0o600)

    value.cache.get_or_create(SOURCE_IDENTITY, produce)
    value.publish_task(chapter_count=3)
    return value


def _observe_cache_reads(composition, monkeypatch):
    # Observe actual descriptor reads, not the counter callback under test.
    entry = composition.cache.lookup_exact(SOURCE_IDENTITY)
    source = composition.cache.root / entry["filename"]
    metadata = source.stat()
    identity = (metadata.st_dev, metadata.st_ino)
    original = os.read
    reads = []

    def observed(descriptor, count):
        current = os.fstat(descriptor)
        payload = original(descriptor, count)
        if (current.st_dev, current.st_ino) == identity:
            reads.append(len(payload))
        return payload

    monkeypatch.setattr(os, "read", observed)
    return reads, entry["byteLength"]


def _assert_journal(composition, operation_id, *, published):
    rows = composition.store.display_events(operation_id)
    expected = [("displayOperation", 1)] + [("decodeAttempt", 1)] * 3
    if published:
        expected.append(("pngPublished", 3))
    assert [(row["event"], row["count"]) for row in rows] == expected
    assert [row["sequence"] for row in rows] == list(range(1, len(expected) + 1))
    assert all(row["operationId"] == operation_id for row in rows)
    assert all(row["stage"] == EVENT_STAGE[row["event"]] for row in rows)
    projection = read_display_journal(composition.private_root, TASK_ID, operation_id)
    assert projection["state"] == "valid"
    assert projection["rows"] == rows


def test_workspace_does_not_project_s1_display_under_s2(composition):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    committed = composition.service.execute(TASK_ID, accepted["operationId"])
    assert committed["state"] == "committed"
    before = composition.service.workspace(TASK_ID)
    assert before["semanticState"] == "current"
    assert before["display"]["generationId"] == committed["displayGenerationId"]
    s1 = composition.store.head(TASK_ID)["semanticGenerationId"]
    old_semantic = composition.store.semantic_generation(TASK_ID, s1)
    old_display = composition.store.display_generation(TASK_ID, committed["displayGenerationId"])
    old_path = composition.private_root / old_semantic["relativePath"]
    old_payload = old_path.read_bytes()
    display_root = (composition.private_root / old_display["relativePath"]).parent
    old_files = {path.relative_to(display_root): path.read_bytes()
                 for path in display_root.rglob("*") if path.is_file()}

    derivative = json.loads(old_payload)
    derivative["brief"]["text"] += " Additional authored semantic revision."
    payload = contracts.canonical_bytes(derivative)
    digest = hashlib.sha256(payload).hexdigest()
    s2 = derive_generation_id(TASK_ID, 1, old_semantic["evidenceCatalogSha256"], digest)
    assert s2 != s1
    target = old_path.with_name(s2 + ".json")
    target.write_bytes(payload)
    composition.store.publish_semantic_generation(
        TASK_ID, generation_id=s2, task_revision=1,
        evidence_catalog_sha256=old_semantic["evidenceCatalogSha256"],
        derivative_sha256=digest,
        provider_receipt_sha256=contracts.canonical_hash(derivative["receipt"]),
        relative_path=target.relative_to(composition.private_root).as_posix(),
        byte_length=len(payload),
    )
    head = composition.store.head(TASK_ID)
    assert head["semanticGenerationId"] == s2
    assert head["displayGenerationId"] is None
    assert composition.store.latest_display_operation(TASK_ID)["operationId"] == accepted["operationId"]

    workspace = composition.service.workspace(TASK_ID)
    assert workspace["semanticState"] == "current"
    assert workspace["binding"] == composition.service.current_binding(TASK_ID)
    assert workspace["binding"]["semanticGenerationId"] == s2
    assert workspace["binding"]["derivativeSha256"] == digest
    assert workspace["display"] == {
        "state": "unavailable", "operationId": None,
        "generationId": None, "manifestSha256": None,
    }
    serialized = json.dumps(workspace)
    for obsolete in (s1, accepted["operationId"], committed["displayGenerationId"],
                     before["display"]["manifestSha256"]):
        assert obsolete not in serialized
    assert old_path.read_bytes() == old_payload
    assert {path.relative_to(display_root): path.read_bytes()
            for path in display_root.rglob("*") if path.is_file()} == old_files
    assert composition.store.display_operation(accepted["operationId"])["state"] == "committed"


def test_committed_input_bytes_include_actual_cache_verification_and_decoder_io(composition, monkeypatch):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    reads, source_size = _observe_cache_reads(composition, monkeypatch)
    sandbox = DecodeSandbox(work_root=composition.root / "measured-sandbox", timeout_ms=120000)
    original_decode = sandbox.decode
    outcomes = []

    def measured_decode(**kwargs):
        outcome = original_decode(**kwargs)
        outcomes.append(outcome)
        return outcome

    monkeypatch.setattr(sandbox, "decode", measured_decode)
    monkeypatch.setattr(composition.service, "_sandbox_factory", lambda: sandbox)
    committed = composition.service.execute(TASK_ID, accepted["operationId"])
    assert committed["state"] == "committed"
    assert len(outcomes) == 1
    assert outcomes[0].ok is True
    decoder_bytes = outcomes[0].counters["inputBytesRead"]
    assert decoder_bytes > 0
    assert source_size > 0 and sum(reads) == 2 * source_size
    counters = committed["counters"]
    assert counters["sourceBorrowAttempts"] == 1
    assert counters["decodeAttempts"] == 3
    assert counters["inputBytesRead"] == sum(reads) + decoder_bytes
    assert counters["inputBytesRead"] > decoder_bytes
    assert composition.store.display_operation(accepted["operationId"])["counters"] == counters
    _assert_journal(composition, accepted["operationId"], published=True)


def test_startup_failure_retains_real_borrow_bytes_and_three_reserved_decode_attempts(composition, monkeypatch):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    operation_id = accepted["operationId"]
    reads, source_size = _observe_cache_reads(composition, monkeypatch)
    snapshots = []
    startup_error = SandboxError("DISPLAY_DECODE_FAILED", "authored sandbox startup failure")

    def refuse_startup():
        snapshots.append(composition.store.display_operation(operation_id))
        raise startup_error

    monkeypatch.setattr(composition.service, "_sandbox_factory", refuse_startup)
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.execute(TASK_ID, operation_id)
    assert raised.value.code == "DISPLAY_DECODE_FAILED"
    assert raised.value.status == 422
    assert raised.value.__cause__ is startup_error
    assert len(snapshots) == 1
    assert sum(reads) == source_size > 0
    for operation in (snapshots[0], composition.store.display_operation(operation_id)):
        assert operation["counters"]["sourceBorrowAttempts"] == 1
        assert operation["counters"]["decodeAttempts"] == 3
        assert operation["counters"]["inputBytesRead"] == sum(reads)
        assert operation["counters"]["decodedFrames"] == 0
        assert operation["counters"]["pngCount"] == 0
    failed = composition.store.display_operation(operation_id)
    assert failed["state"] == "failed"
    assert failed["failureCode"] == "DISPLAY_DECODE_FAILED"
    assert failed["cleanupState"] == "complete"
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None
    assert composition.accountant.task_usage(TASK_ID) == 0
    _assert_journal(composition, operation_id, published=False)


def test_verification_read_stops_at_original_work_deadline_with_measured_bytes(composition, monkeypatch):
    from navia_runtime.modules.media_companion.display_representation import service as service_module

    accepted = composition.service.request(TASK_ID, composition.request_body())
    operation_id = accepted["operationId"]
    operation = composition.store.display_operation(operation_id)
    source = composition.cache.lookup_exact(SOURCE_IDENTITY)
    source_path = composition.cache.root / source["filename"]
    metadata = source_path.stat()
    identity = (metadata.st_dev, metadata.st_ino)
    original_read = os.read
    real_clock = service_module.time.monotonic_ns
    clock = {"expired": False}
    reads = []

    def observed_read(descriptor, count):
        current = os.fstat(descriptor)
        payload = original_read(descriptor, count)
        if (current.st_dev, current.st_ino) == identity:
            reads.append(len(payload))
            clock["expired"] = True
        return payload

    def now():
        return operation["operationDeadlineMonotonicNs"] - 5_000_000_000 + 1 if clock["expired"] else real_clock()

    def no_decoder():
        pytest.fail("an expired verification read must not enter the decoder")

    monkeypatch.setattr(os, "read", observed_read)
    monkeypatch.setattr(service_module.time, "monotonic_ns", now)
    monkeypatch.setattr(composition.service, "_sandbox_factory", no_decoder)
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.execute(TASK_ID, operation_id)
    assert raised.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    failed = composition.store.display_operation(operation_id)
    assert len(reads) == 1 and reads[0] > 0
    assert failed["state"] == "failed" and failed["cleanupState"] == "complete"
    assert failed["counters"]["sourceBorrowAttempts"] == 1
    assert failed["counters"]["inputBytesRead"] == sum(reads)
    assert failed["counters"]["decodeAttempts"] == 0
    assert [(row["event"], row["count"]) for row in composition.store.display_events(operation_id)] == [("displayOperation", 1)]
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None
    assert composition.accountant.task_usage(TASK_ID) == 0
