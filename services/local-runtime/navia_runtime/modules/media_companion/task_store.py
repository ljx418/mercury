from __future__ import annotations

import hashlib
import json
import os
import secrets
import sqlite3
import time
from copy import deepcopy
from datetime import UTC, datetime
from pathlib import Path
from threading import RLock
from typing import Any, Callable

from .outline import MediaOutlineError, canonical_bytes, canonical_hash, validate_outline_bundle


TERMINAL_STATES = {"ready", "degraded", "blocked", "failed", "cancelled"}

#: The highest media store schema version this binary may write through.
#: A database that already carries a NEWER version is refused instead of
#: being migrated downwards, so an old binary can never destroy a newer
#: format.
_SUPPORTED_SCHEMA_VERSION = 5


def process_start_token(pid: int) -> str | None:
    try:
        stat_text = Path(f"/proc/{pid}/stat").read_text(encoding="ascii")
        return stat_text.rsplit(") ", 1)[1].split()[19]
    except (OSError, IndexError):
        return None
ALLOWED_TRANSITIONS = {
    "created": {"acquiring", "cancelled", "blocked", "failed"},
    "acquiring": {"transcribing", "extracting_frames", "cancelled", "blocked", "failed"},
    "transcribing": {"extracting_frames", "cancelled", "failed"},
    "extracting_frames": {"analyzing_vision", "synthesizing", "cancelled", "failed"},
    "analyzing_vision": {"synthesizing", "cancelled", "failed"},
    "synthesizing": {"ready", "degraded", "cancelled", "failed"},
}


def utc_now() -> str:
    return datetime.now(UTC).isoformat().replace("+00:00", "Z")


class MediaTaskStoreError(RuntimeError):
    def __init__(self, code: str, message: str, *, status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.status = status


def require_writable_media_schema(connection: sqlite3.Connection) -> None:
    """Shared pre-DDL fence for owners using the same media database."""
    if connection.execute(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='media_outline_schema_versions'"
    ).fetchone() is None:
        return
    row = connection.execute("SELECT MAX(version) FROM media_outline_schema_versions").fetchone()
    version = int(row[0]) if row is not None and row[0] is not None else 0
    if version > _SUPPORTED_SCHEMA_VERSION:
        raise MediaTaskStoreError(
            "V3_MEDIA_STORE_VERSION_UNSUPPORTED",
            "The media store uses a newer schema version than this binary understands.", status=409,
        )


def _check_display_deadline(
    started_ns: int | None, deadline_ns: int | None, *,
    cleanup_reserved_ns: int = 0, now_ns: int | None = None,
) -> int:
    """Check private timing without renewing a missing or stale clock origin."""
    now = time.monotonic_ns() if now_ns is None else now_ns
    if (
        type(started_ns) is not int or type(deadline_ns) is not int
        or started_ns < 0 or not 0 < deadline_ns - started_ns <= 120000000000
        or now < started_ns
    ):
        raise MediaTaskStoreError(
            "DISPLAY_RECOVERY_ABORTED", "The operation has no valid current-runtime deadline.", status=409,
        )
    if now > deadline_ns - cleanup_reserved_ns:
        raise MediaTaskStoreError(
            "DISPLAY_BUDGET_EXHAUSTED", "The display operation exceeded its deadline.", status=422,
        )
    return now


class MediaTaskStore:
    def __init__(self, db_path: str | Path) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = RLock()
        # P2: the runtime owner epoch of THIS process.  A restart changes it,
        # so an unfinished handoff can never be resumed automatically.
        self._runtime_owner_epoch = secrets.token_hex(16)
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False, isolation_level=None)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys=ON")
        try:
            self._migrate()
        except Exception:
            self._conn.close()
            raise

    def _migrate(self) -> None:
        with self._lock, self._conn:
            if self._conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='media_outline_schema_versions'"
            ).fetchone():
                self._require_writable_schema_version()
            self._conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS media_outline_schema_versions(
                    version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL
                );
                CREATE TABLE IF NOT EXISTS media_tasks(
                    task_id TEXT PRIMARY KEY, source_identity TEXT NOT NULL, state TEXT NOT NULL,
                    revision INTEGER NOT NULL, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                    knowledge_import_status TEXT NOT NULL, terminal_failure_code TEXT,
                    current_outline_id TEXT
                );
                CREATE TABLE IF NOT EXISTS media_evidence_refs(
                    task_id TEXT NOT NULL, evidence_id TEXT NOT NULL, task_revision INTEGER NOT NULL,
                    kind TEXT NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
                    content_sha256 TEXT NOT NULL, relative_ref TEXT NOT NULL,
                    PRIMARY KEY(task_id, evidence_id, task_revision),
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_outlines(
                    task_id TEXT NOT NULL, task_revision INTEGER NOT NULL, outline_id TEXT NOT NULL,
                    canonical_json TEXT NOT NULL, content_sha256 TEXT NOT NULL, published INTEGER NOT NULL,
                    PRIMARY KEY(task_id, task_revision), UNIQUE(outline_id),
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_task_events(
                    task_id TEXT NOT NULL, sequence INTEGER NOT NULL, task_revision INTEGER NOT NULL,
                    event_type TEXT NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL,
                    PRIMARY KEY(task_id, sequence), FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_task_outbox(
                    outbox_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, task_revision INTEGER NOT NULL,
                    action TEXT NOT NULL, status TEXT NOT NULL, payload_sha256 TEXT NOT NULL,
                    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_task_idempotency(
                    task_id TEXT NOT NULL, operation TEXT NOT NULL, idempotency_key TEXT NOT NULL,
                    request_sha256 TEXT NOT NULL, response_json TEXT NOT NULL,
                    PRIMARY KEY(task_id, operation, idempotency_key),
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_source_authority(
                    source_identity TEXT PRIMARY KEY, task_id TEXT NOT NULL,
                    adapter_id TEXT NOT NULL, consent_policy_id TEXT NOT NULL,
                    consent_policy_revision INTEGER NOT NULL, state TEXT NOT NULL,
                    updated_at TEXT NOT NULL, owner_pid INTEGER, owner_start TEXT
                );
                CREATE TABLE IF NOT EXISTS media_semantic_objects(
                    task_id TEXT NOT NULL, generation_id TEXT NOT NULL, task_revision INTEGER NOT NULL,
                    evidence_catalog_sha256 TEXT NOT NULL, derivative_sha256 TEXT NOT NULL,
                    provider_receipt_sha256 TEXT NOT NULL, relative_path TEXT NOT NULL,
                    byte_length INTEGER NOT NULL, created_at TEXT NOT NULL,
                    PRIMARY KEY(task_id, generation_id),
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_display_objects(
                    task_id TEXT NOT NULL, generation_id TEXT NOT NULL, semantic_generation_id TEXT NOT NULL,
                    manifest_sha256 TEXT NOT NULL, relative_path TEXT NOT NULL, byte_length INTEGER NOT NULL,
                    created_at TEXT NOT NULL,
                    PRIMARY KEY(task_id, generation_id),
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_task_heads(
                    task_id TEXT PRIMARY KEY, semantic_generation_id TEXT, display_generation_id TEXT,
                    authority_epoch INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL,
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_display_operations(
                    operation_id TEXT PRIMARY KEY, task_id TEXT NOT NULL,
                    semantic_generation_id TEXT NOT NULL, policy_id TEXT NOT NULL,
                    request_sha256 TEXT NOT NULL, idempotency_key TEXT NOT NULL,
                    binding_json TEXT NOT NULL, state TEXT NOT NULL, failure_code TEXT,
                    display_generation_id TEXT, manifest_sha256 TEXT,
                    cleanup_state TEXT NOT NULL, counters_json TEXT NOT NULL,
                    created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
                    UNIQUE(task_id, semantic_generation_id, policy_id),
                    UNIQUE(task_id, idempotency_key),
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_display_events(
                    operation_id TEXT NOT NULL,
                    sequence INTEGER NOT NULL,
                    event TEXT NOT NULL,
                    count INTEGER NOT NULL,
                    stage TEXT NOT NULL,
                    at TEXT NOT NULL,
                    PRIMARY KEY(operation_id, sequence),
                    FOREIGN KEY(operation_id) REFERENCES media_display_operations(operation_id)
                );
                CREATE TABLE IF NOT EXISTS media_read_leases(
                    lease_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, generation_id TEXT NOT NULL,
                    owner_epoch INTEGER NOT NULL, expires_at TEXT NOT NULL,
                    revoked INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL,
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_processing_handoffs(
                    task_id TEXT PRIMARY KEY, generation_id TEXT NOT NULL, state TEXT NOT NULL,
                    policy_id TEXT NOT NULL, consent_policy_id TEXT NOT NULL,
                    consent_policy_revision INTEGER NOT NULL, source_identity TEXT NOT NULL,
                    acquisition_record_id TEXT NOT NULL, dependency_generation TEXT NOT NULL,
                    authority_epoch INTEGER NOT NULL, credential_mode TEXT NOT NULL,
                    credential_binding_sha256 TEXT NOT NULL, runtime_owner_epoch TEXT NOT NULL,
                    input_kind TEXT NOT NULL, input_sha256 TEXT NOT NULL, byte_length INTEGER NOT NULL,
                    cache_entry_generation TEXT NOT NULL, original_source_created_at TEXT NOT NULL,
                    original_source_expires_at TEXT NOT NULL, handed_off_at TEXT NOT NULL,
                    credential_material_released INTEGER NOT NULL, verified_local_input INTEGER NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
                );
                CREATE TABLE IF NOT EXISTS media_source_policy_switches(
                    new_task_id TEXT PRIMARY KEY, source_identity TEXT NOT NULL,
                    old_task_id TEXT NOT NULL, old_policy_id TEXT NOT NULL,
                    old_policy_revision INTEGER NOT NULL, new_policy_id TEXT NOT NULL,
                    new_policy_revision INTEGER NOT NULL, confirmed_at TEXT NOT NULL,
                    confirmation TEXT NOT NULL,
                    FOREIGN KEY(new_task_id) REFERENCES media_tasks(task_id),
                    FOREIGN KEY(old_task_id) REFERENCES media_tasks(task_id)
                );
                """
            )
            authority_columns = {row["name"] for row in self._conn.execute("PRAGMA table_info(media_source_authority)")}
            if "owner_pid" not in authority_columns:
                self._conn.execute("ALTER TABLE media_source_authority ADD COLUMN owner_pid INTEGER")
            if "owner_start" not in authority_columns:
                self._conn.execute("ALTER TABLE media_source_authority ADD COLUMN owner_start TEXT")
            # P1/P2: the authority epoch of the source authority binds a
            # credential access context and its local handoff to the SAME
            # authority fact.
            if "authority_epoch" not in authority_columns:
                self._conn.execute(
                    "ALTER TABLE media_source_authority ADD COLUMN authority_epoch INTEGER NOT NULL DEFAULT 0"
                )
            # GC-B6AE-C (F1): the durable fence facts of a display operation.
            # They are captured when the slot is reserved and re-verified
            # inside the commit transaction, so a source that was revoked,
            # expired, replaced or re-generated between the borrow and the
            # commit can never publish.
            operation_columns = {
                row["name"] for row in self._conn.execute("PRAGMA table_info(media_display_operations)")
            }
            additive_columns = (
                ("cache_entry_generation", "TEXT"),
                ("source_expires_at_utc", "TEXT"),
                ("source_created_at_utc", "TEXT"),
                ("measurements_complete", "INTEGER NOT NULL DEFAULT 0"),
                ("consent_revision", "INTEGER"),
                ("dependency_generation", "TEXT"),
                ("source_media_sha256", "TEXT"),
                ("authority_epoch", "INTEGER"),
                ("storage_reservation_id", "TEXT"),
                ("cancel_requested", "INTEGER NOT NULL DEFAULT 0"),
                ("source_binding_id", "TEXT"),
                ("staging_relative_path", "TEXT"),
                ("installation_generation_id", "TEXT"),
                ("installation_ownership_known", "INTEGER NOT NULL DEFAULT 0"),
                ("operation_owner_pid", "INTEGER"),
                ("operation_owner_start", "TEXT"),
                ("operation_started_monotonic_ns", "INTEGER"),
                ("operation_deadline_monotonic_ns", "INTEGER"),
            )
            for name, kind in additive_columns:
                if name not in operation_columns:
                    self._conn.execute(
                        f"ALTER TABLE media_display_operations ADD COLUMN {name} {kind}"
                    )
            lease_columns = {
                row["name"] for row in self._conn.execute("PRAGMA table_info(media_read_leases)")
            }
            if "closed_at" not in lease_columns:
                self._conn.execute("ALTER TABLE media_read_leases ADD COLUMN closed_at TEXT")
            for name, kind in (("reader_owner_pid", "INTEGER"), ("reader_owner_start", "TEXT")):
                if name not in lease_columns:
                    self._conn.execute(f"ALTER TABLE media_read_leases ADD COLUMN {name} {kind}")
            object_columns = {
                row["name"] for row in self._conn.execute("PRAGMA table_info(media_display_objects)")
            }
            if "readers_revoked" not in object_columns:
                self._conn.execute(
                    "ALTER TABLE media_display_objects ADD COLUMN readers_revoked INTEGER NOT NULL DEFAULT 0"
                )
            self._conn.execute(
                "INSERT OR IGNORE INTO media_outline_schema_versions(version, applied_at) VALUES (2, ?)",
                (utc_now(),),
            )
            self._conn.execute(
                "INSERT OR IGNORE INTO media_outline_schema_versions(version, applied_at) VALUES (3, ?)",
                (utc_now(),),
            )
            self._conn.execute(
                "INSERT OR IGNORE INTO media_outline_schema_versions(version, applied_at) VALUES (4, ?)",
                (utc_now(),),
            )
            self._require_writable_schema_version()
            self._conn.execute(
                "INSERT OR IGNORE INTO media_outline_schema_versions(version, applied_at) VALUES (5, ?)",
                (utc_now(),),
            )

    def _require_writable_schema_version(self) -> None:
        """Refuse to write through a storage format that is newer than this code.

        An older binary must never write into a database that a newer binary
        created: the additive migration of a newer format can be lost that way.
        """

        require_writable_media_schema(self._conn)

    def source_authority(self, source_identity: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
            ).fetchone()
            return dict(row) if row is not None else None

    def source_authority_by_task(self, task_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_source_authority WHERE task_id=?", (task_id,)
            ).fetchone()
            return dict(row) if row is not None else None

    def policy_switch_receipt(self, new_task_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_source_policy_switches WHERE new_task_id=?", (new_task_id,)
            ).fetchone()
            return dict(row) if row is not None else None

    def require_current_authority(self, task_id: str) -> None:
        with self._lock:
            task = self._require_row(task_id)
            authority = self._conn.execute(
                "SELECT task_id FROM media_source_authority WHERE source_identity=?",
                (task["source_identity"],),
            ).fetchone()
            if authority is not None and authority["task_id"] != task_id:
                raise MediaTaskStoreError(
                    "V3_MEDIA_HISTORICAL_READ_ONLY",
                    "Historical media results cannot start new processing.", status=409,
                )

    def adopt_published_source(
        self, source_identity: str, adapter_id: str,
        consent_policy_id: str, consent_policy_revision: int,
    ) -> dict[str, Any] | None:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                authority = self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
                ).fetchone()
                if authority is None:
                    published = self._conn.execute(
                        """SELECT task_id FROM media_tasks WHERE source_identity=?
                           AND state IN ('ready','degraded') AND current_outline_id IS NOT NULL
                           ORDER BY updated_at DESC,task_id DESC LIMIT 1""",
                        (source_identity,),
                    ).fetchone()
                    if published is not None:
                        self._conn.execute(
                            """INSERT INTO media_source_authority
                               (source_identity,task_id,adapter_id,consent_policy_id,
                                consent_policy_revision,state,updated_at,owner_pid,owner_start)
                               VALUES (?,?,?,?,?,'published',?,?,?)""",
                            (source_identity, published["task_id"], adapter_id,
                             "legacy-unverified", 0, utc_now(),
                             os.getpid(), process_start_token(os.getpid())),
                        )
                        authority = self._conn.execute(
                            "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
                        ).fetchone()
                self._conn.execute("COMMIT")
                return dict(authority) if authority is not None else None
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def reserve_source_authority(
        self, source_identity: str, task_id: str, adapter_id: str,
        consent_policy_id: str, consent_policy_revision: int,
    ) -> dict[str, Any]:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
                ).fetchone()
                if row is not None and row["state"] not in {"failed", "cancelled"}:
                    self._conn.execute("COMMIT")
                    return dict(row)
                now = utc_now()
                self._conn.execute(
                    """INSERT INTO media_source_authority
                       (source_identity,task_id,adapter_id,consent_policy_id,
                        consent_policy_revision,state,updated_at,owner_pid,owner_start,authority_epoch)
                       VALUES (?,?,?,?,?,'active',?,?,?,
                        COALESCE((SELECT authority_epoch FROM media_source_authority
                                   WHERE source_identity=?), 0) + 1)
                       ON CONFLICT(source_identity) DO UPDATE SET
                       task_id=excluded.task_id,adapter_id=excluded.adapter_id,
                       consent_policy_id=excluded.consent_policy_id,
                       consent_policy_revision=excluded.consent_policy_revision,
                       state='active',updated_at=excluded.updated_at,
                       owner_pid=excluded.owner_pid,owner_start=excluded.owner_start,
                       authority_epoch=media_source_authority.authority_epoch + 1""",
                    (source_identity, task_id, adapter_id, consent_policy_id,
                     consent_policy_revision, now, os.getpid(), process_start_token(os.getpid()),
                     source_identity),
                )
                self._conn.execute("COMMIT")
                return dict(self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
                ).fetchone())
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def mark_source_authority(self, task_id: str, state: str) -> None:
        if state not in {"published", "failed", "cancelled", "cleanup_incomplete"}:
            raise ValueError("Invalid source authority state")
        with self._lock:
            self._conn.execute(
                "UPDATE media_source_authority SET state=?,updated_at=? WHERE task_id=?",
                (state, utc_now(), task_id),
            )

    def replace_published_source_authority(
        self, *, source_identity: str, old_task_id: str, old_policy_id: str,
        old_policy_revision: int, new_task_id: str, adapter_id: str,
        new_policy_id: str, new_policy_revision: int,
    ) -> dict[str, Any]:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                authority = self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
                ).fetchone()
                if authority is None or (
                    authority["task_id"], authority["consent_policy_id"], authority["consent_policy_revision"], authority["adapter_id"]
                ) != (old_task_id, old_policy_id, old_policy_revision, adapter_id):
                    raise MediaTaskStoreError("V3_MEDIA_SOURCE_POLICY_CONFLICT", "Source authority changed before confirmation.", status=409)
                if authority["state"] != "published" or (old_policy_id, old_policy_revision) == (new_policy_id, new_policy_revision):
                    raise MediaTaskStoreError("V3_MEDIA_SOURCE_POLICY_CONFLICT", "Only a published result under an older policy can be replaced.", status=409)
                previous = self._conn.execute(
                    "SELECT state,current_outline_id FROM media_tasks WHERE task_id=? AND source_identity=?",
                    (old_task_id, source_identity),
                ).fetchone()
                if previous is None or previous["state"] not in {"ready", "degraded"} or previous["current_outline_id"] is None:
                    raise MediaTaskStoreError("V3_MEDIA_AUTHORITY_RESTART_UNCERTAIN", "Published source result is not verifiable.", status=409)
                now = utc_now()
                self._conn.execute(
                    "INSERT INTO media_tasks VALUES (?,?,'created',1,?,?,'deferred_to_v4',NULL,NULL)",
                    (new_task_id, source_identity, now, now),
                )
                self._append_event(new_task_id, 1, "task.created", {"sourceIdentity": source_identity}, now)
                self._conn.execute(
                    """INSERT INTO media_source_policy_switches
                       (new_task_id,source_identity,old_task_id,old_policy_id,old_policy_revision,
                        new_policy_id,new_policy_revision,confirmed_at,confirmation)
                       VALUES (?,?,?,?,?,?,?,?,?)""",
                    (new_task_id, source_identity, old_task_id, old_policy_id, old_policy_revision,
                     new_policy_id, new_policy_revision, now, "reanalyze_under_current_policy"),
                )
                updated = self._conn.execute(
                    """UPDATE media_source_authority SET task_id=?,consent_policy_id=?,
                       consent_policy_revision=?,state='active',updated_at=?,owner_pid=?,owner_start=?
                       WHERE source_identity=? AND task_id=? AND state='published'
                       AND consent_policy_id=? AND consent_policy_revision=?""",
                    (new_task_id, new_policy_id, new_policy_revision, now, os.getpid(),
                     process_start_token(os.getpid()), source_identity, old_task_id,
                     old_policy_id, old_policy_revision),
                )
                if updated.rowcount != 1:
                    raise MediaTaskStoreError("V3_MEDIA_SOURCE_POLICY_CONFLICT", "Source authority changed during confirmation.", status=409)
                self._conn.execute("COMMIT")
                return {"oldTaskId": old_task_id, "newTaskId": new_task_id, "confirmedAt": now}
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def begin_cancel_source_task(self, task_id: str) -> str:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                authority = self._conn.execute(
                    "SELECT state FROM media_source_authority WHERE task_id=?", (task_id,)
                ).fetchone()
                if authority is None:
                    raise MediaTaskStoreError("TASK_NOT_FOUND", "Source task authority was not found.", status=404)
                if authority["state"] != "active":
                    self._conn.execute("COMMIT")
                    return authority["state"]
                row = self._conn.execute("SELECT * FROM media_tasks WHERE task_id=?", (task_id,)).fetchone()
                if row is not None and row["state"] in {"ready", "degraded"}:
                    state = "published"
                else:
                    state = "cancelling"
                    if row is not None and row["state"] not in TERMINAL_STATES:
                        now = utc_now()
                        revision = row["revision"] + 1
                        self._conn.execute(
                            "UPDATE media_tasks SET state='cancelled',revision=?,updated_at=?,terminal_failure_code='TASK_CANCELLED' WHERE task_id=?",
                            (revision, now, task_id),
                        )
                        self._append_event(task_id, revision, "task.cancelled", {}, now)
                self._conn.execute(
                    "UPDATE media_source_authority SET state=?,updated_at=? WHERE task_id=?",
                    (state, utc_now(), task_id),
                )
                self._conn.execute("COMMIT")
                return state
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def finish_cancel_source_task(self, task_id: str) -> str:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                authority = self._conn.execute(
                    "SELECT state FROM media_source_authority WHERE task_id=?", (task_id,)
                ).fetchone()
                if authority is None:
                    raise MediaTaskStoreError("TASK_NOT_FOUND", "Source task authority was not found.", status=404)
                if authority["state"] == "cancelling":
                    self._conn.execute(
                        "UPDATE media_source_authority SET state='cancelled',updated_at=? WHERE task_id=?",
                        (utc_now(), task_id),
                    )
                    self._conn.execute("COMMIT")
                    return "cancelled"
                if authority["state"] == "cancelled":
                    self._conn.execute("COMMIT")
                    return "cancelled"
                raise MediaTaskStoreError("TASK_TRANSITION_INVALID", "Cancellation cleanup has not completed.", status=409)
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def create(self, task_id: str, source_identity: str) -> dict[str, Any]:
        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                authority = self._conn.execute(
                    "SELECT task_id,state FROM media_source_authority WHERE source_identity=?", (source_identity,)
                ).fetchone()
                if authority is not None and authority["task_id"] != task_id:
                    raise MediaTaskStoreError("V3_MEDIA_HISTORICAL_READ_ONLY", "Historical media results are read-only.", status=409)
                if authority is not None and authority["state"] in {"cancelling", "cancelled", "failed", "cleanup_incomplete"}:
                    raise MediaTaskStoreError("TASK_CANCELLED", "Source task can no longer publish.", status=409)
                row = self._conn.execute("SELECT * FROM media_tasks WHERE task_id=?", (task_id,)).fetchone()
                if row:
                    if row["source_identity"] != source_identity:
                        raise MediaTaskStoreError("TASK_IDENTITY_MISMATCH", "Task is bound to another source.", status=409)
                    self._conn.execute("COMMIT")
                    return self._task(row)
                self._conn.execute(
                    "INSERT INTO media_tasks VALUES (?,?,'created',1,?,?,'deferred_to_v4',NULL,NULL)",
                    (task_id, source_identity, now, now),
                )
                self._append_event(task_id, 1, "task.created", {"sourceIdentity": source_identity}, now)
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.get(task_id)

    def transition(self, task_id: str, expected_revision: int, state: str) -> dict[str, Any]:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._require_row(task_id)
                self._require_revision(row, expected_revision)
                authority = self._conn.execute(
                    "SELECT task_id,state FROM media_source_authority WHERE source_identity=?", (row["source_identity"],)
                ).fetchone()
                if authority is not None and authority["task_id"] != task_id:
                    raise MediaTaskStoreError("V3_MEDIA_HISTORICAL_READ_ONLY", "Historical media results are read-only.", status=409)
                if authority is not None and authority["state"] in {"cancelling", "cancelled", "failed", "cleanup_incomplete"}:
                    raise MediaTaskStoreError("TASK_CANCELLED", "Source task can no longer publish.", status=409)
                if state not in ALLOWED_TRANSITIONS.get(row["state"], set()):
                    raise MediaTaskStoreError("TASK_TRANSITION_INVALID", "Task transition is not allowed.", status=409)
                revision = expected_revision + 1
                now = utc_now()
                failure = "TASK_CANCELLED" if state == "cancelled" else None
                updated = self._conn.execute(
                    "UPDATE media_tasks SET state=?, revision=?, updated_at=?, terminal_failure_code=? WHERE task_id=? AND revision=?",
                    (state, revision, now, failure, task_id, expected_revision),
                )
                if updated.rowcount != 1:
                    raise MediaTaskStoreError("TASK_REVISION_CONFLICT", "Task revision changed.", status=409)
                self._append_event(task_id, revision, f"task.{state}", {}, now)
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.get(task_id)

    def commit_terminal(
        self,
        bundle: dict[str, Any],
        *,
        expected_revision: int,
        idempotency_key: str,
        fault_at: str | None = None,
    ) -> dict[str, Any]:
        if len(idempotency_key) < 8:
            raise MediaTaskStoreError("TASK_TRANSACTION_FAILED", "Idempotency key is required.")
        validate_outline_bundle(bundle)
        task = bundle["task"]
        task_id = task["taskId"]
        if task["revision"] != expected_revision + 1:
            raise MediaTaskStoreError("TASK_REVISION_CONFLICT", "Bundle revision is stale.", status=409)
        request_hash = canonical_hash(bundle)
        with self._lock:
            prior = self._conn.execute(
                "SELECT request_sha256,response_json FROM media_task_idempotency WHERE task_id=? AND operation='commit_terminal' AND idempotency_key=?",
                (task_id, idempotency_key),
            ).fetchone()
            if prior:
                if prior["request_sha256"] != request_hash:
                    raise MediaTaskStoreError("TASK_IDENTITY_MISMATCH", "Idempotency key payload changed.", status=409)
                return json.loads(prior["response_json"])
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._require_row(task_id)
                self._require_revision(row, expected_revision)
                authority = self._conn.execute(
                    "SELECT task_id,state FROM media_source_authority WHERE source_identity=?", (row["source_identity"],)
                ).fetchone()
                if authority is not None and authority["task_id"] != task_id:
                    raise MediaTaskStoreError("V3_MEDIA_HISTORICAL_READ_ONLY", "Historical media results are read-only.", status=409)
                if authority is not None and authority["state"] in {"cancelling", "cancelled", "failed", "cleanup_incomplete"}:
                    raise MediaTaskStoreError("TASK_CANCELLED", "Source task can no longer publish.", status=409)
                if row["source_identity"] != task["sourceIdentity"]:
                    raise MediaTaskStoreError("TASK_IDENTITY_MISMATCH", "Source identity changed.", status=409)
                if task["state"] in {"ready", "degraded"} and row["state"] != "synthesizing":
                    raise MediaTaskStoreError("TASK_TRANSITION_INVALID", "Only a synthesizing task can publish projections.", status=409)
                if task["state"] == "blocked" and row["state"] not in {"created", "acquiring"}:
                    raise MediaTaskStoreError("TASK_TRANSITION_INVALID", "Blocked terminal is invalid from the current state.", status=409)
                if task["state"] in {"failed", "cancelled"} and row["state"] in TERMINAL_STATES:
                    raise MediaTaskStoreError("TASK_TRANSITION_INVALID", "Terminal task cannot be overwritten.", status=409)
                now = utc_now()
                revision = expected_revision + 1
                if fault_at == "before_aggregate":
                    raise RuntimeError("fault:before_aggregate")
                self._conn.execute(
                    "UPDATE media_tasks SET state=?,revision=?,updated_at=?,terminal_failure_code=?,current_outline_id=? WHERE task_id=?",
                    (task["state"], revision, now, bundle.get("terminalFailureCode"), bundle["outline"]["outlineId"] if bundle["outline"] else None, task_id),
                )
                if fault_at == "after_aggregate":
                    raise RuntimeError("fault:after_aggregate")
                for item in bundle["evidenceCatalog"]:
                    self._conn.execute(
                        "INSERT INTO media_evidence_refs VALUES (?,?,?,?,?,?,?,?)",
                        (task_id, item["evidenceId"], revision, item["kind"], item["timestampStartMs"], item["timestampEndMs"], item["contentSha256"], item["relativeArtifactRef"]),
                    )
                if bundle["outline"]:
                    outline_json = canonical_bytes({
                        "outline": bundle["outline"], "timeline": bundle["timeline"], "mindmap": bundle["mindmap"],
                    }).decode("utf-8")
                    self._conn.execute(
                        "INSERT INTO media_outlines VALUES (?,?,?,?,?,1)",
                        (task_id, revision, bundle["outline"]["outlineId"], outline_json, hashlib.sha256(outline_json.encode()).hexdigest()),
                    )
                self._append_event(task_id, revision, f"task.{task['state']}", {"terminalFailureCode": bundle.get("terminalFailureCode")}, now)
                if fault_at == "after_event":
                    raise RuntimeError("fault:after_event")
                outbox_id = f"outbox_{secrets.token_hex(16)}"
                self._conn.execute(
                    "INSERT INTO media_task_outbox VALUES (?,?,?,?,?,?,?,?)",
                    (outbox_id, task_id, revision, "publish_projections", "completed", request_hash, now, now),
                )
                if fault_at == "after_outbox":
                    raise RuntimeError("fault:after_outbox")
                envelope = self._envelope(bundle, row["created_at"], now, expected_revision, outbox_id)
                response_json = canonical_bytes(envelope).decode("utf-8")
                self._conn.execute(
                    "INSERT INTO media_task_idempotency VALUES (?, 'commit_terminal', ?, ?, ?)",
                    (task_id, idempotency_key, request_hash, response_json),
                )
                if fault_at == "before_commit":
                    raise RuntimeError("fault:before_commit")
                self._conn.execute("COMMIT")
                return deepcopy(envelope)
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def cancel(self, task_id: str, expected_revision: int) -> dict[str, Any]:
        row = self._require_row(task_id)
        if row["state"] in TERMINAL_STATES:
            return self.get(task_id)
        return self.transition(task_id, expected_revision, "cancelled")

    def retry(self, task_id: str, expected_revision: int) -> dict[str, Any]:
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._require_row(task_id)
                self._require_revision(row, expected_revision)
                if row["state"] not in {"degraded", "failed", "blocked", "cancelled"}:
                    raise MediaTaskStoreError("TASK_TRANSITION_INVALID", "Only a terminal task can retry.", status=409)
                revision, now = expected_revision + 1, utc_now()
                self._conn.execute(
                    "UPDATE media_tasks SET state='created',revision=?,updated_at=?,terminal_failure_code=NULL,current_outline_id=NULL WHERE task_id=?",
                    (revision, now, task_id),
                )
                self._append_event(task_id, revision, "task.retry_created", {}, now)
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.get(task_id)

    def recover(self) -> list[dict[str, Any]]:
        recovered = []
        with self._lock:
            rows = self._conn.execute(
                "SELECT DISTINCT task_id FROM media_task_outbox WHERE status IN ('pending','in_progress')"
            ).fetchall()
            for item in rows:
                task_id = item["task_id"]
                self._conn.execute("BEGIN IMMEDIATE")
                try:
                    row = self._require_row(task_id)
                    if row["state"] not in TERMINAL_STATES:
                        revision, now = int(row["revision"]) + 1, utc_now()
                        self._conn.execute(
                            "UPDATE media_tasks SET state='failed',revision=?,updated_at=?,terminal_failure_code='TASK_RECOVERY_UNCERTAIN' WHERE task_id=?",
                            (revision, now, task_id),
                        )
                        self._append_event(task_id, revision, "task.recovery_uncertain", {}, now)
                    self._conn.execute(
                        "UPDATE media_task_outbox SET status='uncertain',updated_at=? WHERE task_id=? AND status IN ('pending','in_progress')",
                        (utc_now(), task_id),
                    )
                    self._conn.execute("COMMIT")
                    recovered.append(self.get(task_id))
                except Exception:
                    self._conn.execute("ROLLBACK")
                    raise
        return recovered

    def get(self, task_id: str) -> dict[str, Any]:
        with self._lock:
            row = self._require_row(task_id)
            result = self._task(row)
            result["policyContext"] = self._policy_context(row)
            outline = self._conn.execute(
                "SELECT canonical_json FROM media_outlines WHERE task_id=? AND task_revision=? AND published=1",
                (task_id, row["revision"]),
            ).fetchone()
            if outline:
                stored = json.loads(outline["canonical_json"])
                evidence = [dict(item) for item in self._conn.execute(
                    """SELECT evidence_id AS evidenceId, task_id AS taskId, kind,
                              start_ms AS timestampStartMs, end_ms AS timestampEndMs,
                              content_sha256 AS contentSha256, relative_ref AS relativeArtifactRef
                       FROM media_evidence_refs
                       WHERE task_id=? AND task_revision=? ORDER BY start_ms,evidence_id""",
                    (task_id, row["revision"]),
                ).fetchall()]
                result["projections"] = {
                    "schemaVersion": "v3-media-outline-taskstore/v2",
                    "task": {
                        "taskId": result["taskId"],
                        "sourceIdentity": result["sourceIdentity"],
                        "state": result["state"],
                        "revision": result["revision"],
                        "knowledgeImportStatus": result["knowledgeImportStatus"],
                    },
                    "evidenceCatalog": evidence,
                    **stored,
                    "terminalFailureCode": result["terminalFailureCode"],
                }
            else:
                result["projections"] = None
            result["events"] = [dict(item) for item in self._conn.execute(
                "SELECT sequence,task_revision AS taskRevision,event_type AS eventType,created_at AS createdAt FROM media_task_events WHERE task_id=? ORDER BY sequence",
                (task_id,),
            ).fetchall()]
            return result

    def latest_for_source(self, source_identity: str) -> dict[str, Any]:
        with self._lock:
            authority = self._conn.execute(
                "SELECT task_id FROM media_source_authority WHERE source_identity=?", (source_identity,)
            ).fetchone()
            row = authority or self._conn.execute(
                "SELECT task_id FROM media_tasks WHERE source_identity=? ORDER BY updated_at DESC,task_id DESC LIMIT 1", (source_identity,)
            ).fetchone()
        if not row:
            raise MediaTaskStoreError("TASK_NOT_FOUND", "Media outline task was not found.", status=404)
        return self.get(row["task_id"])

    def list_tasks(self, *, limit: int = 50) -> list[dict[str, Any]]:
        if type(limit) is not int or not 1 <= limit <= 100:
            raise MediaTaskStoreError("TASK_LIST_LIMIT_INVALID", "Task list limit must be between 1 and 100.")
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_tasks ORDER BY updated_at DESC, task_id DESC LIMIT ?",
                (limit,),
            ).fetchall()
            return [{**self._task(row), "policyContext": self._policy_context(row)} for row in rows]

    def _policy_context(self, row: sqlite3.Row) -> dict[str, Any]:
        authority = self._conn.execute(
            "SELECT task_id,consent_policy_id,consent_policy_revision FROM media_source_authority WHERE source_identity=?",
            (row["source_identity"],),
        ).fetchone()
        if authority is None:
            return {"status": "unverified", "consentPolicyId": None, "consentPolicyRevision": None}
        if authority["task_id"] == row["task_id"]:
            return {
                "status": "unverified" if authority["consent_policy_id"] == "legacy-unverified" else "current",
                "consentPolicyId": authority["consent_policy_id"],
                "consentPolicyRevision": authority["consent_policy_revision"],
            }
        switch = self._conn.execute(
            """SELECT old_policy_id,old_policy_revision FROM media_source_policy_switches
               WHERE old_task_id=? ORDER BY confirmed_at DESC LIMIT 1""",
            (row["task_id"],),
        ).fetchone()
        return {
            "status": "historical",
            "consentPolicyId": switch["old_policy_id"] if switch else None,
            "consentPolicyRevision": switch["old_policy_revision"] if switch else None,
        }

    def transaction_counts(self, task_id: str) -> dict[str, int]:
        with self._lock:
            return {
                "eventCount": self._conn.execute("SELECT COUNT(*) FROM media_task_events WHERE task_id=?", (task_id,)).fetchone()[0],
                "outboxCount": self._conn.execute("SELECT COUNT(*) FROM media_task_outbox WHERE task_id=?", (task_id,)).fetchone()[0],
                "outlineCount": self._conn.execute("SELECT COUNT(*) FROM media_outlines WHERE task_id=?", (task_id,)).fetchone()[0],
            }

    # ------------------------------------------------------------------
    # GC-B6AE generation, display operation and reader lease authority
    # ------------------------------------------------------------------
    #
    # The task store is the single write owner of the semantic head, the
    # display head, the display operation slots and the reader leases.  The
    # immutable objects themselves live on disk; the rows below only ever
    # point at bytes that have already been installed and fsynced.

    def find_semantic_generation(self, task_id: str, *, task_revision: int,
                                 evidence_catalog_sha256: str, derivative_sha256: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_semantic_objects WHERE task_id=? AND task_revision=?"
                " AND evidence_catalog_sha256=? AND derivative_sha256=?"
                " ORDER BY created_at,generation_id LIMIT 1",
                (task_id, task_revision, evidence_catalog_sha256, derivative_sha256),
            ).fetchone()
        return self._semantic_row(row) if row is not None else None

    def publish_semantic_generation(
        self,
        task_id: str,
        *,
        generation_id: str,
        task_revision: int,
        evidence_catalog_sha256: str,
        derivative_sha256: str,
        provider_receipt_sha256: str,
        relative_path: str,
        byte_length: int,
    ) -> dict[str, Any]:
        """Record an immutable semantic generation and move the head.

        Updating the semantic head clears the display head in the same
        transaction: a display generation may never be mixed across
        generations.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                task = self._require_row(task_id)
                self._require_revision(task, task_revision)
                self._conn.execute(
                    "INSERT OR IGNORE INTO media_semantic_objects VALUES (?,?,?,?,?,?,?,?,?)",
                    (
                        task_id,
                        generation_id,
                        task_revision,
                        evidence_catalog_sha256,
                        derivative_sha256,
                        provider_receipt_sha256,
                        relative_path,
                        int(byte_length),
                        now,
                    ),
                )
                installed = self._conn.execute(
                    "SELECT * FROM media_semantic_objects WHERE task_id=? AND generation_id=?",
                    (task_id, generation_id),
                ).fetchone()
                expected = {
                    "task_revision": int(task_revision), "evidence_catalog_sha256": evidence_catalog_sha256,
                    "derivative_sha256": derivative_sha256, "provider_receipt_sha256": provider_receipt_sha256,
                    "relative_path": relative_path, "byte_length": int(byte_length),
                }
                if any(installed[key] != value for key, value in expected.items()):
                    raise MediaTaskStoreError(
                        "DISPLAY_SOURCE_DRIFT", "An immutable semantic generation cannot be replaced.", status=409
                    )
                head = self._head_row(task_id)
                if head is not None and head["semantic_generation_id"] == generation_id:
                    # A replay of the same semantic bytes is idempotent: the
                    # authority epoch must not move under a running operation.
                    epoch = int(head["authority_epoch"])
                else:
                    epoch = int(head["authority_epoch"]) + 1 if head is not None else 1
                if head is None or head["semantic_generation_id"] != generation_id:
                    self._conn.execute(
                        "INSERT INTO media_task_heads(task_id, semantic_generation_id, display_generation_id, authority_epoch, updated_at)"
                        " VALUES (?,?,?,?,?)"
                        " ON CONFLICT(task_id) DO UPDATE SET semantic_generation_id=excluded.semantic_generation_id,"
                        " display_generation_id=NULL, authority_epoch=excluded.authority_epoch, updated_at=excluded.updated_at",
                        (task_id, generation_id, None, epoch, now),
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
            return self.head(task_id)

    def head(self, task_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._head_row(task_id)
            if row is None:
                return None
            return {
                "taskId": row["task_id"],
                "semanticGenerationId": row["semantic_generation_id"],
                "displayGenerationId": row["display_generation_id"],
                "authorityEpoch": int(row["authority_epoch"]),
                "updatedAt": row["updated_at"],
            }

    def source_authority_epoch(self, task_id: str) -> int:
        """The authority epoch of the source authority of ONE task.

        The epoch advances whenever the source authority is (re)reserved for
        a task.  It binds a credential access context and its local handoff
        to the SAME authority fact.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT authority_epoch FROM media_source_authority WHERE task_id=?",
                (task_id,),
            ).fetchone()
        if row is None:
            return 0
        return int(row[0] or 0)

    def runtime_owner_epoch(self) -> str:
        """The runtime owner epoch of THIS process."""

        return self._runtime_owner_epoch

    def record_processing_handoff(self, record: dict[str, Any]) -> dict[str, Any]:
        """Record the private audit row of ONE local processing handoff.

        The row is an AUDIT of the handoff, never an authorization input: a
        serialized projection of it cannot be replayed as a handle.
        """

        required = (
            "taskId", "generationId", "state", "policyId", "consentPolicyId",
            "consentPolicyRevision", "sourceIdentity", "acquisitionRecordId",
            "dependencyGeneration", "authorityEpoch", "credentialMode",
            "credentialBindingSha256", "runtimeOwnerEpoch", "inputKind",
            "inputSha256", "byteLength", "cacheEntryGeneration",
            "originalSourceCreatedAt", "originalSourceExpiresAt", "handedOffAt",
            "credentialMaterialReleased", "verifiedLocalInput",
        )
        if not isinstance(record, dict) or set(record) != set(required):
            raise MediaTaskStoreError(
                "TASK_IDENTITY_MISMATCH", "The processing handoff audit row is invalid.", status=409
            )
        now = utc_now()
        with self._lock, self._conn:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                # A STOPPED handoff is terminal: its row is never revived by
                # a later commit.
                existing = self._conn.execute(
                    "SELECT state FROM media_processing_handoffs WHERE task_id=?", (record["taskId"],)
                ).fetchone()
                if existing is not None and existing["state"] == "stopped":
                    raise MediaTaskStoreError(
                        "V3_MEDIA_HANDOFF_STOPPED", "A stopped local handoff cannot be revived.", status=409
                    )
                # The CURRENT source authority must still own this task with
                # the SAME consent revision: a replaced or revoked source
                # can never receive a new handoff.
                authority = self.source_authority(record["sourceIdentity"])
                if (
                    authority is None
                    or authority["task_id"] != record["taskId"]
                    or int(authority["consent_policy_revision"]) != int(record["consentPolicyRevision"])
                    or authority["state"] not in {"active", "published"}
                    or int(authority["authority_epoch"]) != int(record["authorityEpoch"])
                ):
                    # R2: the CURRENT source authority, its STATE and its
                    # EPOCH must own this handoff.  A replaced, cancelled or
                    # re-authorised source can never receive one.
                    raise MediaTaskStoreError(
                        "V3_MEDIA_HANDOFF_AUTHORITY_CHANGED",
                        "The current source authority does not own this handoff.",
                        status=409,
                    )
                self._conn.execute(
                    """
                    INSERT INTO media_processing_handoffs(
                        task_id, generation_id, state, policy_id, consent_policy_id,
                        consent_policy_revision, source_identity, acquisition_record_id,
                        dependency_generation, authority_epoch, credential_mode,
                        credential_binding_sha256, runtime_owner_epoch, input_kind,
                        input_sha256, byte_length, cache_entry_generation,
                        original_source_created_at, original_source_expires_at, handed_off_at,
                        credential_material_released, verified_local_input, updated_at
                    ) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
                    ON CONFLICT(task_id) DO UPDATE SET
                        generation_id=excluded.generation_id, state=excluded.state,
                        policy_id=excluded.policy_id, consent_policy_id=excluded.consent_policy_id,
                        consent_policy_revision=excluded.consent_policy_revision,
                        source_identity=excluded.source_identity,
                        acquisition_record_id=excluded.acquisition_record_id,
                        dependency_generation=excluded.dependency_generation,
                        authority_epoch=excluded.authority_epoch,
                        credential_mode=excluded.credential_mode,
                        credential_binding_sha256=excluded.credential_binding_sha256,
                        runtime_owner_epoch=excluded.runtime_owner_epoch,
                        input_kind=excluded.input_kind, input_sha256=excluded.input_sha256,
                        byte_length=excluded.byte_length,
                        cache_entry_generation=excluded.cache_entry_generation,
                        original_source_created_at=excluded.original_source_created_at,
                        original_source_expires_at=excluded.original_source_expires_at,
                        handed_off_at=excluded.handed_off_at,
                        credential_material_released=excluded.credential_material_released,
                        verified_local_input=excluded.verified_local_input,
                        updated_at=excluded.updated_at
                    """,
                    (
                        record["taskId"], record["generationId"], record["state"], record["policyId"],
                        record["consentPolicyId"], int(record["consentPolicyRevision"]),
                        record["sourceIdentity"], record["acquisitionRecordId"],
                        record["dependencyGeneration"], int(record["authorityEpoch"]),
                        record["credentialMode"], record["credentialBindingSha256"],
                        record["runtimeOwnerEpoch"], record["inputKind"], record["inputSha256"],
                        int(record["byteLength"]), record["cacheEntryGeneration"],
                        record["originalSourceCreatedAt"], record["originalSourceExpiresAt"],
                        record["handedOffAt"], int(bool(record["credentialMaterialReleased"])),
                        int(bool(record["verifiedLocalInput"])), now,
                    ),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        stored = self.load_processing_handoff(record["taskId"])
        if stored is None:
            raise MediaTaskStoreError(
                "TASK_IDENTITY_MISMATCH", "The processing handoff audit row is missing.", status=409
            )
        return stored

    def load_processing_handoff(self, task_id: str) -> dict[str, Any] | None:
        """Read the private audit row of ONE local processing handoff."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_processing_handoffs WHERE task_id=?", (task_id,)
            ).fetchone()
        if row is None:
            return None
        return {
            "taskId": row["task_id"],
            "generationId": row["generation_id"],
            "state": row["state"],
            "policyId": row["policy_id"],
            "consentPolicyId": row["consent_policy_id"],
            "consentPolicyRevision": int(row["consent_policy_revision"]),
            "sourceIdentity": row["source_identity"],
            "acquisitionRecordId": row["acquisition_record_id"],
            "dependencyGeneration": row["dependency_generation"],
            "authorityEpoch": int(row["authority_epoch"]),
            "credentialMode": row["credential_mode"],
            "credentialBindingSha256": row["credential_binding_sha256"],
            "runtimeOwnerEpoch": row["runtime_owner_epoch"],
            "inputKind": row["input_kind"],
            "inputSha256": row["input_sha256"],
            "byteLength": int(row["byte_length"]),
            "cacheEntryGeneration": row["cache_entry_generation"],
            "originalSourceCreatedAt": row["original_source_created_at"],
            "originalSourceExpiresAt": row["original_source_expires_at"],
            "handedOffAt": row["handed_off_at"],
            "credentialMaterialReleased": bool(row["credential_material_released"]),
            "verifiedLocalInput": bool(row["verified_local_input"]),
            "updatedAt": row["updated_at"],
        }

    def update_processing_handoff_state(self, task_id: str, state: str) -> dict[str, Any] | None:
        """Move the state of ONE local processing handoff audit row."""

        if state not in {"committed", "consumed", "stopped", "released"}:
            raise MediaTaskStoreError(
                "TASK_IDENTITY_MISMATCH", "The processing handoff state is invalid.", status=409
            )
        with self._lock, self._conn:
            self._conn.execute(
                "UPDATE media_processing_handoffs SET state = ?, updated_at = ? WHERE task_id = ?",
                (state, utc_now(), task_id),
            )
        return self.load_processing_handoff(task_id)

    def semantic_generation(self, task_id: str, generation_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_semantic_objects WHERE task_id=? AND generation_id=?",
                (task_id, generation_id),
            ).fetchone()
            return self._semantic_row(row) if row is not None else None

    def display_generation(self, task_id: str, generation_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_display_objects WHERE task_id=? AND generation_id=?",
                (task_id, generation_id),
            ).fetchone()
            if row is None:
                return None
            return {
                "taskId": row["task_id"],
                "generationId": row["generation_id"],
                "semanticGenerationId": row["semantic_generation_id"],
                "manifestSha256": row["manifest_sha256"],
                "relativePath": row["relative_path"],
                "byteLength": int(row["byte_length"]),
                "createdAt": row["created_at"],
            }

    def reserve_display_operation(
        self,
        task_id: str,
        *,
        operation_id: str,
        semantic_generation_id: str,
        policy_id: str,
        request_sha256: str,
        idempotency_key: str,
        binding: dict[str, Any],
        counters: dict[str, Any],
        cache_entry_generation: str = "",
        source_expires_at_utc: str = "",
        source_created_at_utc: str = "",
        consent_revision: int = 0,
        dependency_generation: str = "",
        source_media_sha256: str = "",
        authority_epoch: int = 0,
        source_binding_id: str = "",
        storage_reservation_id: str | None = None,
        operation_started_monotonic_ns: int | None = None,
        operation_deadline_monotonic_ns: int | None = None,
    ) -> dict[str, Any]:
        """Reserve the single operation slot of one semantic generation.

        The slot is permanent: a failed, cancelled or stale attempt never
        releases it and never refunds its budget.

        The fence facts of the source are captured with the slot, so the
        commit transaction can compare the *observed* facts against the
        *reserved* ones without trusting the caller.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._require_row(task_id)
                existing = self._conn.execute(
                    "SELECT * FROM media_display_operations WHERE task_id=? AND idempotency_key=?",
                    (task_id, idempotency_key),
                ).fetchone()
                if existing is not None:
                    if existing["request_sha256"] != request_sha256:
                        raise MediaTaskStoreError(
                            "DISPLAY_OPERATION_CONFLICT",
                            "The idempotency key is already bound to a different request.",
                            status=409,
                        )
                    self._conn.execute("COMMIT")
                    return self.display_operation(existing["operation_id"])
                slot = self._conn.execute(
                    "SELECT * FROM media_display_operations WHERE task_id=? AND semantic_generation_id=? AND policy_id=?",
                    (task_id, semantic_generation_id, policy_id),
                ).fetchone()
                if slot is not None:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_CONFLICT",
                        "This semantic generation already owns a display operation slot.",
                        status=409,
                    )
                timed = operation_started_monotonic_ns is not None or operation_deadline_monotonic_ns is not None
                if timed:
                    admitted_ns = _check_display_deadline(
                        operation_started_monotonic_ns, operation_deadline_monotonic_ns,
                        cleanup_reserved_ns=5000000000,
                    )
                    counters = {**counters, "elapsedMs": (admitted_ns - operation_started_monotonic_ns) // 1000000}
                from .source_lifetime import parse_source_lifetime
                try:
                    parse_source_lifetime(
                        source_created_at_utc, source_expires_at_utc,
                        now=datetime.fromisoformat(utc_now().replace("Z", "+00:00")),
                    )
                except ValueError as error:
                    raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "The source lifetime is invalid.", status=409) from error
                self._conn.execute(
                    "INSERT INTO media_display_operations ("
                    "operation_id, task_id, semantic_generation_id, policy_id, request_sha256,"
                    " idempotency_key, binding_json, state, failure_code, display_generation_id,"
                    " manifest_sha256, cleanup_state, counters_json, created_at, updated_at,"
                    " cache_entry_generation, source_expires_at_utc, consent_revision,"
                    " dependency_generation, source_media_sha256, authority_epoch,"
                    " storage_reservation_id, cancel_requested, source_binding_id, staging_relative_path, installation_ownership_known, operation_owner_pid, operation_owner_start,"
                    " operation_started_monotonic_ns, operation_deadline_monotonic_ns, source_created_at_utc"
                    ") VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (
                        operation_id,
                        task_id,
                        semantic_generation_id,
                        policy_id,
                        request_sha256,
                        idempotency_key,
                        canonical_bytes(binding).decode("utf-8"),
                        "reserved",
                        None,
                        None,
                        None,
                        "pending",
                        canonical_bytes(counters).decode("utf-8"),
                        now,
                        now,
                        str(cache_entry_generation),
                        str(source_expires_at_utc),
                        int(consent_revision),
                        str(dependency_generation),
                        str(source_media_sha256),
                        int(authority_epoch),
                        storage_reservation_id,
                        0,
                        str(source_binding_id),
                        None,
                        1,
                        os.getpid(),
                        process_start_token(os.getpid()),
                        operation_started_monotonic_ns,
                        operation_deadline_monotonic_ns,
                        source_created_at_utc,
                    ),
                )
                self._record_display_event_in_transaction(
                    operation_id, event="displayOperation", count=1,
                    stage="display_operation_reserved", at=now,
                )
                if timed:
                    _check_display_deadline(
                        operation_started_monotonic_ns, operation_deadline_monotonic_ns,
                        cleanup_reserved_ns=5000000000,
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
            return self.display_operation(operation_id)

    def latest_display_operation(self, task_id: str) -> dict[str, Any] | None:
        """Return the most recent display operation of a task, if any."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_display_operations WHERE task_id=? ORDER BY created_at DESC, rowid DESC LIMIT 1",
                (task_id,),
            ).fetchone()
            return self._operation_row(row) if row is not None else None

    def display_operation(self, operation_id: str) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_display_operations WHERE operation_id=?", (operation_id,)
            ).fetchone()
            return self._operation_row(row) if row is not None else None

    def display_operation_for_slot(
        self, task_id: str, semantic_generation_id: str, policy_id: str
    ) -> dict[str, Any] | None:
        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_display_operations WHERE task_id=? AND semantic_generation_id=? AND policy_id=?",
                (task_id, semantic_generation_id, policy_id),
            ).fetchone()
            return self._operation_row(row) if row is not None else None

    def transition_display_operation(
        self,
        operation_id: str,
        *,
        expected_state: str,
        new_state: str,
        failure_code: str | None = None,
        cleanup_state: str | None = None,
        counters: dict[str, Any] | None = None,
        clear_failure_code: bool = False,
        measurements_complete: bool | None = None,
    ) -> dict[str, Any]:
        """Move an operation to its next state, refusing a stale transition.

        ``clear_failure_code`` distinguishes an EXPLICIT null from an
        omitted value: a clean cancellation must really clear the code.
        """

        if measurements_complete is not None and type(measurements_complete) is not bool:
            raise ValueError("invalid measurement completeness")
        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_display_operations WHERE operation_id=?", (operation_id,)
                ).fetchone()
                if row is None:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
                    )
                if row["state"] != expected_state:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_STALE",
                        "The display operation already moved on.",
                        status=409,
                    )
                if clear_failure_code:
                    resolved_failure_code = None
                else:
                    resolved_failure_code = (
                        failure_code if failure_code is not None else row["failure_code"]
                    )
                self._conn.execute(
                    "UPDATE media_display_operations SET state=?, failure_code=?, cleanup_state=?, counters_json=?, updated_at=?, measurements_complete=?"
                    " WHERE operation_id=?",
                    (
                        new_state,
                        resolved_failure_code,
                        cleanup_state if cleanup_state is not None else row["cleanup_state"],
                        canonical_bytes(counters).decode("utf-8") if counters is not None else row["counters_json"],
                        now,
                        int(measurements_complete) if measurements_complete is not None else int(row["measurements_complete"]),
                        operation_id,
                    ),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
            return self.display_operation(operation_id)

    def commit_display_generation(
        self,
        operation_id: str,
        *,
        expected_semantic_generation_id: str,
        display_generation_id: str,
        manifest_sha256: str,
        relative_path: str,
        byte_length: int,
        counters: dict[str, Any],
        observed_binding: dict[str, Any] | None = None,
        observed_authority_epoch: int | None = None,
        observed_cache_entry_generation: str | None = None,
        observed_source_expires_at_utc: str | None = None,
        observed_source_created_at_utc: str | None = None,
        observed_consent_revision: int | None = None,
        observed_dependency_generation: str | None = None,
        observed_source_media_sha256: str | None = None,
        current_dependency_generation: Callable[[str], str | None] | None = None,
        cleanup_state: str = "complete",
    ) -> dict[str, Any]:
        """Publish a display generation and close its operation atomically.

        The head is re-verified inside the transaction: a head that moved
        while the worker was decoding makes the publication stale.

        The *whole* source fence is re-verified inside the same transaction:
        the binding, the authority epoch, the cache entry generation, the
        source expiry, the consent revision, the dependency generation and
        the consumed media digest must all still be the ones the slot was
        reserved with.  A source that was revoked, expired, replaced or
        re-generated between the borrow and the commit therefore publishes
        nothing.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_display_operations WHERE operation_id=?", (operation_id,)
                ).fetchone()
                if row is None:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
                    )
                if row["state"] not in {"staged", "cleaning"}:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_STALE",
                        "The display operation is not ready to publish.",
                        status=409,
                    )
                if type(row["measurements_complete"]) is not int or row["measurements_complete"] != 1:
                    raise MediaTaskStoreError(
                        "DISPLAY_DECODE_FAILED", "The worker measurements are incomplete.", status=409,
                    )
                if (row["operation_owner_pid"] != os.getpid()
                        or not row["operation_owner_start"]
                        or row["operation_owner_start"] != process_start_token(os.getpid())):
                    raise MediaTaskStoreError(
                        "DISPLAY_RECOVERY_ABORTED", "The deadline belongs to another Runtime.", status=409,
                    )

                def check_deadline() -> int:
                    return _check_display_deadline(
                        row["operation_started_monotonic_ns"], row["operation_deadline_monotonic_ns"],
                    )

                check_deadline()
                if int(row["cancel_requested"] or 0) == 1:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_STALE",
                        "The display operation was cancelled before it could publish.",
                        status=409,
                    )
                source_identity = json.loads(row["binding_json"])["sourceIdentity"]
                tables = {item[0] for item in self._conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                )}
                if not {"media_download_cache", "media_cache_revocations"} <= tables:
                    raise MediaTaskStoreError("DISPLAY_SOURCE_UNAVAILABLE", "The cache authority is unavailable.", status=409)
                cache = self._conn.execute(
                    "SELECT * FROM media_download_cache WHERE source_identity=?", (source_identity,)
                ).fetchone()
                revoked = self._conn.execute(
                    "SELECT 1 FROM media_cache_revocations WHERE source_identity=? AND cache_entry_generation=?",
                    (source_identity, row["cache_entry_generation"]),
                ).fetchone()
                if cache is None:
                    raise MediaTaskStoreError("DISPLAY_REVOKED", "The cached generation is unavailable.", status=409)
                from .source_lifetime import parse_source_lifetime
                try:
                    parse_source_lifetime(
                        cache["created_at"], cache["expires_at"],
                        now=datetime.fromisoformat(utc_now().replace("Z", "+00:00")),
                    )
                except ValueError as error:
                    raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "The live source lifetime is invalid.", status=409) from error
                if (cache["cache_entry_generation"] != row["cache_entry_generation"]
                        or cache["content_sha256"] != row["source_media_sha256"]
                        or cache["created_at"] != row["source_created_at_utc"]
                        or cache["expires_at"] != row["source_expires_at_utc"]
                        or observed_source_created_at_utc != row["source_created_at_utc"]):
                    raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "The live cached generation changed.", status=409)
                if revoked is not None:
                    raise MediaTaskStoreError("DISPLAY_REVOKED", "The cached generation was revoked.", status=409)
                if current_dependency_generation is not None:
                    generation = current_dependency_generation(row["task_id"])
                    if not generation or generation != row["dependency_generation"]:
                        raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "The live dependency generation changed.", status=409)
                head = self._head_row(row["task_id"])
                if head is None or head["semantic_generation_id"] != expected_semantic_generation_id:
                    raise MediaTaskStoreError(
                        "DISPLAY_STALE_BINDING",
                        "The semantic head moved while the display operation was running.",
                        status=409,
                    )
                if (type(observed_authority_epoch) is not int
                        or int(head["authority_epoch"]) != observed_authority_epoch):
                    raise MediaTaskStoreError(
                        "DISPLAY_STALE_BINDING",
                        "The authority epoch moved while the display operation was running.",
                        status=409,
                    )
                reserved_binding = json.loads(row["binding_json"])
                task = self._require_row(row["task_id"])
                semantic = self._conn.execute(
                    "SELECT task_revision FROM media_semantic_objects WHERE task_id=? AND generation_id=?",
                    (row["task_id"], head["semantic_generation_id"]),
                ).fetchone()
                if (not isinstance(observed_binding, dict) or reserved_binding != observed_binding
                        or int(task["revision"]) != reserved_binding["taskRevision"]
                        or semantic is None or int(semantic["task_revision"]) != reserved_binding["taskRevision"]
                        or task["source_identity"] != reserved_binding["sourceIdentity"]):
                    raise MediaTaskStoreError(
                        "DISPLAY_STALE_BINDING",
                        "The live task binding changed while the display operation was running.",
                        status=409,
                    )
                self._require_same_fence(
                    row,
                    "cache_entry_generation",
                    observed_cache_entry_generation,
                    "DISPLAY_SOURCE_DRIFT",
                    "The cached source was replaced while the display operation was running.",
                )
                self._require_same_fence(
                    row,
                    "source_expires_at_utc",
                    observed_source_expires_at_utc,
                    "DISPLAY_SOURCE_DRIFT",
                    "The cached source expired while the display operation was running.",
                )
                self._require_same_fence(
                    row,
                    "dependency_generation",
                    observed_dependency_generation,
                    "DISPLAY_SOURCE_DRIFT",
                    "The dependency generation changed while the display operation was running.",
                )
                self._require_same_fence(
                    row,
                    "source_media_sha256",
                    observed_source_media_sha256,
                    "DISPLAY_SOURCE_DRIFT",
                    "The consumed source changed while the display operation was running.",
                )
                if observed_consent_revision is not None and int(row["consent_revision"] or 0) != int(
                    observed_consent_revision
                ):
                    raise MediaTaskStoreError(
                        "DISPLAY_SOURCE_DRIFT",
                        "The consent revision changed while the display operation was running.",
                        status=409,
                    )
                authority = self._conn.execute(
                    "SELECT source_identity,consent_policy_revision,state FROM media_source_authority WHERE task_id=?",
                    (row["task_id"],),
                ).fetchone()
                if (authority is None or authority["source_identity"] != source_identity
                        or authority["state"] != "published"
                        or int(authority["consent_policy_revision"]) != int(row["consent_revision"] or 0)):
                    raise MediaTaskStoreError(
                        "DISPLAY_SOURCE_DRIFT",
                        "The source consent was revoked while the display operation was running.",
                        status=409,
                    )
                if cleanup_state != "complete":
                    # A cleanup that is not verified can never publish.
                    raise MediaTaskStoreError(
                        "DISPLAY_CLEANUP_FAILED",
                        "The display operation cannot publish before its cleanup is verified.",
                        status=409,
                    )
                cache = self._conn.execute(
                    "SELECT * FROM media_download_cache WHERE source_identity=?", (source_identity,)
                ).fetchone()
                if (cache is None or cache["cache_entry_generation"] != row["cache_entry_generation"]
                        or cache["content_sha256"] != row["source_media_sha256"]
                        or cache["created_at"] != row["source_created_at_utc"]
                        or cache["expires_at"] != row["source_expires_at_utc"]):
                    raise MediaTaskStoreError("DISPLAY_SOURCE_DRIFT", "The live cached generation changed before publication.", status=409)
                if self._conn.execute(
                    "SELECT 1 FROM media_cache_revocations WHERE source_identity=? AND cache_entry_generation=?",
                    (source_identity, row["cache_entry_generation"]),
                ).fetchone() is not None:
                    raise MediaTaskStoreError("DISPLAY_REVOKED", "The cached generation was revoked before publication.", status=409)
                now = utc_now()
                try:
                    parse_source_lifetime(
                        cache["created_at"], cache["expires_at"],
                        now=datetime.fromisoformat(now.replace("Z", "+00:00")),
                    )
                except ValueError as error:
                    raise MediaTaskStoreError(
                        "DISPLAY_SOURCE_DRIFT", "The cached source expired before publication.", status=409
                    ) from error
                check_deadline()
                self._conn.execute(
                    "INSERT OR IGNORE INTO media_display_objects ("
                    "task_id, generation_id, semantic_generation_id, manifest_sha256,"
                    " relative_path, byte_length, created_at, readers_revoked"
                    ") VALUES (?,?,?,?,?,?,?,0)",
                    (
                        row["task_id"],
                        display_generation_id,
                        expected_semantic_generation_id,
                        manifest_sha256,
                        relative_path,
                        int(byte_length),
                        now,
                    ),
                )
                check_deadline()
                self._conn.execute(
                    "UPDATE media_task_heads SET display_generation_id=?, updated_at=? WHERE task_id=?",
                    (display_generation_id, now, row["task_id"]),
                )
                measured_ns = check_deadline()
                counters = {
                    **counters,
                    "elapsedMs": (measured_ns - row["operation_started_monotonic_ns"]) // 1000000,
                }
                self._conn.execute(
                    "UPDATE media_display_operations SET state='committed', display_generation_id=?, manifest_sha256=?,"
                    " cleanup_state='complete', counters_json=?, updated_at=? WHERE operation_id=?",
                    (
                        display_generation_id,
                        manifest_sha256,
                        canonical_bytes(counters).decode("utf-8"),
                        now,
                        operation_id,
                    ),
                )
                check_deadline()
                self._record_display_event_in_transaction(
                    operation_id, event="pngPublished", count=int(counters["pngCount"]),
                    stage="display_png_published", at=now,
                )
                measured_ns = check_deadline()
                final_elapsed_ms = (measured_ns - row["operation_started_monotonic_ns"]) // 1000000
                if final_elapsed_ms != counters["elapsedMs"]:
                    counters = {**counters, "elapsedMs": final_elapsed_ms}
                    self._conn.execute(
                        "UPDATE media_display_operations SET counters_json=? WHERE operation_id=?",
                        (canonical_bytes(counters).decode("utf-8"), operation_id),
                    )
                check_deadline()
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
            return self.display_operation(operation_id)

    @staticmethod
    def _require_same_fence(
        row: sqlite3.Row,
        column: str,
        observed: Any,
        code: str,
        message: str,
    ) -> None:
        """Refuse a commit whose observed fence fact differs from the reserved one."""

        if observed is None:
            return
        reserved = row[column]
        if reserved is None:
            reserved = ""
        if str(reserved) != str(observed):
            raise MediaTaskStoreError(code, message, status=409)

    def cancel_display_operation(self, operation_id: str) -> dict[str, Any]:
        """Cancel an operation; a terminal operation keeps its own state.

        The cancel *request* is latched durably first, so a worker that is
        still decoding observes it and stops; the owner that really owns the
        worker turns the request into the terminal state once the worker and
        its descriptors are really gone.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_display_operations WHERE operation_id=?", (operation_id,)
                ).fetchone()
                if row is None:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
                    )
                if row["state"] in {"committed", "failed", "cancelled", "stale"}:
                    self._conn.execute("COMMIT")
                    return self.display_operation(operation_id)
                self._conn.execute(
                    "UPDATE media_display_operations SET cancel_requested=1, updated_at=? WHERE operation_id=?",
                    (now, operation_id),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
            return self.display_operation(operation_id)

    def claim_reserved_display_cancellation(self, operation_id: str) -> dict[str, Any] | None:
        """Own cleanup only if execution has not atomically claimed the slot."""
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                changed = self._conn.execute(
                    "UPDATE media_display_operations SET state='aborting', cleanup_state='pending',"
                    " operation_owner_pid=?, operation_owner_start=?, updated_at=?"
                    " WHERE operation_id=? AND state='reserved' AND cancel_requested=1",
                    (os.getpid(), process_start_token(os.getpid()), utc_now(), operation_id),
                ).rowcount
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.display_operation(operation_id) if changed == 1 else None

    def display_operation_cancel_requested(self, operation_id: str) -> bool:
        """Return whether a cancel was requested for an operation."""

        with self._lock:
            row = self._conn.execute(
                "SELECT cancel_requested FROM media_display_operations WHERE operation_id=?",
                (operation_id,),
            ).fetchone()
        return bool(row is not None and int(row["cancel_requested"] or 0) == 1)

    def committed_display_reservations(self) -> list[dict[str, Any]]:
        """Return committed installs whose capacity may need crash reconciliation."""
        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_display_operations WHERE state='committed'"
                " AND storage_reservation_id IS NOT NULL"
            ).fetchall()
        return [self._operation_row(row) for row in rows]

    def has_display_reservation(self, reservation_id: str) -> bool:
        with self._lock:
            return self._conn.execute(
                "SELECT 1 FROM media_display_operations WHERE storage_reservation_id=? LIMIT 1",
                (reservation_id,),
            ).fetchone() is not None

    def recover_display_operations(self) -> list[dict[str, Any]]:
        """Abort every unfinished operation; recovery never decodes again.

        The recovery is *cleanup only*: it never restores a consumed
        operation slot, never re-decodes and never publishes.  The owner of
        the staged bytes uses the returned records to remove exactly the
        owned staging directories.
        """

        now = utc_now()
        recovered: list[dict[str, Any]] = []
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                rows = self._conn.execute(
                    "SELECT operation_id, task_id, state, storage_reservation_id, staging_relative_path, installation_generation_id, installation_ownership_known, operation_owner_pid, operation_owner_start"
                    " FROM media_display_operations WHERE state != 'committed' AND"
                    " (state NOT IN ('failed','cancelled','stale') OR cleanup_state != 'complete')"
                ).fetchall()
                for row in rows:
                    pid = row["operation_owner_pid"]
                    if pid and process_start_token(int(pid)) == row["operation_owner_start"]:
                        continue
                    if row["state"] not in {"failed", "cancelled", "stale"}:
                        self._conn.execute(
                            "UPDATE media_display_operations SET state='failed', failure_code='DISPLAY_RECOVERY_ABORTED',"
                            " cleanup_state='pending', updated_at=? WHERE operation_id=?",
                            (now, row["operation_id"]),
                        )
                    self._conn.execute(
                        "UPDATE media_display_operations SET operation_owner_pid=?, operation_owner_start=? WHERE operation_id=?",
                        (os.getpid(), process_start_token(os.getpid()), row["operation_id"]),
                    )
                    recovered.append(
                        {
                            "operationId": row["operation_id"],
                            "taskId": row["task_id"],
                            "failureCode": "DISPLAY_RECOVERY_ABORTED",
                            "storageReservationId": row["storage_reservation_id"],
                            "stagingRelativePath": row["staging_relative_path"],
                            "installationGenerationId": row["installation_generation_id"],
                            "installationOwnershipKnown": bool(row["installation_ownership_known"]),
                        }
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return recovered

    def release_display_recovery_owner(self, operation_id: str) -> None:
        with self._lock:
            self._conn.execute(
                "UPDATE media_display_operations SET operation_owner_pid=NULL, operation_owner_start=NULL"
                " WHERE operation_id=? AND operation_owner_pid=? AND operation_owner_start=?",
                (operation_id, os.getpid(), process_start_token(os.getpid())),
            )

    def _record_display_event_in_transaction(self, operation_id: str, *, event: str, count: int,
                                             stage: str, at: str) -> dict[str, Any]:
        row = self._conn.execute(
            "SELECT COALESCE(MAX(sequence), 0) FROM media_display_events WHERE operation_id=?",
            (operation_id,),
        ).fetchone()
        sequence = int(row[0]) + 1
        self._conn.execute(
            "INSERT INTO media_display_events (operation_id, sequence, event, count, stage, at) VALUES (?,?,?,?,?,?)",
            (operation_id, sequence, event, int(count), stage, at),
        )
        return {"operationId": operation_id, "sequence": sequence, "event": event,
                "count": int(count), "stage": stage, "at": at}

    def record_display_event(
        self,
        operation_id: str,
        *,
        event: str,
        count: int,
        stage: str,
        at: str | None = None,
    ) -> dict[str, Any]:
        """Append ONE durable display event and return the written row.

        The SEQUENCE belongs to this store: it is the NEXT sequence of this
        operation inside the SAME transaction that appends the row.  A
        read-then-append outside a transaction could hand the same sequence
        to two writers; the transaction cannot.
        """

        if event not in {"displayOperation", "decodeAttempt", "pngPublished"}:
            raise MediaTaskStoreError(
                "DISPLAY_OPERATION_INVALID", "the display event is unknown.", status=400
            )
        if type(count) is not int or count < 1:
            raise MediaTaskStoreError(
                "DISPLAY_OPERATION_INVALID", "a display event carries a positive count.", status=400
            )
        now = at or utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                result = self._record_display_event_in_transaction(
                    operation_id, event=event, count=count, stage=stage, at=now,
                )
                if event == "decodeAttempt":
                    self._add_display_work_counter_in_transaction(operation_id, "decodeAttempts", count)
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return result

    def _add_display_work_counter_in_transaction(self, operation_id: str, counter: str, count: int) -> None:
        row = self._conn.execute(
            "SELECT counters_json FROM media_display_operations WHERE operation_id=?", (operation_id,),
        ).fetchone()
        if row is None:
            raise MediaTaskStoreError("DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404)
        counters = json.loads(row["counters_json"])
        counters[counter] = int(counters.get(counter, 0)) + count
        self._conn.execute(
            "UPDATE media_display_operations SET counters_json=?, updated_at=? WHERE operation_id=?",
            (canonical_bytes(counters).decode("utf-8"), utc_now(), operation_id),
        )

    def add_display_work_counter(self, operation_id: str, counter: str, count: int) -> None:
        if counter not in {"sourceBorrowAttempts", "inputBytesRead"} or type(count) is not int or count < 1:
            raise ValueError("The display work counter increment is invalid")
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._add_display_work_counter_in_transaction(operation_id, counter, count)
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def display_events(self, operation_id: str) -> list[dict[str, Any]]:
        """Return the durable display events of one operation, in order."""

        with self._lock:
            rows = self._conn.execute(
                "SELECT operation_id, sequence, event, count, stage, at FROM media_display_events"
                " WHERE operation_id=? ORDER BY sequence",
                (operation_id,),
            ).fetchall()
        return [
            {
                "operationId": row["operation_id"],
                "sequence": int(row["sequence"]),
                "event": row["event"],
                "count": int(row["count"]),
                "stage": row["stage"],
                "at": row["at"]
            }
            for row in rows
        ]

    def persist_display_counters(self, operation_id: str, counters: dict[str, Any], *,
                                 measurements_complete: bool | None = None) -> None:
        """Persist the MEASURED counters of a failed or cancelled operation.

        The counters of a failed attempt are part of the durable evidence:
        the work that was really done is never forgotten.
        """

        if measurements_complete is not None and type(measurements_complete) is not bool:
            raise ValueError("invalid measurement completeness")
        with self._lock:
            self._conn.execute(
                "UPDATE media_display_operations SET counters_json=?, updated_at=?,"
                " measurements_complete=COALESCE(?,measurements_complete) WHERE operation_id=?",
                (canonical_bytes(counters).decode("utf-8"), utc_now(),
                 None if measurements_complete is None else int(measurements_complete), operation_id),
            )

    def set_operation_staging(self, operation_id: str, relative_path: str | None) -> None:
        """Record the owned staging directory of an operation.

        The recovery owner needs it to remove exactly the bytes this
        operation created, and nothing else.
        """

        with self._lock:
            self._conn.execute(
                "UPDATE media_display_operations SET staging_relative_path=? WHERE operation_id=?",
                (relative_path, operation_id),
            )

    def set_operation_installation(self, operation_id: str, generation_id: str) -> None:
        """Persist immutable install ownership before the first filesystem write."""
        with self._lock:
            cursor = self._conn.execute(
                "UPDATE media_display_operations SET installation_generation_id=?"
                " WHERE operation_id=? AND state='decoding'"
                " AND (installation_generation_id IS NULL OR installation_generation_id=?)",
                (generation_id, operation_id, generation_id),
            )
            if cursor.rowcount != 1:
                raise MediaTaskStoreError(
                    "DISPLAY_OPERATION_STALE", "The installation ownership changed.", status=409
                )

    def finish_operation_cleanup(self, operation_id: str, cleanup_state: str) -> dict[str, Any]:
        """Record the *verified* cleanup state of an operation.

        A cleanup failure is latched: it stays ``failed`` even when a later
        attempt succeeds, and it is never turned into ``complete``.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT cleanup_state FROM media_display_operations WHERE operation_id=?",
                    (operation_id,),
                ).fetchone()
                if row is None:
                    raise MediaTaskStoreError(
                        "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
                    )
                recorded = str(row["cleanup_state"] or "")
                if recorded == "failed":
                    # A recorded cleanup failure is historical: it never
                    # becomes complete again.
                    new_state = "failed"
                else:
                    new_state = cleanup_state
                self._conn.execute(
                    "UPDATE media_display_operations SET cleanup_state=?, updated_at=? WHERE operation_id=?",
                    (new_state, now, operation_id),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
            return self.display_operation(operation_id)

    def open_read_lease(
        self, task_id: str, generation_id: str, *, owner_epoch: int, ttl_milliseconds: int
    ) -> dict[str, Any]:
        """Open a bounded authenticated reader lease for a published generation.

        The lease is bound to the CURRENT head: a generation that is no
        longer the published one, or an epoch that moved, is refused before
        any byte is read.
        """

        from datetime import timedelta

        lease_id = "lease_" + secrets.token_hex(16)
        now = utc_now()
        expires = (
            datetime.now(UTC) + timedelta(milliseconds=int(ttl_milliseconds))
        ).isoformat().replace("+00:00", "Z")
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._require_row(task_id)
                head = self._head_row(task_id)
                if head is None or head["display_generation_id"] != generation_id:
                    raise MediaTaskStoreError(
                        "DISPLAY_STALE_BINDING",
                        "The display generation is not the published one.",
                        status=410,
                    )
                if int(head["authority_epoch"]) != int(owner_epoch):
                    raise MediaTaskStoreError(
                        "DISPLAY_STALE_BINDING",
                        "The authority epoch moved while the reader lease was opened.",
                        status=409,
                    )
                revoked = self._conn.execute(
                    "SELECT readers_revoked FROM media_display_objects WHERE task_id=? AND generation_id=?",
                    (task_id, generation_id),
                ).fetchone()
                if revoked is not None and int(revoked["readers_revoked"] or 0) == 1:
                    raise MediaTaskStoreError(
                        "DISPLAY_REVOKED",
                        "The readers of this display generation were revoked.",
                        status=410,
                    )
                self._conn.execute(
                    "INSERT INTO media_read_leases (lease_id, task_id, generation_id, owner_epoch,"
                    " expires_at, revoked, created_at, closed_at, reader_owner_pid, reader_owner_start)"
                    " VALUES (?,?,?,?,?,?,?,?,?,?)",
                    (lease_id, task_id, generation_id, int(owner_epoch), expires, 0, now, None,
                     os.getpid(), process_start_token(os.getpid())),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return {
            "leaseId": lease_id,
            "taskId": task_id,
            "generationId": generation_id,
            "ownerEpoch": int(owner_epoch),
            "expiresAt": expires,
        }

    def close_read_lease(self, lease_id: str) -> None:
        """Close a reader lease.

        The row is KEPT and marked closed: a revocation alone does not mean
        that the reader really released the bytes, and a deletion may only
        be acknowledged when every reader is really gone.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._conn.execute(
                    "UPDATE media_read_leases SET closed_at=? WHERE lease_id=?",
                    (utc_now(), lease_id),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def read_lease_state(self, lease_id: str) -> dict[str, Any]:
        """Return the live state of a reader lease.

        A lease that was revoked, that expired or that belongs to a
        generation that is no longer published is NOT usable: the reader
        must stop before it returns any byte.
        """

        from datetime import datetime as _datetime

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_read_leases WHERE lease_id=?", (lease_id,)
            ).fetchone()
            if row is None:
                return {"state": "unknown", "revoked": True, "expired": True}
            head = self._head_row(str(row["task_id"]))
        revoked = int(row["revoked"] or 0) == 1
        closed = row["closed_at"] is not None
        expired = str(row["expires_at"]) <= utc_now()
        published = head is not None and head["display_generation_id"] == row["generation_id"]
        if closed:
            state = "closed"
        elif revoked:
            state = "revoked"
        elif expired:
            state = "expired"
        elif not published:
            state = "stale"
        else:
            state = "active"
        del _datetime
        return {
            "state": state,
            "revoked": revoked,
            "closed": closed,
            "expired": expired,
            "published": published,
            "taskId": str(row["task_id"]),
            "generationId": str(row["generation_id"]),
        }

    def revoke_read_leases(self, task_id: str, *, generation_id: str | None = None) -> int:
        """Revoke task readers, or exactly one generation when deleting it.

        The revocation is a property of the PUBLISHED GENERATION, not only
        of the lease rows: a reader that opens a NEW lease after the
        revocation is refused too.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                generation_filter = " AND generation_id=?" if generation_id is not None else ""
                values = (task_id, generation_id) if generation_id is not None else (task_id,)
                cursor = self._conn.execute(
                    "UPDATE media_read_leases SET revoked=1 WHERE task_id=? AND revoked=0 AND closed_at IS NULL"
                    + generation_filter,
                    values,
                )
                revoked = cursor.rowcount
                self._conn.execute(
                    "UPDATE media_display_objects SET readers_revoked=1 WHERE task_id=?" + generation_filter,
                    values,
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return int(revoked)

    def generation_readers_revoked(self, task_id: str, generation_id: str) -> bool:
        """Return whether the readers of a generation were revoked."""

        with self._lock:
            row = self._conn.execute(
                "SELECT readers_revoked FROM media_display_objects WHERE task_id=? AND generation_id=?",
                (task_id, generation_id),
            ).fetchone()
        return bool(row is not None and int(row["readers_revoked"] or 0) == 1)

    def active_read_leases(self, task_id: str) -> list[dict[str, Any]]:
        """Return the leases that are still usable.

        A revoked, an expired, a closed and an unpublished lease is not
        active: it is a record, not a permission to read.
        """

        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_read_leases WHERE task_id=? AND revoked=0 AND closed_at IS NULL",
                (task_id,),
            ).fetchall()
            active: list[dict[str, Any]] = []
            for row in rows:
                if str(row["expires_at"]) <= utc_now():
                    continue
                head = self._head_row(task_id)
                if head is None or head["display_generation_id"] != row["generation_id"]:
                    continue
                active.append(dict(row))
        return active

    def open_read_leases(self, task_id: str) -> list[dict[str, Any]]:
        """Return every lease of a task that was NOT really closed.

        A revoked lease whose reader did not close it still holds bytes:
        the deletion barrier waits for it.
        """

        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_read_leases WHERE task_id=? AND closed_at IS NULL", (task_id,)
            ).fetchall()
            readers = []
            for row in rows:
                pid, started = row["reader_owner_pid"], row["reader_owner_start"]
                current = process_start_token(int(pid)) if pid else None
                proved_dead = bool(pid and started and current != started
                                   and (current is not None or not Path(f"/proc/{pid}").exists()))
                if proved_dead:
                    self._conn.execute(
                        "UPDATE media_read_leases SET closed_at=? WHERE lease_id=? AND closed_at IS NULL",
                        (utc_now(), row["lease_id"]),
                    )
                else:
                    readers.append(dict(row))
        return readers

    def await_readers_closed(self, task_id: str, *, timeout_milliseconds: int = 30000,
                             generation_id: str | None = None) -> bool:
        """Wait until no reader of a task still holds a lease.

        A deletion is only acknowledged when the readers are really gone:
        a revocation is not a release, and the acknowledgement must never
        race an open reader.
        """

        from datetime import datetime as _datetime

        deadline = _datetime.now(UTC).timestamp() + (int(timeout_milliseconds) / 1000.0)
        while True:
            readers = self.open_read_leases(task_id)
            if generation_id is not None:
                readers = [row for row in readers if row["generation_id"] == generation_id]
            if not readers:
                return True
            if _datetime.now(UTC).timestamp() >= deadline:
                return False
            import time as _time

            _time.sleep(0.01)

    def _head_row(self, task_id: str) -> sqlite3.Row | None:
        return self._conn.execute(
            "SELECT * FROM media_task_heads WHERE task_id=?", (task_id,)
        ).fetchone()

    @staticmethod
    def _semantic_row(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "taskId": row["task_id"],
            "generationId": row["generation_id"],
            "taskRevision": int(row["task_revision"]),
            "evidenceCatalogSha256": row["evidence_catalog_sha256"],
            "derivativeSha256": row["derivative_sha256"],
            "providerReceiptSha256": row["provider_receipt_sha256"],
            "relativePath": row["relative_path"],
            "byteLength": int(row["byte_length"]),
            "createdAt": row["created_at"],
        }

    @staticmethod
    def _operation_row(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "operationId": row["operation_id"],
            "taskId": row["task_id"],
            "semanticGenerationId": row["semantic_generation_id"],
            "policyId": row["policy_id"],
            "requestSha256": row["request_sha256"],
            "idempotencyKey": row["idempotency_key"],
            "binding": json.loads(row["binding_json"]),
            "state": row["state"],
            "failureCode": row["failure_code"],
            "displayGenerationId": row["display_generation_id"],
            "manifestSha256": row["manifest_sha256"],
            "cleanupState": row["cleanup_state"],
            "counters": json.loads(row["counters_json"]),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "cacheEntryGeneration": row["cache_entry_generation"],
            "sourceExpiresAtUtc": row["source_expires_at_utc"],
            "sourceCreatedAtUtc": row["source_created_at_utc"],
            "measurementsComplete": type(row["measurements_complete"]) is int and row["measurements_complete"] == 1,
            "consentRevision": int(row["consent_revision"] or 0),
            "dependencyGeneration": row["dependency_generation"],
            "sourceMediaSha256": row["source_media_sha256"],
            "authorityEpoch": int(row["authority_epoch"] or 0),
            "storageReservationId": row["storage_reservation_id"],
            "cancelRequested": int(row["cancel_requested"] or 0) == 1,
            "sourceBindingId": row["source_binding_id"],
            "stagingRelativePath": row["staging_relative_path"],
            "installationGenerationId": row["installation_generation_id"],
            "installationOwnershipKnown": bool(row["installation_ownership_known"]),
            "operationOwnerPid": row["operation_owner_pid"],
            "operationOwnerStart": row["operation_owner_start"],
            "operationStartedMonotonicNs": row["operation_started_monotonic_ns"],
            "operationDeadlineMonotonicNs": row["operation_deadline_monotonic_ns"],
        }

    def close(self) -> None:
        with self._lock:
            self._conn.close()

    def _append_event(self, task_id: str, revision: int, event_type: str, payload: dict[str, Any], now: str) -> None:
        sequence = self._conn.execute(
            "SELECT COALESCE(MAX(sequence),-1)+1 FROM media_task_events WHERE task_id=?", (task_id,)
        ).fetchone()[0]
        self._conn.execute(
            "INSERT INTO media_task_events VALUES (?,?,?,?,?,?)",
            (task_id, sequence, revision, event_type, canonical_bytes(payload).decode("utf-8"), now),
        )

    def _require_row(self, task_id: str) -> sqlite3.Row:
        row = self._conn.execute("SELECT * FROM media_tasks WHERE task_id=?", (task_id,)).fetchone()
        if not row:
            raise MediaTaskStoreError("TASK_NOT_FOUND", "Media outline task was not found.", status=404)
        return row

    @staticmethod
    def _require_revision(row: sqlite3.Row, expected: int) -> None:
        if int(row["revision"]) != expected:
            raise MediaTaskStoreError("TASK_REVISION_CONFLICT", "Task revision changed.", status=409)

    @staticmethod
    def _task(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "taskId": row["task_id"], "sourceIdentity": row["source_identity"], "state": row["state"],
            "revision": row["revision"], "createdAt": row["created_at"], "updatedAt": row["updated_at"],
            "knowledgeImportStatus": row["knowledge_import_status"], "terminalFailureCode": row["terminal_failure_code"],
            "currentOutlineId": row["current_outline_id"],
        }

    @staticmethod
    def _envelope(bundle: dict[str, Any], created_at: str, committed_at: str, expected_revision: int, outbox_id: str) -> dict[str, Any]:
        result = deepcopy(bundle)
        result["task"]["createdAt"] = created_at
        result["task"]["updatedAt"] = committed_at
        published = result["outline"] is not None
        result.pop("terminalFailureCode", None)
        result["transactionReceipt"] = {
            "transactionId": "mtx_" + hashlib.sha256(outbox_id.encode()).hexdigest()[:32],
            "taskId": result["task"]["taskId"], "expectedRevision": expected_revision,
            "committedRevision": expected_revision + 1, "aggregateCommitted": True,
            "eventCommitted": True, "outboxCommitted": True, "outlinePublished": published,
            "projectionPublished": published, "terminalFailureCode": bundle.get("terminalFailureCode"),
            "duplicateWriteCount": 0, "unresolvedEvidenceReferenceCount": 0,
            "crossTaskEvidenceReferenceCount": 0, "projectionEvidenceClosurePassed": published,
            "committedAt": committed_at,
        }
        return result
