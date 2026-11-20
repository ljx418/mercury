"""Private measurement body/completeness durability through real decode failure.

The decoder, cache source fence, SQL transitions and restart readers are real.
Only the final counter-persist boundary is faulted. These are authored original
COUNTERS-01/OPERATION-02 regressions, not executed evidence or independent I1.
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import sqlite3
from pathlib import Path

import pytest

from display_fixtures import DisplayComposition, SOURCE_IDENTITY, TASK_ID, build_lossless_clip
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox
from navia_runtime.modules.media_companion.display_representation.journal import read_display_journal
from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("measurement-durability-clip"), frame_count=16, fps=10)


@pytest.fixture
def composition(tmp_path, clip):
    value = DisplayComposition(tmp_path)

    def produce(destination):
        shutil.copyfile(clip["path"], destination)
        destination.chmod(0o600)

    value.cache.get_or_create(SOURCE_IDENTITY, produce)
    value.publish_task()
    try:
        yield value
    finally:
        value.cache._conn.close()
        value.store.close()


def _sql_snapshot(db_path: Path, operation_id: str) -> dict:
    # A separate connection observes committed SQL, not an in-memory return.
    connection = sqlite3.connect(db_path.as_uri() + "?mode=ro", uri=True)
    try:
        connection.row_factory = sqlite3.Row
        row = connection.execute(
            "SELECT operation_id,binding_json,state,counters_json,measurements_complete,cleanup_state"
            " FROM media_display_operations WHERE operation_id=?", (operation_id,),
        ).fetchone()
        assert row is not None
        return dict(row)
    finally:
        connection.close()


def _assert_complete_body(counters: dict, observed: dict) -> None:
    raw = observed["raw"]
    assert counters["sourceBorrowAttempts"] == 1
    assert counters["decodeAttempts"] == 3
    assert observed["verification_bytes"] > 0 and raw["inputBytesRead"] > 0
    # The staged row may already contain this sum. Failure settlement must
    # not add the worker's read bytes a second time.
    assert sum(observed["post_work_reads"]) > 0
    assert counters["inputBytesRead"] == (
        observed["verification_bytes"] + sum(observed["post_work_reads"]) + raw["inputBytesRead"]
    )
    for key in ("decodedFrames", "pngCount", "pngBytes"):
        assert counters[key] == raw[key]


def _assert_journal_and_cleanup(value, operation_id: str, observed: dict, baseline: dict) -> None:
    operation = value.store.display_operation(operation_id)
    assert operation["state"] == "stale"
    assert operation["failureCode"] == "DISPLAY_REVOKED"
    assert operation["cleanupState"] == "complete"
    assert value.store.head(TASK_ID)["displayGenerationId"] is None
    assert value.store._conn.execute(
        "SELECT COUNT(*) FROM media_display_objects WHERE task_id=?", (TASK_ID,),
    ).fetchone()[0] == 0
    events = value.store.display_events(operation_id)
    assert [row["sequence"] for row in events] == [1, 2, 3, 4]
    assert [row["event"] for row in events] == [
        "displayOperation", "decodeAttempt", "decodeAttempt", "decodeAttempt",
    ]
    assert [row["count"] for row in events] == [1, 1, 1, 1]
    journal = read_display_journal(value.private_root, TASK_ID, operation_id)
    assert journal["state"] == "valid"
    assert journal["rows"] == events
    # Journal validity does not imply measurement completeness (or vice versa).
    assert value.cache.active_leases(SOURCE_IDENTITY) == []
    assert value.cache._lease_rows(SOURCE_IDENTITY) == []
    sandbox = observed["sandbox"]
    assert not sandbox.running and sandbox._cleanup_complete is True
    parent = value.private_root / "display-generations" / TASK_ID
    assert not (parent / operation_id).exists()
    installation = operation["installationGenerationId"]
    assert installation and not (parent / installation).exists()
    usage = value.accountant.usage()
    assert usage["toolRootReservedBytes"] == baseline["toolRootReservedBytes"]
    assert usage["toolRootBytes"] == baseline["toolRootBytes"]


def _actual_decode_then_source_failure(value, monkeypatch, fault: str):
    service, store = value.service, value.store
    baseline = value.accountant.usage()
    accepted = service.request(TASK_ID, value.request_body())
    operation_id = accepted["operationId"]
    initial = _sql_snapshot(store.db_path, operation_id)
    assert type(initial["measurements_complete"]) is int and initial["measurements_complete"] == 0
    sandbox = service._sandbox_factory()
    assert type(sandbox) is DecodeSandbox
    observed = {"sandbox": sandbox, "persist_calls": [], "terminal_transitions": [], "post_work_reads": []}
    entry = value.cache.lookup_exact(SOURCE_IDENTITY)
    source_stat = (value.cache.root / entry["filename"]).stat()
    source_inode = (source_stat.st_dev, source_stat.st_ino)
    real_read = os.read

    def observe_source_read(descriptor, count):
        metadata = os.fstat(descriptor)
        payload = real_read(descriptor, count)
        if "raw" in observed and (metadata.st_dev, metadata.st_ino) == source_inode and payload:
            observed["post_work_reads"].append(len(payload))
        return payload

    monkeypatch.setattr(os, "read", observe_source_read)
    decode = sandbox.decode

    def measured_decode(**kwargs):
        observed["verification_bytes"] = store.display_operation(operation_id)["counters"]["inputBytesRead"]
        outcome = decode(**kwargs)
        assert outcome.ok and outcome.counters_complete is True
        assert len(outcome.frames) == 3 and outcome.counters["decodedFrames"] > 0
        for frame in outcome.frames:
            png = Path(frame["pngPath"]).read_bytes()
            assert png.startswith(b"\x89PNG\r\n\x1a\n")
            assert hashlib.sha256(png).hexdigest() == frame["pngSha256"]
        observed["raw"] = dict(outcome.counters)
        return outcome

    monkeypatch.setattr(sandbox, "decode", measured_decode)
    monkeypatch.setattr(service, "_sandbox_factory", lambda: sandbox)
    transition = store.transition_display_operation

    def observe_transition(target_id, **kwargs):
        result = transition(target_id, **kwargs)
        if kwargs["new_state"] == "staged":
            observed["stage_arguments"] = dict(kwargs)
            observed["stage_sql"] = _sql_snapshot(store.db_path, target_id)
        elif kwargs["new_state"] in {"aborting", "stale"}:
            observed["terminal_transitions"].append(_sql_snapshot(store.db_path, target_id))
        return result

    monkeypatch.setattr(store, "transition_display_operation", observe_transition)
    fence = service._observed_fence

    def revoke_at_real_source_fence(task_id, receipt):
        if "raw" in observed and not observed.get("revoked"):
            assert "stage_sql" in observed, "failure must follow the actual staged checkpoint"
            assert value.cache.active_leases(SOURCE_IDENTITY) == []
            value.cache.revoke_source(SOURCE_IDENTITY)
            observed["revoked"] = True
        # The source fence itself produces the refusal; no error is fabricated.
        return fence(task_id, receipt)

    monkeypatch.setattr(service, "_observed_fence", revoke_at_real_source_fence)
    persist = store.persist_display_counters

    def final_counter_persist(target_id, counters, **kwargs):
        assert target_id == operation_id
        call = {
            "before": _sql_snapshot(store.db_path, target_id),
            "counters": dict(counters),
            "kwargs": dict(kwargs),
            "complete": kwargs.get("measurements_complete"),
        }
        observed["persist_calls"].append(call)
        if fault == "before-write":
            raise sqlite3.OperationalError("owned final counter persist failure before write")
        persist(target_id, counters, **kwargs)
        call["after_write"] = _sql_snapshot(store.db_path, target_id)
        if fault == "lost-response":
            raise sqlite3.OperationalError("owned response lost after final counter commit")

    monkeypatch.setattr(store, "persist_display_counters", final_counter_persist)
    with pytest.raises(DisplayOperationError) as raised:
        service.execute(TASK_ID, operation_id)
    assert raised.value.code == "DISPLAY_REVOKED"
    observed["final_sql"] = _sql_snapshot(store.db_path, operation_id)
    assert observed["revoked"] is True
    assert len(observed["persist_calls"]) == 1
    assert [row["state"] for row in observed["terminal_transitions"]] == ["aborting", "stale"]
    assert all(row["cleanup_state"] == expected for row, expected in zip(
        observed["terminal_transitions"], ["pending", "complete"],
    ))
    _assert_journal_and_cleanup(value, operation_id, observed, baseline)
    return operation_id, observed, baseline


def _reopen_and_check(value, operation_id: str, observed: dict, baseline: dict, *, complete: bool, expected_counters: dict):
    value.cache._conn.close()
    value.store.close()
    fresh = DisplayComposition(value.root)
    try:
        assert fresh.store is not value.store and fresh.service is not value.service
        private = fresh.store.display_operation(operation_id)
        assert private["measurementsComplete"] is complete
        assert private["counters"] == expected_counters
        sql = _sql_snapshot(fresh.store.db_path, operation_id)
        assert sql == observed["final_sql"]
        assert type(sql["measurements_complete"]) is int
        assert sql["measurements_complete"] == int(complete)
        assert sql["binding_json"] == observed["stage_sql"]["binding_json"]
        public = fresh.service.operation(TASK_ID, operation_id)
        assert public["state"] == "stale" and public["cleanupState"] == "complete"
        assert "measurementsComplete" not in public
        assert public["counters"] == expected_counters
        _assert_journal_and_cleanup(fresh, operation_id, observed, baseline)
        assert fresh.service.recover() == []
        assert fresh.store.display_operation(operation_id)["measurementsComplete"] is complete
    finally:
        fresh.cache._conn.close()
        fresh.store.close()


def test_failed_final_counter_write_cannot_attest_previous_counts_after_restart(composition, monkeypatch):
    operation_id, observed, baseline = _actual_decode_then_source_failure(composition, monkeypatch, "before-write")
    call = observed["persist_calls"][0]
    assert call["complete"] is True
    previous = json.loads(call["before"]["counters_json"])
    _assert_complete_body(call["counters"], observed)
    private = composition.store.display_operation(operation_id)
    assert private["counters"] == previous
    assert private["measurementsComplete"] is False
    _reopen_and_check(composition, operation_id, observed, baseline, complete=False, expected_counters=previous)


def test_staged_body_and_after_stage_failure_count_worker_bytes_once_after_restart(composition, monkeypatch):
    operation_id, observed, baseline = _actual_decode_then_source_failure(composition, monkeypatch, "none")
    arguments, staged = observed["stage_arguments"], observed["stage_sql"]
    assert arguments["measurements_complete"] is True
    assert arguments["counters"] is not None
    assert staged["state"] == "staged"
    assert type(staged["measurements_complete"]) is int and staged["measurements_complete"] == 1
    assert json.loads(staged["counters_json"]) == arguments["counters"]
    _assert_complete_body(arguments["counters"], observed)
    call = observed["persist_calls"][0]
    assert call["complete"] is True
    _assert_complete_body(call["counters"], observed)
    assert json.loads(call["after_write"]["counters_json"]) == call["counters"]
    assert call["after_write"]["measurements_complete"] == 1
    _reopen_and_check(composition, operation_id, observed, baseline, complete=True, expected_counters=call["counters"])


def test_lost_final_counter_persist_response_drops_certainty_but_retains_body_after_restart(composition, monkeypatch):
    operation_id, observed, baseline = _actual_decode_then_source_failure(composition, monkeypatch, "lost-response")
    call = observed["persist_calls"][0]
    assert call["complete"] is True
    _assert_complete_body(call["counters"], observed)
    assert json.loads(call["after_write"]["counters_json"]) == call["counters"]
    assert type(call["after_write"]["measurements_complete"]) is int
    assert call["after_write"]["measurements_complete"] == 1
    assert composition.store.display_operation(operation_id)["measurementsComplete"] is False
    _reopen_and_check(composition, operation_id, observed, baseline, complete=False, expected_counters=call["counters"])
