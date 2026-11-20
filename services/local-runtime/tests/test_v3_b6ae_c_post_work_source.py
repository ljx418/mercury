"""Original SOURCE-02 / COUNTERS-01: revalidate raw bytes after actual decode.

Real authored encoded input, cache FD, namespace decode and service lifecycle.
The fault changes one source byte only after the real decoder's valid reply.
Parent FD read observations are independent of the callback/counter arithmetic;
they do not claim an actual eight-GiB boundary run or corrupted-codec execution.
Callback faults retain confirmed counter bodies without inventing lost deltas.
The allowance-only cases use an explicitly authored decoder count, no commit.
"""

from __future__ import annotations

import builtins
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import sqlite3
import time

import pytest

from display_fixtures import DisplayComposition, SOURCE_IDENTITY, TASK_ID, build_lossless_clip
from navia_runtime.modules.media_companion import task_store as task_store_module
from navia_runtime.modules.media_companion.display_representation import isolation as isolation_module
from navia_runtime.modules.media_companion.display_representation import service as service_module
from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox, SandboxLimits
from navia_runtime.modules.media_companion.display_representation.journal import read_display_journal
from navia_runtime.modules.media_companion.display_representation.service import DisplayOperationError


@pytest.fixture(scope="module")
def encoded_clip(tmp_path_factory):
    return build_lossless_clip(tmp_path_factory.mktemp("post-work-source-clip"), frame_count=16, fps=10)


@pytest.fixture
def composition(tmp_path, encoded_clip):
    value = DisplayComposition(tmp_path)

    def produce(destination):
        shutil.copyfile(encoded_clip["path"], destination)
        destination.chmod(0o600)

    value.cache.get_or_create(SOURCE_IDENTITY, produce)
    value.publish_task()
    try:
        yield value
    finally:
        value.cache._conn.close()
        value.store.close()


def _cache_row(cache):
    row = cache._conn.execute(
        "SELECT * FROM media_download_cache WHERE source_identity=?", (SOURCE_IDENTITY,),
    ).fetchone()
    assert row is not None
    return dict(row)


def _observe_post_work(value, monkeypatch, operation_id, *, mutate):
    cache, service = value.cache, value.service
    row = _cache_row(cache)
    source = cache.root / row["filename"]
    original_bytes = source.read_bytes()
    metadata = source.stat()
    inode = (metadata.st_dev, metadata.st_ino)
    assert len(original_bytes) == row["byte_length"] == metadata.st_size
    assert hashlib.sha256(original_bytes).hexdigest() == row["content_sha256"]
    sandbox = service._sandbox_factory()
    assert type(sandbox) is DecodeSandbox
    observed = {
        "phase": "borrow", "reads": [], "opens": [], "source_copies": [],
        "validations": [], "cleanups": [], "sandbox": sandbox,
        "source": source, "original": original_bytes, "initial_row": row,
    }
    real_read, real_open = os.read, os.open
    real_builtin_open, real_io_open = builtins.open, io.open
    real_decode, real_validate = sandbox.decode, cache.validate_lease
    real_cleanup = service._verify_cleanup

    def is_source_fd(descriptor):
        try:
            current = os.fstat(descriptor)
        except (OSError, TypeError, ValueError):
            return False
        return (current.st_dev, current.st_ino) == inode

    def read(descriptor, count):
        target = is_source_fd(descriptor)
        payload = real_read(descriptor, count)
        if target and payload:
            observed["reads"].append((observed["phase"], descriptor, len(payload)))
        return payload

    def open_fd(*args, **kwargs):
        descriptor = real_open(*args, **kwargs)
        if is_source_fd(descriptor):
            observed["opens"].append(("os.open", observed["phase"], descriptor))
        return descriptor

    def open_file(original, label):
        def opened(*args, **kwargs):
            handle = original(*args, **kwargs)
            if is_source_fd(handle.fileno()):
                observed["opens"].append((label, observed["phase"], handle.fileno()))
            return handle
        return opened

    def copies_source(argument):
        try:
            path = Path(argument)
            actual = path.stat()
            return ((actual.st_dev, actual.st_ino) == inode
                    or (path.is_dir() and source.resolve().is_relative_to(path.resolve())))
        except (OSError, TypeError, ValueError):
            return False

    def copy_boundary(original, label):
        def copied(src, *args, **kwargs):
            if copies_source(src):
                observed["source_copies"].append(label)
            return original(src, *args, **kwargs)
        return copied

    def decode(**kwargs):
        leases = cache.active_leases(SOURCE_IDENTITY)
        assert len(leases) == 1 and leases[0].operation_id == operation_id
        lease = leases[0]
        assert kwargs["source_fd"] == lease.descriptor
        observed["lease"] = lease
        observed["source_fd"] = lease.descriptor
        observed["pre_decode_counter"] = value.store.display_operation(operation_id)["counters"]["inputBytesRead"]
        observed["phase"] = "decode"
        outcome = real_decode(**kwargs)
        assert outcome.ok and outcome.counters_complete is True, (outcome.error_code, outcome.detail)
        assert len(outcome.frames) == 3
        assert outcome.counters["inputBytesRead"] > 0 and outcome.counters["decodedFrames"] > 0
        assert not sandbox.running and sandbox.cleanup_complete is True
        assert not lease.released and is_source_fd(lease.descriptor)
        observed["outcome"] = outcome
        observed["raw_counters"] = dict(outcome.counters)
        observed["row_after_decode"] = _cache_row(cache)
        if mutate:
            # Test-owned concurrent writer; no replacement/truncate/SQL update.
            # Its pread/pwrite are fault setup, not service verification reads.
            observed["phase"] = "fault-writer"
            descriptor = os.open(source, os.O_RDWR | os.O_CLOEXEC)
            try:
                before = os.fstat(descriptor)
                assert (before.st_dev, before.st_ino, before.st_size) == (*inode, len(original_bytes))
                assert os.pread(descriptor, len(original_bytes), 0) == original_bytes
                offset = len(original_bytes) // 2
                assert os.pwrite(descriptor, bytes([original_bytes[offset] ^ 1]), offset) == 1
                os.fsync(descriptor)
                changed = os.pread(descriptor, len(original_bytes), 0)
                assert len(changed) == len(original_bytes)
                assert sum(left != right for left, right in zip(changed, original_bytes)) == 1
                assert os.fstat(descriptor).st_size == before.st_size
            finally:
                os.close(descriptor)
            assert (source.stat().st_dev, source.stat().st_ino) == inode
            assert _cache_row(cache) == observed["row_after_decode"]
        observed["phase"] = "post-work"
        return outcome

    def validate(lease, **kwargs):
        assert "outcome" in observed, "post-work validation must follow actual decode"
        assert lease is observed["lease"] and not lease.released
        assert lease.descriptor == observed["source_fd"] and is_source_fd(lease.descriptor)
        callback = kwargs.get("on_verification_read")
        assert callable(callback), "actual post-hash work must be charged by the service"
        call = {"descriptor": lease.descriptor, "callbacks": [], "finished": False}
        observed["validations"].append(call)

        def charged(count):
            call["callbacks"].append(count)
            return callback(count)

        observed["phase"] = "post-validation"
        try:
            return real_validate(lease, **{**kwargs, "on_verification_read": charged})
        finally:
            call["finished"] = True
            observed["phase"] = "post-work"

    def cleanup(worker, lease, staged_root):
        observed["cleanups"].append({
            "had_unreleased_source": lease is observed.get("lease") and not lease.released,
            "validation_finished": bool(observed["validations"] and observed["validations"][-1]["finished"]),
        })
        return real_cleanup(worker, lease, staged_root)

    monkeypatch.setattr(os, "read", read)
    monkeypatch.setattr(os, "open", open_fd)
    monkeypatch.setattr(builtins, "open", open_file(real_builtin_open, "builtins.open"))
    monkeypatch.setattr(io, "open", open_file(real_io_open, "io.open"))
    for name in ("copy", "copy2", "copyfile", "copytree"):
        monkeypatch.setattr(shutil, name, copy_boundary(getattr(shutil, name), name))
    monkeypatch.setattr(os, "link", copy_boundary(os.link, "os.link"))
    monkeypatch.setattr(sandbox, "decode", decode)
    monkeypatch.setattr(cache, "validate_lease", validate)
    monkeypatch.setattr(service, "_sandbox_factory", lambda: sandbox)
    monkeypatch.setattr(service, "_verify_cleanup", cleanup)
    return observed


def _assert_measured_post_work(value, operation_id, observed, *, published):
    outcome = observed["outcome"]
    raw = outcome.counters
    lease = observed["lease"]
    assert len(observed["validations"]) == 1
    validation, = observed["validations"]
    reads = observed["reads"]
    initial = [count for phase, _fd, count in reads if phase == "borrow"]
    post = [count for phase, _fd, count in reads if phase == "post-validation"]
    assert sum(initial) == observed["pre_decode_counter"] == len(observed["original"])
    assert sum(post) == len(observed["original"])
    assert validation["callbacks"] == post
    assert all(fd == observed["source_fd"] for _phase, fd, _count in reads)
    assert all(phase in {"borrow", "post-validation"} for phase, _fd, _count in reads)
    assert observed["source_copies"] == []
    production_opens = [entry for entry in observed["opens"] if entry[1] != "fault-writer"]
    assert production_opens == [("os.open", "borrow", observed["source_fd"])]
    assert observed["cleanups"] and all(item["had_unreleased_source"] and item["validation_finished"]
                                          for item in observed["cleanups"])
    assert lease.released and value.cache.active_leases(SOURCE_IDENTITY) == []
    assert value.cache._lease_rows(SOURCE_IDENTITY) == []
    sandbox = observed["sandbox"]
    assert not sandbox.running and sandbox.cleanup_complete and not sandbox.owned_scratch.exists()
    row = _cache_row(value.cache)
    assert row == observed["row_after_decode"]
    for key in ("created_at", "expires_at", "accessed_at", "cache_entry_generation", "content_sha256", "byte_length"):
        assert row[key] == observed["initial_row"][key]
    operation = value.store.display_operation(operation_id)
    assert operation["cleanupState"] == "complete"
    counters = operation["counters"]
    assert counters["inputBytesRead"] == sum(initial) + raw["inputBytesRead"] + sum(post)
    assert counters["inputBytesRead"] <= SandboxLimits().input_bytes_read
    assert counters["sourceBorrowAttempts"] == 1 and counters["decodeAttempts"] == 3
    for key in ("decodedFrames", "pngCount", "pngBytes"):
        assert counters[key] == raw[key]
    events = value.store.display_events(operation_id)
    expected = [("displayOperation", 1)] + [("decodeAttempt", 1)] * 3
    if published:
        expected.append(("pngPublished", 3))
    assert [(event["event"], event["count"]) for event in events] == expected
    assert [event["sequence"] for event in events] == list(range(1, len(events) + 1))
    journal = read_display_journal(value.private_root, TASK_ID, operation_id)
    assert journal["state"] == "valid" and journal["rows"] == events
    assert value.service._workers == {}
    assert not (value.private_root / "display-generations" / TASK_ID / operation_id).exists()


def test_same_inode_same_size_post_decode_source_change_cannot_publish(composition, monkeypatch):
    value = composition
    binding = value.service.current_binding(TASK_ID)
    semantic = value.store.semantic_generation(TASK_ID, binding["semanticGenerationId"])
    derivative = value.private_root / semantic["relativePath"]
    derivative_bytes = derivative.read_bytes()
    baseline = value.accountant.usage()
    accepted = value.service.request(TASK_ID, value.request_body())
    operation_id = accepted["operationId"]
    original_operation = value.store.display_operation(operation_id)
    observed = _observe_post_work(value, monkeypatch, operation_id, mutate=True)
    with pytest.raises(DisplayOperationError) as drift:
        value.service.execute(TASK_ID, operation_id)
    assert drift.value.code == "DISPLAY_SOURCE_DRIFT"
    _assert_measured_post_work(value, operation_id, observed, published=False)
    operation = value.store.display_operation(operation_id)
    assert operation["state"] == "stale" and operation["failureCode"] == "DISPLAY_SOURCE_DRIFT"
    assert value.store.head(TASK_ID)["displayGenerationId"] is None
    assert value.store._conn.execute(
        "SELECT COUNT(*) FROM media_display_objects WHERE task_id=?", (TASK_ID,),
    ).fetchone()[0] == 0
    installation = operation.get("installationGenerationId")
    if installation:
        assert not (value.private_root / "display-generations" / TASK_ID / installation).exists()
    assert value.accountant.usage() == baseline
    assert derivative.read_bytes() == derivative_bytes
    assert value.service.current_binding(TASK_ID) == binding
    for key in ("operationStartedMonotonicNs", "operationDeadlineMonotonicNs"):
        assert operation[key] == original_operation[key]
    with pytest.raises(DisplayOperationError) as spent:
        value.service.request(TASK_ID, value.request_body(idempotency_key="22222222-3333-4444-8555-666666666666"))
    assert spent.value.code == "DISPLAY_OPERATION_CONFLICT" and spent.value.status == 409
    assert value.store.latest_display_operation(TASK_ID)["operationId"] == operation_id


def test_untouched_source_post_work_hash_reuses_fd_and_counts_actual_reads_once(composition, monkeypatch):
    value = composition
    accepted = value.service.request(TASK_ID, value.request_body())
    operation_id = accepted["operationId"]
    original_operation = value.store.display_operation(operation_id)
    observed = _observe_post_work(value, monkeypatch, operation_id, mutate=False)
    result = value.service.execute(TASK_ID, operation_id)
    assert result["state"] == "committed"
    _assert_measured_post_work(value, operation_id, observed, published=True)
    assert value.store.head(TASK_ID)["displayGenerationId"] == result["displayGenerationId"]
    manifest = value.service.display_generation(TASK_ID, result["displayGenerationId"])
    assert len(manifest["frames"]) == 3
    assert result["counters"]["pngBytes"] == sum(frame["byteLength"] for frame in manifest["frames"])
    operation = value.store.display_operation(operation_id)
    for key in ("operationStartedMonotonicNs", "operationDeadlineMonotonicNs"):
        assert operation[key] == original_operation[key]
    observed["phase"] = "test-readback"
    assert observed["source"].read_bytes() == observed["original"]


def _frozen_limits():
    path = (Path(__file__).resolve().parents[3]
            / "docs/active/project/contracts/gc-b6ae/policy.json")
    return json.loads(path.read_text(encoding="utf-8"))["limits"]


def _confirmed_counter_body(value, operation_id):
    connection = sqlite3.connect(value.store.db_path.as_uri() + "?mode=ro", uri=True)
    try:
        row = connection.execute(
            "SELECT counters_json FROM media_display_operations WHERE operation_id=?", (operation_id,),
        ).fetchone()
        assert row is not None
        return json.loads(row[0])
    finally:
        connection.close()


@pytest.mark.parametrize("over", [False, True], ids=["exact-frozen-allowance", "one-byte-over-arithmetic"])
def test_post_work_helper_original_read_allowance_with_authored_decoder_count(composition, monkeypatch, over):
    """Arithmetic boundary plus actual small FD hash, never a huge decode claim."""
    value = composition
    maximum = _frozen_limits()["inputBytesRead"]
    assert maximum == 8 * 1024**3
    accepted = value.service.request(TASK_ID, value.request_body())
    operation_id = accepted["operationId"]
    receipt = value.input_authority.load_source_consumption(TASK_ID)
    row = _cache_row(value.cache)
    metadata = (value.cache.root / row["filename"]).stat()
    inode = (metadata.st_dev, metadata.st_ino)
    real_read = os.read
    phase = {"value": "borrow"}
    reads = []

    def read(descriptor, count):
        before = os.fstat(descriptor)
        payload = real_read(descriptor, count)
        if (before.st_dev, before.st_ino) == inode and payload:
            reads.append((phase["value"], descriptor, len(payload)))
        return payload

    monkeypatch.setattr(os, "read", read)
    lease = None
    try:
        lease = value.service._borrow_source(TASK_ID, receipt, operation_id)
        prior = value.store.display_operation(operation_id)["counters"]["inputBytesRead"]
        assert prior == sum(count for label, _fd, count in reads if label == "borrow") == metadata.st_size
        # This integer is deliberately authored. No worker/outcome/publication
        # is fabricated, and the durable body keeps only actual FD read bytes.
        authored_decoder_reads = maximum - prior - lease.byte_length + int(over)
        assert authored_decoder_reads >= 0
        phase["value"] = "post"
        if over:
            with pytest.raises(DisplayOperationError) as exhausted:
                value.service._verify_source_after_work(
                    operation_id, lease, {"inputBytesRead": authored_decoder_reads},
                )
            assert exhausted.value.code == "DISPLAY_BUDGET_EXHAUSTED"
        else:
            value.service._verify_source_after_work(
                operation_id, lease, {"inputBytesRead": authored_decoder_reads},
            )
        post = sum(count for label, _fd, count in reads if label == "post")
        assert post == (0 if over else lease.byte_length)
        assert all(descriptor == lease.descriptor for _label, descriptor, _count in reads)
        assert not lease.released
        operation = value.store.display_operation(operation_id)
        assert operation["state"] == "reserved"
        assert operation["counters"]["inputBytesRead"] == prior + post
        assert operation["counters"]["decodeAttempts"] == 0
        assert value.store.head(TASK_ID)["displayGenerationId"] is None
        if not over:
            assert prior + authored_decoder_reads + post == maximum
        assert not any(event["event"] in {"decodeAttempt", "pngPublished"}
                       for event in value.store.display_events(operation_id))
    finally:
        if lease is not None:
            value.cache.release_lease(lease)
            assert lease.released
        value.service.cancel(TASK_ID, operation_id)
        assert value.cache.active_leases(SOURCE_IDENTITY) == []


class _ScopedClock:
    """Override ns only on explicitly rebound service/store module proxies."""

    def __init__(self):
        self.now = None

    def monotonic_ns(self):
        return time.monotonic_ns() if self.now is None else self.now

    def __getattr__(self, name):
        return getattr(time, name)


@pytest.mark.parametrize("fault,expected_code,expected_state", [
    ("before-counter-write", "DISPLAY_DECODE_FAILED", "failed"),
    ("lost-counter-response", "DISPLAY_DECODE_FAILED", "failed"),
    ("original-work-deadline", "DISPLAY_BUDGET_EXHAUSTED", "failed"),
    ("cache-revoke-in-callback", "DISPLAY_REVOKED", "stale"),
])
def test_actual_post_work_read_callback_failure_is_nonpublishing_and_honestly_counted(
    composition, monkeypatch, fault, expected_code, expected_state,
):
    value = composition
    limits = _frozen_limits()
    baseline_usage = value.accountant.usage()
    binding = value.service.current_binding(TASK_ID)
    semantic = value.store.semantic_generation(TASK_ID, binding["semanticGenerationId"])
    derivative = value.private_root / semantic["relativePath"]
    derivative_bytes = derivative.read_bytes()
    accepted = value.service.request(TASK_ID, value.request_body())
    operation_id = accepted["operationId"]
    original_operation = value.store.display_operation(operation_id)
    observed = _observe_post_work(value, monkeypatch, operation_id, mutate=False)
    real_add = value.store.add_display_work_counter
    real_transition = value.store.transition_display_operation
    real_prepare = value.service._prepare_publication
    transitions, preparations = [], []
    callback = {}
    clock = _ScopedClock()
    real_monotonic_ns = time.monotonic_ns
    if fault == "original-work-deadline":
        monkeypatch.setattr(service_module, "time", clock)
        monkeypatch.setattr(task_store_module, "time", clock)
        assert isolation_module.time is time

    def transition(target_id, **kwargs):
        transitions.append(kwargs["new_state"])
        return real_transition(target_id, **kwargs)

    def prepare(*args, **kwargs):
        preparations.append(True)
        return real_prepare(*args, **kwargs)

    def add(target_id, counter, count):
        if (observed["phase"] != "post-validation" or counter != "inputBytesRead"
                or callback):
            return real_add(target_id, counter, count)
        assert target_id == operation_id and count > 0
        assert observed["outcome"].ok and observed["outcome"].counters_complete is True
        # The real os.read already returned this chunk; this hook is inside
        # the production read callback, not an invented physical measurement.
        physical = [n for label, _fd, n in observed["reads"] if label == "post-validation"]
        assert physical and physical[-1] == count
        callback.update(count=count, before=_confirmed_counter_body(value, operation_id))
        if fault == "before-counter-write":
            callback["confirmed"] = _confirmed_counter_body(value, operation_id)
            raise sqlite3.OperationalError("owned post-read counter write failure")
        real_add(target_id, counter, count)
        callback["confirmed"] = _confirmed_counter_body(value, operation_id)
        if fault == "lost-counter-response":
            raise sqlite3.OperationalError("owned response lost after actual post-read counter commit")
        if fault == "original-work-deadline":
            cutoff = (original_operation["operationDeadlineMonotonicNs"]
                      - limits["cleanupReservedMilliseconds"] * 1000000)
            clock.now = cutoff + 1
            assert clock.now < original_operation["operationDeadlineMonotonicNs"]
        else:
            assert fault == "cache-revoke-in-callback"
            value.cache.revoke_source(SOURCE_IDENTITY)
            assert value.cache.is_revoked(SOURCE_IDENTITY, observed["lease"].cache_entry_generation)

    monkeypatch.setattr(value.store, "add_display_work_counter", add)
    monkeypatch.setattr(value.store, "transition_display_operation", transition)
    monkeypatch.setattr(value.service, "_prepare_publication", prepare)
    with pytest.raises(DisplayOperationError) as failed:
        value.service.execute(TASK_ID, operation_id)
    assert failed.value.code == expected_code
    assert callback and len(observed["validations"]) == 1
    post_reads = [n for label, _fd, n in observed["reads"] if label == "post-validation"]
    initial_reads = [n for label, _fd, n in observed["reads"] if label == "borrow"]
    assert sum(post_reads) > 0 and sum(post_reads) == callback["count"]
    assert observed["validations"][0]["callbacks"] == post_reads
    assert all(descriptor == observed["source_fd"] for _label, descriptor, _count in observed["reads"])
    assert sum(initial_reads) == observed["pre_decode_counter"] == len(observed["original"])
    confirmed = callback["confirmed"]
    if fault == "before-counter-write":
        assert confirmed == callback["before"]
        assert confirmed["inputBytesRead"] == sum(initial_reads)
    else:
        assert confirmed["inputBytesRead"] == callback["before"]["inputBytesRead"] + callback["count"]
    # Do not use the complete-measurement helper: a physical read may have
    # happened without a confirmed counter write, or without a complete hash.
    operation = value.store.display_operation(operation_id)
    raw = observed["outcome"].counters
    assert operation["state"] == expected_state and operation["failureCode"] == expected_code
    assert operation["measurementsComplete"] is False
    assert operation["cleanupState"] == "complete"
    assert operation["counters"]["inputBytesRead"] == confirmed["inputBytesRead"] + raw["inputBytesRead"]
    assert operation["counters"]["sourceBorrowAttempts"] == 1
    assert operation["counters"]["decodeAttempts"] == 3
    for key in ("decodedFrames", "pngCount", "pngBytes"):
        assert operation["counters"][key] == raw[key]
    assert _confirmed_counter_body(value, operation_id) == operation["counters"]
    assert preparations == [] and not {"staged", "cleaning", "committed"}.intersection(transitions)
    assert transitions == ["decoding", "aborting", expected_state]
    assert value.store.head(TASK_ID)["displayGenerationId"] is None
    assert value.store._conn.execute(
        "SELECT COUNT(*) FROM media_display_objects WHERE task_id=?", (TASK_ID,),
    ).fetchone()[0] == 0
    assert observed["lease"].released and value.cache.active_leases(SOURCE_IDENTITY) == []
    assert value.cache._lease_rows(SOURCE_IDENTITY) == []
    assert value.service._workers == {}
    sandbox = observed["sandbox"]
    assert not sandbox.running and sandbox.cleanup_complete and not sandbox.owned_scratch.exists()
    root = value.private_root / "display-generations" / TASK_ID
    assert not (root / operation_id).exists()
    installation = operation["installationGenerationId"]
    assert installation and not (root / installation).exists()
    assert value.accountant.usage() == baseline_usage
    assert derivative.read_bytes() == derivative_bytes
    for key in ("operationStartedMonotonicNs", "operationDeadlineMonotonicNs"):
        assert operation[key] == original_operation[key]
    if fault == "original-work-deadline":
        assert service_module.time is clock and task_store_module.time is clock
        assert isolation_module.time is time and time.monotonic_ns is real_monotonic_ns
    events = value.store.display_events(operation_id)
    assert [(event["event"], event["count"]) for event in events] == [
        ("displayOperation", 1), ("decodeAttempt", 1), ("decodeAttempt", 1), ("decodeAttempt", 1),
    ]
    assert [event["sequence"] for event in events] == [1, 2, 3, 4]
    journal = read_display_journal(value.private_root, TASK_ID, operation_id)
    assert journal["state"] == "valid" and journal["rows"] == events
    with pytest.raises(DisplayOperationError) as spent:
        value.service.request(TASK_ID, value.request_body(idempotency_key="22222222-3333-4444-8555-666666666666"))
    assert spent.value.code == "DISPLAY_OPERATION_CONFLICT" and spent.value.status == 409
    assert value.store.latest_display_operation(TASK_ID)["operationId"] == operation_id
