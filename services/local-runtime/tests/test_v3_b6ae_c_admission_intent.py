"""F1 admission crash gaps using real SQLite/accounting and authored metadata.

No Runtime, decoder, browser, Provider, network, or child process is started.
Only process observations and the precise failing boundary are substituted.
"""

from __future__ import annotations

import json
import os
import shutil
import sqlite3
import stat
import uuid
from pathlib import Path
from types import SimpleNamespace

import pytest

from navia_runtime.modules.media_companion.display_representation import admission as module
from navia_runtime.modules.media_companion.display_representation.admission import DisplayAdmissionIntents
from navia_runtime.modules.media_companion.display_representation.storage import DisplayStorageAccountant
from navia_runtime.modules.media_companion.task_store import MediaTaskStore


TASK = "media_task_" + "a" * 32
OTHER_TASK = "media_task_" + "b" * 32
OPERATION = "11111111-2222-4333-8444-555555555555"
OTHER_OPERATION = "22222222-3333-4444-8555-666666666666"
REQUEST = "a" * 64
DISPLAY_RESERVE = 117440512


def _canonical(record):
    return json.dumps(record, sort_keys=True, separators=(",", ":"), ensure_ascii=False, allow_nan=False).encode("utf-8")


@pytest.fixture
def stack(tmp_path):
    store = MediaTaskStore(tmp_path / "tasks.sqlite3")
    store.create(TASK, "portal:bilibili:BV11fixture:41828944992:p1")
    accountant = DisplayStorageAccountant(tmp_path / "tool-root")
    root = tmp_path / "private"
    owner = DisplayAdmissionIntents(root, store_path=store.db_path, accounting_root=accountant._tool_root)
    yield SimpleNamespace(owner=owner, root=root, store=store, accountant=accountant)
    store._conn.close()


def _path(stack, operation=OPERATION):
    return stack.root / "display-admission-intents" / (operation + ".json")


def _prepare(stack, *, reserve=True):
    reservation = stack.owner.prepare(TASK, OPERATION, REQUEST)
    if reserve:
        assert stack.accountant.reserve(scope="display", task_id=TASK, reservation_id=reservation) == reservation
    return reservation


def _link(stack, reservation, *, operation=OPERATION, task=TASK, request=REQUEST):
    from datetime import UTC, datetime, timedelta
    created = datetime.now(UTC)
    return stack.store.reserve_display_operation(
        task, operation_id=operation,
        semantic_generation_id="33333333-4444-4555-8666-777777777777",
        policy_id="chapter-display-local-v1", request_sha256=request,
        idempotency_key="44444444-5555-4666-8777-888888888888",
        binding={}, counters={}, storage_reservation_id=reservation,
        source_created_at_utc=created.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
        source_expires_at_utc=(created + timedelta(hours=24)).isoformat(timespec="milliseconds").replace("+00:00", "Z"),
    )


def _dead(stack, monkeypatch):
    path = _path(stack)
    record = json.loads(path.read_bytes())
    record.update(ownerPid=2147483646, ownerStart="1")
    path.write_bytes(_canonical(record))
    monkeypatch.setattr(module, "process_start_token", lambda pid: None)

    def absent(pid, signal):
        assert pid == record["ownerPid"] and signal == 0
        raise ProcessLookupError()

    monkeypatch.setattr(module.os, "kill", absent)


def _fresh(stack):
    return DisplayAdmissionIntents(
        stack.root, store_path=stack.store.db_path, accounting_root=stack.accountant._tool_root,
    )


def test_prepare_is_durable_canonical_bound_and_idempotent_before_reserve(stack, monkeypatch):
    syncs = []
    original = module.os.fsync

    def observe(descriptor):
        syncs.append("directory" if stat.S_ISDIR(os.fstat(descriptor).st_mode) else "file")
        return original(descriptor)

    monkeypatch.setattr(module.os, "fsync", observe)
    reservation = _prepare(stack, reserve=False)
    payload = _path(stack).read_bytes()
    record = json.loads(payload)
    assert payload == _canonical(record)
    assert uuid.UUID(hex=reservation[4:]).version == 4
    assert record["taskId"] == TASK and record["operationId"] == OPERATION
    assert record["requestSha256"] == REQUEST and record["ownerPid"] == os.getpid()
    assert record["ownerStart"] == module.process_start_token(os.getpid())
    assert record["rootIdentity"] == stack.owner._root_identity
    assert record["storeIdentity"] == stack.owner._store_identity
    assert record["accountingIdentity"] == stack.owner._accounting_identity
    assert _path(stack).stat().st_mode & 0o777 == 0o600
    assert "file" in syncs and syncs[-1] == "directory"
    assert syncs.index("file") < len(syncs) - 1
    assert stack.accountant.task_usage(TASK) == 0
    assert stack.owner.prepare(TASK, OPERATION, REQUEST) == reservation
    assert _path(stack).read_bytes() == payload
    with pytest.raises(OSError, match="another request"):
        stack.owner.prepare(TASK, OPERATION, "b" * 64)


@pytest.mark.parametrize("reserved", [False, True])
def test_dead_pre_slot_admission_recovers_with_no_slot_or_capacity(stack, monkeypatch, reserved):
    _prepare(stack, reserve=reserved)
    assert stack.accountant.task_usage(TASK) == (DISPLAY_RESERVE if reserved else 0)
    _dead(stack, monkeypatch)
    result = _fresh(stack).recover(stack.store, stack.accountant)
    assert result == [{"operationId": OPERATION, "state": "released"}]
    assert not _path(stack).exists()
    assert stack.store.display_operation(OPERATION) is None
    assert stack.accountant.task_usage(TASK) == 0
    assert stack.owner.recover(stack.store, stack.accountant) == []


def test_live_owner_is_not_queried_or_released(stack, monkeypatch):
    _prepare(stack)

    def forbid(*args, **kwargs):
        pytest.fail("live admission reached durable cleanup")

    monkeypatch.setattr(stack.store, "has_display_reservation", forbid)
    monkeypatch.setattr(stack.accountant, "release_admission", forbid)
    result = _fresh(stack).recover(stack.store, stack.accountant)
    assert result[0]["state"] == "live"
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


@pytest.mark.parametrize("permission_denied", [False, True])
def test_unverifiable_process_is_not_assumed_dead(stack, monkeypatch, permission_denied):
    _prepare(stack)
    monkeypatch.setattr(module, "process_start_token", lambda pid: None)

    def unknown(pid, signal):
        if permission_denied:
            raise PermissionError()

    monkeypatch.setattr(module.os, "kill", unknown)
    result = stack.owner.recover(stack.store, stack.accountant)
    assert result[0]["state"] == "blocked" and result[0]["reason"] == "owner_unknown"
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


def test_reused_pid_with_different_start_is_dead_original_owner(stack, monkeypatch):
    _prepare(stack)
    original = json.loads(_path(stack).read_bytes())["ownerStart"]
    monkeypatch.setattr(module, "process_start_token", lambda pid: original + "1")
    assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "released"
    assert stack.accountant.task_usage(TASK) == 0


def test_confirm_requires_exact_durable_commit_and_is_idempotent(stack):
    reservation = _prepare(stack)
    with pytest.raises(OSError, match="commit has not been proved"):
        stack.owner.confirm(OPERATION, stack.store)
    assert _path(stack).exists()
    _link(stack, reservation)
    ledger = stack.accountant._journal.read_bytes()
    stack.owner.confirm(OPERATION, stack.store)
    assert not _path(stack).exists()
    stack.owner.confirm(OPERATION, stack.store)
    assert stack.accountant._journal.read_bytes() == ledger
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


def test_confirm_refuses_different_durable_request(stack):
    reservation = _prepare(stack)
    _link(stack, reservation, request="b" * 64)
    with pytest.raises(OSError, match="commit has not been proved"):
        stack.owner.confirm(OPERATION, stack.store)
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


@pytest.mark.parametrize("other_operation", [False, True])
def test_linked_reservation_is_never_released_by_startup(stack, monkeypatch, other_operation):
    reservation = _prepare(stack)
    _link(stack, reservation, operation=OTHER_OPERATION if other_operation else OPERATION)
    _dead(stack, monkeypatch)
    ledger = stack.accountant._journal.read_bytes()

    def forbid(*args, **kwargs):
        pytest.fail("a linked reservation was released")

    monkeypatch.setattr(stack.accountant, "release_admission", forbid)
    assert stack.owner.recover(stack.store, stack.accountant) == [{"operationId": OPERATION, "state": "linked"}]
    assert stack.accountant._journal.read_bytes() == ledger
    assert stack.store.has_display_reservation(reservation)


def test_lost_sql_answer_is_linked_not_an_unused_reservation(stack, monkeypatch):
    reservation = _prepare(stack)
    original = stack.store.reserve_display_operation
    with monkeypatch.context() as fault:
        def committed_then_failed(*args, **kwargs):
            original(*args, **kwargs)
            raise sqlite3.OperationalError("authored lost slot answer")
        fault.setattr(stack.store, "reserve_display_operation", committed_then_failed)
        with pytest.raises(sqlite3.OperationalError):
            _link(stack, reservation)
    assert _path(stack).exists()
    _dead(stack, monkeypatch)
    assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "linked"
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE
    assert stack.store.display_operation(OPERATION)["storageReservationId"] == reservation


@pytest.mark.parametrize("linked", [False, True])
def test_abandon_closes_current_owner_without_freeing_committed_slot(stack, linked):
    reservation = _prepare(stack)
    if linked:
        _link(stack, reservation)
    assert stack.owner.abandon(OPERATION, stack.store, stack.accountant) == ("linked" if linked else "released")
    assert not _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == (DISPLAY_RESERVE if linked else 0)
    assert stack.owner.abandon(OPERATION, stack.store, stack.accountant) == "absent"


def test_abandon_quota_refusal_before_reservation_does_not_leak_live_intent(stack):
    _prepare(stack, reserve=False)
    assert stack.owner.abandon(OPERATION, stack.store, stack.accountant) == "released"
    assert not _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == 0


def test_abandon_cannot_claim_another_process_owner(stack, monkeypatch):
    _prepare(stack)
    _dead(stack, monkeypatch)
    with pytest.raises(OSError, match="another process owner"):
        stack.owner.abandon(OPERATION, stack.store, stack.accountant)
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


@pytest.mark.parametrize("boundary", ["link_query", "operation_query", "release"])
def test_abandon_uncertainty_preserves_intent_and_capacity(stack, monkeypatch, boundary):
    _prepare(stack)

    def refuse(*args, **kwargs):
        raise sqlite3.OperationalError("authored uncertain admission boundary")

    if boundary == "link_query":
        monkeypatch.setattr(stack.store, "has_display_reservation", refuse)
    elif boundary == "operation_query":
        monkeypatch.setattr(stack.store, "display_operation", refuse)
    else:
        monkeypatch.setattr(stack.accountant, "release_admission", refuse)
    with pytest.raises(sqlite3.OperationalError):
        stack.owner.abandon(OPERATION, stack.store, stack.accountant)
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


@pytest.mark.parametrize("mutation", ["extra", "task", "operation", "request", "reservation", "pid", "root", "store", "accounting", "whitespace", "duplicate"])
def test_malformed_or_rebound_intent_stays_blocked(stack, monkeypatch, mutation):
    _prepare(stack)
    _dead(stack, monkeypatch)
    path = _path(stack)
    record = json.loads(path.read_bytes())
    if mutation == "extra":
        record["extra"] = True
    elif mutation == "task":
        record["taskId"] = "../" + TASK
    elif mutation == "operation":
        record["operationId"] = OTHER_OPERATION
    elif mutation == "request":
        record["requestSha256"] = "not-a-digest"
    elif mutation == "reservation":
        record["reservationId"] = "res_../other"
    elif mutation == "pid":
        record["ownerPid"] = True
    elif mutation in {"root", "store", "accounting"}:
        record[mutation + "Identity"]["inode"] = "0"
    payload = _canonical(record)
    if mutation == "whitespace":
        payload += b"\n"
    elif mutation == "duplicate":
        payload = b'{"taskId":"ignored",' + payload[1:]
    path.write_bytes(payload)
    result = stack.owner.recover(stack.store, stack.accountant)
    assert result[0]["state"] == "blocked"
    assert path.read_bytes() == payload
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


def test_symlink_intent_is_not_followed_or_removed(stack, monkeypatch, tmp_path):
    _prepare(stack)
    _dead(stack, monkeypatch)
    target = tmp_path / "unrelated-owned.json"
    target.write_bytes(_path(stack).read_bytes())
    _path(stack).unlink()
    _path(stack).symlink_to(target)
    assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "blocked"
    assert _path(stack).is_symlink() and target.exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


def test_oversized_intent_is_rejected_before_payload_allocation(stack, monkeypatch):
    _prepare(stack)
    _dead(stack, monkeypatch)
    path = _path(stack)
    with path.open("wb") as stream:
        stream.truncate(module._INTENT_MAX_BYTES + 1)
    original_fdopen = module.os.fdopen
    target = path.stat()

    def refuse(descriptor, *args, **kwargs):
        facts = os.fstat(descriptor)
        if (facts.st_dev, facts.st_ino) == (target.st_dev, target.st_ino):
            pytest.fail("oversized admission intent reached allocation")
        return original_fdopen(descriptor, *args, **kwargs)

    monkeypatch.setattr(module.os, "fdopen", refuse)
    assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "blocked"
    assert path.exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


def test_copied_private_root_cannot_release_original_reservation(stack, monkeypatch, tmp_path):
    _prepare(stack)
    _dead(stack, monkeypatch)
    copied = tmp_path / "copied-private"
    shutil.copytree(stack.root, copied)
    other = DisplayAdmissionIntents(copied, store_path=stack.store.db_path, accounting_root=stack.accountant._tool_root)
    assert other.recover(stack.store, stack.accountant)[0]["state"] == "blocked"
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


@pytest.mark.parametrize("wrong_owner", ["store", "accountant"])
def test_wrong_durable_owner_cannot_release_capacity(stack, monkeypatch, tmp_path, wrong_owner):
    _prepare(stack)
    _dead(stack, monkeypatch)
    other_store = MediaTaskStore(tmp_path / "other.sqlite3")
    other_accountant = DisplayStorageAccountant(tmp_path / "other-tools")
    try:
        with pytest.raises(OSError, match="different"):
            stack.owner.recover(
                other_store if wrong_owner == "store" else stack.store,
                other_accountant if wrong_owner == "accountant" else stack.accountant,
            )
    finally:
        other_store._conn.close()
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE


def test_corrupt_intent_cannot_release_a_semantic_reservation(stack, monkeypatch):
    _prepare(stack)
    semantic = stack.accountant.reserve(scope="semantic", task_id=TASK)
    _dead(stack, monkeypatch)
    record = json.loads(_path(stack).read_bytes())
    record["reservationId"] = semantic
    _path(stack).write_bytes(_canonical(record))
    before = stack.accountant.task_usage(TASK)
    assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "blocked"
    assert _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == before


def test_release_failure_is_retryable_without_claiming_success(stack, monkeypatch):
    _prepare(stack)
    _dead(stack, monkeypatch)
    with monkeypatch.context() as fault:
        def refuse(*args, **kwargs):
            raise OSError("authored release failure")
        fault.setattr(stack.accountant, "release_admission", refuse)
        result = stack.owner.recover(stack.store, stack.accountant)
        assert result[0]["state"] == "blocked"
        assert _path(stack).exists()
        assert stack.accountant.task_usage(TASK) == DISPLAY_RESERVE
    assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "released"
    assert stack.accountant.task_usage(TASK) == 0


def test_release_then_intent_deletion_failure_is_idempotently_retryable(stack, monkeypatch):
    _prepare(stack)
    _dead(stack, monkeypatch)
    original = module.os.unlink
    with monkeypatch.context() as fault:
        def refuse(name, *args, **kwargs):
            if name == OPERATION + ".json":
                raise OSError("authored intent deletion failure")
            return original(name, *args, **kwargs)
        fault.setattr(module.os, "unlink", refuse)
        assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "blocked"
        assert _path(stack).exists()
        assert stack.accountant.task_usage(TASK) == 0
    assert stack.owner.recover(stack.store, stack.accountant)[0]["state"] == "released"
    assert not _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == 0


def test_failed_prepare_never_returns_a_reservation_or_consumes_capacity(stack, monkeypatch):
    original = module.os.fsync

    def refuse(descriptor):
        if stat.S_ISREG(os.fstat(descriptor).st_mode):
            raise OSError("authored intent file fsync failure")
        return original(descriptor)

    monkeypatch.setattr(module.os, "fsync", refuse)
    with pytest.raises(OSError, match="fsync failure"):
        stack.owner.prepare(TASK, OPERATION, REQUEST)
    assert not _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == 0


def test_unverifiable_prepare_process_never_creates_an_intent(stack, monkeypatch):
    monkeypatch.setattr(module, "process_start_token", lambda pid: None)
    with pytest.raises(OSError, match="process identity"):
        stack.owner.prepare(TASK, OPERATION, REQUEST)
    assert not _path(stack).exists()
    assert stack.accountant.task_usage(TASK) == 0
