"""Original F2 whole-operation deadline, using controlled ns boundary faults.

The service/store/cache/accountant are real. Tests that reach installation use
the actual isolated local decoder and an authored lossless clip. The clock
does not charge accidental real test/fixture processing to the boundary oracle.
"""

from __future__ import annotations

import shutil
import time
from pathlib import Path

import pytest

from display_fixtures import SOURCE_IDENTITY, TASK_ID, DisplayComposition, build_lossless_clip
from navia_runtime.modules.media_companion.display_representation import service as service_module
from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError
from navia_runtime.modules.media_companion import task_store as task_store_module
from navia_runtime.modules.media_companion.task_store import MediaTaskStoreError, _check_display_deadline


MS = 1000000
TOTAL = 120000 * MS
CLEANUP = 5000 * MS
WORK = TOTAL - CLEANUP


class Clock:
    def __init__(self):
        self.origin = time.monotonic_ns()
        self.now = self.origin

    def __call__(self):
        return self.now

    def at(self, offset_ns):
        self.now = self.origin + offset_ns


@pytest.fixture(scope="module")
def clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("deadline-authored"), frame_count=16, fps=10)


@pytest.fixture
def composition(tmp_path, clip, monkeypatch):
    product = DisplayComposition(tmp_path)

    def produce(destination):
        shutil.copyfile(clip["path"], destination)
        destination.chmod(0o600)

    product.cache.get_or_create(SOURCE_IDENTITY, produce)
    product.publish_task()
    clock = Clock()
    class DeadlineClock:
        def monotonic_ns(self):
            return clock()

        def __getattr__(self, name):
            return getattr(time, name)

    # Override only the deadline owners, not the shared Python time module:
    # the parent phase watchdog and separately executed worker stay real.
    deadline_clock = DeadlineClock()
    monkeypatch.setattr(service_module, "time", deadline_clock)
    monkeypatch.setattr(task_store_module, "time", deadline_clock)
    yield product, clock
    product.store.close()


def _record(product, request):
    return product.store.display_operation(request["operationId"])


def _assert_failed_clean(product, request, code="DISPLAY_BUDGET_EXHAUSTED"):
    operation = _record(product, request)
    assert operation["state"] == "failed"
    assert operation["failureCode"] == code
    assert operation["cleanupState"] == "complete"
    assert product.store.head(TASK_ID)["displayGenerationId"] is None
    directory = product.private_root / "display-generations" / TASK_ID
    assert not directory.exists() or not list(directory.iterdir())
    assert product.accountant.task_usage(TASK_ID) == 0
    assert not product.cache.active_leases(SOURCE_IDENTITY)
    return operation


@pytest.mark.parametrize("reserve,offset,allowed", [
    (CLEANUP, WORK, True), (CLEANUP, WORK + 1, False),
    (0, TOTAL, True), (0, TOTAL + 1, False),
])
def test_frozen_exact_boundary_and_one_ns_over(reserve, offset, allowed):
    origin = 123456789
    if allowed:
        assert _check_display_deadline(
            origin, origin + TOTAL, cleanup_reserved_ns=reserve, now_ns=origin + offset,
        ) == origin + offset
    else:
        with pytest.raises(MediaTaskStoreError) as error:
            _check_display_deadline(
                origin, origin + TOTAL, cleanup_reserved_ns=reserve, now_ns=origin + offset,
            )
        assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"


@pytest.mark.parametrize("started,deadline,now", [
    (None, None, 100), (100, None, 100), (100, 100, 100),
    (100, 100 + TOTAL + 1, 100), (100, 100 + TOTAL, 99),
])
def test_missing_or_stale_private_clock_is_not_renewed(started, deadline, now):
    with pytest.raises(MediaTaskStoreError) as error:
        _check_display_deadline(started, deadline, now_ns=now)
    assert error.value.code == "DISPLAY_RECOVERY_ABORTED"


def test_request_origin_precedes_validation_and_refuses_delayed_admission(composition, monkeypatch):
    product, clock = composition
    body = product.request_body()
    original = service_module.contracts.package()

    class DelayedValidation:
        def validate(self, schema, value):
            original.validate(schema, value)
            if schema == service_module.REQUEST_SCHEMA_ID:
                clock.at(WORK + 1)

    monkeypatch.setattr(service_module.contracts, "package", lambda: DelayedValidation())
    with pytest.raises(DisplayOperationError) as error:
        product.service.request(TASK_ID, body)
    assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert product.store.latest_display_operation(TASK_ID) is None
    assert product.accountant.task_usage(TASK_ID) == 0


def test_quota_admission_time_is_persisted_and_not_reset_at_execute(composition, monkeypatch):
    product, clock = composition
    original_reserve = product.accountant.reserve

    def delayed_reserve(*args, **kwargs):
        result = original_reserve(*args, **kwargs)
        clock.at(110000 * MS)
        return result

    monkeypatch.setattr(product.accountant, "reserve", delayed_reserve)
    request = product.service.request(TASK_ID, product.request_body())
    operation = _record(product, request)
    assert operation["operationStartedMonotonicNs"] == clock.origin
    assert operation["operationDeadlineMonotonicNs"] == clock.origin + TOTAL
    assert operation["counters"]["elapsedMs"] == 110000
    assert not any("Monotonic" in key for key in request)
    original_factory = product.service._sandbox_factory
    observed = []

    def factory():
        sandbox = original_factory()
        original_decode = sandbox.decode

        def decode(**kwargs):
            observed.append(kwargs["deadline_monotonic"])
            result = original_decode(**kwargs)
            assert result.ok, result.detail
            clock.at(116000 * MS)
            return result

        sandbox.decode = decode
        return sandbox

    monkeypatch.setattr(product.service, "_sandbox_factory", factory)
    with pytest.raises(DisplayOperationError) as error:
        product.service.execute(TASK_ID, request["operationId"])
    assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert observed == [(clock.origin + TOTAL) / 1000000000]
    failed = _assert_failed_clean(product, request)
    assert failed["counters"]["decodedFrames"] > 0
    assert failed["counters"]["elapsedMs"] == 116000


def test_async_queue_and_duplicate_replay_cannot_extend_deadline(composition, monkeypatch):
    product, clock = composition
    body = product.request_body()
    request = product.service.request(TASK_ID, body)
    before = _record(product, request)
    clock.at(60000 * MS)
    assert product.service.request(TASK_ID, body)["operationId"] == request["operationId"]
    replay = product.store.reserve_display_operation(
        TASK_ID, operation_id="22222222-3333-4444-8555-666666666666",
        semantic_generation_id=before["semanticGenerationId"], policy_id=before["policyId"],
        request_sha256=before["requestSha256"], idempotency_key=before["idempotencyKey"],
        binding=before["binding"], counters={},
        operation_started_monotonic_ns=clock.now,
        operation_deadline_monotonic_ns=clock.now + TOTAL,
    )
    assert replay["operationStartedMonotonicNs"] == before["operationStartedMonotonicNs"]
    assert replay["operationDeadlineMonotonicNs"] == before["operationDeadlineMonotonicNs"]
    clock.at(WORK + 1)

    def forbid():
        pytest.fail("expired queue must not create a decoder")

    monkeypatch.setattr(product.service, "_sandbox_factory", forbid)
    with pytest.raises(DisplayOperationError) as error:
        product.service.execute(TASK_ID, request["operationId"])
    assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    failed = _assert_failed_clean(product, request)
    assert failed["operationDeadlineMonotonicNs"] == before["operationDeadlineMonotonicNs"]
    assert failed["counters"]["elapsedMs"] == 115000


@pytest.mark.parametrize("installation_known", [True, False])
def test_migrated_operation_without_deadline_is_cleanup_only(composition, monkeypatch, installation_known):
    product, clock = composition
    request = product.service.request(TASK_ID, product.request_body())
    product.store._conn.execute(
        "UPDATE media_display_operations SET operation_started_monotonic_ns=NULL, operation_deadline_monotonic_ns=NULL,"
        " installation_ownership_known=? WHERE operation_id=?", (int(installation_known), request["operationId"]),
    )
    stage = product.private_root / "display-generations" / TASK_ID / request["operationId"]
    stage.mkdir(parents=True)
    (stage / "owned-old-staging").write_bytes(b"owned")

    def forbid():
        pytest.fail("a migrated operation must not receive a new decoder interval")

    monkeypatch.setattr(product.service, "_sandbox_factory", forbid)
    with pytest.raises(DisplayOperationError) as error:
        product.service.execute(TASK_ID, request["operationId"])
    assert error.value.code == "DISPLAY_RECOVERY_ABORTED"
    if installation_known:
        failed = _assert_failed_clean(product, request, "DISPLAY_RECOVERY_ABORTED")
    else:
        failed = _record(product, request)
        assert failed["state"] == "failed"
        assert failed["failureCode"] == "DISPLAY_CLEANUP_FAILED"
        assert failed["cleanupState"] == "incomplete"
        assert product.accountant.task_usage(TASK_ID) == 117440512
        assert not stage.exists()
    assert failed["operationStartedMonotonicNs"] is None
    assert failed["operationDeadlineMonotonicNs"] is None


def test_admission_sql_wait_rolls_back_before_spending_slot(composition, monkeypatch):
    product, clock = composition
    original = product.store._record_display_event_in_transaction

    def delayed_event(*args, **kwargs):
        original(*args, **kwargs)
        if kwargs.get("event") == "displayOperation":
            clock.at(WORK + 1)

    monkeypatch.setattr(product.store, "_record_display_event_in_transaction", delayed_event)
    with pytest.raises(DisplayOperationError) as error:
        product.service.request(TASK_ID, product.request_body())
    assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert product.store.latest_display_operation(TASK_ID) is None
    assert product.accountant.task_usage(TASK_ID) == 0
    assert not list((product.private_root / "display-admission-intents").glob("*.json"))


@pytest.mark.parametrize("boundary", ["manifest", "copy", "file_fsync", "rename", "manifest_fsync", "directory_fsync", "publication_prep"])
def test_late_work_boundary_does_not_consume_cleanup_reserve(composition, monkeypatch, boundary):
    product, clock = composition
    request = product.service.request(TASK_ID, product.request_body())
    touched = []

    def expire():
        touched.append(boundary)
        clock.at(WORK + 1)

    if boundary in {"manifest", "publication_prep"}:
        name = "_build_manifest" if boundary == "manifest" else "_prepare_publication"
        original = getattr(product.service, name)

        def delayed(*args, **kwargs):
            result = original(*args, **kwargs)
            expire()
            return result

        monkeypatch.setattr(product.service, name, delayed)
    elif boundary == "copy":
        # Keep the original case ID; the installer now moves its only copy.
        original = service_module.os.replace

        def delayed(source, destination, *args, **kwargs):
            result = original(source, destination, *args, **kwargs)
            if Path(destination).suffix == ".png" and Path(destination).parent.parent.name != request["operationId"]:
                expire()
            return result

        monkeypatch.setattr(service_module.os, "replace", delayed)
    elif boundary == "rename":
        original = Path.replace

        def delayed(path, destination):
            result = original(path, destination)
            if path.name == "manifest.json.tmp":
                expire()
            return result

        monkeypatch.setattr(Path, "replace", delayed)
    else:
        name = "_fsync_directory" if boundary == "directory_fsync" else "_fsync"
        original = getattr(product.service, name)

        def delayed(path):
            result = original(path)
            if boundary == "directory_fsync" or (boundary == "file_fsync" and path.suffix == ".png") or (
                boundary == "manifest_fsync" and path.name == "manifest.json"
            ):
                expire()
            return result

        monkeypatch.setattr(product.service, name, delayed)
    with pytest.raises(DisplayOperationError) as error:
        product.service.execute(TASK_ID, request["operationId"])
    assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert touched
    _assert_failed_clean(product, request)


@pytest.mark.parametrize("finish_ns,committed", [(TOTAL, True), (TOTAL + 1, False), (121234 * MS, False)])
def test_cleanup_and_commit_use_remaining_total_without_clamping(composition, monkeypatch, finish_ns, committed):
    product, clock = composition
    request = product.service.request(TASK_ID, product.request_body())
    original_prepare = product.service._prepare_publication
    original_cleanup = product.service._verify_cleanup

    def prepare(*args, **kwargs):
        result = original_prepare(*args, **kwargs)
        clock.at(WORK)
        return result

    def cleanup(*args, **kwargs):
        result = original_cleanup(*args, **kwargs)
        clock.at(finish_ns)
        return result

    monkeypatch.setattr(product.service, "_prepare_publication", prepare)
    monkeypatch.setattr(product.service, "_verify_cleanup", cleanup)
    if committed:
        result = product.service.execute(TASK_ID, request["operationId"])
        assert result["state"] == "committed"
        assert result["counters"]["elapsedMs"] == 120000
        assert _record(product, request)["operationDeadlineMonotonicNs"] == clock.origin + TOTAL
        assert product.store.head(TASK_ID)["displayGenerationId"] == result["displayGenerationId"]
    else:
        with pytest.raises(DisplayOperationError) as error:
            product.service.execute(TASK_ID, request["operationId"])
        assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"
        failed = _assert_failed_clean(product, request)
        assert failed["counters"]["elapsedMs"] == finish_ns // MS


@pytest.mark.parametrize("boundary", ["dependency_guard", "precommit_event"])
def test_sql_final_deadline_rolls_back_head_object_and_event(composition, monkeypatch, boundary):
    product, clock = composition
    request = product.service.request(TASK_ID, product.request_body())
    touched = []
    if boundary == "dependency_guard":
        def dependency(task_id):
            if product.store._conn.in_transaction:
                touched.append(boundary)
                clock.at(TOTAL + 1)
            return "depgen_" + "c" * 64
        product.service._dependency_generation_resolver = dependency
    else:
        original = product.store._record_display_event_in_transaction

        def event(*args, **kwargs):
            original(*args, **kwargs)
            if kwargs.get("event") == "pngPublished":
                touched.append(boundary)
                clock.at(TOTAL + 1)

        monkeypatch.setattr(product.store, "_record_display_event_in_transaction", event)
    with pytest.raises(DisplayOperationError) as error:
        product.service.execute(TASK_ID, request["operationId"])
    assert error.value.code == "DISPLAY_BUDGET_EXHAUSTED"
    assert touched
    _assert_failed_clean(product, request)
    assert product.store._conn.execute("SELECT COUNT(*) FROM media_display_objects").fetchone()[0] == 0
    assert all(row["event"] != "pngPublished" for row in product.store.display_events(request["operationId"]))
