"""GC-B6AE-C (F1): the durable lifetime of the display generation.

The tests drive the PRODUCTION owners: the real task store, the real media
cache with a real lease, the real storage accountant, the real decode
sandbox and the real display service.  The only synthetic part is the
media itself, which is an authored lossless clip.

The obligations under test are the consolidated I1 findings R03 (the shared
source/epoch/dependency fence), R04 (the cleanup/cancel/recovery owner),
R05 (the physical quota and the atomic admission) and R06 (the reader and
delete barrier).
"""

from __future__ import annotations

import hashlib
import json
import os
import shutil
import signal
import sqlite3
import threading
import time
from pathlib import Path

import pytest

from display_fixtures import (
    SOURCE_IDENTITY,
    TASK_ID,
    DisplayComposition,
    build_lossless_clip,
)
from navia_runtime.modules.media_companion.display_representation.service import (
    DisplayOperationError,
    DisplayRepresentationService,
)
from navia_runtime.modules.media_companion.display_representation.storage import (
    DisplayStorageAccountant,
    StorageLimits,
    StorageQuotaError,
)
from navia_runtime.modules.media_companion.media_cache import MediaCacheError, MediaDownloadCache
from navia_runtime.modules.media_companion.task_store import MediaTaskStore, process_start_token


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    directory = tmp_path_factory.mktemp("b6ae-c-clip")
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


class _FenceService(DisplayRepresentationService):
    """A service that injects ONE concurrent event at the fence boundary.

    The mutation is the simulated concurrent event; the decode, the store,
    the cache and the accountant are the real production owners.  The
    injection point is the *observation* of the source fence, which is the
    exact moment the commit re-reads the world.
    """

    def __init__(self, *args, **kwargs) -> None:
        self._on_observe = None
        self._observations = 0
        super().__init__(*args, **kwargs)

    def arm(self, callback) -> None:
        self._on_observe = callback

    def _observed_fence(self, task_id, receipt):
        self._observations += 1
        if self._observations >= 2 and self._on_observe is not None:
            callback = self._on_observe
            self._on_observe = None
            callback()
        return super()._observed_fence(task_id, receipt)


def _fence_composition(composition):
    """Return a composition whose service injects one concurrent event."""

    service = _FenceService(
        store=composition.store,
        accountant=composition.accountant,
        private_root=composition.private_root,
        cache=composition.cache,
        input_authority=composition.input_authority,
        comprehension=composition.service._comprehension,
        sandbox_factory=composition.service._sandbox_factory,
        operation_milliseconds=composition.service._operation_milliseconds,
        cleanup_reserved_milliseconds=composition.service._cleanup_reserved_milliseconds,
        reader_milliseconds=composition.service._reader_milliseconds,
    )
    composition.service = service
    return service


# ----------------------------------------------------------------------
# R03: the shared source / epoch / dependency fence
# ----------------------------------------------------------------------


def test_the_commit_fences_a_revoked_source(composition):
    """A source that is revoked between the borrow and the commit publishes nothing."""

    service = _fence_composition(composition)
    composition.publish_task()
    request = service.request(TASK_ID, composition.request_body())

    def revoke_after_decode_cleanup() -> None:
        # This fence runs after actual worker/lease cleanup. It must not
        # reinterpret removal while a source FD is still held as an ACK.
        assert composition.cache.active_leases(SOURCE_IDENTITY) == []
        composition.cache.remove(SOURCE_IDENTITY)

    service.arm(revoke_after_decode_cleanup)
    with pytest.raises(DisplayOperationError) as raised:
        service.execute(TASK_ID, request["operationId"])
    assert raised.value.code in {"DISPLAY_SOURCE_UNAVAILABLE", "DISPLAY_REVOKED"}
    head = composition.store.head(TASK_ID)
    assert head["displayGenerationId"] is None
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "failed"


def test_the_commit_fences_a_replaced_cache_generation(composition, clip):
    """A cache entry replaced with the SAME content is a different generation."""

    service = _fence_composition(composition)
    composition.publish_task()
    request = service.request(TASK_ID, composition.request_body())
    source = Path(clip["path"])

    def replace() -> None:
        assert composition.cache.active_leases(SOURCE_IDENTITY) == []
        composition.cache.remove(SOURCE_IDENTITY)

        def produce(destination: Path) -> None:
            shutil.copyfile(source, destination)
            destination.chmod(0o600)

        composition.cache.get_or_create(SOURCE_IDENTITY, produce)

    service.arm(replace)
    with pytest.raises(DisplayOperationError) as raised:
        service.execute(TASK_ID, request["operationId"])
    assert raised.value.code == "DISPLAY_SOURCE_DRIFT"
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None


@pytest.mark.parametrize("mutation", ["cache-removal", "cache-expiry", "dependency", "missing-consent", "cancelled-consent", "task-revision", "expiry-during-dependency"])
def test_live_fence_is_checked_inside_commit_not_only_before_it(composition, monkeypatch, mutation):
    composition.publish_task()
    dependency = ["depgen_" + "c" * 64]
    original_dependency = composition.service._current_dependency_generation(TASK_ID)
    if original_dependency:
        dependency[0] = original_dependency
    else:
        dependency[0] = composition.service._source_receipt(TASK_ID)["dependencyGeneration"]
    composition.service._dependency_generation_resolver = lambda _task: dependency[0]
    request = composition.service.request(TASK_ID, composition.request_body())
    original = composition.store.commit_display_generation
    def after_last_observation(*args, **kwargs):
        if mutation == "cache-removal":
            assert composition.cache.active_leases(SOURCE_IDENTITY) == []
            composition.cache.remove(SOURCE_IDENTITY)
        elif mutation == "cache-expiry":
            connection = sqlite3.connect(composition.store.db_path)
            try:
                connection.execute("UPDATE media_download_cache SET expires_at='2000-01-01T00:00:00Z'")
                connection.commit()
            finally:
                connection.close()
        elif mutation == "dependency":
            dependency[0] = "depgen_" + "f" * 64
        elif mutation == "missing-consent":
            composition.store._conn.execute("DELETE FROM media_source_authority WHERE task_id=?", (TASK_ID,))
        elif mutation == "cancelled-consent":
            composition.store.mark_source_authority(TASK_ID, "cancelled")
        elif mutation == "expiry-during-dependency":
            from navia_runtime.modules.media_companion import task_store as store_module
            with monkeypatch.context() as clock:
                def delayed_dependency(_task):
                    clock.setattr(store_module, "utc_now", lambda: "2999-01-01T00:00:00Z")
                    return dependency[0]
                kwargs["current_dependency_generation"] = delayed_dependency
                return original(*args, **kwargs)
        else:
            composition.store._conn.execute("UPDATE media_tasks SET revision=revision+1 WHERE task_id=?", (TASK_ID,))
        return original(*args, **kwargs)
    monkeypatch.setattr(composition.store, "commit_display_generation", after_last_observation)
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.execute(TASK_ID, request["operationId"])
    expected_code = {"cache-removal": "DISPLAY_REVOKED", "task-revision": "DISPLAY_STALE_BINDING"}
    assert raised.value.code == expected_code.get(mutation, "DISPLAY_SOURCE_DRIFT")
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None


def test_concurrent_identical_admission_replays_one_slot_and_one_reservation(composition, monkeypatch):
    composition.publish_task()
    body = composition.request_body()
    barrier = threading.Barrier(2)
    original = composition.store.display_operation_for_slot
    def both_initially_absent(*args, **kwargs):
        result = original(*args, **kwargs)
        barrier.wait(timeout=10)
        return result
    monkeypatch.setattr(composition.store, "display_operation_for_slot", both_initially_absent)
    answers, failures = [], []
    def request():
        try:
            answers.append(composition.service.request(TASK_ID, body))
        except Exception as error:
            failures.append(error)
    threads = [threading.Thread(target=request) for _ in range(2)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(15)
    assert not any(thread.is_alive() for thread in threads)
    assert failures == []
    assert len(answers) == 2
    assert answers[0]["operationId"] == answers[1]["operationId"]
    assert composition.accountant.usage()["toolRootReservedBytes"] == composition.accountant._limits.display_reservation_bytes
    events = composition.store.display_events(answers[0]["operationId"])
    assert len(events) == 1
    assert events[0]["event"] == "displayOperation" and events[0]["count"] == 1
    assert not list((composition.private_root / "display-admission-intents").glob("*.json"))


def test_the_commit_fences_an_expired_source(composition):
    """An expired source is refused; the borrow never renews it."""

    service = _fence_composition(composition)
    composition.publish_task()
    request = service.request(TASK_ID, composition.request_body())

    def expire() -> None:
        connection = sqlite3.connect(composition.store.db_path)
        connection.execute(
            "UPDATE media_download_cache SET expires_at = ? WHERE source_identity = ?",
            ("2000-01-01T00:00:00.000Z", SOURCE_IDENTITY),
        )
        connection.commit()
        connection.close()

    service.arm(expire)
    with pytest.raises(DisplayOperationError) as raised:
        service.execute(TASK_ID, request["operationId"])
    assert raised.value.code == "DISPLAY_SOURCE_DRIFT"
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None


def test_the_commit_fences_a_moved_dependency_generation(composition):
    """A dependency generation that moved is refused."""

    service = _fence_composition(composition)
    composition.publish_task()
    request = service.request(TASK_ID, composition.request_body())
    service.arm(lambda: setattr(service, "_dependency_generation_resolver", lambda _task: "depgen_" + "d" * 64))
    with pytest.raises(DisplayOperationError) as raised:
        service.execute(TASK_ID, request["operationId"])
    assert raised.value.code == "DISPLAY_SOURCE_DRIFT"
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None


def test_a_supplied_but_unverifiable_dependency_owner_is_not_a_fallback(composition):
    composition.publish_task()
    composition.service._dependency_generation_resolver = lambda _task: None
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.request(TASK_ID, composition.request_body())
    assert raised.value.code == "DISPLAY_SOURCE_UNAVAILABLE"
    assert composition.store.latest_display_operation(TASK_ID) is None
    assert composition.accountant.task_usage(TASK_ID) == 0


def test_the_commit_publishes_when_the_identity_is_unchanged(composition):
    """The positive control of the fence: nothing moved, the generation is published."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    assert operation["state"] == "committed"
    assert composition.store.display_operation(request["operationId"])["measurementsComplete"] is True
    assert "measurementsComplete" not in operation
    assert composition.store.head(TASK_ID)["displayGenerationId"] == operation["displayGenerationId"]


def test_real_success_reply_with_unknown_measurements_cannot_publish(composition, monkeypatch):
    """A real final PNG reply cannot publish when its private certainty is lost."""

    from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox

    composition.publish_task()
    service = composition.service
    baseline = composition.accountant.usage()
    request = service.request(TASK_ID, composition.request_body())
    operation_id = request["operationId"]
    assert composition.store.display_operation(operation_id)["measurementsComplete"] is False
    sandbox = service._sandbox_factory()
    assert type(sandbox) is DecodeSandbox
    decode = sandbox.decode
    observed = {}

    def lose_private_certainty(**kwargs):
        observed["verification_bytes"] = composition.store.display_operation(operation_id)["counters"]["inputBytesRead"]
        outcome = decode(**kwargs)
        assert outcome.ok and outcome.counters_complete is True
        assert len(outcome.frames) == 3 and outcome.counters["decodedFrames"] > 0
        for frame in outcome.frames:
            png = Path(frame["pngPath"]).read_bytes()
            assert png.startswith(b"\x89PNG\r\n\x1a\n")
            assert hashlib.sha256(png).hexdigest() == frame["pngSha256"]
        observed["measured"] = dict(outcome.counters)
        # Only the private completeness observation is faulted. All successful
        # decoder status, real PNGs and measured counters remain unchanged.
        outcome.counters_complete = False
        return outcome

    monkeypatch.setattr(sandbox, "decode", lose_private_certainty)
    monkeypatch.setattr(service, "_sandbox_factory", lambda: sandbox)
    with pytest.raises(DisplayOperationError) as raised:
        service.execute(TASK_ID, operation_id)
    assert raised.value.code == "DISPLAY_DECODE_FAILED" and raised.value.status == 422
    operation = composition.store.display_operation(operation_id)
    assert operation["state"] == "failed" and operation["cleanupState"] == "complete"
    assert operation["measurementsComplete"] is False
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None
    assert composition.store._conn.execute(
        "SELECT COUNT(*) FROM media_display_objects WHERE task_id=?", (TASK_ID,)
    ).fetchone()[0] == 0
    measured = observed["measured"]
    assert operation["counters"]["sourceBorrowAttempts"] == 1
    assert operation["counters"]["decodeAttempts"] == 3
    assert operation["counters"]["inputBytesRead"] == observed["verification_bytes"] + measured["inputBytesRead"]
    for key in ("decodedFrames", "pngCount", "pngBytes"):
        assert operation["counters"][key] == measured[key]
    assert not any(row["event"] == "pngPublished" for row in composition.store.display_events(operation_id))
    assert composition.cache.active_leases(SOURCE_IDENTITY) == []
    assert composition.cache._lease_rows(SOURCE_IDENTITY) == []
    assert not sandbox.running and sandbox._cleanup_complete is True
    assert not (composition.private_root / "display-generations" / TASK_ID / operation_id).exists()
    assert composition.accountant.usage()["toolRootReservedBytes"] == baseline["toolRootReservedBytes"]
    assert composition.accountant.usage()["toolRootBytes"] == baseline["toolRootBytes"]


def test_the_operation_is_bound_to_the_cache_generation(composition):
    """The durable slot carries the source facts it was reserved with."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.store.display_operation(request["operationId"])
    assert operation["measurementsComplete"] is False
    assert operation["cacheEntryGeneration"]
    assert operation["sourceMediaSha256"]
    assert operation["consentRevision"] == 1
    assert operation["dependencyGeneration"] == "depgen_" + "c" * 64
    assert operation["storageReservationId"]


# ----------------------------------------------------------------------
# R04: the cleanup, cancel and recovery owner
# ----------------------------------------------------------------------


def test_the_cleanup_is_verified_before_the_publication(composition):
    """A committed operation has no staged bytes left and a verified cleanup."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    assert operation["state"] == "committed"
    assert operation["cleanupState"] == "complete"
    assert composition.store.display_operation(request["operationId"])["measurementsComplete"] is True
    staged = composition.private_root / "display-generations" / TASK_ID / request["operationId"]
    assert not staged.exists()


def test_a_cancelled_operation_stops_its_worker(composition):
    """A cancellation really stops the worker, not only the database row."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    service = composition.service
    observed: dict[str, object] = {}

    def cancel_when_running() -> None:
        deadline = time.monotonic() + 30.0
        while time.monotonic() < deadline:
            sandbox = service._workers.get(request["operationId"])
            if sandbox is not None and sandbox.running:
                observed["sandbox"] = sandbox
                service.cancel(TASK_ID, request["operationId"])
                return
            time.sleep(0.002)
        observed["timeout"] = True

    worker = threading.Thread(target=cancel_when_running, daemon=True)
    worker.start()
    with pytest.raises(DisplayOperationError):
        service.execute(TASK_ID, request["operationId"])
    worker.join(timeout=30)
    assert "timeout" not in observed, "the decode finished before the cancellation"
    sandbox = observed["sandbox"]
    assert sandbox.running is False
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "cancelled"
    assert composition.store.head(TASK_ID)["displayGenerationId"] is None


def test_the_recovery_cleans_without_decoding(composition):
    """The recovery aborts the operation, cleans its bytes and never decodes."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    staged = composition.private_root / "display-generations" / TASK_ID / request["operationId"]
    staged.mkdir(parents=True, exist_ok=True)
    (staged / "frames").mkdir(parents=True, exist_ok=True)
    (staged / "frames" / "frame-00.png").write_bytes(b"orphan")

    composition.store._conn.execute(
        "UPDATE media_display_operations SET operation_owner_pid=-1, operation_owner_start='dead' WHERE operation_id=?",
        (request["operationId"],),
    )

    recovered = composition.service.recover()
    assert any(entry["operationId"] == request["operationId"] for entry in recovered)
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "failed"
    assert operation["failureCode"] == "DISPLAY_RECOVERY_ABORTED"
    assert operation["cleanupState"] == "complete"
    assert not staged.exists()
    # The slot stays consumed: a recovery never restores an operation.
    replay = composition.service.request(TASK_ID, composition.request_body())
    assert replay["operationId"] == request["operationId"]
    assert replay["state"] == "failed"


@pytest.mark.parametrize("failure", ["delete", "accounting"])
def test_recovery_retries_failed_cleanup_without_releasing_capacity(composition, monkeypatch, failure):
    import navia_runtime.modules.media_companion.display_representation.service as service_module

    composition.publish_task()
    accepted = composition.service.request(TASK_ID, composition.request_body())
    operation_id = accepted["operationId"]
    composition.store.transition_display_operation(
        operation_id, expected_state="reserved", new_state="decoding"
    )
    generation_id = "88888888-0000-4000-8000-000000000088"
    composition.store.set_operation_installation(operation_id, generation_id)
    target = composition.private_root / "display-generations" / TASK_ID / generation_id
    target.mkdir(parents=True)
    (target / "partial.png").write_bytes(b"owned-install")
    composition.store._conn.execute(
        "UPDATE media_display_operations SET operation_owner_pid=-1, operation_owner_start='dead' WHERE operation_id=?",
        (operation_id,),
    )
    before = composition.accountant.usage()["toolRootBytes"]
    assert before > 0

    with monkeypatch.context() as fault:
        if failure == "delete":
            original = service_module.shutil.rmtree

            def refuse(path, *args, **kwargs):
                if Path(path) == target:
                    raise OSError("owned deletion failure")
                return original(path, *args, **kwargs)

            fault.setattr(service_module.shutil, "rmtree", refuse)
        else:
            def refuse_release(*args, **kwargs):
                raise OSError("owned accounting failure")

            fault.setattr(composition.accountant, "release", refuse_release)
        first = composition.service.recover()
        assert first[0]["cleanupState"] == "incomplete"
        assert composition.store.display_operation(operation_id)["cleanupState"] == "incomplete"
        assert composition.accountant.usage()["toolRootBytes"] == before

    second = composition.service.recover()
    assert second[0]["cleanupState"] == "complete"
    assert not target.exists()
    assert composition.accountant.usage()["toolRootBytes"] == 0
    assert composition.store.display_operation(operation_id)["state"] == "failed"
    assert composition.service.recover() == []


def test_a_failed_operation_reports_the_real_cleanup_state(composition):
    """A failure that allocated nothing reports a complete cleanup."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    composition.cache.remove(SOURCE_IDENTITY)
    with pytest.raises(DisplayOperationError):
        composition.service.execute(TASK_ID, request["operationId"])
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "failed"
    # Nothing was allocated: the cleanup really is complete.
    assert operation["cleanupState"] == "complete"
    assert composition.accountant.usage()["toolRootBytes"] == 0


def test_an_unverified_cleanup_dominates_and_keeps_the_capacity(composition, monkeypatch):
    """A cleanup that cannot remove its bytes is a failure, not a success."""

    import navia_runtime.modules.media_companion.display_representation.service as service_module

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    staged = composition.private_root / "display-generations" / TASK_ID / request["operationId"]
    real_rmtree = service_module.shutil.rmtree

    def sabotage(path, *args, **kwargs):
        if Path(path) == staged:
            if kwargs.get("ignore_errors"):
                # The best effort cleanup cannot remove it either.
                return None
            raise OSError("the staging directory cannot be removed")
        return real_rmtree(path, *args, **kwargs)

    monkeypatch.setattr(service_module.shutil, "rmtree", sabotage)
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.execute(TASK_ID, request["operationId"])
    assert raised.value.code == "DISPLAY_CLEANUP_FAILED"
    operation = composition.store.display_operation(request["operationId"])
    assert operation["state"] == "failed"
    assert operation["failureCode"] == "DISPLAY_CLEANUP_FAILED"
    assert operation["cleanupState"] == "incomplete"
    # The bytes are still there: the capacity stays occupied.
    assert composition.accountant.usage()["toolRootBytes"] > 0


# ----------------------------------------------------------------------
# R05: the physical quota and the atomic admission
# ----------------------------------------------------------------------


def test_the_capacity_is_charged_with_the_physical_bytes(composition):
    """The charge is the physical size of the installed generation."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation = operation["displayGenerationId"]
    base = composition.private_root / "display-generations" / TASK_ID / generation
    physical = sum(path.stat().st_size for path in base.rglob("*") if path.is_file())
    assert physical > 0
    usage = composition.accountant.usage()
    assert usage["toolRootChargedBytes"] == physical
    assert usage["toolRootBytes"] == physical


def test_a_failed_operation_releases_an_unused_reservation(composition):
    """A failure that never installed anything leaves the capacity free."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    composition.cache.remove(SOURCE_IDENTITY)
    with pytest.raises(DisplayOperationError):
        composition.service.execute(TASK_ID, request["operationId"])
    usage = composition.accountant.usage()
    assert usage["toolRootBytes"] == 0


def test_a_failed_deletion_keeps_the_capacity(tmp_path):
    """A charge is only released after the deletion was verified."""

    accountant = DisplayStorageAccountant(tmp_path / "tool-root")
    reservation = accountant.reserve(scope="display", task_id="task-a")
    accountant.settle(reservation, actual_bytes=4096)
    assert accountant.usage()["toolRootBytes"] == 4096
    with pytest.raises(StorageQuotaError):
        accountant.release(reservation)
    assert accountant.usage()["toolRootBytes"] == 4096
    accountant.release(reservation, verified_deleted=True)
    assert accountant.usage()["toolRootBytes"] == 0


def test_an_over_settlement_is_charged_in_full(tmp_path):
    """An object that is larger than its reservation is charged in full."""

    accountant = DisplayStorageAccountant(
        tmp_path / "tool-root",
        StorageLimits(
            persistent_tool_root_bytes=100000,
            persistent_task_bytes=100000,
            semantic_reservation_bytes=16,
            display_reservation_bytes=16,
        ),
    )
    reservation = accountant.reserve(scope="display", task_id="task-a")
    accountant.settle(reservation, actual_bytes=4096)
    assert accountant.usage()["toolRootChargedBytes"] == 4096


def test_the_admission_and_the_reservation_are_one_step(tmp_path):
    """A full tool root refuses the admission without consuming the slot."""

    accountant = DisplayStorageAccountant(
        tmp_path / "tool-root",
        StorageLimits(
            persistent_tool_root_bytes=1024,
            persistent_task_bytes=1024,
            semantic_reservation_bytes=16,
            display_reservation_bytes=1024,
        ),
    )
    accountant.reserve(scope="display", task_id="other-task")
    with pytest.raises(StorageQuotaError):
        accountant.reserve(scope="display", task_id="task-a")
    usage = accountant.usage()
    assert usage["toolRootBytes"] == 1024


def test_two_accountants_share_one_tool_root(tmp_path):
    """Two Runtimes on one tool root never both believe the last byte is free."""

    limits = StorageLimits(
        persistent_tool_root_bytes=1024,
        persistent_task_bytes=1024,
        semantic_reservation_bytes=16,
        display_reservation_bytes=1024,
    )
    first = DisplayStorageAccountant(tmp_path / "tool-root", limits)
    second = DisplayStorageAccountant(tmp_path / "tool-root", limits)
    first.reserve(scope="display", task_id="task-a")
    with pytest.raises(StorageQuotaError):
        second.reserve(scope="display", task_id="task-b")
    assert second.usage()["toolRootBytes"] == 1024


# ----------------------------------------------------------------------
# The cross process oracles
# ----------------------------------------------------------------------


def _child_request(root: str, task_id: str, source_identity: str, barrier, queue) -> None:
    """One independent process that admits a display request.

    The child owns its own Runtime objects: the shared tool root, the
    shared task store and the shared cache are the only shared facts.
    """

    from display_fixtures import DisplayComposition

    try:
        composition = DisplayComposition(
            Path(root), task_id=task_id, source_identity=source_identity
        )
        composition.accountant = DisplayStorageAccountant(
            Path(root) / "tool-root", _TIGHT_LIMITS
        )
        composition.service._accountant = composition.accountant
        composition.publish_task()
        barrier.wait(timeout=120)
        request = composition.service.request(task_id, composition.request_body())
        queue.put(("reserved", task_id, request["operationId"]))
    except DisplayOperationError as error:
        queue.put(("refused", task_id, error.code, error.status))
    except Exception as error:  # pragma: no cover - defensive
        queue.put(("error", task_id, type(error).__name__, str(error)[:200]))


_TIGHT_LIMITS = StorageLimits(
    persistent_tool_root_bytes=1024,
    persistent_task_bytes=1024,
    semantic_reservation_bytes=16,
    display_reservation_bytes=1024,
)


def test_two_processes_race_for_the_last_capacity(tmp_path, clip):
    """Two INDEPENDENT processes race for the last capacity.

    Exactly one is admitted; the other is refused with 507 and consumes
    NO operation slot.  The barrier makes the race deterministic.
    """

    import multiprocessing

    root = tmp_path / "shared"
    root.mkdir(parents=True, exist_ok=True)
    (root / "tool-root").mkdir(parents=True, exist_ok=True)
    # The source identities are distinct so that the CAPACITY is the only
    # shared resource of the race.
    tasks = [
        ("media_task_" + "b" * 32, "portal:bilibili:BV11raceone:41828944992:p1"),
        ("media_task_" + "c" * 32, "portal:bilibili:BV11racetwo:41828944992:p1"),
    ]
    context = multiprocessing.get_context("spawn")
    barrier = context.Barrier(2)
    queue = context.Queue()
    # The cache entries are created BEFORE the children exist: the cache
    # recovery of a starting Runtime removes the unknown staging files of
    # the same root, and a running producer must not be disturbed.
    seed = DisplayComposition(root)
    def produce(destination):
        shutil.copyfile(clip["path"], destination)
        destination.chmod(0o600)

    for _task_id, source_identity in tasks:
        seed.cache.get_or_create(source_identity, produce)
    seed.cache._conn.close()
    seed.store.close()
    processes = []
    for task_id, source_identity in tasks:
        process = context.Process(
            target=_child_request,
            args=(str(root), task_id, source_identity, barrier, queue),
        )
        process.start()
        processes.append(process)
    results = [queue.get(timeout=180) for _ in processes]
    for process in processes:
        process.join(timeout=180)
        assert process.exitcode == 0, process.exitcode
    outcomes = sorted(result[0] for result in results)
    assert outcomes == ["refused", "reserved"], results
    refused = next(result for result in results if result[0] == "refused")
    assert refused[2] == "DISPLAY_STORAGE_QUOTA_EXCEEDED"
    assert refused[3] == 507
    reserved = next(result for result in results if result[0] == "reserved")
    # The refused process consumed NO operation slot.
    store = MediaTaskStore(root / "navia.sqlite3")
    assert store.latest_display_operation(refused[1]) is None
    assert store.display_operation(reserved[2]) is not None


def _child_remove_cache(root: str, source_identity: str, queue, wait_seconds: float = 5.0) -> None:
    """One independent process that revokes a cache entry."""

    from navia_runtime.modules.media_companion.media_cache import MediaDownloadCache

    cache = None
    try:
        cache = MediaDownloadCache(Path(root) / "cache", Path(root) / "navia.sqlite3")
        cache.remove(source_identity, deadline_monotonic=time.monotonic() + wait_seconds)
        queue.put(("removed", source_identity))
    except MediaCacheError as error:
        queue.put(("busy", source_identity, error.code, error.status))
    except Exception as error:  # pragma: no cover - defensive
        queue.put(("error", source_identity, type(error).__name__, str(error)[:200]))
    finally:
        if cache is not None:
            cache._conn.close()


def test_a_revocation_in_another_process_is_observed(tmp_path):
    """The durable revocation of one process is observed by the other."""

    import multiprocessing

    root = tmp_path / "shared"
    root.mkdir(parents=True, exist_ok=True)
    composition = DisplayComposition(root)

    def produce(destination: Path) -> None:
        destination.write_bytes(b"not-a-media-file")

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    lease = composition.cache.borrow_exact(SOURCE_IDENTITY, operation_id="probe")
    assert composition.cache.is_revoked(SOURCE_IDENTITY, lease.cache_entry_generation) is False

    context = multiprocessing.get_context("fork")
    queue = context.Queue()
    process = context.Process(
        target=_child_remove_cache, args=(str(root), SOURCE_IDENTITY, queue, 0.1)
    )
    processes, queues = [process], [queue]
    try:
        process.start()
        outcome = queue.get(timeout=120)
        process.join(timeout=120)
        assert process.exitcode == 0
        assert outcome == ("busy", SOURCE_IDENTITY, "V3_MEDIA_CACHE_FILE_INVALID", 409), outcome
        # Revocation precedes deletion. An open source FD forbids an ACK.
        assert composition.cache.is_revoked(SOURCE_IDENTITY, lease.cache_entry_generation) is True
        assert composition.cache.entry_state(SOURCE_IDENTITY)["revoked"] is True
        assert lease.path.exists() and not lease.released
        assert os.pread(lease.descriptor, 1, 0) == b"n"
        with pytest.raises(MediaCacheError) as raised:
            composition.cache.borrow_exact(SOURCE_IDENTITY, operation_id="probe-2")
        assert raised.value.code == "V3_MEDIA_CACHE_SOURCE_REVOKED"
        composition.cache.release_lease(lease)
        queue2 = context.Queue()
        process2 = context.Process(target=_child_remove_cache, args=(str(root), SOURCE_IDENTITY, queue2))
        processes.append(process2)
        queues.append(queue2)
        process2.start()
        outcome2 = queue2.get(timeout=120)
        process2.join(timeout=120)
        assert process2.exitcode == 0
        assert outcome2 == ("removed", SOURCE_IDENTITY), outcome2
        assert composition.cache.entry_state(SOURCE_IDENTITY) is None
        assert not lease.path.exists() and composition.cache._lease_rows(SOURCE_IDENTITY) == []
    finally:
        if not lease.released:
            composition.cache.release_lease(lease)
        for child in processes:
            if child.pid is not None:
                if child.is_alive():
                    child.kill()
                child.join(10)
        for result_queue in queues:
            result_queue.close()
            result_queue.join_thread()


def _owned_source_processes(parent_pid: int) -> set[int]:
    """Walk only the production launcher's test-owned descendant tree."""

    result, pending = {parent_pid}, [parent_pid]
    while pending:
        current = pending.pop()
        for children_file in Path(f"/proc/{current}/task").glob("*/children"):
            try:
                children = [int(value) for value in children_file.read_text().split()]
            except (OSError, ValueError):
                continue
            for child in children:
                if child not in result:
                    result.add(child)
                    pending.append(child)
    return result


def _owned_process_state(pid: int, token: str) -> str | None:
    if process_start_token(pid) != token:
        return None
    try:
        return Path(f"/proc/{pid}/stat").read_text().rsplit(") ", 1)[1].split()[0]
    except (OSError, IndexError):
        return None


def _source_inode_fds(pid: int, inode: tuple[int, int]) -> list[str]:
    found = []
    for candidate in Path(f"/proc/{pid}/fd").glob("*"):
        try:
            metadata = candidate.stat()
        except OSError:
            continue
        if (metadata.st_dev, metadata.st_ino) == inode:
            found.append(str(candidate))
    return found


@pytest.mark.parametrize("mode,phase", [
    pytest.param(mode, phase, id=f"{phase}-{mode}")
    for phase in ("worker-poll", "slot-wait", "frame-collection")
    for mode in ("cache-clear", "consent-revoke")
] + [
    pytest.param("cache-expiry", "worker-poll", id="worker-poll-cache-expiry"),
    pytest.param("cache-lru", "worker-poll", id="worker-poll-cache-lru"),
])
def test_real_service_revocation_closes_worker_and_source_before_cache_ack(composition, monkeypatch, mode, phase):
    """T06 service/head composition with a real decode-mode namespace worker.

    Only host scheduling is controlled: hold a real slot wait, an observed
    decode worker, or collection of actual decoded PNGs, then let real cache
    revocation drive the unchanged cancellation callback. No decoder outcome,
    cleanup result or product head is supplied by the test.
    """

    import fcntl

    from navia_runtime.modules.media_companion import media_cache as cache_module
    from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox, SandboxError

    filler_identity = "portal:bilibili:BV11fixture:41828944993:p1"
    filler = filler_entry = None
    if mode == "cache-lru":
        capacity = os.statvfs(composition.cache.root)
        assert capacity.f_bavail * capacity.f_frsize >= cache_module.MIN_QUOTA_BYTES, "512 MiB fixture capacity required"

        def produce_filler(destination):
            # Separate authored all-zero object; the real cache hashes all
            # logical bytes. Never mutate the displayed source or its proof.
            with destination.open("r+b") as handle:
                handle.truncate(cache_module.MIN_QUOTA_BYTES)

        filler = composition.cache.get_or_create(filler_identity, produce_filler)
        filler_entry = composition.cache.lookup_exact(filler_identity)
        assert filler.stat().st_size == filler_entry["byteLength"] == cache_module.MIN_QUOTA_BYTES
        expected = hashlib.sha256()
        zeros = b"\0" * (1024 * 1024)
        for _ in range(cache_module.MIN_QUOTA_BYTES // len(zeros)):
            expected.update(zeros)
        assert filler_entry["contentSha256"] == expected.hexdigest()

    composition.publish_task()
    service = composition.service
    baseline = composition.accountant.usage()
    request = service.request(TASK_ID, composition.request_body())
    operation_id = request["operationId"]
    entry = composition.cache.lookup_exact(SOURCE_IDENTITY)
    generation = entry["cacheEntryGeneration"]
    source = composition.cache.root / entry["filename"]
    metadata = source.stat()
    if mode == "cache-lru":
        # Refresh only the real source's access timestamp via the normal hit
        # path. A cache-local UTC clock makes LRU ordering deterministic.
        with monkeypatch.context() as clock:
            clock.setattr(cache_module, "utc_now", lambda: entry["createdAt"])
            assert composition.cache.get_or_create(
                SOURCE_IDENTITY, lambda _path: pytest.fail("source must remain an unchanged cache hit")
            ) == source
        rows = composition.cache._conn.execute(
            "SELECT source_identity,accessed_at FROM media_download_cache ORDER BY accessed_at"
        ).fetchall()
        assert [row["source_identity"] for row in rows] == [SOURCE_IDENTITY, filler_identity]
        assert rows[0]["accessed_at"] < rows[1]["accessed_at"]
        assert composition.cache.lookup_exact(SOURCE_IDENTITY) == entry
        assert hashlib.sha256(source.read_bytes()).hexdigest() == entry["contentSha256"]
        assert metadata.st_size + filler.stat().st_size > cache_module.MIN_QUOTA_BYTES
    inode = (metadata.st_dev, metadata.st_ino)
    sandbox = service._sandbox_factory()
    assert type(sandbox) is DecodeSandbox
    sandbox._tool_root = composition.tool_root
    slot_descriptor = None
    if phase == "slot-wait":
        slot_descriptor = os.open(composition.tool_root / "display-decoder.slot", os.O_RDWR | os.O_CREAT, 0o600)
        fcntl.flock(slot_descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
    monkeypatch.setattr(service, "_sandbox_factory", lambda: sandbox)
    cancel_requested = sandbox._cancel_requested
    worker_ready, release_worker = threading.Event(), threading.Event()
    deletion_waiting, release_deletion = threading.Event(), threading.Event()
    execute_done, acknowledged = threading.Event(), threading.Event()
    observed, failures, owned = {}, [], {}
    order = []
    armed = True
    slot_checks = 0

    def wait_at_source_barrier():
        leases = composition.cache.active_leases(SOURCE_IDENTITY)
        assert len(leases) == 1 and leases[0].operation_id == operation_id
        observed["lease"] = leases[0]
        payload = json.loads((sandbox._owned_scratch / "payload.json").read_bytes())
        assert payload["mode"] == "decode" and len(payload["requests"]) == 3
        assert not leases[0].released
        observed["verification_bytes"] = composition.store.display_operation(operation_id)["counters"]["inputBytesRead"]
        worker_ready.set()
        assert release_worker.wait(20), "test did not release the service cancellation poll"
        result = cancel_requested()
        observed["cancel_requested"] = result
        return result

    collect_frames = sandbox._collect_frames

    def observe_real_collection(outcome, staging, output_dir):
        assert outcome.ok and len(outcome.frames) == 3
        assert outcome.counters_complete is True
        assert outcome.counters["decodedFrames"] > 0 and outcome.counters["inputBytesRead"] > 0
        for frame in outcome.frames:
            png = (staging / frame["pngFilename"]).read_bytes()
            assert png.startswith(b"\x89PNG\r\n\x1a\n")
            assert hashlib.sha256(png).hexdigest() == frame["pngSha256"]
        observed["measured_counters"] = dict(outcome.counters)
        observed["collection_started"] = True
        return collect_frames(outcome, staging, output_dir)

    if phase == "frame-collection":
        monkeypatch.setattr(sandbox, "_collect_frames", observe_real_collection)

    def ordered_cancel_poll():
        nonlocal armed, slot_checks
        if armed and phase == "slot-wait" and sandbox._process is None:
            # The second real slot-loop poll follows an actual failed flock
            # against our held exclusive descriptor, not a fabricated busy result.
            slot_checks += 1
            if slot_checks == 2:
                armed = False
                observed["slot_waited"] = True
                assert slot_descriptor is not None
                return wait_at_source_barrier()
        if armed and phase == "frame-collection" and observed.get("collection_started"):
            armed = False
            assert not sandbox.running
            return wait_at_source_barrier()
        if armed and phase == "worker-poll" and sandbox._process is not None:
            armed = False
            deadline = time.monotonic() + 20
            while time.monotonic() < deadline:
                process = sandbox._process
                assert process is not None and process.poll() is None, "real decoder exited before its owned exec barrier"
                for pid in _owned_source_processes(process.pid):
                    token = process_start_token(pid)
                    if token is None:
                        continue
                    owned[pid] = token
                    try:
                        arguments = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")
                    except OSError:
                        continue
                    if b"/dp/worker.py" not in arguments:
                        continue
                    os.kill(pid, signal.SIGSTOP)
                    while _owned_process_state(pid, token) not in {"T", "t"}:
                        assert time.monotonic() < deadline, "owned decode worker did not stop at its barrier"
                        threading.Event().wait(0.001)
                    observed["worker"] = pid
                    assert _source_inode_fds(pid, inode), "real namespace worker did not inherit the leased source FD"
                    assert sandbox.running
                    # The real callback must observe the durable cache revoke;
                    # the test never calls service.cancel or changes its result.
                    return wait_at_source_barrier()
                threading.Event().wait(0.001)
            raise AssertionError("real decode-mode namespace worker unavailable: BLOCKED")
        return cancel_requested()

    monkeypatch.setattr(sandbox, "_cancel_requested", ordered_cancel_poll)
    deleter = MediaDownloadCache(composition.cache.root, composition.store.db_path)
    pause = deleter._pause

    def ordered_delete_wait(deadline):
        deletion_waiting.set()
        assert release_deletion.wait(20), "test did not release the cache delete wait"
        pause(deadline)

    monkeypatch.setattr(deleter, "_pause", ordered_delete_wait)

    def execute():
        try:
            service.execute(TASK_ID, operation_id)
            failures.append("revoked service unexpectedly returned success")
        except DisplayOperationError as error:
            observed["service_failure"] = error.code
            observed["service_cause"] = error.__cause__
        except BaseException as error:
            failures.append(error)
        finally:
            execute_done.set()

    def clear_source():
        try:
            if mode == "consent-revoke":
                composition.store.mark_source_authority(TASK_ID, "cancelled")
            if mode == "cache-expiry":
                from datetime import datetime, timedelta

                expiry = datetime.fromisoformat(entry["expiresAt"].replace("Z", "+00:00"))
                future = (expiry + timedelta(milliseconds=1)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
                with monkeypatch.context() as clock:
                    clock.setattr(cache_module, "utc_now", lambda: future)
                    observed["clear"] = deleter.prune()
            elif mode == "cache-lru":
                observed["quota"] = deleter.configure(cache_module.MIN_QUOTA_BYTES, deleter.settings()["retentionHours"])
            else:
                observed["clear"] = deleter.clear()
            # This is the actual return/ACK boundary, not a later cleanup poll.
            assert not sandbox.running and observed["lease"].released
            assert not _source_inode_fds(os.getpid(), inode)
            assert all(_owned_process_state(pid, token) in {None, "Z", "X", "x"}
                       for pid, token in owned.items())
            assert composition.store.head(TASK_ID)["displayGenerationId"] is None
            order.append("ack")
            acknowledged.set()
        except BaseException as error:
            failures.append(error)

    executor = threading.Thread(target=execute, name="owned-t06-service", daemon=True)
    deletion = threading.Thread(target=clear_source, name="owned-t06-clear", daemon=True)
    executor.start()
    try:
        assert worker_ready.wait(25), failures
        assert source.exists()
        if phase == "worker-poll":
            assert sandbox.running and "worker" in observed
        else:
            assert not sandbox.running
        deletion.start()
        assert deletion_waiting.wait(10), failures
        assert composition.cache.is_revoked(SOURCE_IDENTITY, generation)
        assert source.exists() and not observed["lease"].released
        assert not acknowledged.is_set() and not execute_done.is_set()
        assert composition.store.head(TASK_ID)["displayGenerationId"] is None
        assert composition.store.display_operation(operation_id)["state"] == "decoding"
        order.append("revoked")
        release_worker.set()
        release_deletion.set()
        executor.join(20)
        deletion.join(20)
        assert not executor.is_alive() and not deletion.is_alive(), failures
        assert failures == []
        assert acknowledged.is_set() and order == ["revoked", "ack"]
        assert observed["cancel_requested"] is True
        assert observed["service_failure"] == "DISPLAY_REVOKED"
        if phase in {"slot-wait", "frame-collection"}:
            assert isinstance(observed["service_cause"], SandboxError)
            assert observed["service_cause"].code == "DISPLAY_OPERATION_STALE"
        if phase == "slot-wait":
            assert observed["slot_waited"] and slot_checks == 2
            assert sandbox._process is None and not owned
        if mode == "cache-lru":
            assert observed["quota"]["maximumBytes"] == cache_module.MIN_QUOTA_BYTES
            assert observed["quota"]["entryCount"] == 1
            assert observed["quota"]["usedBytes"] == cache_module.MIN_QUOTA_BYTES
            assert filler.exists() and composition.cache.lookup_exact(filler_identity) == filler_entry
            assert not composition.cache.is_revoked(filler_identity, filler_entry["cacheEntryGeneration"])
        else:
            assert observed["clear"] == {"removedEntries": 1, "removedBytes": metadata.st_size}
        assert not source.exists() and composition.cache._lease_rows(SOURCE_IDENTITY) == []
        assert composition.cache.active_leases(SOURCE_IDENTITY) == []
        operation = composition.store.display_operation(operation_id)
        assert operation["state"] == "stale" and operation["cleanupState"] == "complete"
        assert operation["measurementsComplete"] is (phase == "frame-collection")
        assert composition.store.head(TASK_ID)["displayGenerationId"] is None
        assert operation["counters"]["sourceBorrowAttempts"] == 1
        assert operation["counters"]["decodeAttempts"] == 3
        assert observed["verification_bytes"] >= metadata.st_size
        if phase == "frame-collection":
            measured = observed["measured_counters"]
            assert observed["service_cause"].counters == measured
            assert observed["service_cause"].counters_complete is True
            assert operation["counters"]["inputBytesRead"] == observed["verification_bytes"] + measured["inputBytesRead"]
            for key in ("decodedFrames", "pngCount", "pngBytes"):
                assert operation["counters"][key] == measured[key]
        else:
            assert operation["counters"]["inputBytesRead"] == observed["verification_bytes"]
            assert operation["counters"]["pngCount"] == 0 and operation["counters"]["pngBytes"] == 0
        events = composition.store.display_events(operation_id)
        assert sum(row["count"] for row in events if row["event"] == "displayOperation") == 1
        assert sum(row["count"] for row in events if row["event"] == "decodeAttempt") == 3
        assert not any(row["event"] == "pngPublished" for row in events)
        assert composition.accountant.usage()["toolRootReservedBytes"] == baseline["toolRootReservedBytes"]
        assert composition.accountant.usage()["toolRootBytes"] == baseline["toolRootBytes"]
        assert sandbox._cleanup_complete is True
        assert not (composition.private_root / "display-generations" / TASK_ID / operation_id).exists()
    finally:
        release_worker.set()
        release_deletion.set()
        sandbox.cancel()
        executor.join(20)
        if deletion.ident is not None:
            deletion.join(20)
        if slot_descriptor is not None:
            os.close(slot_descriptor)
        for pid, token in owned.items():
            if _owned_process_state(pid, token) not in {None, "Z", "X", "x"}:
                try:
                    os.kill(pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
        assert not executor.is_alive() and not deletion.is_alive(), "test-owned service/clear thread leaked"
        deleter._conn.close()


def _child_delete_generation(root: str, task_id: str, generation_id: str, queue) -> None:
    """One independent process that deletes a display generation."""

    from display_fixtures import DisplayComposition

    try:
        composition = DisplayComposition(Path(root), task_id=task_id)
        result = composition.service.delete_display_generation(task_id, generation_id)
        queue.put(("deleted", result["deleted"]))
    except DisplayOperationError as error:
        queue.put(("refused", error.code, error.status))
    except Exception as error:  # pragma: no cover - defensive
        queue.put(("error", type(error).__name__, str(error)[:200]))


def test_a_reader_in_another_process_blocks_the_deletion(tmp_path, clip):
    """The deletion is not acknowledged while another process reads."""

    import multiprocessing

    root = tmp_path / "shared"
    root.mkdir(parents=True, exist_ok=True)
    composition = DisplayComposition(root)
    source = Path(clip["path"])

    def produce(destination: Path) -> None:
        shutil.copyfile(source, destination)
        destination.chmod(0o600)

    composition.cache.get_or_create(SOURCE_IDENTITY, produce)
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation = operation["displayGenerationId"]
    lease = composition.store.open_read_lease(
        TASK_ID,
        generation,
        owner_epoch=int(composition.store.head(TASK_ID)["authorityEpoch"]),
        ttl_milliseconds=30000,
    )

    context = multiprocessing.get_context("fork")
    queue = context.Queue()
    process = context.Process(
        target=_child_delete_generation,
        args=(str(root), TASK_ID, generation, queue),
    )
    process.start()
    outcome = queue.get(timeout=120)
    process.join(timeout=120)
    assert process.exitcode == 0
    # The reader of THIS process blocks the deletion of the other one.
    assert outcome[0] == "refused", outcome
    assert outcome[1] == "DISPLAY_CLEANUP_FAILED"

    # The reader really closes: the other process may now delete.
    composition.store.close_read_lease(lease["leaseId"])
    queue2 = context.Queue()
    process2 = context.Process(
        target=_child_delete_generation,
        args=(str(root), TASK_ID, generation, queue2),
    )
    process2.start()
    outcome2 = queue2.get(timeout=120)
    process2.join(timeout=120)
    assert process2.exitcode == 0
    assert outcome2[0] == "deleted", outcome2
    assert not (
        composition.private_root / "display-generations" / TASK_ID / generation
    ).exists()


# ----------------------------------------------------------------------
# R06: the reader and delete barrier
# ----------------------------------------------------------------------


def test_a_reader_lease_blocks_the_deletion(composition):
    """A deletion is only acknowledged when the reader really closed."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation = operation["displayGenerationId"]
    lease = composition.store.open_read_lease(
        TASK_ID,
        generation,
        owner_epoch=int(composition.store.head(TASK_ID)["authorityEpoch"]),
        ttl_milliseconds=30000,
    )
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.delete_display_generation(TASK_ID, generation)
    assert raised.value.code == "DISPLAY_CLEANUP_FAILED"
    # The reader really closes: the deletion is acknowledged now.
    composition.store.close_read_lease(lease["leaseId"])
    result = composition.service.delete_display_generation(TASK_ID, generation)
    assert result["deleted"] is True
    assert not (
        composition.private_root / "display-generations" / TASK_ID / generation
    ).exists()


def test_a_revoked_lease_stops_the_read(composition):
    """A revoked lease never returns a byte."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation = operation["displayGenerationId"]
    manifest = composition.service.display_generation(TASK_ID, generation)
    frame_id = manifest["frames"][0]["frameId"]
    composition.store.revoke_read_leases(TASK_ID)
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.frame_bytes(TASK_ID, generation, frame_id)
    assert raised.value.code == "DISPLAY_REVOKED"


def test_deleted_generation_releases_only_its_charge_and_stays_unreadable(composition):
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation = operation["displayGenerationId"]
    other = composition.accountant.reserve(scope="display", task_id="other-task")
    composition.accountant.settle(other, actual_bytes=4096)
    assert composition.accountant.usage()["toolRootBytes"] > 4096
    result = composition.service.delete_display_generation(TASK_ID, generation)
    assert result["deleted"] is True
    assert composition.accountant.usage()["toolRootBytes"] == 4096
    assert composition.service.delete_display_generation(TASK_ID, generation) == result
    assert composition.accountant.usage()["toolRootBytes"] == 4096
    with pytest.raises(DisplayOperationError) as raised:
        composition.service.display_generation(TASK_ID, generation)
    assert raised.value.code == "DISPLAY_REVOKED"


def test_delete_accounting_failure_retains_charge_until_verified_retry(composition, monkeypatch):
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation = operation["displayGenerationId"]
    before = composition.accountant.usage()["toolRootBytes"]
    with monkeypatch.context() as fault:
        def refuse(*args, **kwargs):
            raise OSError("owned injected accounting failure")
        fault.setattr(composition.accountant, "release", refuse)
        with pytest.raises(DisplayOperationError) as raised:
            composition.service.delete_display_generation(TASK_ID, generation)
        assert raised.value.code == "DISPLAY_CLEANUP_FAILED"
        assert composition.accountant.usage()["toolRootBytes"] == before
    assert composition.service.delete_display_generation(TASK_ID, generation)["deleted"] is True
    assert composition.accountant.usage()["toolRootBytes"] == 0


def test_deleting_retired_generation_does_not_revoke_current_reader(composition):
    import json
    from navia_runtime.modules.media_companion.comprehension.service import MediaComprehensionService
    composition.publish_task()
    first = composition.service.request(TASK_ID, composition.request_body())
    old = composition.service.execute(TASK_ID, first["operationId"])["displayGenerationId"]
    semantic = composition.store.semantic_generation(
        TASK_ID, composition.store.head(TASK_ID)["semanticGenerationId"]
    )
    derivative = json.loads((composition.private_root / semantic["relativePath"]).read_bytes())
    brief = derivative["brief"]["text"]
    derivative["brief"]["text"] = ("B" if brief[0] != "B" else "A") + brief[1:]
    MediaComprehensionService(composition.store, composition.private_root,
                              storage_accountant=composition.accountant)._save_grounded_v2_1(derivative)
    body = composition.request_body(idempotency_key="33333333-2222-4333-8444-555555555555")
    second = composition.service.request(TASK_ID, body)
    current = composition.service.execute(TASK_ID, second["operationId"])["displayGenerationId"]
    manifest = composition.service.display_generation(TASK_ID, current)
    lease = composition.store.open_read_lease(
        TASK_ID, current, owner_epoch=composition.store.head(TASK_ID)["authorityEpoch"],
        ttl_milliseconds=30000,
    )
    try:
        assert composition.service.delete_display_generation(TASK_ID, old)["deleted"] is True
        assert composition.store.read_lease_state(lease["leaseId"])["state"] == "active"
        assert composition.service.display_generation(TASK_ID, current) == manifest
        assert composition.service.frame_bytes(TASK_ID, current, manifest["frames"][0]["frameId"])
    finally:
        composition.store.close_read_lease(lease["leaseId"])


def test_cancel_before_execute_releases_capacity_without_restoring_slot(composition):
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    assert composition.accountant.usage()["toolRootReservedBytes"] > 0
    cancelled = composition.service.cancel(TASK_ID, request["operationId"])
    assert cancelled["state"] == "cancelled"
    assert cancelled["cleanupState"] == "complete"
    assert composition.accountant.usage()["toolRootBytes"] == 0
    assert composition.service.recover() == []
    replay = composition.service.request(TASK_ID, composition.request_body())
    assert replay["operationId"] == request["operationId"]
    assert replay["state"] == "cancelled"
    assert composition.accountant.usage()["toolRootBytes"] == 0


def test_manifest_read_cannot_acknowledge_after_its_generation_is_revoked(composition, monkeypatch):
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    generation = composition.service.execute(TASK_ID, request["operationId"])["displayGenerationId"]
    original = composition.service._read_display_generation
    reached, resume = threading.Event(), threading.Event()
    def blocked(task_id, generation_id):
        document = original(task_id, generation_id)
        reached.set()
        assert resume.wait(5)
        return document
    monkeypatch.setattr(composition.service, "_read_display_generation", blocked)
    result = []
    def read():
        try:
            result.append(composition.service.display_generation(TASK_ID, generation))
        except DisplayOperationError as error:
            result.append(error.code)
    reader = threading.Thread(target=read)
    reader.start()
    assert reached.wait(5)
    composition.store.revoke_read_leases(TASK_ID, generation_id=generation)
    assert not composition.store.await_readers_closed(TASK_ID, generation_id=generation,
                                                      timeout_milliseconds=10)
    resume.set()
    reader.join(5)
    assert not reader.is_alive()
    assert result == ["DISPLAY_REVOKED"]
    assert composition.service.delete_display_generation(TASK_ID, generation)["deleted"] is True


def test_confirmed_dead_reader_is_reclaimed_but_live_expired_reader_is_not(composition):
    import subprocess
    import sys
    import json
    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    generation = composition.service.execute(TASK_ID, request["operationId"])["displayGenerationId"]
    epoch = composition.store.head(TASK_ID)["authorityEpoch"]
    script = (
        "import json,sys; from navia_runtime.modules.media_companion.task_store import MediaTaskStore; "
        "s=MediaTaskStore(sys.argv[1]); print(json.dumps(s.open_read_lease(sys.argv[2],sys.argv[3],"
        "owner_epoch=int(sys.argv[4]),ttl_milliseconds=1)))"
    )
    child = subprocess.run([sys.executable, "-c", script, str(composition.store.db_path), TASK_ID,
                            generation, str(epoch)], capture_output=True, text=True, timeout=30)
    assert child.returncode == 0, child.stderr
    lease = json.loads(child.stdout)
    assert composition.store.open_read_leases(TASK_ID) == []
    assert composition.store.read_lease_state(lease["leaseId"])["state"] == "closed"
    live = composition.store.open_read_lease(TASK_ID, generation, owner_epoch=epoch, ttl_milliseconds=-1)
    try:
        assert len(composition.store.open_read_leases(TASK_ID)) == 1
        assert not composition.store.await_readers_closed(TASK_ID, generation_id=generation,
                                                          timeout_milliseconds=10)
    finally:
        composition.store.close_read_lease(live["leaseId"])
    assert composition.service.delete_display_generation(TASK_ID, generation)["deleted"] is True


def test_a_lease_needs_the_published_generation(composition):
    """A lease for a generation that is not published is refused."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    composition.service.execute(TASK_ID, request["operationId"])
    with pytest.raises(Exception) as raised:
        composition.store.open_read_lease(
            TASK_ID,
            "00000000-0000-4000-8000-0000000000ff",
            owner_epoch=int(composition.store.head(TASK_ID)["authorityEpoch"]),
            ttl_milliseconds=30000,
        )
    assert getattr(raised.value, "code", "") == "DISPLAY_STALE_BINDING"


def test_the_decoded_png_is_the_real_frame(composition):
    """The published PNG is the real decoded frame, not a placeholder."""

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation = composition.service.execute(TASK_ID, request["operationId"])
    generation = operation["displayGenerationId"]
    manifest = composition.service.display_generation(TASK_ID, generation)
    payload = composition.service.frame_bytes(
        TASK_ID, generation, manifest["frames"][0]["frameId"]
    )
    assert hashlib.sha256(payload).hexdigest() == manifest["frames"][0]["pngSha256"]
    assert len(payload) == manifest["frames"][0]["byteLength"]
    assert payload[:8] == b"\x89PNG\r\n\x1a\n"


# ----------------------------------------------------------------------
# The durable display journal (GC-B6AE-C / H03)
# ----------------------------------------------------------------------


def test_the_display_journal_is_durable_and_monotonic(composition):
    """The accepted operation, the attempts and the publication are journaled."""

    from navia_runtime.modules.media_companion.display_representation.journal import (
        journal_has_gap,
        read_display_journal,
    )

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation_id = request["operationId"]
    # The accepted operation is journaled BEFORE the decode starts.
    accepted = read_display_journal(composition.private_root, TASK_ID, operation_id)
    assert accepted["state"] == "valid", accepted
    assert [row["event"] for row in accepted["rows"]] == ["displayOperation"]
    assert accepted["rows"][0]["sequence"] == 1

    composition.service.execute(TASK_ID, operation_id)
    journal = read_display_journal(composition.private_root, TASK_ID, operation_id)
    assert journal["state"] == "valid", journal
    rows = journal["rows"]
    assert [row["sequence"] for row in rows] == list(range(1, len(rows) + 1))
    assert journal_has_gap(rows) is False
    events = [row["event"] for row in rows]
    assert events[0] == "displayOperation"
    assert events[-1] == "pngPublished"
    assert events.count("displayOperation") == 1
    assert events.count("pngPublished") == 1
    # The attempts are the CHAPTER RESERVATIONS.
    assert events.count("decodeAttempt") == 3
    # The publication carries the PUBLISHED frame count.
    published = rows[-1]
    assert published["count"] == 3


def test_a_failed_operation_keeps_its_journaled_reservation(composition):
    """A failure never erases the durable reservation of the operation."""

    from navia_runtime.modules.media_companion.display_representation.journal import (
        read_display_journal,
    )

    composition.publish_task()
    request = composition.service.request(TASK_ID, composition.request_body())
    operation_id = request["operationId"]
    composition.cache.remove(SOURCE_IDENTITY)
    with pytest.raises(Exception):
        composition.service.execute(TASK_ID, operation_id)
    journal = read_display_journal(composition.private_root, TASK_ID, operation_id)
    assert journal["state"] == "valid", journal
    rows = journal["rows"]
    assert [row["event"] for row in rows][0] == "displayOperation"
    assert [row["sequence"] for row in rows] == list(range(1, len(rows) + 1))
    # No publication was journaled: the operation never published.
    assert "pngPublished" not in [row["event"] for row in rows]
