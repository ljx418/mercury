"""T06 cache barriers: actual processes, inherited kernel locks, no network.

These prove cache/FD closure, not service head publication. Namespace cases
execute the production launcher/bootstrap/worker with a held inherited FD;
missing Linux namespace/lock capability fails, never skips as a pass.
"""

from __future__ import annotations

import json
import multiprocessing
import os
import signal
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from pathlib import Path
from types import SimpleNamespace

import pytest

from navia_runtime.modules.media_companion import media_cache as cache_module
from navia_runtime.modules.media_companion.media_cache import MIN_QUOTA_BYTES, MediaCacheError, MediaDownloadCache
from navia_runtime.modules.media_companion.task_store import process_start_token


SOURCE = "portal:bilibili:BV11owned:1:p1"
OTHER = "portal:bilibili:BV11owned:2:p1"
DATA = b"owned synthetic source bytes, no remote input"


def _seed(cache, identity=SOURCE, *, sparse_size=None):
    def produce(path):
        if sparse_size is None:
            path.write_bytes(DATA)
        else:
            with path.open("wb") as handle:
                handle.truncate(sparse_size)  # Real logical file bytes; production hashes them.
    return cache.get_or_create(identity, produce)


@pytest.fixture
def pair(tmp_path):
    root, db = tmp_path / "cache", tmp_path / "cache.sqlite3"
    first = MediaDownloadCache(root, db)
    path = _seed(first)
    second = MediaDownloadCache(root, db)
    yield first, second, path, db
    for cache in (first, second):
        for leases in list(cache._leases.values()):
            for lease in list(leases.values()):
                cache.release_lease(lease)
        cache._conn.close()


def _receive(connection):
    assert connection.poll(20), "owned process did not reach its explicit barrier"
    message = connection.recv()
    assert message[0] != "error", message
    return message


def _borrow_process(root, db, connection):
    cache = MediaDownloadCache(root, db)
    lease = None
    try:
        lease = cache.borrow_exact(SOURCE, operation_id="owned-process-borrow")
        connection.send(("borrowed", lease.cache_entry_generation))
        while True:
            command = connection.recv()
            if command == "read":
                connection.send(("read", os.pread(lease.descriptor, 1, 0)))
            elif command == "release":
                cache.release_lease(lease)
                connection.send(("closed",))
            elif command == "exit":
                break
    except BaseException as error:
        connection.send(("error", type(error).__name__, str(error)))
    finally:
        if lease is not None and not lease.released:
            cache.release_lease(lease)
        cache._conn.close()
        connection.close()


@pytest.mark.parametrize("mode", ["remove", "clear", "expiry", "lru", "consent"])
def test_ordered_cross_process_t06_waits_for_reader_release(tmp_path, monkeypatch, mode):
    root, db = tmp_path / "cache", tmp_path / "cache.sqlite3"
    cache = MediaDownloadCache(root, db)
    if mode == "lru":
        cache.configure(MIN_QUOTA_BYTES, 24)
    path = _seed(cache, sparse_size=MIN_QUOTA_BYTES - 1 if mode == "lru" else None)
    context = multiprocessing.get_context("spawn")
    parent, child = context.Pipe()
    process = context.Process(target=_borrow_process, args=(str(root), str(db), child))
    process.start()
    child.close()
    entered, resume = threading.Event(), threading.Event()
    pause = cache._pause

    def ordered_wait(deadline):
        if not entered.is_set():
            entered.set()
            assert resume.wait(10), "test did not release its reader barrier"
        pause(deadline)

    monkeypatch.setattr(cache, "_pause", ordered_wait)
    try:
        ready = _receive(parent)
        assert ready[0] == "borrowed"
        generation = ready[1]
        if mode == "expiry":
            future_time = (datetime.now(UTC) + timedelta(days=2)).isoformat(timespec="milliseconds").replace("+00:00", "Z")
            monkeypatch.setattr(cache_module, "utc_now", lambda: future_time)

        def remove():
            if mode in {"clear", "consent"}:
                return cache.clear()
            if mode == "expiry":
                return cache.prune()
            if mode == "lru":
                return cache.get_or_create(OTHER, lambda destination: destination.write_bytes(DATA))
            return cache.remove(SOURCE)

        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(remove)
            try:
                assert entered.wait(10)
                assert not future.done() and path.exists()
                assert cache.is_revoked(SOURCE, generation)
                assert not cache._conn.in_transaction
                assert cache._lock.acquire(blocking=False), "deleter held the instance lock while waiting"
                cache._lock.release()
                with pytest.raises(MediaCacheError) as refused:
                    cache.borrow_exact(SOURCE, operation_id="must-not-open-after-revoke")
                assert refused.value.code == "V3_MEDIA_CACHE_SOURCE_REVOKED"
                parent.send("read")
                assert _receive(parent)[0] == "read"  # Revoke did not force-close another reader FD.
                parent.send("release")
                assert _receive(parent) == ("closed",)
            finally:
                resume.set()
            future.result(timeout=10)
        assert not path.exists() and cache.lookup_exact(SOURCE) is None
        assert cache._lease_rows(SOURCE) == []
    finally:
        resume.set()
        if process.is_alive():
            try:
                parent.send("exit")
            except (BrokenPipeError, EOFError, OSError):
                pass
            process.join(10)
        if process.is_alive():
            process.kill()
            process.join(10)
        parent.close()
        cache._conn.close()


def test_clear_revokes_every_selected_generation_before_first_wait(pair, monkeypatch):
    first, second, _, _ = pair
    _seed(first, OTHER)
    leases = [first.borrow_exact(source, operation_id=source) for source in (SOURCE, OTHER)]
    entered, resume = threading.Event(), threading.Event()

    def wait(deadline):
        entered.set()
        assert resume.wait(10)

    monkeypatch.setattr(second, "_pause", wait)
    with ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(second.clear)
        try:
            assert entered.wait(10) and not future.done()
            assert all(first.is_revoked(lease.source_identity, lease.cache_entry_generation) for lease in leases)
            for lease in leases:
                first.release_lease(lease)
        finally:
            resume.set()
        result = future.result(timeout=10)
    assert result["removedEntries"] == 2


def test_revoke_during_verification_closes_fd_and_registry_before_error(pair):
    first, second, _, _ = pair
    reading, resume = threading.Event(), threading.Event()
    generation = first.lookup_exact(SOURCE)["cacheEntryGeneration"]

    def verify_read(count):
        assert count > 0
        assert len(second._lease_rows(SOURCE)) == 1  # Registered before the first hash read.
        reading.set()
        assert resume.wait(10)
        if first.is_revoked(SOURCE, generation):
            raise MediaCacheError("V3_MEDIA_CACHE_SOURCE_REVOKED", "owned verification revoke", 410)

    with ThreadPoolExecutor(max_workers=1) as executor:
        future = executor.submit(first.borrow_exact, SOURCE, operation_id="verify-barrier", on_verification_read=verify_read)
        try:
            assert reading.wait(10)
            lease = first.active_leases(SOURCE)[0]
            second.revoke_source(SOURCE)
            assert not lease.released
        finally:
            resume.set()
        with pytest.raises(MediaCacheError):
            future.result(timeout=10)
    assert lease.released and first._lease_rows(SOURCE) == []
    assert second.remove(SOURCE) == len(DATA)


def test_bare_lease_busy_failure_requires_explicit_release(pair):
    first, second, path, _ = pair
    lease = first.borrow_exact(SOURCE, operation_id="bare-owned-reader")
    with pytest.raises(MediaCacheError) as error:
        second.remove(SOURCE, deadline_monotonic=time.monotonic() + 0.02)
    assert (error.value.code, error.value.status) == ("V3_MEDIA_CACHE_FILE_INVALID", 409)
    assert path.exists() and not lease.released and os.pread(lease.descriptor, len(DATA), 0) == DATA
    first.release_lease(lease)
    assert second.remove(SOURCE) == len(DATA) and not path.exists()


def test_clear_has_one_original_deadline_and_all_entry_revocation(pair, monkeypatch):
    first, second, first_path, _ = pair
    second_path = _seed(first, OTHER)
    lease = first.borrow_exact(OTHER, operation_id="second-reader")
    with first._lock, first._conn:
        first._conn.execute("UPDATE media_download_cache SET accessed_at=? WHERE source_identity=?",
                            ("2000-01-01T00:00:00.000Z", SOURCE))
        first._conn.execute("UPDATE media_download_cache SET accessed_at=? WHERE source_identity=?",
                            ("2001-01-01T00:00:00.000Z", OTHER))
    clock = {"now": 100.0}
    monkeypatch.setattr(cache_module, "time", SimpleNamespace(
        monotonic=lambda: clock["now"], sleep=lambda duration: clock.__setitem__("now", clock["now"] + duration)
    ))
    remove, deadlines = second._remove_generation, []

    def bounded_remove(row, deadline):
        deadlines.append(deadline)
        assert second.is_revoked(OTHER, lease.cache_entry_generation)
        result = remove(row, deadline)
        clock["now"] = 104.999
        return result

    monkeypatch.setattr(second, "_remove_generation", bounded_remove)
    with pytest.raises(MediaCacheError):
        second.clear()
    assert deadlines == [105.0, 105.0]
    assert not first_path.exists() and second_path.exists() and not lease.released
    assert cache_module._CLEANUP_RESERVED_MILLISECONDS == 5000
    policy = Path(__file__).resolve().parents[3] / "docs/active/project/contracts/gc-b6ae/policy.json"
    assert json.loads(policy.read_bytes())["limits"]["cleanupReservedMilliseconds"] == 5000


@pytest.mark.parametrize("mutation", ["replacement", "missing-path", "missing-row"])
def test_known_lease_identity_cannot_be_bypassed_by_recovery_or_replacement(pair, mutation):
    first, second, path, db = pair
    lease = first.borrow_exact(SOURCE, operation_id="identity-barrier")
    if mutation == "missing-row":
        with first._lock, first._conn:
            first._conn.execute("DELETE FROM media_download_cache WHERE source_identity=?", (SOURCE,))
    else:
        path.replace(path.with_name("owned-original-held-outside-cache-name"))
        if mutation == "replacement":
            path.write_bytes(b"unrelated replacement must not be deleted")
            path.chmod(0o600)
    second._remove_missing_rows()
    recovered = MediaDownloadCache(first.root, db)
    try:
        with pytest.raises(MediaCacheError):
            recovered.clear()
        assert first._lease_rows(SOURCE)
        if mutation == "replacement":
            assert path.read_bytes() == b"unrelated replacement must not be deleted"
        if mutation == "missing-row":
            assert path.read_bytes() == DATA
        with pytest.raises(MediaCacheError):
            recovered.get_or_create(SOURCE, lambda target: pytest.fail("pending source was re-downloaded/retagged"))
    finally:
        recovered._conn.close()


def test_historical_lifetime_is_not_normalized_and_new_display_never_opens_it(pair, monkeypatch):
    first, _, path, _ = pair
    original = first.lookup_exact(SOURCE)
    created = original["createdAt"][:-1] + "123Z"
    expires = original["expiresAt"][:-1] + "123Z"
    with first._lock, first._conn:
        first._conn.execute("UPDATE media_download_cache SET created_at=?,expires_at=? WHERE source_identity=?",
                            (created, expires, SOURCE))
    opened, real_open = [], os.open

    def watch_open(candidate, *args, **kwargs):
        if Path(candidate) == path:
            opened.append(candidate)
        return real_open(candidate, *args, **kwargs)

    monkeypatch.setattr(cache_module.os, "open", watch_open)
    with pytest.raises(MediaCacheError):
        first.borrow_exact(SOURCE, operation_id="noncanonical-history")
    assert opened == [] and first._lease_rows(SOURCE) == []
    assert first.get_or_create(SOURCE, lambda target: pytest.fail("legacy hit downloaded")) == path
    current = first.lookup_exact(SOURCE)
    assert (current["createdAt"], current["expiresAt"]) == (created, expires)
    assert len(original["createdAt"].split(".")[1][:-1]) == 3


def _namespace_borrower(root, db, connection):
    from navia_runtime.modules.media_companion.display_representation.isolation import DecodeSandbox

    cache = MediaDownloadCache(root, db)
    lease = cache.borrow_exact(SOURCE, operation_id="namespace-inherited-source")
    sandbox = DecodeSandbox(work_root=Path(root).parent / "namespace-work", timeout_ms=60000)
    owned = sandbox._create_owned_root()
    (owned / "out").mkdir()
    errors = []

    def run():
        try:
            sandbox._run_child(owned, {
                "mode": "probe", "sourceFd": lease.descriptor, "requests": [], "timeline": {},
                "outputDir": "/work/out", "limits": sandbox._limits.as_payload(), "containerFormat": None,
                "probeExternalPaths": [], "probeCase": "hold", "probeHoldSeconds": 120,
            }, lease.descriptor)
        except BaseException as error:
            errors.append(type(error).__name__)

    thread = threading.Thread(target=run)
    thread.start()
    try:
        connection.send(("borrowed",))
        while True:
            command = connection.recv()
            if command == "release":
                cache.release_lease(lease)
                connection.send(("parent-fd-closed", sandbox.running))
            elif command == "cancel":
                sandbox.cancel()
                thread.join(10)
                connection.send(("worker-closed", not thread.is_alive(), errors))
            elif command == "exit":
                break
    finally:
        sandbox.cancel()
        thread.join(10)
        if not lease.released:
            cache.release_lease(lease)
        if not sandbox.running:
            sandbox._cleanup_owned_root(owned)
        cache._conn.close()
        connection.close()


def _owned_descendants(pid):
    result, todo = set(), [pid]
    while todo:
        current = todo.pop()
        for path in Path(f"/proc/{current}/task").glob("*/children"):
            try:
                children = [int(value) for value in path.read_text().split()]
            except (OSError, ValueError):
                continue
            for child in children:
                if child not in result:
                    result.add(child)
                    todo.append(child)
    return result


@pytest.mark.parametrize("closure", ["cancel", "parent-death", "parent-death-with-row"])
def test_real_namespace_inherits_lock_after_parent_lease_release(pair, closure):
    first, second, path, db = pair
    context = multiprocessing.get_context("spawn")
    parent, child = context.Pipe()
    owner = context.Process(target=_namespace_borrower, args=(str(first.root), str(db), child))
    owner.start()
    child.close()
    owned = {}
    try:
        assert _receive(parent) == ("borrowed",)
        deadline, worker_seen = time.monotonic() + 20, False
        while time.monotonic() < deadline and owner.is_alive():
            for pid in _owned_descendants(owner.pid):
                token = process_start_token(pid)
                if token is not None:
                    owned[pid] = token
                try:
                    argv = Path(f"/proc/{pid}/cmdline").read_bytes().split(b"\0")
                except OSError:
                    continue
                worker_seen |= b"/dp/worker.py" in argv
            if worker_seen:
                break
            threading.Event().wait(0.01)  # Readiness is the observed owned exec, not elapsed sleep.
        assert worker_seen and len(owned) >= 2, "real sandbox namespace chain unavailable: BLOCKED"
        if closure != "parent-death-with-row":
            parent.send("release")
            assert _receive(parent) == ("parent-fd-closed", True)
            assert first._lease_rows(SOURCE) == []
        else:
            assert len(first._lease_rows(SOURCE)) == 1
        with pytest.raises(MediaCacheError) as busy:
            second.remove(SOURCE, deadline_monotonic=time.monotonic() + 0.1)
        assert busy.value.status == 409 and path.exists()
        if closure == "cancel":
            parent.send("cancel")
            assert _receive(parent) == ("worker-closed", True, [])
        else:
            owner.kill()
            owner.join(10)
            assert not owner.is_alive()
        assert second.remove(SOURCE) == len(DATA)
        assert not path.exists() and first._lease_rows(SOURCE) == []
        for pid, token in owned.items():
            if process_start_token(pid) == token:
                try:
                    state = Path(f"/proc/{pid}/stat").read_text().rsplit(") ", 1)[1].split()[0]
                except FileNotFoundError:
                    continue
                assert state in {"Z", "X", "x"}, "delete ACK preceded owned worker exit"
    finally:
        if owner.is_alive():
            try:
                parent.send("exit")
            except (BrokenPipeError, EOFError, OSError):
                pass
            owner.join(10)
        if owner.is_alive():
            owner.kill()
            owner.join(10)
        for pid, token in owned.items():
            if process_start_token(pid) == token:
                try:
                    os.kill(pid, signal.SIGKILL)  # Exact test-owned descendants, never a global process search.
                except ProcessLookupError:
                    pass
        parent.close()


def test_dead_pid_identity_is_not_fd_closure_proof(pair):
    first, second, path, _ = pair
    lease = first.borrow_exact(SOURCE, operation_id="pid-identity-fault")
    with first._lock, first._conn:
        first._conn.execute("UPDATE media_cache_source_leases SET owner_start='1' WHERE lease_id=?", (lease.lease_id,))
    with pytest.raises(MediaCacheError):
        second.remove(SOURCE, deadline_monotonic=time.monotonic() + 0.02)
    assert path.exists() and len(first._lease_rows(SOURCE)) == 1
    assert os.pread(lease.descriptor, len(DATA), 0) == DATA
    first.release_lease(lease)
    assert second.remove(SOURCE) == len(DATA)


def test_revoked_pending_source_is_not_served_or_retagged(pair, monkeypatch):
    first, second, path, _ = pair
    lease = first.borrow_exact(SOURCE, operation_id="pending-retag")
    before = first.lookup_exact(SOURCE)
    second.revoke_source(SOURCE)

    def busy(deadline):
        raise second._busy("owned deletion wait fault")

    monkeypatch.setattr(second, "_pause", busy)
    with pytest.raises(MediaCacheError):
        second.get_or_create(SOURCE, lambda target: pytest.fail("revoked pending source re-downloaded"))
    assert first.lookup_exact(SOURCE) == before
    assert path.exists() and not lease.released


def test_failed_unlink_keeps_revoked_row_and_releases_only_own_handles(pair, monkeypatch):
    import fcntl

    first, second, path, _ = pair
    lease = first.borrow_exact(SOURCE, operation_id="unlink-fault")
    generation = lease.cache_entry_generation
    first.release_lease(lease)
    unlink = Path.unlink

    def fail_owned(candidate, *args, **kwargs):
        if candidate == path:
            raise PermissionError("owned source unlink fault")
        return unlink(candidate, *args, **kwargs)

    with monkeypatch.context() as fault:
        fault.setattr(Path, "unlink", fail_owned)
        with pytest.raises(MediaCacheError):
            second.remove(SOURCE)
    assert path.exists() and first.is_revoked(SOURCE, generation)
    assert first.lookup_exact(SOURCE)["cacheEntryGeneration"] == generation
    descriptor = os.open(path, os.O_RDONLY | os.O_CLOEXEC)
    try:
        fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
    finally:
        os.close(descriptor)
    assert second.remove(SOURCE) == len(DATA)


def test_v1_unleased_delete_does_not_require_linux_borrowing_capability(pair, monkeypatch):
    first, second, path, _ = pair
    monkeypatch.setattr(cache_module, "sys", SimpleNamespace(platform="win32"))
    with pytest.raises(MediaCacheError):
        first.borrow_exact(SOURCE, operation_id="unsupported-new-display")
    assert first._lease_rows(SOURCE) == []
    assert second.remove(SOURCE) == len(DATA) and not path.exists()
