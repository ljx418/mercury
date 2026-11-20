"""Original source/FD authority survives the full post-work hash pass."""

import hashlib
import os
import threading
from datetime import datetime, timedelta

import pytest

from navia_runtime.modules.media_companion.media_cache import MediaCacheError, MediaDownloadCache
from navia_runtime.modules.media_companion import media_cache as cache_module


SOURCE = "portal:bilibili:BV11postwork:1:p1"
DATA = b"owned post-work bytes\n" * 100000


@pytest.fixture
def borrowed(tmp_path):
    cache = MediaDownloadCache(tmp_path / "cache", tmp_path / "cache.sqlite3")
    path = cache.get_or_create(SOURCE, lambda destination: destination.write_bytes(DATA))
    lease = cache.borrow_exact(SOURCE, operation_id="postwork-validation")
    try:
        yield cache, path, lease
    finally:
        if not lease.released:
            cache.release_lease(lease)
        cache._conn.close()


def test_postwork_hash_uses_same_fd_charges_actual_reads_and_never_renews(borrowed, monkeypatch):
    cache, path, lease = borrowed
    before = dict(cache._conn.execute("SELECT * FROM media_download_cache WHERE source_identity=?", (SOURCE,)).fetchone())
    descriptor = lease.descriptor
    original = os.fstat(descriptor)
    counts = []

    def no_open(*args, **kwargs):
        pytest.fail("post-work validation must never reopen the source")

    with monkeypatch.context() as guard:
        guard.setattr(os, "open", no_open)
        cache.validate_lease(lease, on_verification_read=counts.append)
    assert len(counts) >= 2 and sum(counts) == len(DATA)
    assert lease.descriptor == descriptor and not lease.released
    assert (os.fstat(descriptor).st_dev, os.fstat(descriptor).st_ino) == (original.st_dev, original.st_ino)
    assert dict(cache._conn.execute("SELECT * FROM media_download_cache WHERE source_identity=?", (SOURCE,)).fetchone()) == before
    assert hashlib.sha256(path.read_bytes()).hexdigest() == lease.content_sha256


@pytest.mark.parametrize("boundary", ["before", "after"])
@pytest.mark.parametrize("field,value", [
    ("cache_entry_generation", "changed-generation"), ("filename", "media_" + "f" * 32 + ".mp4"),
    ("content_sha256", "f" * 64), ("byte_length", len(DATA) + 1),
    ("created_at", "2000-01-01T00:00:00.000Z"), ("expires_at", "2999-01-01T00:00:00.000Z"),
    ("missing", None),
])
def test_original_sql_identity_checked_before_and_after_hash(borrowed, boundary, field, value):
    cache, _path, lease = borrowed
    counts = []

    def mutate():
        with cache._transaction():
            if field == "missing":
                cache._conn.execute("DELETE FROM media_download_cache WHERE source_identity=?", (SOURCE,))
            else:
                assert field in {"cache_entry_generation", "filename", "content_sha256", "byte_length", "created_at", "expires_at"}
                cache._conn.execute(f"UPDATE media_download_cache SET {field}=? WHERE source_identity=?", (value, SOURCE))

    if boundary == "before":
        mutate()

    def charged(amount):
        counts.append(amount)
        if boundary == "after" and len(counts) == 1:
            mutate()

    with pytest.raises(MediaCacheError) as raised:
        cache.validate_lease(lease, on_verification_read=charged)
    assert raised.value.code in {"V3_MEDIA_CACHE_FILE_DRIFTED", "V3_MEDIA_CACHE_SOURCE_MISSING"}
    assert sum(counts) == (0 if boundary == "before" else len(DATA))
    assert not lease.released


@pytest.mark.parametrize("boundary", ["before", "after"])
def test_original_lifetime_must_still_be_live_at_both_boundaries(borrowed, monkeypatch, boundary):
    cache, _path, lease = borrowed
    expired_now = datetime.fromisoformat(lease.expires_at.replace("Z", "+00:00")) + timedelta(milliseconds=1)
    counts = []

    class ExpiredClock:
        @staticmethod
        def now(_zone):
            return expired_now

    def charged(amount):
        counts.append(amount)
        if boundary == "after" and sum(counts) == len(DATA):
            monkeypatch.setattr(cache_module, "datetime", ExpiredClock)

    if boundary == "before":
        monkeypatch.setattr(cache_module, "datetime", ExpiredClock)
    with pytest.raises(MediaCacheError) as raised:
        cache.validate_lease(lease, on_verification_read=charged)
    assert raised.value.code == "V3_MEDIA_CACHE_EXPIRED"
    assert sum(counts) == (0 if boundary == "before" else len(DATA))
    assert not lease.released


@pytest.mark.parametrize("boundary", ["before", "after"])
@pytest.mark.parametrize("fault", ["path-replaced", "symlink", "hardlink", "fd-replaced", "fd-closed", "released"])
def test_original_path_and_fd_authority_checked_at_both_boundaries(borrowed, tmp_path, boundary, fault):
    cache, path, lease = borrowed
    counts = []
    saved_fd = os.dup(lease.descriptor)
    renamed = tmp_path / "original"
    extra = tmp_path / "other"
    extra.write_bytes(DATA)
    mutated = False

    def mutate():
        nonlocal mutated
        mutated = True
        if fault in {"path-replaced", "symlink"}:
            path.rename(renamed)
            if fault == "symlink":
                path.symlink_to(extra)
            else:
                path.write_bytes(DATA)
                path.chmod(0o600)
        elif fault == "hardlink":
            extra.unlink()
            os.link(path, extra)
        elif fault == "fd-replaced":
            replacement = os.open(extra, os.O_RDONLY)
            try:
                os.dup2(replacement, lease.descriptor)
            finally:
                os.close(replacement)
        elif fault == "fd-closed":
            os.close(lease.descriptor)
        else:
            cache.release_lease(lease)

    def charged(amount):
        counts.append(amount)
        # Mutate after the last read, so the post-hash check itself must
        # reject FD/path drift even when all hashed content matched.
        if boundary == "after" and sum(counts) == len(DATA):
            mutate()

    try:
        if boundary == "before":
            mutate()
        with pytest.raises(MediaCacheError):
            cache.validate_lease(lease, on_verification_read=charged)
        assert sum(counts) == (0 if boundary == "before" else len(DATA))
    finally:
        if mutated and fault in {"fd-replaced", "fd-closed"}:
            os.dup2(saved_fd, lease.descriptor)
        os.close(saved_fd)
        if renamed.exists():
            path.unlink()
            renamed.rename(path)
        if fault == "hardlink" and extra.exists():
            extra.unlink()


@pytest.mark.parametrize("same_instance", [True, False])
def test_revocation_can_advance_while_hash_callback_runs(borrowed, tmp_path, same_instance):
    cache, _path, lease = borrowed
    other = cache if same_instance else MediaDownloadCache(cache.root, tmp_path / "cache.sqlite3")
    counts, failures, threads = [], [], []

    def revoke():
        try:
            other.revoke_source(SOURCE)
        except BaseException as error:
            failures.append(error)

    def charged(amount):
        counts.append(amount)
        if len(counts) == 1:
            worker = threading.Thread(target=revoke)
            threads.append(worker)
            worker.start()
            worker.join(5)
            assert not worker.is_alive(), "hash held a cache lock or SQL transaction"
            assert failures == []

    try:
        with pytest.raises(MediaCacheError) as raised:
            cache.validate_lease(lease, on_verification_read=charged)
        assert raised.value.code == "V3_MEDIA_CACHE_SOURCE_REVOKED"
        assert sum(counts) == len(DATA) and not lease.released
    finally:
        for worker in threads:
            worker.join(5)
        if not same_instance:
            other._conn.close()
