from __future__ import annotations

import hashlib
import json
import math
import os
import re
import secrets
import sqlite3
import stat
import sys
import time
import uuid
from collections.abc import Callable
from contextlib import ExitStack, contextmanager
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path
from threading import RLock


CACHE_FILE_RE = re.compile(r"^media_[a-f0-9]{32}\.mp4$")
SOURCE_IDENTITY_RE = re.compile(r"^portal:[a-z][a-z0-9_-]{1,31}:[^:]+:[^:]+:[^:]+$")
MIN_QUOTA_BYTES = 512 * 1024**2
MAX_QUOTA_BYTES = 20 * 1024**3
DEFAULT_QUOTA_BYTES = 5 * 1024**3
DEFAULT_RETENTION_HOURS = 24
# Frozen gc-b6ae/policy.json limits.cleanupReservedMilliseconds.
_CLEANUP_RESERVED_MILLISECONDS = 5000


def utc_now() -> str:
    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


class MediaCacheError(RuntimeError):
    def __init__(self, code: str, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


@dataclass
class MediaCacheLease:
    """A lookup-only, read-only borrow of one cached media file.

    The lease never copies, never hard links, never renews the expiry and
    never refreshes the access time: the borrow is invisible to the cache
    policy, so a reader can neither extend the retention of the raw media
    nor exempt it from eviction.
    """

    lease_id: str
    source_identity: str
    filename: str
    path: Path
    descriptor: int
    byte_length: int
    content_sha256: str
    created_at: str
    expires_at: str
    cache_entry_generation: str
    operation_id: str
    deadline_at: str | None = None
    released: bool = False
    extra: dict = field(default_factory=dict)


class MediaDownloadCache:
    """Private bounded cache for one downloaded portal media file per source identity."""

    def __init__(self, root: str | Path, db_path: str | Path) -> None:
        self.root = Path(root).resolve()
        self.root.mkdir(parents=True, exist_ok=True)
        self._chmod(self.root, 0o700)
        self._lock = RLock()
        self._conn = sqlite3.connect(Path(db_path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        from .task_store import require_writable_media_schema
        try:
            require_writable_media_schema(self._conn)
        except Exception:
            self._conn.close()
            raise
        with self._conn:
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS media_download_cache (
                    source_identity TEXT PRIMARY KEY,
                    filename TEXT NOT NULL UNIQUE,
                    byte_length INTEGER NOT NULL,
                    content_sha256 TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    accessed_at TEXT NOT NULL,
                    expires_at TEXT NOT NULL
                )
                """
            )
            columns = {row["name"] for row in self._conn.execute("PRAGMA table_info(media_download_cache)")}
            if "cache_entry_generation" not in columns:
                self._conn.execute(
                    "ALTER TABLE media_download_cache ADD COLUMN cache_entry_generation TEXT"
                )
            if "acquisition_provenance_json" not in columns:
                self._conn.execute(
                    "ALTER TABLE media_download_cache ADD COLUMN acquisition_provenance_json TEXT"
                )
            if "acquisition_authority_sha256" not in columns:
                self._conn.execute(
                    "ALTER TABLE media_download_cache ADD COLUMN acquisition_authority_sha256 TEXT"
                )
            for column in ("lease_device", "lease_inode"):
                if column not in columns:
                    self._conn.execute(f"ALTER TABLE media_download_cache ADD COLUMN {column} TEXT")
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS media_download_cache_settings (
                    singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
                    maximum_bytes INTEGER NOT NULL,
                    retention_hours INTEGER NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            # GC-B6AE-C (F1): the DURABLE revocation record of a cache entry.
            # The in-memory lease registry only covers one Runtime; a
            # revocation that must be observed by every Runtime needs a
            # durable fact.
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS media_cache_revocations (
                    source_identity TEXT NOT NULL,
                    cache_entry_generation TEXT NOT NULL,
                    revoked_at TEXT NOT NULL,
                    PRIMARY KEY(source_identity, cache_entry_generation)
                )
                """
            )
            self._conn.execute(
                """
                CREATE TABLE IF NOT EXISTS media_cache_source_leases (
                    lease_id TEXT PRIMARY KEY,
                    source_identity TEXT NOT NULL,
                    cache_entry_generation TEXT NOT NULL,
                    filename TEXT NOT NULL,
                    cache_root TEXT NOT NULL,
                    file_device TEXT NOT NULL,
                    file_inode TEXT NOT NULL,
                    owner_pid INTEGER NOT NULL,
                    owner_start TEXT NOT NULL,
                    operation_id TEXT NOT NULL
                )
                """
            )
            self._conn.execute(
                "INSERT OR IGNORE INTO media_download_cache_settings VALUES (1, ?, ?, ?)",
                (DEFAULT_QUOTA_BYTES, DEFAULT_RETENTION_HOURS, utc_now()),
            )
        self._leases: dict[str, dict[str, MediaCacheLease]] = {}
        self._recover()
        try:
            self.prune()
        except MediaCacheError as error:
            if error.code != "V3_MEDIA_CACHE_FILE_INVALID":
                raise
            # Startup is not a deletion ACK. Keep revoked pending objects and
            # their registry visible so another Runtime can close its worker.

    @staticmethod
    def _chmod(path: Path, mode: int) -> None:
        try:
            path.chmod(mode)
        except OSError:
            pass

    @staticmethod
    def _sha256(path: Path) -> str:
        digest = hashlib.sha256()
        with path.open("rb") as handle:
            for chunk in iter(lambda: handle.read(1024 * 1024), b""):
                digest.update(chunk)
        return digest.hexdigest()

    @staticmethod
    def _assert_source(source_identity: str) -> None:
        if not isinstance(source_identity, str) or not SOURCE_IDENTITY_RE.fullmatch(source_identity):
            raise MediaCacheError("V3_MEDIA_CACHE_SOURCE_INVALID", "缓存来源身份无效。")

    @staticmethod
    def _assert_private_file(path: Path) -> None:
        metadata = path.lstat()
        if not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1 or metadata.st_mode & 0o077:
            raise MediaCacheError("V3_MEDIA_CACHE_FILE_INVALID", "缓存文件不是私有普通文件。", 409)

    @staticmethod
    def _busy(message: str = "The cached source still has an unclosed or uncertain reader.") -> MediaCacheError:
        return MediaCacheError("V3_MEDIA_CACHE_FILE_INVALID", message, 409)

    @staticmethod
    def _deadline(deadline_monotonic: float | None = None) -> float:
        limit = time.monotonic() + _CLEANUP_RESERVED_MILLISECONDS / 1000
        if deadline_monotonic is None:
            return limit
        if type(deadline_monotonic) not in (int, float) or not math.isfinite(deadline_monotonic):
            raise ValueError("invalid cache cleanup deadline")
        return min(limit, deadline_monotonic)

    @classmethod
    def _pause(cls, deadline: float) -> None:
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise cls._busy()
        time.sleep(min(0.05, remaining))

    @contextmanager
    def _transaction(self, deadline: float | None = None):
        stop = self._deadline(deadline)
        while True:
            remaining = stop - time.monotonic()
            if remaining <= 0 or not self._lock.acquire(timeout=max(0, remaining)):
                raise self._busy()
            previous = None
            try:
                previous = self._conn.execute("PRAGMA busy_timeout").fetchone()[0]
                self._conn.execute("PRAGMA busy_timeout=0")
                try:
                    self._conn.execute("BEGIN IMMEDIATE")
                except sqlite3.OperationalError as error:
                    if (getattr(error, "sqlite_errorcode", 0) & 255) not in (sqlite3.SQLITE_BUSY, sqlite3.SQLITE_LOCKED):
                        raise
                else:
                    try:
                        yield
                        self._conn.commit()
                    except BaseException:
                        self._conn.rollback()
                        raise
                    return
            except sqlite3.Error as error:
                raise self._busy("The source lease transaction is unavailable.") from error
            finally:
                try:
                    if previous is not None:
                        self._conn.execute(f"PRAGMA busy_timeout={int(previous)}")
                except sqlite3.Error as error:
                    raise self._busy("The source lease transaction state is uncertain.") from error
                finally:
                    self._lock.release()
            self._pause(stop)

    def _lease_rows(self, source_identity: str | None = None, *, deadline: float | None = None) -> list[dict]:
        if deadline is None:
            self._lock.acquire()
        else:
            remaining = deadline - time.monotonic()
            if remaining <= 0 or not self._lock.acquire(timeout=max(0, remaining)):
                raise self._busy()
        try:
            if source_identity is None:
                rows = self._conn.execute("SELECT * FROM media_cache_source_leases").fetchall()
            else:
                rows = self._conn.execute("SELECT * FROM media_cache_source_leases WHERE source_identity=?", (source_identity,)).fetchall()
            return [dict(row) for row in rows]
        finally:
            self._lock.release()

    @staticmethod
    def _owner_dead(row: dict) -> bool:
        from .task_store import process_start_token

        current = process_start_token(row["owner_pid"])
        if current is not None:
            if current != row["owner_start"]:
                return True
            try:
                state = Path(f'/proc/{row["owner_pid"]}/stat').read_text(encoding="ascii").rsplit(") ", 1)[1].split()[0]
                return state in {"Z", "X", "x"}
            except (OSError, IndexError):
                return False
        try:
            os.stat(f'/proc/{row["owner_pid"]}')
        except FileNotFoundError:
            return True
        except OSError:
            pass
        return False  # Unknown visibility is not proof of owner death.

    @contextmanager
    def _delete_gate(self, deadline: float, *, required: bool):
        if not sys.platform.startswith("linux"):
            if required:
                raise self._busy("Source-reader deletion capability is unavailable.")
            yield
            return
        import fcntl

        descriptor = os.open(self.root, os.O_RDONLY | os.O_DIRECTORY | os.O_CLOEXEC)
        try:
            while True:
                if time.monotonic() >= deadline:
                    raise self._busy()
                try:
                    fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                    break
                except BlockingIOError:
                    self._pause(deadline)
            yield
        finally:
            os.close(descriptor)  # Never LOCK_UN an inherited open-file description.

    def _row_path(self, row) -> Path:
        path = self.root / row["filename"]
        if path.parent != self.root or not CACHE_FILE_RE.fullmatch(path.name):
            raise self._busy("The cached source path is not owned.")
        return path

    def _assert_inode(self, row, path: Path):
        self._assert_private_file(path)
        metadata = path.lstat()
        if row["lease_device"] is not None and (
            str(metadata.st_dev), str(metadata.st_ino)
        ) != (row["lease_device"], row["lease_inode"]):
            raise self._busy("The leased cache inode was replaced.")
        return metadata

    def settings(self) -> dict[str, int]:
        with self._lock:
            row = self._conn.execute("SELECT * FROM media_download_cache_settings WHERE singleton = 1").fetchone()
        return {"maximumBytes": int(row["maximum_bytes"]), "retentionHours": int(row["retention_hours"])}

    def configure(self, maximum_bytes: int, retention_hours: int) -> dict[str, object]:
        if (
            type(maximum_bytes) is not int
            or maximum_bytes < MIN_QUOTA_BYTES
            or maximum_bytes > MAX_QUOTA_BYTES
            or type(retention_hours) is not int
            or retention_hours not in {1, 6, 24, 72, 168}
        ):
            raise MediaCacheError("V3_MEDIA_CACHE_SETTINGS_INVALID", "缓存上限或自动清理周期无效。")
        with self._lock, self._conn:
            self._conn.execute(
                "UPDATE media_download_cache_settings SET maximum_bytes = ?, retention_hours = ?, updated_at = ? WHERE singleton = 1",
                (maximum_bytes, retention_hours, utc_now()),
            )
        self.prune()
        return self.status()

    def status(self) -> dict[str, object]:
        self._remove_missing_rows()
        with self._lock:
            totals = self._conn.execute(
                "SELECT COUNT(*) count, COALESCE(SUM(byte_length), 0) bytes FROM media_download_cache"
            ).fetchone()
            oldest = self._conn.execute(
                "SELECT MIN(created_at) oldest, MIN(expires_at) next_expiry FROM media_download_cache"
            ).fetchone()
        settings = self.settings()
        return {
            "entryCount": int(totals["count"]), "usedBytes": int(totals["bytes"]),
            **settings, "oldestCreatedAt": oldest["oldest"], "nextExpiryAt": oldest["next_expiry"],
        }

    def get_or_create(self, source_identity: str, producer: Callable[[Path], object]) -> Path:
        self._assert_source(source_identity)
        self.prune()
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_download_cache WHERE source_identity = ?", (source_identity,)
            ).fetchone()
        if row is not None:
            if self.is_revoked(source_identity, str(row["cache_entry_generation"] or "")):
                raise self._busy("The revoked source is pending deletion.")
            path = self.root / row["filename"]
            try:
                self._assert_inode(row, path)
                if path.stat().st_size == row["byte_length"] and self._sha256(path) == row["content_sha256"]:
                    with self._transaction():
                        self._assert_inode(row, path)
                        changed = self._conn.execute(
                            "UPDATE media_download_cache SET accessed_at=? WHERE source_identity=?"
                            " AND cache_entry_generation IS ? AND filename=?"
                            " AND NOT EXISTS (SELECT 1 FROM media_cache_revocations WHERE source_identity=? AND cache_entry_generation=?)",
                            (utc_now(), source_identity, row["cache_entry_generation"], row["filename"],
                             source_identity, str(row["cache_entry_generation"] or "")),
                        ).rowcount
                        if changed != 1:
                            raise self._busy("The cached source changed or was revoked.")
                    return path
            except (OSError, MediaCacheError):
                pass
            self.remove(source_identity)

        if self._lease_rows(source_identity):
            raise self._busy("A prior source generation still has registered readers.")

        staging = self.root / f".stage_{secrets.token_hex(16)}.mp4"
        descriptor = os.open(staging, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        os.close(descriptor)
        try:
            producer(staging)
            self._chmod(staging, 0o600)
            self._assert_private_file(staging)
            size = staging.stat().st_size
            if size <= 0 or size > self.settings()["maximumBytes"]:
                raise MediaCacheError("V3_MEDIA_CACHE_QUOTA_EXCEEDED", "下载文件为空或超过缓存上限。", 409)
            digest = self._sha256(staging)
            filename = f"media_{secrets.token_hex(16)}.mp4"
            destination = self.root / filename
            staging.replace(destination)
            self._assert_private_file(destination)
            now = datetime.now(UTC)
            expires = now + timedelta(hours=self.settings()["retentionHours"])
            with self._transaction():
                if self._lease_rows(source_identity):
                    raise self._busy("A prior source generation still has registered readers.")
                self._conn.execute(
                    """
                    INSERT INTO media_download_cache (
                        source_identity, filename, byte_length, content_sha256, created_at, accessed_at,
                        expires_at, cache_entry_generation, acquisition_provenance_json
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        source_identity, filename, size, digest,
                        now.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
                        now.isoformat(timespec="milliseconds").replace("+00:00", "Z"),
                        expires.isoformat(timespec="milliseconds").replace("+00:00", "Z"), str(uuid.uuid4()), None,
                    ),
                )
            self.prune(exclude=source_identity)
            return destination
        except Exception:
            staging.unlink(missing_ok=True)
            raise

    # ------------------------------------------------------------------
    # GC-B6AE lookup-only lease
    # ------------------------------------------------------------------

    def lookup_exact(self, source_identity: str) -> dict[str, object] | None:
        """Return the METADATA of a cached entry without opening it.

        The lookup never borrows, never refreshes the access time and never
        renews the expiry: it is a read of the durable cache row.
        """

        self._assert_source(source_identity)
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_download_cache WHERE source_identity = ?", (source_identity,)
            ).fetchone()
        if row is None:
            return None
        return {
            "sourceIdentity": source_identity,
            "filename": str(row["filename"]),
            "byteLength": int(row["byte_length"]),
            "contentSha256": str(row["content_sha256"]),
            "createdAt": str(row["created_at"]),
            "expiresAt": str(row["expires_at"]),
            "cacheEntryGeneration": str(row["cache_entry_generation"] or ""),
        }


    def borrow_exact(
        self,
        source_identity: str,
        *,
        operation_id: str,
        deadline_at: str | None = None,
        max_bytes: int | None = None,
        on_verification_read: Callable[[int], None] | None = None,
    ) -> MediaCacheLease:
        """Borrow the exact cached file of a source, read only.

        This is a *lookup*: it never downloads, never creates, never copies,
        never hard links and never refreshes the access time or the expiry of
        the entry.  A missing, expired, replaced or drifted entry is refused
        instead of being repaired.
        """

        self._assert_source(source_identity)
        if not sys.platform.startswith("linux"):
            raise self._busy("Source borrowing requires the Linux inode-lock capability.")
        import fcntl
        from .task_store import process_start_token

        owner_start = process_start_token(os.getpid())
        if owner_start is None:
            raise self._busy("The source borrower identity is unavailable.")
        descriptor = None
        try:
            with self._transaction():
                row = self._conn.execute("SELECT * FROM media_download_cache WHERE source_identity=?", (source_identity,)).fetchone()
                if row is None:
                    raise MediaCacheError("V3_MEDIA_CACHE_SOURCE_MISSING", "缓存中没有该来源的文件。", 404)
                generation = str(row["cache_entry_generation"] or "")
                if self.is_revoked(source_identity, generation):
                    raise MediaCacheError("V3_MEDIA_CACHE_SOURCE_REVOKED", "缓存条目已经被撤销。", 410)
                from .source_lifetime import parse_source_lifetime
                try:
                    parse_source_lifetime(row["created_at"], row["expires_at"], now=datetime.now(UTC))
                except ValueError as error:
                    raise MediaCacheError("V3_MEDIA_CACHE_EXPIRED", "The original cache lifetime is unavailable.", 410) from error
                path = self._row_path(row)
                expected = self._assert_inode(row, path)
                descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
                metadata = os.fstat(descriptor)
                if (metadata.st_dev, metadata.st_ino) != (expected.st_dev, expected.st_ino):
                    raise self._busy("The borrowed cache inode changed during open.")
                fcntl.flock(descriptor, fcntl.LOCK_SH | fcntl.LOCK_NB)
                lease = MediaCacheLease(
                    lease_id="lease_" + secrets.token_hex(16), source_identity=source_identity,
                    filename=str(row["filename"]), path=path, descriptor=descriptor,
                    byte_length=int(row["byte_length"]), content_sha256=str(row["content_sha256"]),
                    created_at=str(row["created_at"]), expires_at=str(row["expires_at"]),
                    cache_entry_generation=generation, operation_id=operation_id, deadline_at=deadline_at,
                    extra={"fileDevice": str(metadata.st_dev), "fileInode": str(metadata.st_ino)},
                )
                self._conn.execute("UPDATE media_download_cache SET lease_device=?,lease_inode=? WHERE source_identity=?",
                                   (str(metadata.st_dev), str(metadata.st_ino), source_identity))
                self._conn.execute(
                    "INSERT INTO media_cache_source_leases VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (lease.lease_id, source_identity, generation, lease.filename, str(self.root),
                     str(metadata.st_dev), str(metadata.st_ino), os.getpid(), owner_start, operation_id),
                )
        except BaseException:
            if descriptor is not None:
                os.close(descriptor)
            raise
        with self._lock:
            self._leases.setdefault(source_identity, {})[lease.lease_id] = lease
        try:
            self._verify_descriptor(lease, max_bytes=max_bytes, on_read=on_verification_read)
            with self._transaction():
                current = self._conn.execute("SELECT * FROM media_download_cache WHERE source_identity=?", (source_identity,)).fetchone()
                if (current is None or current["cache_entry_generation"] != row["cache_entry_generation"]
                    or current["filename"] != row["filename"] or self.is_revoked(source_identity, generation)):
                    raise MediaCacheError("V3_MEDIA_CACHE_SOURCE_REVOKED", "缓存条目已经被撤销。", 410)
                self._assert_inode(current, path)
        except BaseException:
            self.release_lease(lease)
            raise
        return lease

    def validate_lease(
        self, lease: MediaCacheLease, *, max_bytes: int | None = None,
        on_verification_read: Callable[[int], None] | None = None,
    ) -> None:
        """Hash the original FD between exact identity/lifetime checks.

        No cache or SQL lock spans the read or its callback: revocation can
        advance while hashing. This never reopens or renews the source.
        """

        def check_identity():
            from .source_lifetime import parse_source_lifetime

            with self._transaction():
                if lease.released:
                    raise MediaCacheError("V3_MEDIA_CACHE_LEASE_RELEASED", "缓存借用已经结束。", 409)
                row = self._conn.execute(
                    "SELECT * FROM media_download_cache WHERE source_identity=?", (lease.source_identity,)
                ).fetchone()
                if row is None:
                    raise MediaCacheError("V3_MEDIA_CACHE_SOURCE_MISSING", "The borrowed cache row is missing.", 404)
                if self.is_revoked(lease.source_identity, lease.cache_entry_generation):
                    raise MediaCacheError("V3_MEDIA_CACHE_SOURCE_REVOKED", "The borrowed source was revoked.", 410)
                for key, expected in (
                    ("cache_entry_generation", lease.cache_entry_generation), ("filename", lease.filename),
                    ("content_sha256", lease.content_sha256), ("byte_length", lease.byte_length),
                    ("created_at", lease.created_at), ("expires_at", lease.expires_at),
                ):
                    if row[key] != expected:
                        raise MediaCacheError("V3_MEDIA_CACHE_FILE_DRIFTED", "The original cache identity changed.", 409)
                try:
                    parse_source_lifetime(row["created_at"], row["expires_at"], now=datetime.now(UTC))
                except ValueError as error:
                    raise MediaCacheError("V3_MEDIA_CACHE_EXPIRED", "The original cache lifetime is unavailable.", 410) from error
                path = self._row_path(row)
                if path != lease.path:
                    raise self._busy("The original lease path changed.")
                try:
                    expected = self._assert_inode(row, path)
                    metadata = os.fstat(lease.descriptor)
                except OSError as error:
                    raise self._busy("The borrowed cache path or descriptor is unavailable.") from error
                if (not stat.S_ISREG(metadata.st_mode) or metadata.st_nlink != 1
                    or metadata.st_size != lease.byte_length
                    or (metadata.st_dev, metadata.st_ino) != (expected.st_dev, expected.st_ino)
                    or (str(metadata.st_dev), str(metadata.st_ino)) != (
                        lease.extra.get("fileDevice"), lease.extra.get("fileInode")
                    )):
                    raise self._busy("The borrowed cache inode or descriptor changed.")

        check_identity()
        try:
            self._verify_descriptor(lease, max_bytes=max_bytes, on_read=on_verification_read)
        except OSError as error:
            raise self._busy("The borrowed cache descriptor could not be verified.") from error
        check_identity()

    def _verify_descriptor(self, lease: MediaCacheLease, *, max_bytes: int | None = None,
                           on_read: Callable[[int], None] | None = None) -> None:
        metadata = os.fstat(lease.descriptor)
        if (str(metadata.st_dev), str(metadata.st_ino)) != (lease.extra.get("fileDevice"), lease.extra.get("fileInode")):
            raise self._busy("The caller's lease descriptor identity changed.")
        if not stat.S_ISREG(metadata.st_mode):
            raise MediaCacheError("V3_MEDIA_CACHE_FILE_INVALID", "缓存文件不是普通文件。", 409)
        if metadata.st_nlink != 1:
            raise MediaCacheError("V3_MEDIA_CACHE_FILE_INVALID", "缓存文件存在硬链接。", 409)
        if metadata.st_size != lease.byte_length:
            raise MediaCacheError("V3_MEDIA_CACHE_FILE_DRIFTED", "缓存文件大小已经变化。", 409)
        limit = lease.byte_length if max_bytes is None else min(lease.byte_length, int(max_bytes))
        digest = hashlib.sha256()
        remaining = limit
        read_bytes = 0
        os.lseek(lease.descriptor, 0, os.SEEK_SET)
        while remaining > 0:
            chunk = os.read(lease.descriptor, min(1024 * 1024, remaining))
            if not chunk:
                break
            digest.update(chunk)
            read_bytes += len(chunk)
            if on_read is not None:
                on_read(len(chunk))
            remaining -= len(chunk)
        # The verification read is part of the operation's input accounting.
        lease.extra["verifiedBytes"] = int(lease.extra.get("verifiedBytes", 0)) + read_bytes
        if digest.hexdigest() != lease.content_sha256:
            raise MediaCacheError("V3_MEDIA_CACHE_FILE_DRIFTED", "缓存文件内容已经变化。", 409)

    def release_lease(self, lease: MediaCacheLease) -> None:
        """Close a borrowed descriptor and stop counting it as a borrower."""

        with self._lock:
            if not lease.released:
                try:
                    metadata = os.fstat(lease.descriptor)
                    if (str(metadata.st_dev), str(metadata.st_ino)) != (
                        lease.extra.get("fileDevice"), lease.extra.get("fileInode")
                    ):
                        raise self._busy("The caller's lease descriptor identity changed.")
                    os.close(lease.descriptor)
                except OSError as error:
                    raise self._busy("The caller's lease descriptor closure is uncertain.") from error
                lease.released = True
        # Closing, never LOCK_UN, preserves locks inherited by worker FDs.
        with self._transaction():
            self._conn.execute("DELETE FROM media_cache_source_leases WHERE lease_id=?", (lease.lease_id,))
            leases = self._leases.get(lease.source_identity, {})
            leases.pop(lease.lease_id, None)
            if not leases:
                self._leases.pop(lease.source_identity, None)

    def revoke_source(self, source_identity: str) -> int:
        """Publish revocation only; callers retain ownership of their FDs."""

        self._assert_source(source_identity)
        self._select_revocations("one", self._deadline(), source_identity=source_identity)
        return len(self._lease_rows(source_identity))

    def active_leases(self, source_identity: str) -> list[MediaCacheLease]:
        with self._lock:
            return list(self._leases.get(source_identity, {}).values())

    def remove(self, source_identity: str, *, deadline_monotonic: float | None = None) -> int:
        self._assert_source(source_identity)
        deadline = self._deadline(deadline_monotonic)
        rows, orphaned = self._select_revocations("one", deadline, source_identity=source_identity)
        if orphaned:
            raise self._busy("A leased source identity is missing from the cache.")
        if not rows:
            return 0
        return self._remove_generation(rows[0], deadline)

    def _select_revocations(self, mode, deadline, *, source_identity=None, exclude=None):
        with self._transaction(deadline):
            all_rows = [dict(row) for row in self._conn.execute("SELECT * FROM media_download_cache ORDER BY accessed_at")]
            leases = self._lease_rows()
            if mode == "one":
                selected = [row for row in all_rows if row["source_identity"] == source_identity]
                considered = {source_identity}
            elif mode == "clear":
                selected = all_rows
                considered = {row["source_identity"] for row in all_rows} | {row["source_identity"] for row in leases}
            else:
                maximum = int(self._conn.execute("SELECT maximum_bytes FROM media_download_cache_settings WHERE singleton=1").fetchone()[0])
                selected = [row for row in all_rows if row["source_identity"] != exclude
                            and (row["expires_at"] <= utc_now() or self.is_revoked(row["source_identity"], str(row["cache_entry_generation"] or "")))]
                selected_ids = {row["source_identity"] for row in selected}
                projected = sum(row["byte_length"] for row in all_rows if row["source_identity"] not in selected_ids)
                for row in all_rows:
                    if projected <= maximum:
                        break
                    if row["source_identity"] != exclude and row["source_identity"] not in selected_ids:
                        selected.append(row)
                        selected_ids.add(row["source_identity"])
                        projected -= row["byte_length"]
                considered = selected_ids | {row["source_identity"] for row in leases
                                              if not any(item["source_identity"] == row["source_identity"] for item in all_rows)}
            identities = {(row["source_identity"], str(row["cache_entry_generation"] or "")) for row in selected}
            orphaned = False
            for lease in leases:
                if lease["source_identity"] in considered:
                    identity = (lease["source_identity"], lease["cache_entry_generation"])
                    if identity not in identities or lease["cache_root"] != str(self.root):
                        orphaned = True
                    identities.add(identity)
            for source, generation in identities:
                self._conn.execute(
                    "INSERT OR IGNORE INTO media_cache_revocations VALUES (?,?,?)", (source, generation, utc_now())
                )
        return selected, orphaned

    def _remove_generation(self, expected: dict, deadline: float) -> int:
        descriptor = None

        def close_raw():
            nonlocal descriptor
            if descriptor is not None:
                closing = descriptor
                descriptor = None
                os.close(closing)

        try:
            with self._delete_gate(deadline, required=expected["lease_device"] is not None), ExitStack() as owned:
                owned.callback(close_raw)
                with self._transaction(deadline):
                    current = self._conn.execute("SELECT * FROM media_download_cache WHERE source_identity=?",
                                                 (expected["source_identity"],)).fetchone()
                if current is None:
                    if self._lease_rows(expected["source_identity"], deadline=deadline):
                        raise self._busy()
                    return 0
                if (current["cache_entry_generation"], current["filename"]) != (
                    expected["cache_entry_generation"], expected["filename"]
                ):
                    raise self._busy("The selected source generation changed.")
                path = self._row_path(expected)
                try:
                    metadata = self._assert_inode(expected, path)
                except FileNotFoundError:
                    if expected["lease_device"] is not None or self._lease_rows(expected["source_identity"], deadline=deadline):
                        raise self._busy("The leased source inode cannot be proved closed.")
                    metadata = None
                if metadata is not None and sys.platform.startswith("linux"):
                    import fcntl

                    descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
                    actual = os.fstat(descriptor)
                    if (actual.st_dev, actual.st_ino) != (metadata.st_dev, metadata.st_ino):
                        raise self._busy("The selected source inode changed during open.")
                    while True:
                        if time.monotonic() >= deadline:
                            raise self._busy()
                        try:
                            fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                        except BlockingIOError:
                            self._pause(deadline)
                            continue
                        leases = self._lease_rows(expected["source_identity"], deadline=deadline)
                        for lease in leases:
                            if (lease["cache_entry_generation"], lease["filename"], lease["cache_root"],
                                lease["file_device"], lease["file_inode"]) != (
                                str(expected["cache_entry_generation"] or ""), expected["filename"], str(self.root),
                                str(metadata.st_dev), str(metadata.st_ino)
                            ):
                                raise self._busy("The registered source inode binding changed.")
                        if any(not self._owner_dead(lease) for lease in leases):
                            self._pause(deadline)
                            continue
                        break  # Dead owners alone were insufficient; LOCK_EX proved inherited FD closure.
                with self._transaction(deadline):
                    current = self._conn.execute("SELECT * FROM media_download_cache WHERE source_identity=?",
                                                 (expected["source_identity"],)).fetchone()
                    if current is None or (current["cache_entry_generation"], current["filename"]) != (
                        expected["cache_entry_generation"], expected["filename"]
                    ):
                        raise self._busy("The selected source generation changed before unlink.")
                    if metadata is not None:
                        check = self._assert_inode(current, path)
                        if (check.st_dev, check.st_ino) != (metadata.st_dev, metadata.st_ino):
                            raise self._busy("The selected source inode changed before unlink.")
                        path.unlink()
                        if os.path.lexists(path):
                            raise self._busy("The selected source path remains after unlink.")
                    # Close our raw FD before publishing row absence/ACK. The
                    # directory gate prevents other deleters holding raw FDs.
                    if descriptor is not None:
                        closed = descriptor
                        descriptor = None
                        os.close(closed)
                    self._conn.execute("DELETE FROM media_cache_source_leases WHERE source_identity=? AND cache_entry_generation=?",
                                       (expected["source_identity"], str(expected["cache_entry_generation"] or "")))
                    self._conn.execute("DELETE FROM media_download_cache WHERE source_identity=? AND cache_entry_generation IS ? AND filename=?",
                                       (expected["source_identity"], expected["cache_entry_generation"], expected["filename"]))
                return int(expected["byte_length"])
        except (OSError, sqlite3.Error) as error:
            raise self._busy("Cached source deletion could not verify closure.") from error
        finally:
            close_raw()

    def is_revoked(self, source_identity: str, cache_entry_generation: str) -> bool:
        """Return whether a cache entry generation was durably revoked."""

        with self._lock:
            row = self._conn.execute(
                "SELECT 1 FROM media_cache_revocations"
                " WHERE source_identity=? AND cache_entry_generation=?",
                (source_identity, str(cache_entry_generation)),
            ).fetchone()
        return row is not None

    def entry_state(self, source_identity: str) -> dict[str, object] | None:
        """Return the durable state of a cache entry.

        The state is ``revoked`` when the entry generation was revoked, even
        when a replacement with the same content already exists: a replaced
        entry is a DIFFERENT generation and must never be accepted for an
        operation that borrowed the previous one.
        """

        entry = self.lookup_exact(source_identity)
        if entry is None:
            return None
        state = dict(entry)
        state["revoked"] = self.is_revoked(source_identity, str(entry["cacheEntryGeneration"]))
        return state

    def clear(self, *, deadline_monotonic: float | None = None) -> dict[str, int]:
        deadline = self._deadline(deadline_monotonic)
        rows, orphaned = self._select_revocations("clear", deadline)
        if orphaned:
            raise self._busy("A leased source identity is missing from the cache.")
        removed_entries = removed_bytes = 0
        for row in rows:
            amount = self._remove_generation(row, deadline)
            removed_bytes += amount
            removed_entries += int(amount > 0)
        return {"removedEntries": removed_entries, "removedBytes": removed_bytes}

    def prune(self, *, exclude: str | None = None, deadline_monotonic: float | None = None) -> dict[str, int]:
        deadline = self._deadline(deadline_monotonic)
        rows, orphaned = self._select_revocations("prune", deadline, exclude=exclude)
        if orphaned:
            raise self._busy("A leased source identity is missing from the cache.")
        removed_entries = removed_bytes = 0
        for row in rows:
            amount = self._remove_generation(row, deadline)
            removed_bytes += amount
            removed_entries += int(amount > 0)
        return {"removedEntries": removed_entries, "removedBytes": removed_bytes}

    def status_without_reconcile(self) -> dict[str, int]:
        with self._lock:
            row = self._conn.execute(
                "SELECT COUNT(*) count, COALESCE(SUM(byte_length), 0) bytes FROM media_download_cache"
            ).fetchone()
        return {"entryCount": int(row["count"]), "usedBytes": int(row["bytes"])}

    def _remove_missing_rows(self) -> None:
        with self._lock:
            rows = self._conn.execute("SELECT * FROM media_download_cache").fetchall()
        for row in rows:
            path = self.root / row["filename"]
            if not path.is_file() or path.is_symlink():
                with self._transaction():
                    if row["lease_device"] is not None or self._lease_rows(row["source_identity"]):
                        continue
                    self._conn.execute("DELETE FROM media_download_cache WHERE source_identity=? AND filename=? AND cache_entry_generation IS ? AND lease_device IS NULL",
                                       (row["source_identity"], row["filename"], row["cache_entry_generation"]))

    def _recover(self) -> None:
        known: set[str]
        with self._lock:
            known = {row["filename"] for row in self._conn.execute("SELECT filename FROM media_download_cache")}
            known.update(row["filename"] for row in self._conn.execute("SELECT filename FROM media_cache_source_leases WHERE cache_root=?", (str(self.root),)))
        deadline = self._deadline()
        for path in self.root.iterdir():
            if path.name in known:
                continue
            if path.is_file() and (
                path.name.startswith(".stage_")
                or path.name.startswith(".cookie_")
                or CACHE_FILE_RE.fullmatch(path.name)
            ):
                if CACHE_FILE_RE.fullmatch(path.name) and sys.platform.startswith("linux"):
                    import fcntl

                    try:
                        with self._delete_gate(deadline, required=True), ExitStack() as owned:
                            with self._lock:
                                if (self._conn.execute("SELECT 1 FROM media_download_cache WHERE filename=?", (path.name,)).fetchone()
                                    or self._conn.execute("SELECT 1 FROM media_cache_source_leases WHERE filename=? AND cache_root=?",
                                                          (path.name, str(self.root))).fetchone()):
                                    continue
                            self._assert_private_file(path)
                            descriptor = os.open(path, os.O_RDONLY | os.O_NOFOLLOW | os.O_CLOEXEC)
                            owned.callback(os.close, descriptor)
                            fcntl.flock(descriptor, fcntl.LOCK_EX | fcntl.LOCK_NB)
                            metadata = os.fstat(descriptor)
                            current = path.lstat()
                            if (metadata.st_dev, metadata.st_ino) != (current.st_dev, current.st_ino):
                                continue
                            path.unlink()
                    except (OSError, MediaCacheError):
                        continue  # No acknowledgement or guessed orphan closure.
                else:
                    path.unlink(missing_ok=True)
    @staticmethod
    def _acquisition_authority_digest(source_identity, task_id, acquisition_record_id, dependency_generation, consent_revision):
        if (not isinstance(task_id, str) or re.fullmatch(r"media_task_[a-f0-9]{32}", task_id) is None
                or not isinstance(acquisition_record_id, str) or re.fullmatch(r"mar_[a-f0-9]{32}", acquisition_record_id) is None
                or not isinstance(dependency_generation, str) or re.fullmatch(r"depgen_[a-f0-9]{64}", dependency_generation) is None
                or type(consent_revision) is not int or consent_revision < 0):
            return None
        document = {"sourceIdentity": source_identity, "taskId": task_id, "acquisitionRecordId": acquisition_record_id,
                    "dependencyGeneration": dependency_generation, "consentRevision": consent_revision}
        return hashlib.sha256(json.dumps(document, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode("utf-8")).hexdigest()

    def acquisition_provenance(self, source_identity: str, *, content_sha256: str, cache_entry_generation: str,
                               byte_length: int, task_id: str, acquisition_record_id: str,
                               dependency_generation: str, consent_revision: int) -> dict | None:
        """Read only the provenance committed with this exact cached object."""
        from .display_representation.contracts import strict_json_loads

        self._assert_source(source_identity)
        authority = self._acquisition_authority_digest(source_identity, task_id, acquisition_record_id, dependency_generation, consent_revision)
        if authority is None or type(byte_length) is not int or byte_length <= 0:
            return None
        with self._lock:
            row = self._conn.execute(
                "SELECT acquisition_provenance_json FROM media_download_cache AS c WHERE source_identity=? AND cache_entry_generation=? AND content_sha256=? AND byte_length=? AND acquisition_authority_sha256=? AND expires_at>? AND NOT EXISTS (SELECT 1 FROM media_cache_revocations r WHERE r.source_identity=c.source_identity AND r.cache_entry_generation=c.cache_entry_generation)",
                (source_identity, cache_entry_generation, content_sha256, byte_length, authority, utc_now()),
            ).fetchone()
        if row is None:
            return None
        payload = row["acquisition_provenance_json"]
        if not isinstance(payload, str) or len(payload.encode("utf-8")) > 32768:
            return None
        try:
            document = strict_json_loads(payload)
        except (ValueError, RecursionError):
            return None
        encoded = self._encode_acquisition_receipt(document, source_identity=source_identity, content_sha256=content_sha256)
        return document if encoded is not None and document.get("acquisitionRecordId") == acquisition_record_id else None

    @staticmethod
    def _encode_acquisition_receipt(receipt, *, source_identity, content_sha256) -> str | None:
        # Full sample vectors are ephemeral observation state, never cache
        # metadata. Persist only the exact approved receipt and its digests.
        from .display_representation.contracts import package, canonical_bytes, CONTRACT_SCHEMA_IDS

        try:
            if not isinstance(receipt, dict) or receipt.get("sourceIdentity") != source_identity or receipt.get("outputVideoSha256") != content_sha256:
                return None
            from .display_representation.contracts import validate_mapping_receipt

            validate_mapping_receipt(receipt)
            encoded = canonical_bytes(receipt)
            return encoded.decode("utf-8") if len(encoded) <= 32768 else None
        except (ValueError, TypeError, RecursionError):
            return None

    def bind_acquisition_receipt(self, source_identity: str, *, cache_entry_generation: str, content_sha256: str,
                                 byte_length: int, task_id: str, acquisition_record_id: str,
                                 dependency_generation: str, consent_revision: int, receipt: dict,
                                 deadline_check: Callable[[], None] | None = None) -> bool:
        self._assert_source(source_identity)
        authority = self._acquisition_authority_digest(source_identity, task_id, acquisition_record_id, dependency_generation, consent_revision)
        encoded = self._encode_acquisition_receipt(receipt, source_identity=source_identity, content_sha256=content_sha256)
        if encoded is None or authority is None or type(byte_length) is not int or byte_length <= 0 or receipt.get("acquisitionRecordId") != acquisition_record_id:
            return False
        with self._lock, self._conn:
            if deadline_check is not None:
                deadline_check()
            changed = self._conn.execute(
                "UPDATE media_download_cache AS c SET acquisition_provenance_json=?, acquisition_authority_sha256=? WHERE source_identity=? AND cache_entry_generation=? AND content_sha256=? AND byte_length=? AND expires_at>? AND acquisition_provenance_json IS NULL AND NOT EXISTS (SELECT 1 FROM media_cache_revocations r WHERE r.source_identity=c.source_identity AND r.cache_entry_generation=c.cache_entry_generation)",
                (encoded, authority, source_identity, cache_entry_generation, content_sha256, byte_length, utc_now()),
            ).rowcount
            if deadline_check is not None:
                deadline_check()
            if changed:
                return True
            row = self._conn.execute(
                "SELECT acquisition_provenance_json FROM media_download_cache AS c WHERE source_identity=? AND cache_entry_generation=? AND content_sha256=? AND byte_length=? AND acquisition_authority_sha256=? AND expires_at>? AND NOT EXISTS (SELECT 1 FROM media_cache_revocations r WHERE r.source_identity=c.source_identity AND r.cache_entry_generation=c.cache_entry_generation)",
                (source_identity, cache_entry_generation, content_sha256, byte_length, authority, utc_now()),
            ).fetchone()
        return row is not None and row["acquisition_provenance_json"] == encoded
