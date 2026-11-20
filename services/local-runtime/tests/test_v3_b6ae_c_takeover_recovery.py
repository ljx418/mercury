"""Original F1 duties: crash ownership, transaction events and capacity safety."""
import json
import shutil
import sqlite3

import pytest

from display_fixtures import DisplayComposition, SOURCE_IDENTITY, TASK_ID, build_lossless_clip
from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError
from navia_runtime.modules.media_companion.display_representation.storage import DisplayStorageAccountant, StorageQuotaError
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, MediaTaskStoreError


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("takeover-clip"), frame_count=16, fps=10)


@pytest.fixture
def composition(tmp_path, clip):
    value = DisplayComposition(tmp_path)
    value.cache.get_or_create(SOURCE_IDENTITY, lambda destination: shutil.copyfile(clip["path"], destination))
    value.publish_task()
    return value


def dead(store, operation_id):
    store._conn.execute(
        "UPDATE media_display_operations SET operation_owner_pid=-1, operation_owner_start='dead' WHERE operation_id=?",
        (operation_id,),
    )


def test_recovery_does_not_abort_another_live_runtime(composition):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    observer = MediaTaskStore(composition.store.db_path)
    try:
        assert observer.recover_display_operations() == []
        assert observer.display_operation(accepted["operationId"])["state"] == "reserved"
        result = composition.service.execute(TASK_ID, accepted["operationId"])
        assert result["state"] == "committed"
    finally:
        observer.close()


def test_a_lost_reservation_response_does_not_release_its_capacity(composition, monkeypatch):
    original = composition.store.reserve_display_operation

    def lost(*args, **kwargs):
        original(*args, **kwargs)
        raise OSError("the committed response was lost")

    monkeypatch.setattr(composition.store, "reserve_display_operation", lost)
    with pytest.raises(OSError):
        composition.service.request(TASK_ID, composition.request_body())
    operation = composition.store.latest_display_operation(TASK_ID)
    assert operation["state"] == "reserved"
    assert composition.store.display_events(operation["operationId"])[0]["event"] == "displayOperation"
    assert composition.accountant.task_usage(TASK_ID) > 0
    dead(composition.store, operation["operationId"])
    assert composition.service.recover()[0]["cleanupState"] == "complete"
    assert composition.accountant.task_usage(TASK_ID) == 0


def test_reservation_and_its_event_roll_back_together(composition, monkeypatch):
    def refuse(*args, **kwargs):
        raise sqlite3.OperationalError("the event insert failed")

    monkeypatch.setattr(composition.store, "_record_display_event_in_transaction", refuse)
    with pytest.raises(sqlite3.OperationalError):
        composition.service.request(TASK_ID, composition.request_body())
    assert composition.store.latest_display_operation(TASK_ID) is None
    assert composition.accountant.task_usage(TASK_ID) == 0


def test_publication_and_its_event_roll_back_together(composition, monkeypatch):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    original = composition.store._record_display_event_in_transaction

    def refuse(*args, **kwargs):
        if kwargs["event"] == "pngPublished":
            raise sqlite3.OperationalError("the publication event insert failed")
        return original(*args, **kwargs)

    monkeypatch.setattr(composition.store, "_record_display_event_in_transaction", refuse)
    with pytest.raises(DisplayOperationError):
        composition.service.execute(TASK_ID, accepted["operationId"])
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None
    assert not any(row["event"] == "pngPublished" for row in composition.store.display_events(accepted["operationId"]))
    assert composition.accountant.task_usage(TASK_ID) == 0


def test_a_committed_projection_is_recovered_from_transaction_events(composition, monkeypatch):
    from navia_runtime.modules.media_companion.display_representation import service as service_module
    from navia_runtime.modules.media_companion.display_representation.journal import read_display_journal

    accepted = composition.service.request(TASK_ID, composition.request_body())
    original = service_module.synchronize_display_event_projection

    def refuse(root, task_id, operation_id, rows):
        if rows[-1]["event"] == "pngPublished":
            raise OSError("the projection was interrupted after SQL commit")
        return original(root, task_id, operation_id, rows)

    with monkeypatch.context() as fault:
        fault.setattr(service_module, "synchronize_display_event_projection", refuse)
        with pytest.raises(DisplayOperationError):
            composition.service.execute(TASK_ID, accepted["operationId"])
    operation = composition.store.display_operation(accepted["operationId"])
    assert operation["state"] == "committed"
    rows = composition.store.display_events(accepted["operationId"])
    assert rows[-1]["event"] == "pngPublished"
    assert composition.service.recover() == []
    reread = read_display_journal(composition.private_root, TASK_ID, accepted["operationId"])
    assert reread["state"] == "valid"
    assert reread["rows"] == rows
    assert composition.store.display_events(accepted["operationId"]) == rows


def test_unknown_legacy_installation_is_not_released(composition):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    composition.store._conn.execute(
        "UPDATE media_display_operations SET installation_ownership_known=0 WHERE operation_id=?", (accepted["operationId"],)
    )
    dead(composition.store, accepted["operationId"])
    before = composition.accountant.task_usage(TASK_ID)
    assert composition.service.recover()[0]["cleanupState"] == "incomplete"
    assert composition.accountant.task_usage(TASK_ID) == before


def test_semantic_replay_preserves_display_and_conflicting_bytes_are_refused(composition):
    accepted = composition.service.request(TASK_ID, composition.request_body())
    composition.service.execute(TASK_ID, accepted["operationId"])
    head = composition.store.head(TASK_ID)
    record = composition.store.semantic_generation(TASK_ID, head["semanticGenerationId"])
    facts = dict(
        generation_id=record["generationId"], task_revision=record["taskRevision"],
        evidence_catalog_sha256=record["evidenceCatalogSha256"], derivative_sha256=record["derivativeSha256"],
        provider_receipt_sha256=record["providerReceiptSha256"], relative_path=record["relativePath"],
        byte_length=record["byteLength"],
    )
    composition.store.publish_semantic_generation(TASK_ID, **facts)
    assert composition.store.head(TASK_ID) == head
    facts["derivative_sha256"] = "f" * 64
    with pytest.raises(MediaTaskStoreError) as raised:
        composition.store.publish_semantic_generation(TASK_ID, **facts)
    assert raised.value.code == "DISPLAY_SOURCE_DRIFT"
    assert composition.store.head(TASK_ID) == head


@pytest.mark.parametrize("task_id,object_id", [("/tmp", ".."), (TASK_ID, ".."), (TASK_ID, "/tmp")])
def test_recovery_targets_cannot_escape_the_owned_root(composition, task_id, object_id):
    with pytest.raises((ValueError, OSError)):
        composition.service._recovery_target(task_id, object_id)


def test_torn_capacity_journal_blocks_new_admission(tmp_path):
    accountant = DisplayStorageAccountant(tmp_path)
    accountant.reserve(scope="display", task_id=TASK_ID)
    with accountant._journal.open("ab") as journal:
        journal.write(b'{"event":"reserved"')
    before = accountant._journal.read_bytes()
    with pytest.raises(StorageQuotaError):
        accountant.reserve(scope="display", task_id=TASK_ID)
    assert accountant._journal.read_bytes() == before
    with pytest.raises(StorageQuotaError):
        accountant.usage()


def test_valid_unterminated_capacity_row_does_not_swallow_the_next_row(tmp_path):
    accountant = DisplayStorageAccountant(tmp_path)
    accountant.reserve(scope="display", task_id=TASK_ID)
    accountant._journal.write_bytes(accountant._journal.read_bytes().rstrip(b"\n"))
    accountant.reserve(scope="display", task_id=TASK_ID)
    rows = [json.loads(line) for line in accountant._journal.read_text().splitlines()]
    assert len(rows) == 2
    assert accountant.task_usage(TASK_ID) == sum(row["reservedBytes"] for row in rows)


def test_an_older_writer_refuses_before_modifying_the_store(composition, monkeypatch):
    from navia_runtime.modules.media_companion import task_store as module
    accepted = composition.service.request(TASK_ID, composition.request_body())
    before = composition.store.display_operation(accepted["operationId"])
    monkeypatch.setattr(module, "_SUPPORTED_SCHEMA_VERSION", 4)
    with pytest.raises(MediaTaskStoreError) as raised:
        MediaTaskStore(composition.store.db_path)
    assert raised.value.code == "V3_MEDIA_STORE_VERSION_UNSUPPORTED"
    assert composition.store.display_operation(accepted["operationId"]) == before


def test_caller_bound_capacity_is_idempotent_and_cannot_be_rebound(tmp_path):
    accountant = DisplayStorageAccountant(tmp_path)
    reservation_id = "res_" + "1" * 32
    assert accountant.reserve(scope="semantic", task_id=TASK_ID, reservation_id=reservation_id) == reservation_id
    before = accountant._journal.read_bytes()
    assert accountant.reserve(scope="semantic", task_id=TASK_ID, reservation_id=reservation_id) == reservation_id
    assert accountant._journal.read_bytes() == before
    accountant.settle(reservation_id, actual_bytes=1234)
    assert accountant.reserve(scope="semantic", task_id=TASK_ID, reservation_id=reservation_id) == reservation_id
    assert accountant.task_usage(TASK_ID) == 1234
    with pytest.raises(StorageQuotaError):
        accountant.reserve(scope="display", task_id=TASK_ID, reservation_id=reservation_id)
    accountant.release(reservation_id, verified_deleted=True)
    with pytest.raises(StorageQuotaError):
        accountant.reserve(scope="semantic", task_id=TASK_ID, reservation_id=reservation_id)
    assert accountant.task_usage(TASK_ID) == 0


def test_default_service_factories_share_the_real_tool_root_decoder_slot(tmp_path):
    import subprocess
    import sys
    from navia_runtime.modules.media_companion.display_representation.service import DisplayRepresentationService
    store = MediaTaskStore(tmp_path / "first.sqlite3")
    accountant = DisplayStorageAccountant(tmp_path / "tools")
    service = DisplayRepresentationService(store=store, accountant=accountant, private_root=tmp_path / "first-private")
    script = """
import sys
from pathlib import Path
from navia_runtime.modules.media_companion.task_store import MediaTaskStore
from navia_runtime.modules.media_companion.display_representation.service import DisplayRepresentationService
from navia_runtime.modules.media_companion.display_representation.storage import DisplayStorageAccountant
root = Path(sys.argv[1])
store = MediaTaskStore(root / 'second.sqlite3')
service = DisplayRepresentationService(store=store, accountant=DisplayStorageAccountant(root / 'tools'), private_root=root / 'second-private')
print('READY', flush=True)
with service._sandbox_factory()._acquire_decoder_slot():
    print('ACQUIRED', flush=True)
store.close()
"""
    child = None
    try:
        with service._sandbox_factory()._acquire_decoder_slot():
            child = subprocess.Popen([sys.executable, "-c", script, str(tmp_path)],
                                     stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
            assert child.stdout.readline().strip() == "READY"
            with pytest.raises(subprocess.TimeoutExpired):
                child.communicate(timeout=0.1)
        stdout, stderr = child.communicate(timeout=10)
        assert child.returncode == 0, stderr
        assert stdout.strip() == "ACQUIRED"
    finally:
        if child is not None and child.poll() is None:
            child.kill()
            child.communicate(timeout=10)
        store.close()
