"""F1 semantic publication: authored bytes, real SQLite and durable quota.

No synthesis, decoder, input, Provider, or browser is needed. Faults replace
only a filesystem/accounting/SQL boundary; publication and recovery stay real.
"""

from __future__ import annotations

import copy
import hashlib
import json
import sqlite3
from pathlib import Path

import pytest

from display_fixtures import SOURCE_IDENTITY, TASK_ID, authored_derivative
from navia_runtime.modules.media_companion.comprehension import service as service_module
from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService
from navia_runtime.modules.media_companion.display_representation.contracts import canonical_hash
from navia_runtime.modules.media_companion.display_representation.identity import derive_generation_id
from navia_runtime.modules.media_companion.display_representation.storage import (
    DisplayStorageAccountant, StorageLimits, StorageQuotaError,
)
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, MediaTaskStoreError


RESERVE = 16777216
CATALOG = "6" * 64


def _bytes(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")


@pytest.fixture
def publication(tmp_path):
    store = MediaTaskStore(tmp_path / "tasks.sqlite3")
    store.create(TASK_ID, SOURCE_IDENTITY)
    accountant = DisplayStorageAccountant(tmp_path / "tool-root")
    service = MediaComprehensionService(store, tmp_path / "private", storage_accountant=accountant)
    yield service, store, accountant
    store._conn.close()


def _record(service, store):
    head = store.head(TASK_ID)
    return store.semantic_generation(TASK_ID, head["semanticGenerationId"])


def _intents(service):
    return list((service._private_root / "semantic-publication-intents").glob("*.json"))


def _derivatives(service):
    return list((service._private_root / "semantic-generations").glob("*/*/derivative.json"))


def _replacement(value):
    changed = copy.deepcopy(value)
    changed["brief"]["text"] += " Revised authored observation."
    return changed


def test_exact_bytes_identity_install_and_fixed_reservation(publication, monkeypatch):
    service, store, accountant = publication
    value = authored_derivative()
    payload = _bytes(value)
    original = service._write_semantic_file

    def observe(path, data):
        if path.name == "derivative.json":
            assert accountant.usage()["toolRootReservedBytes"] == RESERVE
            intent = json.loads(_intents(service)[0].read_bytes())
            assert intent["reservationId"].startswith("res_")
            assert intent["derivativeSha256"] == hashlib.sha256(data).hexdigest()
        return original(path, data)

    monkeypatch.setattr(service, "_write_semantic_file", observe)
    service._save_grounded_v2_1(value)
    record = _record(service, store)
    assert record["generationId"] == derive_generation_id(TASK_ID, 1, CATALOG, hashlib.sha256(payload).hexdigest())
    assert record["derivativeSha256"] == hashlib.sha256(payload).hexdigest()
    assert (service._private_root / record["relativePath"]).read_bytes() == payload
    assert accountant.task_usage(TASK_ID) == len(payload)
    assert not service._grounded_v2_1_path(TASK_ID, 1, CATALOG).exists()


def test_same_bytes_replay_keeps_display_epoch_timestamp_and_charge(publication):
    service, store, accountant = publication
    value = authored_derivative()
    service._save_grounded_v2_1(value)
    display_id = "11111111-2222-4333-8444-555555555555"
    store._conn.execute("UPDATE media_task_heads SET display_generation_id=? WHERE task_id=?", (display_id, TASK_ID))
    head = store.head(TASK_ID)
    ledger = accountant._journal.read_bytes()
    service._save_grounded_v2_1(copy.deepcopy(value))
    assert store.head(TASK_ID) == head
    assert accountant._journal.read_bytes() == ledger
    assert accountant.task_usage(TASK_ID) == len(_bytes(value))
    assert len(_intents(service)) == len(_derivatives(service)) == 1


def test_changed_bytes_move_head_but_keep_old_derivative_receipt_catalog(publication):
    service, store, accountant = publication
    first = authored_derivative()
    service._save_grounded_v2_1(first)
    old_record = _record(service, store)
    old_head = store.head(TASK_ID)
    old_bytes = (service._private_root / old_record["relativePath"]).read_bytes()
    store._conn.execute("UPDATE media_task_heads SET display_generation_id=? WHERE task_id=?", (
        "11111111-2222-4333-8444-555555555555", TASK_ID,
    ))
    second = _replacement(first)
    service._save_grounded_v2_1(second)
    new_record = _record(service, store)
    assert old_record["generationId"] != new_record["generationId"]
    assert store.head(TASK_ID)["authorityEpoch"] == old_head["authorityEpoch"] + 1
    assert store.head(TASK_ID)["displayGenerationId"] is None
    assert store.semantic_generation(TASK_ID, old_record["generationId"]) == old_record
    assert (service._private_root / old_record["relativePath"]).read_bytes() == old_bytes
    assert new_record["evidenceCatalogSha256"] == old_record["evidenceCatalogSha256"]
    assert new_record["providerReceiptSha256"] == old_record["providerReceiptSha256"]
    assert service._load_grounded_v2_1(TASK_ID, 1, CATALOG) == second
    assert accountant.task_usage(TASK_ID) == len(old_bytes) + len(_bytes(second))


def test_head_reader_does_not_use_catalog_named_mutable_projection(publication):
    service, store, accountant = publication
    first = authored_derivative()
    legacy = service._grounded_v2_1_path(TASK_ID, 1, CATALOG)
    legacy.parent.mkdir(parents=True)
    legacy.write_bytes(_bytes(first))
    assert service._load_grounded_v2_1(TASK_ID, 1, CATALOG) == first
    second = _replacement(first)
    service._save_grounded_v2_1(second)
    assert legacy.read_bytes() == _bytes(first)
    assert service._load_grounded_v2_1(TASK_ID, 1, CATALOG) == second
    expected = len(_bytes(first)) + len(_bytes(second))
    assert accountant.task_usage(TASK_ID) == expected
    ledger = accountant._journal.read_bytes()
    service.recover_semantic_publications()
    assert accountant._journal.read_bytes() == ledger
    assert accountant.task_usage(TASK_ID) == expected
    (service._private_root / _record(service, store)["relativePath"]).write_bytes(b"corrupt")
    with pytest.raises(MediaTaskStoreError, match="Immutable semantic bytes changed"):
        service._load_grounded_v2_1(TASK_ID, 1, CATALOG)


def test_legacy_same_bytes_reuse_historical_id_path_and_display(publication):
    service, store, accountant = publication
    value = authored_derivative()
    payload = _bytes(value)
    legacy = service._grounded_v2_1_path(TASK_ID, 1, CATALOG)
    legacy.parent.mkdir(parents=True)
    legacy.write_bytes(payload)
    generation_id = derive_generation_id(TASK_ID, 1, CATALOG)
    store.publish_semantic_generation(
        TASK_ID, generation_id=generation_id, task_revision=1,
        evidence_catalog_sha256=CATALOG, derivative_sha256=hashlib.sha256(payload).hexdigest(),
        provider_receipt_sha256=canonical_hash(value["receipt"]),
        relative_path=legacy.relative_to(service._private_root).as_posix(), byte_length=len(payload),
    )
    store._conn.execute("UPDATE media_task_heads SET display_generation_id=? WHERE task_id=?", (
        "11111111-2222-4333-8444-555555555555", TASK_ID,
    ))
    head = store.head(TASK_ID)
    service.recover_semantic_publications()
    ledger = accountant._journal.read_bytes()
    service._save_grounded_v2_1(value)
    assert store.head(TASK_ID) == head
    assert _record(service, store)["generationId"] == generation_id
    assert not _derivatives(service)
    assert legacy.read_bytes() == payload
    assert accountant.task_usage(TASK_ID) == len(payload)
    assert accountant._journal.read_bytes() == ledger


def test_quota_refuses_before_derivative_bytes_or_head(publication):
    service, store, _ = publication
    accountant = DisplayStorageAccountant(service._private_root.parent / "full", StorageLimits(
        persistent_tool_root_bytes=RESERVE - 1,
    ))
    service._storage_accountant = accountant
    with pytest.raises(StorageQuotaError):
        service._save_grounded_v2_1(authored_derivative())
    assert not _derivatives(service)
    assert store.head(TASK_ID) is None
    assert accountant.task_usage(TASK_ID) == 0
    service.recover_semantic_publications()
    assert not _intents(service)


def test_partial_install_keeps_intent_and_capacity_until_verified_deletion(publication, monkeypatch):
    service, store, accountant = publication
    original = service._write_semantic_file

    def partial(path, data):
        if path.name == "derivative.json":
            path.write_bytes(data[:13])
            raise OSError("authored partial install fault")
        return original(path, data)

    with monkeypatch.context() as fault:
        fault.setattr(service, "_write_semantic_file", partial)
        with pytest.raises(OSError, match="partial install"):
            service._save_grounded_v2_1(authored_derivative())
    assert store.head(TASK_ID) is None
    assert accountant.task_usage(TASK_ID) == RESERVE
    target = _derivatives(service)[0]
    original_unlink = Path.unlink
    with monkeypatch.context() as fault:
        def refuse(path, *args, **kwargs):
            if path == target:
                raise OSError("authored deletion fault")
            return original_unlink(path, *args, **kwargs)
        fault.setattr(Path, "unlink", refuse)
        with pytest.raises(OSError, match="deletion fault"):
            service.recover_semantic_publications()
    assert target.exists()
    assert _intents(service)
    assert accountant.task_usage(TASK_ID) == RESERVE
    original_release = accountant.release

    def observe_release(*args, **kwargs):
        assert not target.exists()
        return original_release(*args, **kwargs)

    monkeypatch.setattr(accountant, "release", observe_release)
    fresh = MediaComprehensionService(store, service._private_root, storage_accountant=accountant)
    assert fresh.recover_semantic_publications()[0]["state"] == "removed"
    assert accountant.task_usage(TASK_ID) == 0
    assert not _intents(service)


@pytest.mark.parametrize("committed", [False, True])
def test_sql_response_failure_never_releases_uncertain_install(publication, monkeypatch, committed):
    service, store, accountant = publication
    value = authored_derivative()
    original = store.publish_semantic_generation

    def failure(*args, **kwargs):
        if committed:
            original(*args, **kwargs)
        raise sqlite3.OperationalError("authored lost SQL answer")

    with monkeypatch.context() as fault:
        fault.setattr(store, "publish_semantic_generation", failure)
        with pytest.raises(sqlite3.OperationalError):
            service._save_grounded_v2_1(value)
    assert accountant.task_usage(TASK_ID) == RESERVE
    assert _intents(service)
    target = _derivatives(service)[0]
    service.recover_semantic_publications()
    if committed:
        assert target.read_bytes() == _bytes(value)
        assert accountant.task_usage(TASK_ID) == len(_bytes(value))
        ledger = accountant._journal.read_bytes()
        service.recover_semantic_publications()
        assert accountant._journal.read_bytes() == ledger
        service._save_grounded_v2_1(value)
        assert accountant._journal.read_bytes() == ledger
    else:
        assert not target.exists()
        assert accountant.task_usage(TASK_ID) == 0
        assert store.head(TASK_ID) is None


def test_postcommit_accounting_failure_reconciles_without_publication(publication, monkeypatch):
    service, store, accountant = publication
    value = authored_derivative()
    with monkeypatch.context() as fault:
        def refuse(*args, **kwargs):
            raise OSError("authored settlement fault")
        fault.setattr(accountant, "settle", refuse)
        with pytest.raises(OSError, match="settlement fault"):
            service._save_grounded_v2_1(value)
    head = store.head(TASK_ID)
    assert head is not None
    assert accountant.task_usage(TASK_ID) == RESERVE
    with monkeypatch.context() as fault:
        def forbid(*args, **kwargs):
            pytest.fail("recovery must not publish")
        fault.setattr(store, "publish_semantic_generation", forbid)
        service.recover_semantic_publications()
    assert store.head(TASK_ID) == head
    assert accountant.task_usage(TASK_ID) == len(_bytes(value))


def test_intent_precedes_an_uncertain_reservation_return(publication, monkeypatch):
    service, store, accountant = publication
    original = accountant.reserve
    with monkeypatch.context() as fault:
        def reserve_then_fail(*args, **kwargs):
            assert _intents(service)
            original(*args, **kwargs)
            raise OSError("authored lost reservation answer")
        fault.setattr(accountant, "reserve", reserve_then_fail)
        with pytest.raises(OSError, match="reservation answer"):
            service._save_grounded_v2_1(authored_derivative())
    assert not _derivatives(service)
    assert accountant.task_usage(TASK_ID) == RESERVE
    assert store.head(TASK_ID) is None
    service.recover_semantic_publications()
    assert accountant.task_usage(TASK_ID) == 0


def test_malformed_intent_cannot_delete_another_owned_file(publication, monkeypatch):
    service, store, accountant = publication
    with monkeypatch.context() as fault:
        def refuse(*args, **kwargs):
            raise sqlite3.OperationalError("authored precommit fault")
        fault.setattr(store, "publish_semantic_generation", refuse)
        with pytest.raises(sqlite3.OperationalError):
            service._save_grounded_v2_1(authored_derivative())
    target = _derivatives(service)[0]
    original_intent_path = _intents(service)[0]
    intent = json.loads(original_intent_path.read_bytes())
    intent["relativePath"] = "semantic-generations/../unrelated.json"
    malformed = original_intent_path.with_name(hashlib.sha256(intent["relativePath"].encode()).hexdigest() + ".json")
    original_intent_path.rename(malformed)
    malformed.write_bytes(_bytes(intent))
    with pytest.raises(OSError, match="ownership path"):
        service.recover_semantic_publications()
    assert target.exists()
    assert accountant.task_usage(TASK_ID) == RESERVE


def test_store_rejects_collision_without_mutating_old_head(publication):
    service, store, accountant = publication
    service._save_grounded_v2_1(authored_derivative())
    head = store.head(TASK_ID)
    record = _record(service, store)
    with pytest.raises(MediaTaskStoreError) as error:
        store.publish_semantic_generation(
            TASK_ID, generation_id=record["generationId"], task_revision=1,
            evidence_catalog_sha256=CATALOG, derivative_sha256="f" * 64,
            provider_receipt_sha256=record["providerReceiptSha256"],
            relative_path=record["relativePath"], byte_length=record["byteLength"],
        )
    assert error.value.code == "DISPLAY_SOURCE_DRIFT"
    assert store.head(TASK_ID) == head


def test_head_parser_consumes_verified_bytes_without_reopening(publication, monkeypatch):
    service, store, _ = publication
    value = authored_derivative()
    service._save_grounded_v2_1(value)
    target = service._private_root / _record(service, store)["relativePath"]
    original = service._load_versioned_grounded
    substituted = _replacement(value)
    substituted["binding"]["taskId"] = "media_task_" + "b" * 32

    def replace_between_verification_and_parse(path, *args, **kwargs):
        assert kwargs["payload"] == _bytes(value)
        assert path == target
        path.write_bytes(_bytes(substituted))
        return original(path, *args, **kwargs)

    monkeypatch.setattr(service, "_load_versioned_grounded", replace_between_verification_and_parse)
    assert service._load_grounded_v2_1(TASK_ID, 1, CATALOG) == value


@pytest.mark.parametrize("reader", ["legacy_load", "legacy_recovery", "head_load", "head_recovery"])
def test_oversized_semantic_file_is_refused_before_payload_allocation(publication, monkeypatch, reader):
    service, store, accountant = publication
    if reader.startswith("head"):
        service._save_grounded_v2_1(authored_derivative())
        target = service._private_root / _record(service, store)["relativePath"]
    else:
        target = service._grounded_v2_1_path(TASK_ID, 1, CATALOG)
        target.parent.mkdir(parents=True)
    with target.open("wb") as stream:
        stream.truncate(RESERVE + 1)
    usage = accountant.task_usage(TASK_ID)
    target_facts = target.stat()
    original_fdopen = service_module.os.fdopen
    original_fstat = service_module.os.fstat

    def refuse_payload_stream(descriptor, *args, **kwargs):
        facts = original_fstat(descriptor)
        if (facts.st_dev, facts.st_ino) == (target_facts.st_dev, target_facts.st_ino):
            pytest.fail("oversized semantic file reached payload allocation")
        return original_fdopen(descriptor, *args, **kwargs)

    monkeypatch.setattr(service_module.os, "fdopen", refuse_payload_stream)
    if reader == "legacy_load":
        assert service._load_grounded_v2_1(TASK_ID, 1, CATALOG) is None
    elif reader == "head_load":
        with pytest.raises(OSError, match="read budget"):
            service._load_grounded_v2_1(TASK_ID, 1, CATALOG)
    else:
        with pytest.raises(OSError, match="read budget"):
            service.recover_semantic_publications()
    assert target.exists()
    assert accountant.task_usage(TASK_ID) == usage


@pytest.mark.parametrize("reader", ["intent_replay", "intent_recovery"])
def test_oversized_private_intent_is_refused_before_json_allocation(publication, monkeypatch, reader):
    service, store, accountant = publication
    service._save_grounded_v2_1(authored_derivative())
    record = _record(service, store)
    target = _intents(service)[0]
    with target.open("wb") as stream:
        stream.truncate(service_module._SEMANTIC_INTENT_MAX_BYTES + 1)
    usage = accountant.task_usage(TASK_ID)
    target_facts = target.stat()
    original_fdopen = service_module.os.fdopen
    original_fstat = service_module.os.fstat

    def refuse_intent_stream(descriptor, *args, **kwargs):
        facts = original_fstat(descriptor)
        if (facts.st_dev, facts.st_ino) == (target_facts.st_dev, target_facts.st_ino):
            pytest.fail("oversized private intent reached JSON allocation")
        return original_fdopen(descriptor, *args, **kwargs)

    monkeypatch.setattr(service_module.os, "fdopen", refuse_intent_stream)
    with pytest.raises(OSError, match="read budget"):
        if reader == "intent_replay":
            service._semantic_intent(
                TASK_ID, record["generationId"], record["relativePath"],
                record["derivativeSha256"], record["byteLength"], retain=False,
            )
        else:
            service.recover_semantic_publications()
    assert accountant.task_usage(TASK_ID) == usage


def test_bounded_read_also_refuses_growth_after_stat(publication, monkeypatch):
    service, _, _ = publication
    target = service._private_root / "growing-authored-metadata.json"
    target.parent.mkdir(parents=True)
    target.write_bytes(b"x")
    limit = service_module._SEMANTIC_INTENT_MAX_BYTES
    target_facts = target.stat()
    original_fstat = service_module.os.fstat

    def grow_after_stat(descriptor):
        facts = original_fstat(descriptor)
        if (facts.st_dev, facts.st_ino) == (target_facts.st_dev, target_facts.st_ino):
            with target.open("ab") as stream:
                stream.write(b"x" * limit)
        return facts

    monkeypatch.setattr(service_module.os, "fstat", grow_after_stat)
    with pytest.raises(OSError, match="read budget"):
        service._read_semantic_bytes(target, limit=limit)
