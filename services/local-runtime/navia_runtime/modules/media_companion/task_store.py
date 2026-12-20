from __future__ import annotations

import hashlib
import json
import os
import re
import secrets
import sqlite3
import time
import uuid
from contextlib import contextmanager
from copy import deepcopy
from datetime import UTC, datetime
from pathlib import Path
from threading import RLock
from typing import Any, Callable, Tuple

from .outline import MediaOutlineError, canonical_bytes, canonical_hash, validate_outline_bundle


TERMINAL_STATES = {"ready", "degraded", "blocked", "failed", "cancelled"}

#: The highest media store schema version this binary may write through.
#: A database that already carries a NEWER version is refused instead of
#: being migrated downwards, so an old binary can never destroy a newer
#: format.
_SUPPORTED_SCHEMA_VERSION = 8

#: The GC-C3 (V6) ADDITIVE schema: the shared outbound budget lineage and
#: the concept graph durable state.  The tables are additive: no existing
#: semantic or display byte changes.  They are applied in ONE transaction
#: together with the version row, so an upgrade is atomic.
_V6_SCHEMA_STATEMENTS: Tuple[str, ...] = (
    """
    CREATE TABLE IF NOT EXISTS media_provider_budget_lineages(
        task_id TEXT PRIMARY KEY, lineage_id TEXT NOT NULL UNIQUE,
        state TEXT NOT NULL, registry_owner TEXT, recipient_json TEXT,
        created_at TEXT NOT NULL,
        UNIQUE(task_id, lineage_id),
        FOREIGN KEY(task_id) REFERENCES media_tasks(task_id)
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS media_provider_send_intents(
        intent_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, lineage_id TEXT NOT NULL,
        purpose TEXT NOT NULL, operation_id TEXT, recipient_sha256 TEXT NOT NULL,
        request_sha256 TEXT NOT NULL, phase TEXT NOT NULL,
        admitted_sequence INTEGER, owner_pid INTEGER, owner_start TEXT,
        receipt_json TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        UNIQUE(task_id, lineage_id, admitted_sequence),
        FOREIGN KEY(task_id) REFERENCES media_tasks(task_id),
        FOREIGN KEY(task_id, lineage_id) REFERENCES media_provider_budget_lineages(task_id, lineage_id)
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS media_provider_send_intents_concept_operation
        ON media_provider_send_intents(operation_id) WHERE purpose='concept'
    """,
    """
    CREATE TABLE IF NOT EXISTS media_concept_operations(
        operation_id TEXT PRIMARY KEY, task_id TEXT NOT NULL,
        semantic_generation_id TEXT NOT NULL, policy_id TEXT NOT NULL,
        idempotency_key TEXT NOT NULL, request_sha256 TEXT NOT NULL,
        binding_json TEXT NOT NULL, grant_json TEXT NOT NULL,
        grant_state TEXT NOT NULL, live_json TEXT NOT NULL,
        recipient_snapshot_json TEXT NOT NULL, input_sha256 TEXT NOT NULL,
        state TEXT NOT NULL, failure_code TEXT, cancel_requested INTEGER NOT NULL DEFAULT 0,
        owner_pid INTEGER, owner_start TEXT, worker_token TEXT, worker_closed_at TEXT,
        transport_finality TEXT,
        started_monotonic_ns INTEGER, deadline_monotonic_ns INTEGER, deadline_utc TEXT,
        staging_relative_path TEXT, installation_phase TEXT, install_intent_json TEXT,
        graph_generation_id TEXT, graph_payload_sha256 TEXT, graph_bytes_sha256 TEXT,
        receipt_json TEXT, receipt_sha256 TEXT, storage_reservation_id TEXT,
        cleanup_state TEXT NOT NULL, cleanup_facts_json TEXT, counters_json TEXT NOT NULL,
        created_at TEXT NOT NULL, updated_at TEXT NOT NULL, revoked_at TEXT,
        UNIQUE(task_id, semantic_generation_id, policy_id),
        UNIQUE(task_id, idempotency_key),
        UNIQUE(task_id, graph_generation_id),
        FOREIGN KEY(task_id) REFERENCES media_tasks(task_id),
        FOREIGN KEY(task_id, semantic_generation_id) REFERENCES media_semantic_objects(task_id, generation_id)
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS media_concept_operations_task_state
        ON media_concept_operations(task_id, state)
    """,
    """
    CREATE TABLE IF NOT EXISTS media_concept_objects(
        task_id TEXT NOT NULL, graph_generation_id TEXT NOT NULL,
        semantic_generation_id TEXT NOT NULL, owner_operation_id TEXT NOT NULL UNIQUE,
        graph_payload_sha256 TEXT NOT NULL, graph_bytes_sha256 TEXT NOT NULL,
        relative_path TEXT NOT NULL, byte_length INTEGER NOT NULL,
        storage_reservation_id TEXT, visibility TEXT NOT NULL, revoked_at TEXT,
        created_at TEXT NOT NULL,
        PRIMARY KEY(task_id, graph_generation_id),
        FOREIGN KEY(task_id) REFERENCES media_tasks(task_id),
        FOREIGN KEY(task_id, semantic_generation_id) REFERENCES media_semantic_objects(task_id, generation_id)
    )
    """,
    """
    CREATE INDEX IF NOT EXISTS media_concept_objects_task_visibility
        ON media_concept_objects(task_id, visibility)
    """,
    """
    CREATE TABLE IF NOT EXISTS media_concept_layouts(
        task_id TEXT NOT NULL, graph_generation_id TEXT NOT NULL,
        layout_payload_sha256 TEXT NOT NULL, relative_path TEXT NOT NULL,
        byte_length INTEGER NOT NULL, storage_reservation_id TEXT, updated_at TEXT NOT NULL,
        PRIMARY KEY(task_id, graph_generation_id),
        FOREIGN KEY(task_id) REFERENCES media_tasks(task_id),
        FOREIGN KEY(task_id, graph_generation_id) REFERENCES media_concept_objects(task_id, graph_generation_id)
    )
    """,
    """
    CREATE TABLE IF NOT EXISTS media_concept_layout_saves(
        save_id TEXT PRIMARY KEY, task_id TEXT NOT NULL, graph_generation_id TEXT NOT NULL,
        expected_hash TEXT, new_hash TEXT NOT NULL, new_path TEXT NOT NULL,
        previous_path TEXT, previous_reservation_id TEXT, new_reservation_id TEXT,
        phase TEXT NOT NULL, owner_pid INTEGER, owner_start TEXT, deadline_utc TEXT,
        worker_token TEXT, worker_closed_at TEXT, install_intent_json TEXT,
        cleanup_facts_json TEXT, created_at TEXT NOT NULL, updated_at TEXT NOT NULL,
        FOREIGN KEY(task_id) REFERENCES media_tasks(task_id),
        FOREIGN KEY(task_id, graph_generation_id) REFERENCES media_concept_objects(task_id, graph_generation_id)
    )
    """,
    """
    CREATE UNIQUE INDEX IF NOT EXISTS media_concept_layout_saves_live_owner
        ON media_concept_layout_saves(task_id, graph_generation_id) WHERE phase <> 'complete'
    """,
)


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
        # An alternate graph authorization cannot survive a Runtime restart.
        # The selected recipient itself is still recorded in the operation.
        self._concept_route_grants: dict[str, dict[str, Any]] = {}
        # The POST MUTATOR cleanup of the C3 owned bytes.  It is bound by
        # the composition root and it runs after a mutating transaction
        # committed.
        self._concept_cleanup_hook: Callable[[str], None] | None = None
        self._conn = sqlite3.connect(self.db_path, check_same_thread=False, isolation_level=None)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA foreign_keys=ON")
        try:
            self._migrate()
        except Exception:
            self._conn.close()
            raise

    def set_concept_cleanup_hook(self, hook: Callable[[str], None] | None) -> None:
        """Bind the POST MUTATOR cleanup of the C3 owned bytes.

        The hook runs AFTER the mutating transaction committed: the owned
        bytes and their capacity of a revoked task are released then, and
        not only at the next startup.
        """

        self._concept_cleanup_hook = hook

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
            # GC-C3 (V6): the ADDITIVE DDL and the version row are ONE
            # atomic upgrade.  The statements run inside an explicit
            # transaction, so a failure leaves the database on the previous
            # version and never half migrated.  The pre DDL fence above
            # already refused an old writer before it wrote anything.
            self._require_writable_schema_version()
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                for statement in _V6_SCHEMA_STATEMENTS:
                    self._conn.execute(statement)
                self._conn.execute(
                    "INSERT OR IGNORE INTO media_outline_schema_versions(version, applied_at) VALUES (6, ?)",
                    (utc_now(),),
                )
                self._conn.execute("""
                    CREATE TABLE IF NOT EXISTS media_concept_route_selections(
                        task_id TEXT PRIMARY KEY, generation_id TEXT NOT NULL, recipient_sha256 TEXT NOT NULL,
                        FOREIGN KEY(task_id) REFERENCES media_tasks(task_id) ON DELETE CASCADE
                    )
                """)
                self._conn.execute(
                    "INSERT OR IGNORE INTO media_outline_schema_versions(version, applied_at) VALUES (7, ?)",
                    (utc_now(),),
                )
                self._migrate_processing_handoffs()
                self._conn.execute(
                    "INSERT OR IGNORE INTO media_outline_schema_versions(version, applied_at) VALUES (8, ?)",
                    (utc_now(),),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def _migrate_processing_handoffs(self) -> None:
        # Acquisition precedes outline creation. record_processing_handoff checks
        # the current source owner, consent and epoch in its write transaction.
        legacy = self._conn.execute("PRAGMA foreign_key_list(media_processing_handoffs)").fetchall()
        if legacy:
            if len(legacy) != 1 or tuple(legacy[0])[2:5] != ("media_tasks", "task_id", "task_id"):
                raise MediaTaskStoreError("V3_MEDIA_STORE_VERSION_UNSUPPORTED", "Unexpected handoff schema.", status=409)
            self._conn.execute("ALTER TABLE media_processing_handoffs RENAME TO media_processing_handoffs_v7")
        self._conn.execute("""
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
                updated_at TEXT NOT NULL
            );
        """)
        if legacy:
            columns = ", ".join(row["name"] for row in self._conn.execute("PRAGMA table_info(media_processing_handoffs)"))
            self._conn.execute(
                f"INSERT INTO media_processing_handoffs ({columns}) SELECT {columns} FROM media_processing_handoffs_v7"
            )
            self._conn.execute("DROP TABLE media_processing_handoffs_v7")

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
        replaced_task_id: str | None = None
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
                ).fetchone()
                if row is not None and row["state"] not in {"failed", "cancelled"}:
                    self._conn.execute("COMMIT")
                    return dict(row)
                if row is not None and row["task_id"] != task_id:
                    # The OLD owner is replaced: its C3 access is
                    # invalidated INSIDE the same transaction, before the
                    # owner and the epoch move.
                    replaced_task_id = str(row["task_id"])
                    self._revoke_concept_access_in_transaction(
                        replaced_task_id,
                        source_identity=str(row["source_identity"] or ""),
                        authority_epoch=int(row["authority_epoch"] or 0),
                    )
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
                reserved = dict(self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE source_identity=?", (source_identity,)
                ).fetchone())
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        if replaced_task_id is not None:
            # The OLD owner lost its C3 access in the committed
            # transaction: its owned bytes are cleaned up NOW, through the
            # existing owner of the cleanup and not only at the next
            # startup.
            self._run_concept_cleanup(replaced_task_id)
        return reserved

    def mark_source_authority(self, task_id: str, state: str) -> None:
        if state not in {"published", "failed", "cancelled", "cleanup_incomplete"}:
            raise ValueError("Invalid source authority state")
        revoked = False
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                authority = self._conn.execute(
                    "SELECT source_identity,authority_epoch FROM media_source_authority"
                    " WHERE task_id=?",
                    (task_id,),
                ).fetchone()
                self._conn.execute(
                    "UPDATE media_source_authority SET state=?,updated_at=? WHERE task_id=?",
                    (state, utc_now(), task_id),
                )
                if state in {"failed", "cancelled", "cleanup_incomplete"}:
                    # The C3 grants, the pending sends and the objects of the
                    # task are invalidated INSIDE the same transaction.
                    self._revoke_concept_access_in_transaction(
                        task_id,
                        source_identity=(
                            str(authority["source_identity"])
                            if authority is not None
                            else None
                        ),
                        authority_epoch=(
                            int(authority["authority_epoch"] or 0)
                            if authority is not None
                            else None
                        ),
                    )
                    revoked = True
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        if revoked:
            # The owned bytes of the revoked task are cleaned up AFTER the
            # commit, through the existing owner of the cleanup.
            self._run_concept_cleanup(task_id)

    def _run_concept_cleanup(self, task_id: str) -> None:
        """Run the bound POST MUTATOR cleanup of ONE task."""

        hook = self._concept_cleanup_hook
        if hook is None:
            return
        try:
            hook(task_id)
        except Exception:  # noqa: BLE001 - the cleanup never breaks the mutator
            pass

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
                # GC-C3: the NEW task gets its trusted budget lineage from
                # the SAME helper as the ordinary new task path.
                self._insert_task_and_budget_lineage(new_task_id, now)
                # The OLD task loses its C3 access inside this transaction:
                # a policy switch never preserves the old grant.
                self._revoke_concept_access_in_transaction(
                    old_task_id,
                    source_identity=str(authority["source_identity"] or ""),
                    authority_epoch=int(authority["authority_epoch"] or 0),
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
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        # The OLD task lost its C3 access in the committed transaction: its
        # owned bytes are cleaned up NOW, not only at the next startup.
        self._run_concept_cleanup(old_task_id)
        return {"oldTaskId": old_task_id, "newTaskId": new_task_id, "confirmedAt": now}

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
                # GC-C3: the trusted budget lineage is seeded by the ACTUAL
                # new task INSERT path through the common helper.
                self._insert_task_and_budget_lineage(task_id, now)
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

    # ------------------------------------------------------------------
    # GC-C3: the trusted outbound budget lineage and the durable concept
    # graph state.
    #
    # The lineage is the SHARED authority of the task wide outbound
    # allowance.  It is minted ONLY by the actual new task INSERT paths
    # through ONE helper: a repeated create, a materializer call, a
    # migration and a legacy row never mint one, and a task without a
    # defensible lineage can never gain an invented graph budget.
    # ------------------------------------------------------------------

    def _insert_task_and_budget_lineage(
        self, task_id: str, now: str, *, registry_owner: str | None = None
    ) -> str:
        """Seed the TRUSTED budget lineage of ONE new task.

        The helper is idempotent for the SAME task: the existing lineage
        wins and a second call never mints a second one.
        """

        row = self._conn.execute(
            "SELECT lineage_id FROM media_provider_budget_lineages WHERE task_id=?", (task_id,)
        ).fetchone()
        if row is not None:
            return str(row["lineage_id"])
        lineage_id = str(uuid.uuid4())
        self._conn.execute(
            "INSERT INTO media_provider_budget_lineages"
            "(task_id,lineage_id,state,registry_owner,recipient_json,created_at)"
            " VALUES (?,?,'virgin',?,NULL,?)",
            (task_id, lineage_id, registry_owner, now),
        )
        return lineage_id

    def budget_lineage(self, task_id: str) -> dict[str, Any] | None:
        """The budget lineage of ONE task, when it exists."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_provider_budget_lineages WHERE task_id=?", (task_id,)
            ).fetchone()
            if row is None:
                return None
            return {
                "taskId": row["task_id"],
                "lineageId": row["lineage_id"],
                "state": row["state"],
                "registryOwner": row["registry_owner"],
                "recipient": json.loads(row["recipient_json"]) if row["recipient_json"] else None,
                "createdAt": row["created_at"],
            }

    def authorize_strict_concept_route(
        self, task_id: str, *, source_identity: str, generation_id: str,
        evidence_sha256: str, derivative_sha256: str,
        synthesis_recipient_sha256: str, recipient: dict[str, Any], expires_at: datetime,
    ) -> None:
        """Install one task-scoped grant from the trusted preview operator, never from a request."""
        from .comprehension.service import recipient_config_sha256

        fields = {"providerId", "providerConfigSha256", "endpointClass", "endpointOrigin", "structureMode", "modelId"}
        digest = r"[0-9a-f]{64}"
        if (set(recipient) != fields or not isinstance(recipient["providerId"], str) or not recipient["providerId"]
                or recipient["endpointClass"] != "deepseek_strict_tool"
                or recipient["endpointOrigin"] != "https://api.deepseek.com"
                or recipient["structureMode"] != "deepseek_beta_strict_tool_v1"
                or recipient["modelId"] != "deepseek-flash"
                or any(not isinstance(value, str) or not re.fullmatch(digest, value) for value in (
                    evidence_sha256, derivative_sha256, synthesis_recipient_sha256, recipient["providerConfigSha256"],
                ))
                or recipient["providerConfigSha256"] == synthesis_recipient_sha256
                or expires_at.tzinfo is None or expires_at <= datetime.now(UTC)):
            raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The graph route grant is invalid.", status=409)
        if recipient["providerConfigSha256"] != recipient_config_sha256(
            recipient["providerId"], recipient["modelId"], recipient["endpointClass"],
            recipient["structureMode"], "", "https://api.deepseek.com",
        ):
            raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The graph route endpoint digest is invalid.", status=409)
        grant = {
            "sourceIdentity": source_identity, "generationId": generation_id, "evidenceSha256": evidence_sha256,
            "derivativeSha256": derivative_sha256,
            "synthesisRecipientSha256": synthesis_recipient_sha256,
            "expiresAt": expires_at, "recipient": deepcopy(recipient),
        }
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                if self.uses_strict_concept_route(task_id) or self._conn.execute(
                    "SELECT 1 FROM media_concept_operations WHERE task_id=?", (task_id,),
                ).fetchone() is not None:
                    raise MediaTaskStoreError("CONCEPT_OPERATION_CONFLICT", "The graph route is already bound.", status=409)
                lineage = self.budget_lineage(task_id)
                head = self._head_row(task_id)
                source = self.source_authority_by_task(task_id)
                if head is None or source is None or not lineage or lineage["state"] != "initialized":
                    raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The graph route source is absent.", status=409)
                grant["semanticEpoch"] = int(head["authority_epoch"])
                grant["sourceEpoch"] = int(source["authority_epoch"])
                if not self._strict_concept_grant_current(task_id, lineage["recipient"], grant):
                    raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The graph route source moved.", status=409)
                self._conn.execute(
                    "INSERT INTO media_concept_route_selections(task_id,generation_id,recipient_sha256) VALUES (?,?,?)",
                    (task_id, generation_id, recipient["providerConfigSha256"]),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
            self._concept_route_grants[task_id] = grant

    def revoke_strict_concept_route(self, task_id: str) -> None:
        with self._lock:
            if task_id in self._concept_route_grants:
                self._concept_route_grants[task_id]["revoked"] = True

    def _strict_concept_grant_current(
        self, task_id: str, pinned: dict[str, Any] | None, grant: dict[str, Any],
    ) -> bool:
        if (not isinstance(pinned, dict) or pinned.get("providerConfigSha256") != grant["synthesisRecipientSha256"]
                or grant.get("revoked") or grant["expiresAt"] <= datetime.now(UTC)):
            return False
        return self._conn.execute(
            "SELECT 1 FROM media_task_heads h"
            " JOIN media_semantic_objects s ON s.task_id=h.task_id AND s.generation_id=h.semantic_generation_id"
            " JOIN media_source_authority a ON a.task_id=h.task_id"
            " WHERE h.task_id=? AND h.semantic_generation_id=? AND s.evidence_catalog_sha256=? AND s.derivative_sha256=?"
            " AND a.source_identity=? AND h.authority_epoch=? AND a.authority_epoch=? AND a.state='published'",
            (task_id, grant["generationId"], grant["evidenceSha256"], grant["derivativeSha256"],
             grant["sourceIdentity"], grant["semanticEpoch"], grant["sourceEpoch"]),
        ).fetchone() is not None

    def _selected_concept_recipient(self, task_id: str, pinned: dict[str, Any] | None) -> dict[str, Any] | None:
        selection = self._conn.execute(
            "SELECT generation_id,recipient_sha256 FROM media_concept_route_selections WHERE task_id=?", (task_id,),
        ).fetchone()
        if selection is None:
            return pinned
        grant = self._concept_route_grants.get(task_id)
        if (grant is None or selection["generation_id"] != grant["generationId"]
                or selection["recipient_sha256"] != grant["recipient"]["providerConfigSha256"]
                or not self._strict_concept_grant_current(task_id, pinned, grant)):
            return None
        return grant["recipient"]

    def concept_recipient(self, task_id: str) -> dict[str, Any] | None:
        with self._lock:
            lineage = self.budget_lineage(task_id)
            return deepcopy(self._selected_concept_recipient(task_id, lineage and lineage.get("recipient")))

    def uses_strict_concept_route(self, task_id: str) -> bool:
        with self._lock:
            return self._conn.execute(
                "SELECT 1 FROM media_concept_route_selections WHERE task_id=?", (task_id,),
            ).fetchone() is not None

    def commit_budget_recipient(
        self, task_id: str, lineage_id: str, recipient: dict[str, Any]
    ) -> dict[str, Any]:
        """Pin the FIRST producing Recipient of ONE lineage.

        The pin is committed BEFORE the first outbound append.  A pin
        without a send is allowed after a crash; the reverse, a count above
        zero without a committed recipient, is blocked.
        """

        payload = canonical_bytes(recipient).decode("utf-8")
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_provider_budget_lineages WHERE task_id=? AND lineage_id=?",
                    (task_id, lineage_id),
                ).fetchone()
                if row is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_LINEAGE_MISSING",
                        "The budget lineage of the task is missing.",
                        status=409,
                    )
                if row["recipient_json"] is not None:
                    committed = json.loads(row["recipient_json"])
                    if canonical_bytes(committed) != canonical_bytes(recipient):
                        raise MediaTaskStoreError(
                            "CONCEPT_RECIPIENT_DRIFT",
                            "The pinned recipient of the task is another one.",
                            status=409,
                        )
                    # The pin is ALREADY committed: the transaction is
                    # closed here, so the next statement of the caller
                    # never runs inside an open transaction.
                    self._conn.execute("COMMIT")
                    return self.budget_lineage(task_id) or {}
                self._conn.execute(
                    "UPDATE media_provider_budget_lineages SET recipient_json=?"
                    " WHERE task_id=? AND lineage_id=?",
                    (payload, task_id, lineage_id),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.budget_lineage(task_id) or {}

    def set_budget_lineage_state(self, task_id: str, lineage_id: str, state: str) -> None:
        """Move the lineage between virgin, initialized and blocked."""

        if state not in {"virgin", "initialized", "blocked"}:
            raise ValueError("Invalid budget lineage state")
        with self._lock:
            self._conn.execute(
                "UPDATE media_provider_budget_lineages SET state=? WHERE task_id=? AND lineage_id=?",
                (state, task_id, lineage_id),
            )

    def initialize_budget_lineage(
        self, task_id: str, lineage_id: str, *, initializer: Callable[[], None]
    ) -> dict[str, Any]:
        """Initialize ONE virgin budget lineage under the store→journal lock.

        The store transaction is opened FIRST and the journal lock is taken
        INSIDE it: the initializing marker, the exclusive empty ledger, the
        ready checkpoint and the initialized state commit together.  An
        interrupted initialization leaves the marker and the ledger behind
        and it blocks the next attempt instead of being recreated.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_provider_budget_lineages WHERE task_id=? AND lineage_id=?",
                    (task_id, lineage_id),
                ).fetchone()
                if row is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_LINEAGE_MISSING",
                        "The budget lineage of the task is missing.",
                        status=409,
                    )
                if str(row["state"]) != "virgin":
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The budget lineage is not virgin.",
                        status=409,
                    )
                initializer()
                self._conn.execute(
                    "UPDATE media_provider_budget_lineages SET state='initialized'"
                    " WHERE task_id=? AND lineage_id=? AND state='virgin'",
                    (task_id, lineage_id),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.budget_lineage(task_id) or {}

    def close_lineage_send_intents(
        self, task_id: str, lineage_id: str, *, phase: str, receipt_json: str | None = None
    ) -> int:
        """Close the OPEN SYNTHESIS send intents of ONE lineage.

        A HEALTHY family closes them as 'terminal'; an UNPROVEN finality
        closes them as 'uncertain' and it never claims a clean exit.

        The scope is the SYNTHESIS purpose ONLY: an active CONCEPT owner
        of the SAME lineage keeps its own intent, because the concept
        send has its own owner, its own receipt and its own finality.  A
        per-invocation completion closes its OWN intent ids instead.
        """

        if phase not in {"terminal", "uncertain"}:
            raise ValueError("Invalid send intent phase")
        now = utc_now()
        with self._lock, self._conn:
            closed = self._conn.execute(
                "UPDATE media_provider_send_intents SET phase=?,"
                "receipt_json=COALESCE(?,receipt_json),updated_at=?"
                " WHERE task_id=? AND lineage_id=? AND purpose='synthesis'"
                " AND phase IN ('admitted','dispatching')",
                (phase, receipt_json, now, task_id, lineage_id),
            )
            return int(closed.rowcount or 0)

    def _revoke_concept_access_in_transaction(
        self,
        task_id: str,
        *,
        source_identity: str | None = None,
        authority_epoch: int | None = None,
    ) -> dict[str, Any]:
        """Invalidate the C3 access of ONE task.

        The grants, the pending sends and the objects of the task are
        revoked.  It performs NO nested BEGIN: the caller owns the
        transaction, so the revocation and the source transition commit
        together or not at all.
        """

        now = utc_now()
        revoked: list[str] = []
        for row in self._conn.execute(
            "SELECT operation_id,grant_json,binding_json FROM media_concept_operations"
            " WHERE task_id=?",
            (task_id,),
        ).fetchall():
            grant = json.loads(row["grant_json"]) if row["grant_json"] else {}
            expected = (
                (json.loads(row["binding_json"]) if row["binding_json"] else {}).get(
                    "expectedInput"
                )
                or {}
            )
            if source_identity is not None and str(
                expected.get("sourceIdentity") or ""
            ) != str(source_identity):
                # The operation belongs to ANOTHER source: the stale
                # revocation never reaches it.
                continue
            if authority_epoch is not None and int(
                grant.get("sourceAuthorityEpoch") or 0
            ) != int(authority_epoch):
                continue
            revoked.append(str(row["operation_id"]))
        operations = 0
        for operation_id in revoked:
            self._conn.execute(
                "UPDATE media_concept_operations SET grant_state=?,revoked_at=?,updated_at=?"
                " WHERE operation_id=?",
                ("revoked", now, now, operation_id),
            )
            operations += 1
        objects = 0
        for operation_id in revoked:
            objects += int(
                self._conn.execute(
                    "UPDATE media_concept_objects SET visibility=?,revoked_at=?"
                    " WHERE owner_operation_id=? AND visibility<>?",
                    ("revoked", now, operation_id, "revoked"),
                ).rowcount
                or 0
            )
        return {"operations": int(operations), "objects": int(objects)}

    def revoke_concept_access(self, task_id: str) -> dict[str, Any]:
        """The STANDALONE wrapper of the C3 revocation.

        It creates the transaction for a standalone use; the source
        transition callers use the in-transaction helper instead.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                facts = self._revoke_concept_access_in_transaction(task_id)
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return facts

    # ------------------------------------------------------------------
    # The durable send intents.  They are ATTRIBUTION and PHASE, never a
    # second allowance: the journal sequence ledger stays the count
    # authority.
    # ------------------------------------------------------------------

    def create_send_intent(
        self, *, task_id: str, lineage_id: str, purpose: str, operation_id: str | None,
        recipient_sha256: str, request_sha256: str, owner_pid: int | None,
        owner_start: str | None,
    ) -> dict[str, Any]:
        """Persist ONE prepared send intent before any irreversible append."""

        if purpose not in {"synthesis", "concept"}:
            raise ValueError("Invalid send intent purpose")
        now = utc_now()
        intent_id = str(uuid.uuid4())
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                self._conn.execute(
                    "INSERT INTO media_provider_send_intents"
                    "(intent_id,task_id,lineage_id,purpose,operation_id,recipient_sha256,"
                    "request_sha256,phase,admitted_sequence,owner_pid,owner_start,receipt_json,"
                    "created_at,updated_at)"
                    " VALUES (?,?,?,?,?,?,?,'prepared',NULL,?,?,NULL,?,?)",
                    (
                        intent_id, task_id, lineage_id, purpose, operation_id,
                        recipient_sha256, request_sha256, owner_pid, owner_start, now, now,
                    ),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.send_intent(intent_id) or {}

    def commit_send_intent_admission(
        self, intent_id: str, *, admitted_sequence: int, phase: str,
        receipt_json: str | None = None,
    ) -> dict[str, Any]:
        """Record the ADMITTED sequence of ONE intent."""

        if phase not in {"prepared", "admitted", "dispatching", "terminal", "uncertain"}:
            raise ValueError("Invalid send intent phase")
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                updated = self._conn.execute(
                    "UPDATE media_provider_send_intents SET admitted_sequence=?,phase=?,"
                    "receipt_json=COALESCE(?,receipt_json),updated_at=? WHERE intent_id=?",
                    (admitted_sequence, phase, receipt_json, utc_now(), intent_id),
                )
                if updated.rowcount != 1:
                    raise MediaTaskStoreError(
 "CONCEPT_INTENT_MISSING", "The send intent is missing.", status=409,
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.send_intent(intent_id) or {}

    def admit_concept_send_fenced(
        self,
        intent_id: str,
        operation_id: str,
        *,
        append: Callable[[], int],
        fences: dict[str, Any],
    ) -> dict[str, Any]:
        """Commit the ADMITTED witness of ONE concept send UNDER THE FENCES.

        It is the ONE owner of the durable admission: the fences are
        checked INSIDE the store transaction, BEFORE the durable append,
        and the CURRENT state is compared against the PERSISTED GRANT of
        the operation.  A revoked or a cancelled operation can never
        consume the shared allowance.
        """

        return self.admit_send(
            intent_id, append=append, operation_id=operation_id, fences=fences
        )

    def admit_send(
        self,
        intent_id: str,
        *,
        append: Callable[[str | None, int], int],
        operation_id: str | None = None,
        fences: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Commit the ADMITTED witness of ONE send UNDER THE FENCES.

        The store transaction is opened FIRST and the durable journal
        append happens INSIDE it: the order is never reversed and the
        HTTP is only allowed after BOTH the ready checkpoint and this
        committed witness exist.

        The intent is OWNED by a compare and swap BEFORE the irreversible
        append, and the exact admitted sequence is written before the
        commit.  A failure AFTER the append leaves the ledger ahead of
        the witness: the next send is REFUSED, because the allowance is
        never reset and never recreated.
        """

        fences = dict(fences or {})
        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                intent = self._conn.execute(
                    "SELECT * FROM media_provider_send_intents WHERE intent_id=?",
                    (intent_id,),
                ).fetchone()
                if intent is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_INTENT_MISSING", "The send intent is missing.", status=409,
                    )
                if operation_id is not None:
                    operation = self._conn.execute(
                        "SELECT * FROM media_concept_operations WHERE operation_id=?",
                        (operation_id,),
                    ).fetchone()
                    if operation is None:
                        raise MediaTaskStoreError(
                            "CONCEPT_OPERATION_NOT_FOUND", "The concept operation is unknown.", status=409
                        )
                    self._assert_concept_send_fences(operation, intent, fences)
                else:
                    self._assert_send_intent_fences(intent, fences)
                # The intent is OWNED before the irreversible append.
                owned = self._conn.execute(
                    "UPDATE media_provider_send_intents SET phase='admitted',updated_at=?"
                    " WHERE intent_id=? AND phase='prepared'",
                    (now, intent_id),
                )
                if owned.rowcount != 1:
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The send intent was already admitted.",
                        status=409,
                    )
                # The COMMITTED WITNESS is read INSIDE this transaction:
                # the append is bound to the intent that the owner
                # committed before it, not to a value that was read
                # before the send.
                witness = self._conn.execute(
                    "SELECT intent_id, admitted_sequence FROM media_provider_send_intents"
                    " WHERE task_id=? AND lineage_id=? AND admitted_sequence IS NOT NULL"
                    " ORDER BY admitted_sequence DESC, created_at DESC LIMIT 1",
                    (intent["task_id"], intent["lineage_id"]),
                ).fetchone()
                witness_intent_id = str(witness["intent_id"]) if witness is not None else None
                expected_sequence = (
                    int(witness["admitted_sequence"]) + 1 if witness is not None else 1
                )
                # The EXPECTED sequence is handed to the append BEFORE
                # the record is written: a ledger that does not carry
                # that exact sequence refuses the append itself, so the
                # irreversible act never happens against a witness that
                # disagrees.
                sequence = int(append(witness_intent_id, expected_sequence))
                if sequence != expected_sequence:
                    # The journal and the committed witness disagree: the
                    # append is charged and the send refuses.
                    raise MediaTaskStoreError(
                        "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                        "The journal sequence does not match the committed witness.",
                        status=409,
                    )
                # The EXACT witness of the append.
                self._conn.execute(
                    "UPDATE media_provider_send_intents SET admitted_sequence=?,updated_at=?"
                    " WHERE intent_id=? AND phase='admitted'",
                    (sequence, now, intent_id),
                )
                if operation_id is not None:
                    consumed = self._conn.execute(
                        "UPDATE media_concept_operations SET grant_state='consumed',updated_at=?"
                        " WHERE operation_id=? AND grant_state='confirmed' AND cancel_requested=0",
                        (now, operation_id),
                    )
                    if consumed.rowcount != 1:
                        raise MediaTaskStoreError(
                            "CONCEPT_OPERATION_CONFLICT",
                            "The concept operation is no longer dispatchable.",
                            status=409,
                        )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.send_intent(intent_id) or {}

    def begin_concept_operation(
        self,
        operation_id: str,
        *,
        owner_pid: int,
        owner_start: str,
        worker_token: str,
        started_monotonic_ns: int,
        deadline_monotonic_ns: int,
        deadline_utc: str,
    ) -> dict[str, Any] | None:
        """OWN the start of ONE reserved operation.

        The start is a compare and swap on the RESERVED and UNCANCELLED
        state: a stale precheck never overwrites a published or a
        cancelled operation, and the owner of the operation is recorded
        in the same transaction.
        """

        now = utc_now()
        with self._lock, self._conn:
            started = self._conn.execute(
                "UPDATE media_concept_operations SET state='generating',owner_pid=?,owner_start=?,"
                "worker_token=?,started_monotonic_ns=?,deadline_monotonic_ns=?,deadline_utc=?,updated_at=?"
                " WHERE operation_id=? AND state='reserved' AND cancel_requested=0",
                (
                    owner_pid, owner_start, str(worker_token), int(started_monotonic_ns),
                    int(deadline_monotonic_ns), deadline_utc, now, operation_id,
                ),
            )
            if started.rowcount != 1:
                return None
        return self.concept_operation(operation_id)

    def settle_unscheduled_concept_claim(
        self, task_id: str, operation_id: str, *, failure_code: str
    ) -> bool:
        """Settle ONE NEW claim that was DEFINITIVELY never scheduled.

        The compare and swap requires the claim to be STILL RESERVED, to
        own NO worker and to have NO send intent and no admission: a
        cancelled, a published, a running or an uncertain scheduled claim
        is never overwritten and never falsely unscheduled.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                operation = self._conn.execute(
                    "SELECT * FROM media_concept_operations WHERE operation_id=?",
                    (operation_id,),
                ).fetchone()
                if operation is None or str(operation["task_id"] or "") != str(task_id):
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_NOT_FOUND",
                        "The concept operation is missing.",
                        status=404,
                    )
                if str(operation["state"] or "") != "reserved":
                    # It is NOT a fresh reserved claim: somebody else
                    # owns it and it is never overwritten.
                    self._conn.execute("COMMIT")
                    return False
                if (
                    operation["owner_pid"] is not None
                    or str(operation["worker_token"] or "")
                    or str(operation["started_monotonic_ns"] or "")
                ):
                    # A worker owns the claim: it is NOT definitively
                    # unscheduled.
                    self._conn.execute("COMMIT")
                    return False
                intents = self._conn.execute(
                    "SELECT COUNT(*) FROM media_provider_send_intents WHERE operation_id=?",
                    (operation_id,),
                ).fetchone()
                if int(intents[0] or 0) != 0:
                    # An admission exists: it is NOT definitively
                    # unscheduled.
                    self._conn.execute("COMMIT")
                    return False
                settled = self._conn.execute(
                    "UPDATE media_concept_operations SET state='failed',failure_code=?,"
                    "cleanup_state='complete',updated_at=?"
                    " WHERE operation_id=? AND state='reserved' AND owner_pid IS NULL"
                    " AND (worker_token IS NULL OR worker_token='')"
                    " AND (started_monotonic_ns IS NULL OR started_monotonic_ns='')",
                    (failure_code, now, operation_id),
                )
                self._conn.execute("COMMIT")
                return int(settled.rowcount or 0) == 1
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def cancel_concept_operation(
        self, task_id: str, operation_id: str
    ) -> dict[str, Any] | None:
        """CANCEL ONE pending operation with a terminal preserving CAS.

        A published, a failed or an already cancelled operation keeps its
        state, and the owned bytes are NOT claimed as cleaned: the
        cleanup stays pending until it is proved.

        The OWNING transaction applies the SAME binding predicate of the
        owner BEFORE the cancel flag and the state of the operation
        change: the exact route task and operation, the grant and the
        ORIGINAL source authority of the task are proved, so a revoked
        grant and a source that is no longer the published owner never
        cancel.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                # The SAME complete binding predicate of the owner is
                # applied BEFORE the mutation of the operation.
                self.concept_operation_binding(task_id, operation_id, current=False)
                cancelled = self._conn.execute(
                    "UPDATE media_concept_operations SET state='cancelled',cancel_requested=1,"
                    "cleanup_state='pending',updated_at=?"
                    " WHERE operation_id=? AND state NOT IN ('published','failed','cancelled')"
                    " AND grant_state <> 'revoked'",
                    (now, operation_id),
                )
                if cancelled.rowcount != 1:
                    self._conn.execute("COMMIT")
                    return None
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_operation(operation_id)

    def begin_concept_dispatch(
        self,
        intent_id: str,
        operation_id: str,
        *,
        worker_token: str | None = None,
    ) -> dict[str, Any]:
        """CAS the ONE admitted intent into the dispatching owner.

        Only the winner of this compare and swap may enter the transport:
        a replay or a recovery never resends an admitted intent, and a
        second owner never enters the same send.

        The CAS proves the INITIALIZED TRUSTED STATE of the lineage, the
        exact WORKER TOKEN of the operation and its current cancel and
        revoke facts: a dispatch of an uninitialized lineage, of another
        worker or of a cancelled operation never enters the transport.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                intent = self._conn.execute(
                    "SELECT * FROM media_provider_send_intents WHERE intent_id=?",
                    (intent_id,),
                ).fetchone()
                if intent is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_INTENT_MISSING", "The send intent is missing.", status=409
                    )
                if str(intent["operation_id"] or "") != str(operation_id):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The send intent belongs to another operation.",
                        status=409,
                    )
                if str(intent["phase"]) != "admitted":
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The send intent was not admitted.",
                        status=409,
                    )
                # The INITIALIZED TRUSTED STATE of the lineage: a
                # dispatch needs the pinned recipient of a lineage that
                # the owner already initialized.
                lineage = self._conn.execute(
                    "SELECT state,recipient_json FROM media_provider_budget_lineages"
                    " WHERE lineage_id=? AND task_id=?",
                    (str(intent["lineage_id"]), str(intent["task_id"])),
                ).fetchone()
                if lineage is None or str(lineage["state"]) != "initialized":
                    raise MediaTaskStoreError(
                        "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                        "The budget lineage of the send is not initialized.",
                        status=409,
                    )
                if not lineage["recipient_json"]:
                    raise MediaTaskStoreError(
                        "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                        "The budget lineage of the send has no pinned recipient.",
                        status=409,
                    )
                # The OPERATION of the intent: its grant, its current
                # cancel facts and the exact worker that owns it.
                operation = self._conn.execute(
                    "SELECT * FROM media_concept_operations WHERE operation_id=?",
                    (str(operation_id),),
                ).fetchone()
                if operation is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_NOT_FOUND",
                        "The concept operation is unknown.",
                        status=409,
                    )
                if str(operation["grant_state"]) == "revoked":
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_REVOKED",
                        "The grant of the concept operation is revoked.",
                        status=410,
                    )
                if int(operation["cancel_requested"] or 0) != 0:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_CONFLICT",
                        "The concept operation was cancelled.",
                        status=409,
                    )
                if str(operation["state"]) != "generating":
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_CONFLICT",
                        "The concept operation is no longer generating.",
                        status=409,
                    )
                if not worker_token or str(operation["worker_token"] or "") != str(worker_token):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The concept operation belongs to another worker.",
                        status=409,
                    )
                if str(operation["grant_state"]) != "consumed":
                    # The COMMITTED admission of the grant is the
                    # authorization of the dispatch: a dispatch without
                    # it never enters the transport.
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The grant of the concept operation is not consumed.",
                        status=409,
                    )
                selected = self._selected_concept_recipient(
                    str(intent["task_id"]), json.loads(lineage["recipient_json"]),
                )
                if (selected is None
                        or operation["task_id"] != intent["task_id"]
                        or canonical_bytes(selected) != canonical_bytes(json.loads(operation["recipient_snapshot_json"]))
                        or selected.get("providerConfigSha256") != intent["recipient_sha256"]):
                    raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The selected graph recipient moved.", status=409)
                won = self._conn.execute(
                    "UPDATE media_provider_send_intents SET phase='dispatching',updated_at=?"
                    " WHERE intent_id=? AND phase='admitted'",
                    (now, intent_id),
                )
                if won.rowcount != 1:
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "Another owner already dispatched this send.",
                        status=409,
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.send_intent(intent_id) or {}

    def _assert_concept_send_fences(
        self,
        operation: sqlite3.Row,
        intent: sqlite3.Row,
        fences: dict[str, Any],
    ) -> None:
        """Check EVERY fence of ONE concept send, inside the transaction.

        A fence that is not proved is a refusal: the durable append never
        happens for a revoked, a cancelled, a stale or a foreign send.

        The CURRENT state is compared against the PERSISTED GRANT of the
        operation: the caller never supplies the value that the grant
        already carries, so a fence can never compare a value with
        itself, and a moved epoch can never be papered over by a fresh
        read of the same row.
        """

        def refuse(message: str) -> None:
            raise MediaTaskStoreError("CONCEPT_STALE_BINDING", message, status=409)

        if str(operation["grant_state"]) != "confirmed":
            refuse("The grant of the operation is no longer confirmed.")
        if int(operation["cancel_requested"] or 0) != 0:
            refuse("The concept operation was cancelled.")
        if str(intent["operation_id"] or "") != str(operation["operation_id"]):
            refuse("The send intent belongs to another operation.")
        if str(intent["task_id"]) != str(operation["task_id"]):
            refuse("The send intent belongs to another task.")
        if str(intent["phase"]) != "prepared":
            refuse("The send intent was already admitted.")
        if str(operation["state"]) not in {"reserved", "generating"}:
            refuse("The concept operation is no longer dispatchable.")
        expected_owner_pid = fences.get("ownerPid")
        if expected_owner_pid is not None and int(operation["owner_pid"] or 0) != int(expected_owner_pid):
            refuse("The concept operation belongs to another worker.")
        expected_owner_start = fences.get("ownerStart")
        if expected_owner_start is not None and str(operation["owner_start"] or "") != str(expected_owner_start):
            refuse("The concept operation belongs to another runtime epoch.")
        expected_worker_token = fences.get("workerToken")
        if not expected_worker_token:
            # The send must NAME the worker that owns it: the token of
            # the run is the only identity that separates two workers
            # of one process.
            refuse("The send does not name the worker that owns it.")
        if str(operation["worker_token"] or "") != str(expected_worker_token):
            refuse("The concept operation belongs to another worker.")
        deadline = fences.get("deadlineMonotonicNs")
        if deadline is not None and time.monotonic_ns() > int(deadline):
            raise MediaTaskStoreError(
                "CONCEPT_OPERATION_EXPIRED", "The concept operation expired.", status=409
            )
        task_id = str(operation["task_id"])
        # The PERSISTED GRANT is the authority of every binding below.
        grant = json.loads(operation["grant_json"])
        binding = json.loads(operation["binding_json"])
        expected = grant.get("expectedInput") if isinstance(grant, dict) else None
        if not isinstance(expected, dict) or not expected:
            refuse("The grant of the operation carries no expected input.")
        if canonical_bytes(expected) != canonical_bytes(binding.get("expectedInput") or {}):
            refuse("The grant and the binding of the operation disagree.")
        # The SOURCE of the task is the one the grant names.
        row = self._conn.execute(
            "SELECT source_identity FROM media_tasks WHERE task_id=?", (task_id,)
        ).fetchone()
        if row is None or str(row["source_identity"]) != str(expected.get("sourceIdentity") or ""):
            refuse("The source of the task moved.")
        # The SEMANTIC ROW that the grant names carries the immutable
        # revision: the CURRENT task revision is a DIFFERENT row and it
        # never refuses a lawful send of a published generation.
        semantic = self._conn.execute(
            "SELECT task_revision FROM media_semantic_objects"
            " WHERE task_id=? AND generation_id=?",
            (task_id, str(expected.get("semanticGenerationId") or "")),
        ).fetchone()
        if semantic is None:
            refuse("The semantic generation of the operation is missing.")
        if int(semantic["task_revision"]) != int(expected.get("taskRevision") or 0):
            refuse("The semantic revision of the operation moved.")
        # The CURRENT head and its authority epoch are the ones the grant
        # names.
        head = self._head_row(task_id)
        if head is None or str(head["semantic_generation_id"]) != str(
            expected.get("semanticGenerationId") or ""
        ):
            refuse("The semantic head moved.")
        if int(head["authority_epoch"]) != int(grant.get("semanticAuthorityEpoch") or 0):
            refuse("The semantic authority epoch moved.")
        # The CURRENT source authority is the one the grant names.
        authority = self._conn.execute(
            "SELECT * FROM media_source_authority WHERE task_id=?", (task_id,)
        ).fetchone()
        if authority is None or str(authority["state"]) != "published":
            refuse("The source authority is no longer published.")
        if int(authority["authority_epoch"]) != int(grant.get("sourceAuthorityEpoch") or 0):
            refuse("The source authority epoch moved.")
        if str(authority["consent_policy_id"] or "") != str(grant.get("acquisitionPolicyId") or ""):
            refuse("The consent policy changed.")
        if int(authority["consent_policy_revision"] or 0) != int(
            grant.get("acquisitionPolicyRevision") or 0
        ):
            refuse("The consent policy revision changed.")
        # The PINNED RECIPIENT of the operation is the one the grant names.
        snapshot = json.loads(operation["recipient_snapshot_json"])
        granted = grant.get("recipient") if isinstance(grant, dict) else None
        if not isinstance(granted, dict) or canonical_bytes(snapshot) != canonical_bytes(granted):
            refuse("The pinned recipient and the grant disagree.")
        if str(snapshot.get("providerConfigSha256") or "") != str(intent["recipient_sha256"] or ""):
            refuse("The send intent carries another recipient.")
        # The REGISTERED ADAPTER of the acquisition is the adapter that
        # the grant names: a source that changed its adapter never
        # admits a send of the old one.
        if str(binding.get("sourceAdapterId") or "") != str(authority["adapter_id"] or ""):
            refuse("The acquisition adapter of the task changed.")
        # The TRUSTED LINEAGE of the intent is INITIALIZED and it carries
        # the PINNED RECIPIENT that the intent names.
        lineage = self._conn.execute(
            "SELECT state,recipient_json FROM media_provider_budget_lineages"
            " WHERE lineage_id=? AND task_id=?",
            (str(intent["lineage_id"]), task_id),
        ).fetchone()
        if lineage is None or str(lineage["state"]) != "initialized":
            refuse("The budget lineage of the send is not initialized.")
        if not lineage["recipient_json"]:
            refuse("The budget lineage of the send has no pinned recipient.")
        selected = self._selected_concept_recipient(task_id, json.loads(lineage["recipient_json"]))
        if selected is None or canonical_bytes(selected) != canonical_bytes(snapshot):
            refuse("The selected graph recipient and the intent disagree.")
        # The intent is bound to the ACTUAL request that was admitted.
        expected_request = fences.get("requestSha256")
        if expected_request is not None and str(intent["request_sha256"] or "") != str(
            expected_request
        ):
            refuse("The send intent carries another request.")
        expected_lineage = fences.get("lineageId")
        if expected_lineage is not None and str(intent["lineage_id"]) != str(expected_lineage):
            refuse("The send intent belongs to another lineage.")

    def _assert_send_intent_fences(
        self, intent: sqlite3.Row, fences: dict[str, Any]
    ) -> None:
        """Check the fences of ONE send intent, inside the transaction.

        The intent is the PERSISTED owner of the send: its phase, its
        worker, its lineage, its recipient and its request are proved
        before the irreversible append.
        """

        def refuse(message: str) -> None:
            raise MediaTaskStoreError("CONCEPT_STALE_BINDING", message, status=409)

        if str(intent["phase"]) != "prepared":
            refuse("The send intent was already admitted.")
        expected_owner_pid = fences.get("ownerPid")
        if expected_owner_pid is not None and int(intent["owner_pid"] or 0) != int(
            expected_owner_pid
        ):
            refuse("The send intent belongs to another worker.")
        expected_owner_start = fences.get("ownerStart")
        if expected_owner_start is not None and str(intent["owner_start"] or "") != str(
            expected_owner_start
        ):
            refuse("The send intent belongs to another runtime epoch.")
        expected_lineage = fences.get("lineageId")
        if expected_lineage is not None and str(intent["lineage_id"]) != str(expected_lineage):
            refuse("The send intent belongs to another lineage.")
        expected_recipient = fences.get("recipientSha256")
        if expected_recipient is not None and str(intent["recipient_sha256"] or "") != str(
            expected_recipient
        ):
            refuse("The send intent carries another recipient.")
        expected_request = fences.get("requestSha256")
        if expected_request is not None and str(intent["request_sha256"] or "") != str(
            expected_request
        ):
            refuse("The send intent carries another request.")
        # The PINNED RECIPIENT of the lineage is the one the intent
        # carries: an intent of another recipient never sends.
        lineage = self._conn.execute(
            "SELECT * FROM media_provider_budget_lineages WHERE task_id=? AND lineage_id=?",
            (intent["task_id"], intent["lineage_id"]),
        ).fetchone()
        if lineage is None or not lineage["recipient_json"]:
            refuse("The budget lineage of the intent has no pinned recipient.")
        pinned = json.loads(lineage["recipient_json"])
        if str(pinned.get("providerConfigSha256") or "") != str(intent["recipient_sha256"] or ""):
            refuse("The send intent carries another recipient.")

    def send_intent(self, intent_id: str) -> dict[str, Any] | None:
        """ONE send intent, when it exists."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_provider_send_intents WHERE intent_id=?",
                (intent_id,),
            ).fetchone()
            if row is None:
                return None
            return self._send_intent(row)

    def last_committed_intent(
        self, task_id: str, lineage_id: str
    ) -> dict[str, Any] | None:
        """The LAST committed send intent of ONE lineage.

        It is the WITNESS of the durable count: the committed intent
        sequence and the durable ledger count must agree before the next
        send is admitted.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_provider_send_intents"
                " WHERE task_id=? AND lineage_id=? AND admitted_sequence IS NOT NULL"
                " ORDER BY admitted_sequence DESC, created_at DESC LIMIT 1",
                (task_id, lineage_id),
            ).fetchone()
            return self._send_intent(row) if row is not None else None

    @staticmethod
    def _send_intent(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "intentId": row["intent_id"],
            "taskId": row["task_id"],
            "lineageId": row["lineage_id"],
            "purpose": row["purpose"],
            "operationId": row["operation_id"],
            "recipientSha256": row["recipient_sha256"],
            "requestSha256": row["request_sha256"],
            "phase": row["phase"],
            "admittedSequence": row["admitted_sequence"],
            "ownerPid": row["owner_pid"],
            "ownerStart": row["owner_start"],
            "receipt": json.loads(row["receipt_json"]) if row["receipt_json"] else None,
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    # ------------------------------------------------------------------
    # The durable concept graph state.
    # ------------------------------------------------------------------

    def concept_operation(self, operation_id: str) -> dict[str, Any] | None:
        """ONE concept operation, when it exists."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_concept_operations WHERE operation_id=?", (operation_id,)
            ).fetchone()
            if row is None:
                return None
            return self._concept_operation(row)

    def concept_operation_binding(
        self,
        task_id: str,
        operation_id: str,
        *,
        current: bool = False,
        finalizing_save_id: str | None = None,
    ) -> dict[str, Any]:
        """The COMPLETE binding snapshot of ONE operation.

        Every fact of the snapshot is read from the PERSISTED rows of
        the owners: the fresh operation and its task, its grant, the
        ORIGINAL source identity, adapter, policy, revision and epoch,
        the named semantic parent with the expected task revision, the
        catalog and the derivative, and the actual matching object and
        layout rows of any reference.

        The CURRENT mode additionally proves that the head of the task is
        the named semantic parent of the operation.  The HISTORICAL mode
        never demands the current head after a mere supersession and it
        never reads a Provider key.  A missing field is never an
        optional comparison.
        """

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_concept_operations WHERE operation_id=?", (operation_id,)
            ).fetchone()
            if row is None:
                raise MediaTaskStoreError(
                    "CONCEPT_OPERATION_NOT_FOUND",
                    "The concept operation is missing.",
                    status=404,
                )
            operation = self._concept_operation(row)
            if str(operation.get("taskId") or "") != str(task_id):
                raise MediaTaskStoreError(
                    "CONCEPT_OPERATION_NOT_FOUND",
                    "The concept operation belongs to another task.",
                    status=404,
                )
            if str(operation.get("grantState") or "") == "revoked":
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_REVOKED",
                    "The grant of the concept operation is revoked.",
                    status=410,
                )
            binding = operation.get("binding") or {}
            expected = binding.get("expectedInput") or {}
            grant = operation.get("grant") or {}
            if str(expected.get("taskId") or "") != str(task_id):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The operation belongs to another task.",
                    status=409,
                )
            authority_row = self._conn.execute(
                "SELECT * FROM media_source_authority WHERE task_id=?", (task_id,)
            ).fetchone()
            if authority_row is None or str(authority_row["state"] or "") != "published":
                raise MediaTaskStoreError(
                    "CONCEPT_SOURCE_NOT_ELIGIBLE",
                    "The source authority is no longer published.",
                    status=409,
                )
            if str(authority_row["source_identity"] or "") != str(
                expected.get("sourceIdentity") or ""
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The source identity of the operation moved.",
                    status=409,
                )
            if str(authority_row["adapter_id"] or "") != str(
                binding.get("sourceAdapterId") or ""
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The source adapter of the operation moved.",
                    status=409,
                )
            if str(authority_row["consent_policy_id"] or "") != str(
                grant.get("acquisitionPolicyId") or ""
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The consent policy of the operation moved.",
                    status=409,
                )
            if int(authority_row["consent_policy_revision"] or 0) != int(
                grant.get("acquisitionPolicyRevision") or 0
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The consent policy revision of the operation moved.",
                    status=409,
                )
            if int(authority_row["authority_epoch"] or 0) != int(
                grant.get("sourceAuthorityEpoch") or 0
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The source authority epoch of the operation moved.",
                    status=409,
                )
            semantic_row = self._conn.execute(
                "SELECT * FROM media_semantic_objects WHERE task_id=? AND generation_id=?",
                (task_id, str(expected.get("semanticGenerationId") or "")),
            ).fetchone()
            if semantic_row is None:
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The named semantic parent of the operation is missing.",
                    status=409,
                )
            if int(semantic_row["task_revision"] or 0) != int(
                expected.get("taskRevision") or 0
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The task revision of the operation moved.",
                    status=409,
                )
            if str(semantic_row["evidence_catalog_sha256"] or "") != str(
                expected.get("evidenceCatalogSha256") or ""
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The catalog of the operation moved.",
                    status=409,
                )
            if str(semantic_row["derivative_sha256"] or "") != str(
                expected.get("derivativeSha256") or ""
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The derivative of the operation moved.",
                    status=409,
                )
            head_row = self._head_row(task_id)
            if current:
                if head_row is None or str(head_row["semantic_generation_id"] or "") != str(
                    expected.get("semanticGenerationId") or ""
                ):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The semantic head of the task moved.",
                        status=409,
                    )
                if int(head_row["authority_epoch"] or 0) != int(
                    grant.get("semanticAuthorityEpoch") or 0
                ):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The semantic authority epoch of the operation moved.",
                        status=409,
                    )
            generation = str(operation.get("graphGenerationId") or "")
            if operation.get("state") == "published" and not generation:
                raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The published owner has no artifact.", status=409)
            obj = None
            layout_row = None
            if generation:
                object_row = self._conn.execute(
                    "SELECT * FROM media_concept_objects WHERE task_id=? AND graph_generation_id=?",
                    (task_id, generation),
                ).fetchone()
                if object_row is None:
                    # The published artifact of the operation VANISHED:
                    # the reference cannot be proved and the snapshot
                    # refuses with the frozen known code.  An absent row
                    # never supplies a reference and it never raises a
                    # TypeError.
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The published artifact of the operation is missing.",
                        status=409,
                    )
                obj = self._concept_object(object_row)
                owner_operation_id = str(obj.get("ownerOperationId") or "")
                install_intent = operation.get("installIntent") or {}
                allowed_owners = {str(operation.get("operationId") or "")}
                reused_owner_id = str(install_intent.get("reusedOwnerId") or "")
                if reused_owner_id:
                    allowed_owners.add(reused_owner_id)
                if owner_operation_id not in allowed_owners:
                    # A FOREIGN or a REPLACED owner never supplies the
                    # reference of this operation.
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The artifact of the operation belongs to another owner.",
                        status=409,
                    )
                if str(obj.get("semanticGenerationId") or "") != str(
                    expected.get("semanticGenerationId") or ""
                ):
                    # The NAMED semantic parent of the operation is the
                    # parent of the artifact.
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The semantic parent of the artifact moved.",
                        status=409,
                    )
                if str(obj.get("graphPayloadSha256") or "") != str(
                    operation.get("graphPayloadSha256") or ""
                ):
                    # The CONTENT identity of the artifact is the one of
                    # the operation: the generation id is derived from it.
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The payload digest of the artifact moved.",
                        status=409,
                    )
                if owner_operation_id == str(operation.get("operationId") or ""):
                    # The BYTE identity of the artifact belongs to THIS
                    # owner: a REUSED winner keeps its own bytes.
                    if str(obj.get("graphBytesSha256") or "") != str(
                        operation.get("graphBytesSha256") or ""
                    ):
                        raise MediaTaskStoreError(
                            "CONCEPT_STALE_BINDING",
                            "The byte digest of the artifact moved.",
                            status=409,
                        )
                if str(obj.get("visibility") or "") != "visible":
                    # The artifact of a published operation is VISIBLE: a
                    # suppressed or a replaced row never supplies a
                    # reference and it never leaves a half published
                    # document behind.
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The artifact of the operation is not visible.",
                        status=409,
                    )
                layout_row = self._conn.execute(
                    "SELECT * FROM media_concept_layouts WHERE task_id=? AND graph_generation_id=?",
                    (task_id, generation),
                ).fetchone()
                if layout_row is not None:
                    # The PAIRED layout is the pointer of a REAL save of
                    # THIS task and generation: its parent, its identity
                    # and its hash are the ones that the owner of the
                    # save committed.  The save must be COMPLETE and it
                    # must own the INSTALLED bytes of the pointer: a
                    # foreign, an orphaned or an unfinished row never
                    # supplies a reference.
                    owner_save = self._conn.execute(
                        "SELECT * FROM media_concept_layout_saves"
                        " WHERE task_id=? AND graph_generation_id=?"
                        " AND new_path=? AND new_hash=? AND new_reservation_id IS ?"
                        " AND (phase=? OR save_id=?)",
                        (
                            task_id,
                            generation,
                            str(layout_row["relative_path"] or ""),
                            str(layout_row["layout_payload_sha256"] or ""),
                            layout_row["storage_reservation_id"],
                            "complete",
                            finalizing_save_id,
                        ),
                    ).fetchone()
                    if owner_save is None:
                        raise MediaTaskStoreError(
                            "CONCEPT_STALE_BINDING",
                            "The layout of the artifact has no owning save.",
                            status=409,
                        )
                    if not self.concept_layout_install_matches(
                        self._concept_layout_save(owner_save), self._concept_layout(layout_row)
                    ):
                        raise MediaTaskStoreError(
                            "CONCEPT_STALE_BINDING",
                            "The installed bytes of the layout do not match its pointer.",
                            status=409,
                        )
            return {
                "operation": operation,
                "authority": dict(authority_row),
                "semantic": self._semantic_row(semantic_row),
                "head": (
                    {
                        "semanticGenerationId": str(head_row["semantic_generation_id"] or ""),
                        "authorityEpoch": int(head_row["authority_epoch"] or 0),
                    }
                    if head_row is not None
                    else None
                ),
                "object": obj,
                "layout": self._concept_layout(layout_row) if layout_row is not None else None,
                "save": (
                    self._concept_layout_save(owner_save)
                    if layout_row is not None
                    else None
                ),
                "generation": generation,
            }

    def concept_operation_for_slot(
        self, task_id: str, semantic_generation_id: str, policy_id: str
    ) -> dict[str, Any] | None:
        """The operation that owns the immutable slot of ONE semantic generation."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_concept_operations"
                " WHERE task_id=? AND semantic_generation_id=? AND policy_id=?",
                (task_id, semantic_generation_id, policy_id),
            ).fetchone()
            if row is None:
                return None
            return self._concept_operation(row)

    def concept_operation_for_key(self, task_id: str, idempotency_key: str) -> dict[str, Any] | None:
        """The operation that owns ONE idempotency key."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_concept_operations WHERE task_id=? AND idempotency_key=?",
                (task_id, idempotency_key),
            ).fetchone()
            if row is None:
                return None
            return self._concept_operation(row)

    def concept_operations_for_task(self, task_id: str) -> list[dict[str, Any]]:
        """The concept operations of ONE task."""

        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_concept_operations WHERE task_id=? ORDER BY created_at,operation_id",
                (task_id,),
            ).fetchall()
            return [self._concept_operation(row) for row in rows]

    def revoked_concept_tasks(self) -> list[str]:
        """The tasks whose PUBLISHED concept rows were revoked.

        The sweep of the startup reads the REVOKED published rows of
        the store and never the pending operations: a task whose revoked
        bytes are still owned is reconciled even when no operation is
        pending.
        """

        with self._lock:
            rows = self._conn.execute(
                "SELECT DISTINCT task_id FROM media_concept_objects WHERE visibility='revoked'"
                " UNION SELECT DISTINCT task_id FROM media_concept_layouts l"
                " WHERE EXISTS (SELECT 1 FROM media_concept_objects o"
                " WHERE o.task_id=l.task_id AND o.graph_generation_id=l.graph_generation_id"
                " AND o.visibility='revoked')"
                " ORDER BY task_id"
            ).fetchall()
            return [str(row["task_id"]) for row in rows]

    def create_concept_operation(self, **fields: Any) -> dict[str, Any]:
        """Claim ONE immutable slot and persist its operation."""

        operation, _created = self.claim_concept_operation(**fields)
        return operation

    def claim_concept_operation(
        self,
        *,
        expected_head_generation_id: str,
        expected_head_authority_epoch: int,
        expected_source_authority_epoch: int,
        expected_acquisition_policy_id: str,
        expected_acquisition_policy_revision: int,
        expected_adapter_id: str,
        expected_task_revision: int,
        expected_evidence_catalog_sha256: str,
        expected_derivative_sha256: str,
        live_journal_proof: Callable[[], Dict[str, Any]] | None = None,
        max_admitted_sequences: int,
        **fields: Any,
    ) -> tuple[dict[str, Any], bool]:
        """Claim ONE immutable slot ATOMICALLY and decide the replay.

        The idempotency key, the slot and the insertion are decided in ONE
        transaction: a canonical replay of the SAME request returns the
        existing operation and creates nothing, and any other claim of the
        SAME key or of the SAME slot is a conflict.  The decision never
        depends on a read that happened before the claim.
        """

        required = (
            "operation_id", "task_id", "semantic_generation_id", "policy_id",
            "idempotency_key", "request_sha256", "binding_json", "grant_json",
            "grant_state", "live_json", "recipient_snapshot_json", "input_sha256",
            "state", "counters_json",
        )
        missing = [name for name in required if fields.get(name) is None]
        if missing:
            raise ValueError(f"the concept operation is incomplete: {sorted(missing)}")
        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                existing_key = self._conn.execute(
                    "SELECT * FROM media_concept_operations WHERE task_id=? AND idempotency_key=?",
                    (fields["task_id"], fields["idempotency_key"]),
                ).fetchone()
                if existing_key is not None:
                    if str(existing_key["request_sha256"]) != str(fields["request_sha256"]):
                        raise MediaTaskStoreError(
                            "CONCEPT_OPERATION_CONFLICT",
                            "The idempotency key is bound to another request.",
                            status=409,
                        )
                    # The DUPLICATE that is decided INSIDE the claim
                    # runs the SAME authoritative source and grant
                    # checks as the replay of the service: a revoked
                    # grant never returns an operation and never
                    # returns a reference.
                    self._assert_replay_authority(existing_key)
                    operation = self._concept_operation(existing_key)
                    self._conn.execute("COMMIT")
                    return operation, False
                occupied = self._conn.execute(
                    "SELECT operation_id FROM media_concept_operations"
                    " WHERE task_id=? AND semantic_generation_id=? AND policy_id=?",
                    (fields["task_id"], fields["semantic_generation_id"], fields["policy_id"]),
                ).fetchone()
                if occupied is not None:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_CONFLICT",
                        "The semantic generation already owns a concept operation.",
                        status=409,
                    )
                self._assert_claim_facts(
                    task_id=str(fields["task_id"]),
                    expected_head_generation_id=expected_head_generation_id,
                    expected_head_authority_epoch=expected_head_authority_epoch,
                    expected_source_authority_epoch=expected_source_authority_epoch,
                    expected_acquisition_policy_id=expected_acquisition_policy_id,
                    expected_acquisition_policy_revision=expected_acquisition_policy_revision,
                    expected_adapter_id=expected_adapter_id,
                    expected_task_revision=expected_task_revision,
                    expected_evidence_catalog_sha256=expected_evidence_catalog_sha256,
                    expected_derivative_sha256=expected_derivative_sha256,
                    expected_recipient_json=str(fields["recipient_snapshot_json"]),
                    live_journal_proof=live_journal_proof,
                    max_admitted_sequences=max_admitted_sequences,
                )
                self._conn.execute(
                    "INSERT INTO media_concept_operations"
                    "(operation_id,task_id,semantic_generation_id,policy_id,idempotency_key,"
                    "request_sha256,binding_json,grant_json,grant_state,live_json,"
                    "recipient_snapshot_json,input_sha256,state,failure_code,cancel_requested,"
                    "owner_pid,owner_start,worker_token,worker_closed_at,transport_finality,"
                    "started_monotonic_ns,deadline_monotonic_ns,deadline_utc,staging_relative_path,"
                    "installation_phase,install_intent_json,graph_generation_id,graph_payload_sha256,"
                    "graph_bytes_sha256,receipt_json,receipt_sha256,storage_reservation_id,"
                    "cleanup_state,cleanup_facts_json,counters_json,created_at,updated_at,revoked_at)"
                    " VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,NULL,0,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,"
                    "NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,NULL,'pending',NULL,?,?,?,NULL)",
                    (
                        fields["operation_id"], fields["task_id"], fields["semantic_generation_id"],
                        fields["policy_id"], fields["idempotency_key"], fields["request_sha256"],
                        fields["binding_json"], fields["grant_json"], fields["grant_state"],
                        fields["live_json"], fields["recipient_snapshot_json"], fields["input_sha256"],
                        fields["state"], fields["counters_json"], now, now,
                    ),
                )
                self._conn.execute("COMMIT")
            except sqlite3.IntegrityError as error:
                self._conn.execute("ROLLBACK")
                raise MediaTaskStoreError(
                    "CONCEPT_OPERATION_CONFLICT",
                    "The concept slot or the idempotency key is already owned.",
                    status=409,
                ) from error
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_operation(fields["operation_id"]) or {}, True

    def _assert_claim_facts(
        self,
        *,
        task_id: str,
        expected_head_generation_id: str,
        expected_head_authority_epoch: int,
        expected_source_authority_epoch: int,
        expected_acquisition_policy_id: str,
        expected_acquisition_policy_revision: int,
        expected_adapter_id: str,
        expected_task_revision: int,
        expected_evidence_catalog_sha256: str,
        expected_derivative_sha256: str,
        expected_recipient_json: str,
        live_journal_proof: Callable[[], Dict[str, Any]] | None,
        max_admitted_sequences: int,
    ) -> None:
        """Recheck the CURRENT facts of ONE claim, inside its transaction.

        Every fact is compared with the PERSISTED row of its owner: the
        caller never supplies the value that decides the claim.
        """

        head = self._head_row(task_id)
        if head is None or str(head["semantic_generation_id"]) != str(expected_head_generation_id):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING", "The semantic head moved before the claim.", status=409
            )
        if int(head["authority_epoch"]) != int(expected_head_authority_epoch):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING",
                "The semantic authority epoch moved before the claim.",
                status=409,
            )
        authority = self._conn.execute(
            "SELECT * FROM media_source_authority WHERE task_id=?", (task_id,)
        ).fetchone()
        if authority is None or str(authority["state"]) != "published":
            raise MediaTaskStoreError(
                "CONCEPT_SOURCE_NOT_ELIGIBLE",
                "The source authority is no longer published.",
                status=409,
            )
        if int(authority["authority_epoch"]) != int(expected_source_authority_epoch):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING",
                "The source authority epoch moved before the claim.",
                status=409,
            )
        if str(authority["consent_policy_id"] or "") != str(expected_acquisition_policy_id):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING", "The consent policy changed before the claim.", status=409
            )
        if int(authority["consent_policy_revision"] or 0) != int(
            expected_acquisition_policy_revision
        ):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING",
                "The consent policy revision changed before the claim.",
                status=409,
            )
        if str(authority["adapter_id"] or "") != str(expected_adapter_id):
            raise MediaTaskStoreError(
                "CONCEPT_SOURCE_NOT_ELIGIBLE",
                "The acquisition adapter of the task changed before the claim.",
                status=409,
            )
        semantic = self._conn.execute(
            "SELECT * FROM media_semantic_objects WHERE task_id=? AND generation_id=?",
            (task_id, str(expected_head_generation_id)),
        ).fetchone()
        if semantic is None:
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING", "The named semantic generation is missing.", status=409
            )
        if int(semantic["task_revision"]) != int(expected_task_revision):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING",
                "The semantic revision moved before the claim.",
                status=409,
            )
        if str(semantic["evidence_catalog_sha256"]) != str(expected_evidence_catalog_sha256):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING", "The served catalog moved before the claim.", status=409
            )
        if str(semantic["derivative_sha256"]) != str(expected_derivative_sha256):
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING", "The served derivative moved before the claim.", status=409
            )
        # The PINNED RECIPIENT of the trusted lineage is the recipient
        # that the operation claims: a lineage that moved after the
        # capture never admits an operation of the old recipient.
        lineage = self._conn.execute(
            "SELECT recipient_json FROM media_provider_budget_lineages WHERE task_id=?",
            (task_id,),
        ).fetchone()
        if lineage is None or not lineage["recipient_json"]:
            raise MediaTaskStoreError(
                "CONCEPT_PROVIDER_UNAVAILABLE",
                "The task has no trusted budget lineage.",
                status=409,
            )
        selected = self._selected_concept_recipient(task_id, json.loads(lineage["recipient_json"]))
        claimed = canonical_bytes(json.loads(expected_recipient_json))
        if selected is None or canonical_bytes(selected) != claimed:
            raise MediaTaskStoreError(
                "CONCEPT_STALE_BINDING",
                "The pinned recipient of the lineage moved before the claim.",
                status=409,
            )
        admitted = self._conn.execute(
            "SELECT MAX(admitted_sequence) FROM media_provider_send_intents"
            " WHERE task_id=? AND admitted_sequence IS NOT NULL",
            (task_id,),
        ).fetchone()
        durable_count = int(admitted[0] or 0)
        if durable_count >= int(max_admitted_sequences):
            raise MediaTaskStoreError(
                "CONCEPT_BUDGET_EXHAUSTED",
                "The shared outbound allowance is exhausted.",
                status=409,
            )
        witness = self._conn.execute(
            "SELECT intent_id FROM media_provider_send_intents"
            " WHERE task_id=? AND admitted_sequence IS NOT NULL"
            " ORDER BY admitted_sequence DESC, created_at DESC LIMIT 1",
            (task_id,),
        ).fetchone()
        witness_intent_id = str((witness["intent_id"] if witness is not None else "") or "")
        # The LIVE journal of the task proves the SAME count and the SAME
        # last admitted intent: the proof is read INSIDE this
        # transaction and under the journal lock, and an earlier read is
        # never accepted as the live proof.
        if not callable(live_journal_proof):
            raise MediaTaskStoreError(
                "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                "The claim must prove the durable outbound ledger.",
                status=409,
            )
        try:
            live = dict(live_journal_proof() or {})
        except Exception as error:  # noqa: BLE001 - an unproved ledger is a refusal
            raise MediaTaskStoreError(
                "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                "The durable outbound ledger could not be proved.",
                status=409,
            ) from error
        if int(live.get("count") or 0) != durable_count:
            raise MediaTaskStoreError(
                "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                "The durable ledger and its committed witness disagree.",
                status=409,
            )
        if str(live.get("lastIntentId") or "") != witness_intent_id:
            raise MediaTaskStoreError(
                "CONCEPT_ATTEMPT_JOURNAL_INVALID",
                "The durable ledger and its committed witness disagree.",
                status=409,
            )
        # The TRUSTED LINEAGE of the task carries its PINNED RECIPIENT.
        lineage = self._conn.execute(
            "SELECT state,recipient_json FROM media_provider_budget_lineages"
            " WHERE task_id=?",
            (task_id,),
        ).fetchone()
        if lineage is None or not lineage["recipient_json"]:
            raise MediaTaskStoreError(
                "CONCEPT_PROVIDER_UNAVAILABLE",
                "The task has no trusted budget lineage.",
                status=409,
            )

    def _assert_replay_authority(self, operation: sqlite3.Row) -> None:
        """The AUTHORITATIVE source and grant checks of ONE duplicate.

        A duplicate that is decided INSIDE the claim transaction runs the
        same checks as the replay of the service: a revoked grant and a
        source that is no longer the published owner never return an
        operation and never return a reference of it.
        """

        if str(operation["grant_state"]) == "revoked":
            raise MediaTaskStoreError(
                "CONCEPT_GRAPH_REVOKED",
                "The grant of the concept operation is revoked.",
                status=410,
            )
        authority = self._conn.execute(
            "SELECT state FROM media_source_authority WHERE task_id=? AND state='published'",
            (str(operation["task_id"]),),
        ).fetchone()
        if authority is None:
            raise MediaTaskStoreError(
                "CONCEPT_SOURCE_NOT_ELIGIBLE",
                "The source authority of the task is no longer published.",
                status=409,
            )

    def update_concept_operation(self, operation_id: str, **fields: Any) -> dict[str, Any]:
        """Update the durable state of ONE concept operation."""

        allowed = {
            "state", "failure_code", "cancel_requested", "owner_pid", "owner_start",
            "worker_token", "worker_closed_at", "transport_finality", "started_monotonic_ns",
            "deadline_monotonic_ns", "deadline_utc", "staging_relative_path",
            "installation_phase", "install_intent_json", "graph_generation_id",
            "graph_payload_sha256", "graph_bytes_sha256", "receipt_json", "receipt_sha256",
            "storage_reservation_id", "cleanup_state", "cleanup_facts_json", "counters_json",
            "grant_state", "grant_json", "live_json", "revoked_at",
        }
        unknown = sorted(set(fields) - allowed)
        if unknown:
            raise ValueError(f"unknown concept operation fields: {unknown}")
        if not fields:
            return self.concept_operation(operation_id) or {}
        assignments = ",".join(f"{name}=?" for name in fields)
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                updated = self._conn.execute(
                    f"UPDATE media_concept_operations SET {assignments},updated_at=? WHERE operation_id=?",
                    (*fields.values(), utc_now(), operation_id),
                )
                if updated.rowcount != 1:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_NOT_FOUND", "The concept operation is missing.", status=404,
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_operation(operation_id) or {}

    def refine_concept_transport_finality(
        self,
        operation_id: str,
        *,
        intent_id: str,
        worker_token: str,
        finality: str,
    ) -> bool:
        """Refine the UNKNOWN finality of ONE send with an EXACT CAS.

        The owner, the intent and the UNKNOWN finality are compared in
        ONE transaction: a late fact of an old send never overwrites a
        newer owner, never resurrects a terminal intent and never
        overwrites a published terminal receipt.  It reports whether the
        refinement happened.
        """

        if finality not in {"closed", "unknown", "not_started"}:
            raise ValueError("Invalid concept transport finality")
        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                operation = self._conn.execute(
                    "SELECT state,worker_token,transport_finality"
                    " FROM media_concept_operations WHERE operation_id=?",
                    (operation_id,),
                ).fetchone()
                if operation is None:
                    self._conn.execute("ROLLBACK")
                    return False
                if str(operation["worker_token"] or "") != str(worker_token):
                    # A NEWER owner has the operation: the late facts of
                    # the old send are never written over it.
                    self._conn.execute("ROLLBACK")
                    return False
                if str(operation["state"] or "") == "published":
                    # A published terminal receipt is never overwritten.
                    self._conn.execute("ROLLBACK")
                    return False
                if str(operation["transport_finality"] or "") not in {"", "unknown"}:
                    # The finality is already known: the late fact
                    # refines nothing.
                    self._conn.execute("ROLLBACK")
                    return False
                intent = self._conn.execute(
                    "SELECT operation_id,phase FROM media_provider_send_intents"
                    " WHERE intent_id=?",
                    (intent_id,),
                ).fetchone()
                if intent is None or str(intent["operation_id"] or "") != str(operation_id):
                    # The intent is not the one of THIS send.
                    self._conn.execute("ROLLBACK")
                    return False
                if str(intent["phase"] or "") == "terminal":
                    # A terminal intent is never resurrected.
                    self._conn.execute("ROLLBACK")
                    return False
                updated = self._conn.execute(
                    "UPDATE media_concept_operations SET transport_finality=?,updated_at=?"
                    " WHERE operation_id=? AND worker_token=? AND state!=?"
                    " AND (transport_finality IS NULL OR transport_finality=? OR transport_finality=?)",
                    (
                        finality,
                        now,
                        operation_id,
                        str(worker_token),
                        "published",
                        "",
                        "unknown",
                    ),
                )
                if updated.rowcount != 1:
                    self._conn.execute("ROLLBACK")
                    return False
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return True

    def close_concept_operation_owner(
        self, operation_id: str, *, finality: str, worker_closed_at: str,
        expected_worker_token: str | None = None,
    ) -> dict[str, Any]:
        """Record the CLOSE of the OWNER of ONE operation.

        The finality is written ONLY while it is still unknown: the late
        proof of a child that outlived the bounded close refines it and
        the completion of the handler never downgrades it.  The close of
        the worker is always recorded.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                updated = self._conn.execute(
                    "UPDATE media_concept_operations SET"
                    " transport_finality=CASE WHEN transport_finality IS NULL"
                    "   OR transport_finality=? OR transport_finality=? THEN ?"
                    "   ELSE transport_finality END,"
                    " worker_closed_at=?,updated_at=? WHERE operation_id=?"
                    " AND (? IS NULL OR worker_token=?)",
                    ("", "unknown", finality, worker_closed_at, now, operation_id, expected_worker_token, expected_worker_token),
                )
                if updated.rowcount != 1:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_NOT_FOUND",
                        "The concept operation is missing.",
                        status=404,
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_operation(operation_id) or {}

    def fail_concept_operation(
        self,
        operation_id: str,
        *,
        failure_code: str,
        counters_json: str | None = None,
        cleanup_state: str | None = None,
        receipt_json: str | None = None,
        receipt_sha256: str | None = None,
        transport_finality: str | None = None,
        expected_worker_token: str | None = None,
        expected_intent_id: str | None = None,
    ) -> dict[str, Any] | None:
        """FAIL ONE operation with a TERMINAL PRESERVING compare and swap.

        A published, an already failed or an already cancelled operation
        keeps its state: a late failure never overwrites a terminal fact
        and never drops the receipt of a finished send.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                current = self._conn.execute(
                    "SELECT * FROM media_concept_operations WHERE operation_id=?", (operation_id,)
                ).fetchone()
                if current is None:
                    raise MediaTaskStoreError("CONCEPT_OPERATION_NOT_FOUND", "The concept operation is missing.", status=404)
                matched = current["worker_token"] == expected_worker_token
                if expected_intent_id is not None:
                    matched = matched and self._conn.execute(
                        "SELECT 1 FROM media_provider_send_intents WHERE intent_id=? AND operation_id=?"
                        " AND owner_pid IS ? AND owner_start IS ?",
                        (expected_intent_id, operation_id, current["owner_pid"], current["owner_start"]),
                    ).fetchone() is not None
                if not matched or current["state"] == "published":
                    self._conn.execute("COMMIT")
                    return self._concept_operation(current)
                failed = self._conn.execute(
                    "UPDATE media_concept_operations SET"
                    " state=CASE WHEN state IN ('published','failed','cancelled')"
                    "           THEN state ELSE 'failed' END,"
                    " failure_code=CASE WHEN state IN ('published','failed','cancelled')"
                    "           THEN failure_code ELSE ? END,"
                    " cleanup_state=CASE WHEN state IN ('published','failed','cancelled')"
                    "           THEN cleanup_state ELSE COALESCE(?,cleanup_state) END,"
                    " updated_at=?,"
                    " counters_json=CASE WHEN state IN (?,?,?) AND receipt_json IS NOT NULL"
                    "           THEN counters_json ELSE COALESCE(?,counters_json) END,"
                    " receipt_json=CASE WHEN receipt_json IS NULL"
                    "           THEN ? ELSE receipt_json END,"
                    " receipt_sha256=CASE WHEN receipt_sha256 IS NULL"
                    "           THEN ? ELSE receipt_sha256 END,"
                    " transport_finality=CASE WHEN transport_finality IS NULL"
                    "    OR transport_finality=? OR transport_finality=?"
                    "   THEN COALESCE(?,transport_finality) ELSE transport_finality END"
                    " WHERE operation_id=?",
                    (
                        failure_code,
                        cleanup_state,
                        now,
                        "published", "failed", "cancelled", counters_json,
                        receipt_json, receipt_sha256,
                        "", "unknown", transport_finality, operation_id,
                    ),
                )
                if failed.rowcount != 1:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_NOT_FOUND",
                        "The concept operation is missing.",
                        status=404,
                    )
                if expected_intent_id is not None and receipt_json is not None:
                    # The same validated failure audit becomes durable on both
                    # owners, including cancellation, before either can recover.
                    audit = self._conn.execute(
                        "SELECT receipt_json FROM media_concept_operations WHERE operation_id=?",
                        (operation_id,),
                    ).fetchone()["receipt_json"]
                    receipt = json.loads(audit)
                    if receipt.get("intentId") != expected_intent_id or receipt.get("operationId") != operation_id:
                        raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The send receipt belongs to another intent.", status=409)
                    no_entry = receipt.get("httpAttempts") == 0 and receipt.get("transportFinality") == "not_started"
                    intent = self._conn.execute(
                        "SELECT phase FROM media_provider_send_intents WHERE intent_id=?",
                        (expected_intent_id,),
                    ).fetchone()
                    if intent["phase"] == "prepared" and not no_entry:
                        raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The prepared intent lacks no-entry proof.", status=409)
                    self._conn.execute(
                        "UPDATE media_provider_send_intents SET phase=?,receipt_json=?,updated_at=?"
                        " WHERE intent_id=? AND operation_id=? AND phase IN ('prepared','admitted','dispatching')",
                        ("terminal" if receipt.get("transportFinality") in {"closed", "not_started"} else "uncertain",
                         audit, now, expected_intent_id, operation_id),
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_operation(operation_id)

    def close_operation_send_intents(
        self,
        operation_id: str,
        *,
        phase: str,
        receipt_json: str | None = None,
        expected_worker_token: str | None = None,
    ) -> int:
        """Close the OPEN send intents of ONE operation.

        The intents of a concept operation are linked by their operation
        id: the synthesis intents of the same lineage are never touched
        by the close of a graph.
        """

        if phase not in {"terminal", "uncertain"}:
            raise ValueError("Invalid send intent phase")
        now = utc_now()
        if not expected_worker_token:
            return 0
        with self._lock, self._conn:
            closed = self._conn.execute(
                "UPDATE media_provider_send_intents SET phase=?,"
                "receipt_json=COALESCE(?,receipt_json),updated_at=?"
                " WHERE operation_id=? AND phase IN ('admitted','dispatching')"
                " AND EXISTS (SELECT 1 FROM media_concept_operations o WHERE o.operation_id=?"
                " AND o.worker_token=? AND o.owner_pid IS media_provider_send_intents.owner_pid"
                " AND o.owner_start IS media_provider_send_intents.owner_start)",
                (phase, receipt_json, now, operation_id, operation_id, expected_worker_token),
            )
            return int(closed.rowcount or 0)

    @staticmethod
    def _concept_operation(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "operationId": row["operation_id"],
            "taskId": row["task_id"],
            "semanticGenerationId": row["semantic_generation_id"],
            "policyId": row["policy_id"],
            "idempotencyKey": row["idempotency_key"],
            "requestSha256": row["request_sha256"],
            "binding": json.loads(row["binding_json"]),
            "grant": json.loads(row["grant_json"]),
            "grantState": row["grant_state"],
            "live": json.loads(row["live_json"]),
            "recipientSnapshot": json.loads(row["recipient_snapshot_json"]),
            "inputSha256": row["input_sha256"],
            "state": row["state"],
            "failureCode": row["failure_code"],
            "cancelRequested": bool(row["cancel_requested"]),
            "ownerPid": row["owner_pid"],
            "ownerStart": row["owner_start"],
            "workerToken": row["worker_token"],
            "workerClosedAt": row["worker_closed_at"],
            "transportFinality": row["transport_finality"],
            "startedMonotonicNs": row["started_monotonic_ns"],
            "deadlineMonotonicNs": row["deadline_monotonic_ns"],
            "deadlineUtc": row["deadline_utc"],
            "stagingRelativePath": row["staging_relative_path"],
            "installationPhase": row["installation_phase"],
            "installIntent": json.loads(row["install_intent_json"]) if row["install_intent_json"] else None,
            "graphGenerationId": row["graph_generation_id"],
            "graphPayloadSha256": row["graph_payload_sha256"],
            "graphBytesSha256": row["graph_bytes_sha256"],
            "receipt": json.loads(row["receipt_json"]) if row["receipt_json"] else None,
            "receiptSha256": row["receipt_sha256"],
            "storageReservationId": row["storage_reservation_id"],
            "cleanupState": row["cleanup_state"],
            "cleanupFacts": json.loads(row["cleanup_facts_json"]) if row["cleanup_facts_json"] else None,
            "counters": json.loads(row["counters_json"]),
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
            "revokedAt": row["revoked_at"],
        }

    def concept_object(self, task_id: str, graph_generation_id: str) -> dict[str, Any] | None:
        """ONE published concept object, when it exists."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_concept_objects WHERE task_id=? AND graph_generation_id=?",
                (task_id, graph_generation_id),
            ).fetchone()
            if row is None:
                return None
            return self._concept_object(row)

    def concept_objects(self, task_id: str) -> list[dict[str, Any]]:
        """The concept objects of ONE task."""

        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_concept_objects WHERE task_id=? ORDER BY created_at,graph_generation_id",
                (task_id,),
            ).fetchall()
            return [self._concept_object(row) for row in rows]

    @contextmanager
    def concept_reply_fence(self):
        """The READ ONLY owner fence of ONE public concept reply.

        The reply of the concept surface is materialized INSIDE this
        fence: the rows that answer it cannot move while the answer is
        read and serialized, and the transaction ends BEFORE the answer
        is sent.  No network and no transport happen under the fence.
        """

        with self._lock:
            self._conn.execute("BEGIN DEFERRED")
            try:
                yield self._conn
            except Exception:
                try:
                    self._conn.execute("ROLLBACK")
                except sqlite3.OperationalError:
                    # The transaction is already gone: the refusal of the
                    # reply is the real error and it is never masked.
                    pass
                raise
            else:
                self._conn.execute("COMMIT")

    @contextmanager
    def concept_read_fence(self, task_id: str, graph_generation_id: str):
        """The SERIALIZED authority fence of ONE artifact read.

        The authority rows and the owned file read of the response share
        ONE fence: the grant, the source, the policy, the epoch, the
        catalog and the parent cannot move while the answer is
        materialized.  The fence is a FROZEN store transaction: the
        authority that answers the read is the authority of the read.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                row = self._conn.execute(
                    "SELECT * FROM media_concept_objects WHERE task_id=? AND graph_generation_id=?",
                    (task_id, graph_generation_id),
                ).fetchone()
                if row is None:
                    yield None, None, None
                    return
                operation = self._conn.execute(
                    "SELECT * FROM media_concept_operations WHERE operation_id=?",
                    (row["owner_operation_id"],),
                ).fetchone()
                authority = self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE task_id=?", (task_id,)
                ).fetchone()
                yield self._concept_object(row), operation, authority
            finally:
                self._conn.execute("COMMIT")

    @staticmethod
    def _concept_object(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "taskId": row["task_id"],
            "graphGenerationId": row["graph_generation_id"],
            "semanticGenerationId": row["semantic_generation_id"],
            "ownerOperationId": row["owner_operation_id"],
            "graphPayloadSha256": row["graph_payload_sha256"],
            "graphBytesSha256": row["graph_bytes_sha256"],
            "relativePath": row["relative_path"],
            "byteLength": row["byte_length"],
            "storageReservationId": row["storage_reservation_id"],
            "visibility": row["visibility"],
            "revokedAt": row["revoked_at"],
            "createdAt": row["created_at"],
        }

    def commit_concept_object(
        self, *, task_id: str, graph_generation_id: str, semantic_generation_id: str,
        owner_operation_id: str, graph_payload_sha256: str, graph_bytes_sha256: str,
        relative_path: str, byte_length: int, storage_reservation_id: str | None,
        counters_json: str, receipt_json: str, receipt_sha256: str,
        installation_phase: str = "complete", ownership: str = "owned",
    ) -> dict[str, Any]:
        """Publish ONE immutable concept object and close its operation.

        The object is published INSIDE the transaction that re-checks the
        current state: a revoked, a cancelled or a moved operation never
        becomes visible, and a REUSED generation is never overwritten.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                operation = self._conn.execute(
                    "SELECT * FROM media_concept_operations WHERE operation_id=?",
                    (owner_operation_id,),
                ).fetchone()
                if operation is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_NOT_FOUND", "The concept operation is unknown.", status=409
                    )
                if str(operation["grant_state"]) == "revoked":
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_REVOKED", "The grant of the operation is revoked.", status=410
                    )
                if int(operation["cancel_requested"] or 0) != 0:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_CONFLICT", "The concept operation was cancelled.", status=409
                    )
                if str(operation["semantic_generation_id"]) != str(semantic_generation_id):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING", "The semantic generation of the operation moved.", status=409
                    )
                # The FINAL compare and swap: the CURRENT head and the
                # CURRENT source authority must still be the ones the
                # operation was admitted against, so a moved epoch never
                # becomes a visible artifact.
                head = self._head_row(task_id)
                if head is None or str(head["semantic_generation_id"]) != str(
                    semantic_generation_id
                ):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING", "The semantic head moved before the publication.", status=409
                    )
                grant = json.loads(operation["grant_json"])
                if int(head["authority_epoch"]) != int(grant.get("semanticAuthorityEpoch") or 0):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The semantic authority epoch moved before the publication.",
                        status=409,
                    )
                authority = self._conn.execute(
                    "SELECT * FROM media_source_authority WHERE task_id=?", (task_id,)
                ).fetchone()
                if authority is None or str(authority["state"]) != "published":
                    raise MediaTaskStoreError(
                        "CONCEPT_SOURCE_NOT_ELIGIBLE",
                        "The source authority is no longer published.",
                        status=409,
                    )
                if int(authority["authority_epoch"]) != int(grant.get("sourceAuthorityEpoch") or 0):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The source authority epoch moved before the publication.",
                        status=409,
                    )
                if json.loads(operation["live_json"]).get("strictGraphTransport") is True:
                    selected = self.concept_recipient(task_id)
                    if selected is None or canonical_bytes(selected) != canonical_bytes(json.loads(operation["recipient_snapshot_json"])):
                        raise MediaTaskStoreError(
                            "CONCEPT_STALE_BINDING", "The selected graph recipient moved before publication.", status=409
                        )
                existing = self._conn.execute(
                    "SELECT graph_payload_sha256,owner_operation_id,relative_path"
                    " FROM media_concept_objects"
                    " WHERE task_id=? AND graph_generation_id=?",
                    (task_id, graph_generation_id),
                ).fetchone()
                if existing is not None:
                    if (
                        ownership != "reused"
                        or str(existing["graph_payload_sha256"]) != str(graph_payload_sha256)
                    ):
                        # A REUSED generation is never overwritten and
                        # an UNEXPECTED target is never adopted: the
                        # first immutable object stays the truth.
                        raise MediaTaskStoreError(
                            "CONCEPT_OPERATION_CONFLICT",
                            "The concept generation is already owned.",
                            status=409,
                        )
                    # The REUSED winner keeps its own row, its own bytes
                    # and its own charge: this operation adopts it.
                else:
                    if ownership == "reused":
                        # The REUSED winner VANISHED before the compare
                        # and swap: a vanished winner is never adopted
                        # and a fresh row never replaces it.
                        raise MediaTaskStoreError(
                            "CONCEPT_OPERATION_CONFLICT",
                            "The reused winner of the generation disappeared.",
                            status=409,
                        )
                    self._conn.execute(
                        "INSERT INTO media_concept_objects"
                        "(task_id,graph_generation_id,semantic_generation_id,owner_operation_id,"
                        "graph_payload_sha256,graph_bytes_sha256,relative_path,byte_length,"
                        "storage_reservation_id,visibility,revoked_at,created_at)"
                        " VALUES (?,?,?,?,?,?,?,?,?,'visible',NULL,?)",
                        (
                            task_id, graph_generation_id, semantic_generation_id, owner_operation_id,
                            graph_payload_sha256, graph_bytes_sha256, relative_path, byte_length,
                            storage_reservation_id, now,
                        ),
                    )
                self._conn.execute(
                    "UPDATE media_concept_operations SET graph_generation_id=?,graph_payload_sha256=?,"
                    "graph_bytes_sha256=?,state='published',updated_at=?,counters_json=?,"
                    "receipt_json=?,receipt_sha256=?,cleanup_state='complete',"
                    "installation_phase=?"
                    " WHERE operation_id=?",
                    (
                        graph_generation_id, graph_payload_sha256, graph_bytes_sha256, now,
                        counters_json, receipt_json, receipt_sha256, installation_phase,
                        owner_operation_id,
                    ),
                )
                self._conn.execute("COMMIT")
            except sqlite3.IntegrityError as error:
                self._conn.execute("ROLLBACK")
                raise MediaTaskStoreError(
                    "CONCEPT_OPERATION_CONFLICT",
                    "The concept generation is already owned.",
                    status=409,
                ) from error
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_object(task_id, graph_generation_id) or {}

    def concept_layout(self, task_id: str, graph_generation_id: str) -> dict[str, Any] | None:
        """The saved layout of ONE graph generation, when it exists."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_concept_layouts WHERE task_id=? AND graph_generation_id=?",
                (task_id, graph_generation_id),
            ).fetchone()
            if row is None:
                return None
            return self._concept_layout(row)

    def concept_layouts(self, task_id: str) -> list[dict[str, Any]]:
        """The saved layouts of ONE task."""

        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_concept_layouts WHERE task_id=?"
                " ORDER BY updated_at,graph_generation_id",
                (task_id,),
            ).fetchall()
            return [self._concept_layout(row) for row in rows]

    def prove_concept_revocation(
        self, task_id: str, operation_id: str, graph_generation_id: str
    ) -> dict[str, Any]:
        """The PURE proof of ONE revoked generation cleanup.

        It is a READER: it never opens a transaction and it never
        mutates, so it may be called INSIDE the cleanup fence of the
        owner.  It re-reads and re-proves, for the EXACT revoked
        generation: the revoked object and its owner operation, the
        named semantic parent, the paired layout with its COMPLETE
        owning save, the paths, the digests and the reservations, and
        the absence of an unfinished layout save.

        A stale, a foreign, a reused or an unknown proof is REFUSED
        here, BEFORE any filesystem effect: a proven installation alone
        is never a lifecycle permission.
        """

        with self._lock:
            object_row = self._conn.execute(
                "SELECT * FROM media_concept_objects"
                " WHERE task_id=? AND graph_generation_id=?",
                (task_id, graph_generation_id),
            ).fetchone()
            if object_row is None:
                raise MediaTaskStoreError(
                    "CONCEPT_GRAPH_NOT_FOUND", "The concept generation is unknown.", status=404
                )
            if str(object_row["visibility"] or "") != "revoked":
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The concept generation is not revoked.",
                    status=409,
                )
            if str(object_row["owner_operation_id"] or "") != str(operation_id):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The concept generation belongs to another owner.",
                    status=409,
                )
            operation_row = self._conn.execute(
                "SELECT * FROM media_concept_operations WHERE operation_id=?",
                (operation_id,),
            ).fetchone()
            if operation_row is None:
                raise MediaTaskStoreError(
                    "CONCEPT_OPERATION_NOT_FOUND",
                    "The concept operation is missing.",
                    status=404,
                )
            if str(operation_row["task_id"] or "") != str(task_id):
                raise MediaTaskStoreError(
                    "CONCEPT_OPERATION_NOT_FOUND",
                    "The concept operation belongs to another task.",
                    status=404,
                )
            if str(operation_row["grant_state"] or "") != "revoked":
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The grant of the concept operation is not revoked.",
                    status=409,
                )
            if str(operation_row["graph_generation_id"] or "") != str(graph_generation_id):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The generation of the concept operation moved.",
                    status=409,
                )
            if str(object_row["semantic_generation_id"] or "") != str(
                operation_row["semantic_generation_id"] or ""
            ):
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "The semantic parent of the concept generation moved.",
                    status=409,
                )
            install = json.loads(operation_row["install_intent_json"] or "{}")
            if (
                object_row["graph_bytes_sha256"] != operation_row["graph_bytes_sha256"]
                or object_row["graph_payload_sha256"] != operation_row["graph_payload_sha256"]
                or object_row["relative_path"] != install.get("finalPath")
                or object_row["graph_bytes_sha256"] != install.get("byteSha256")
                or object_row["storage_reservation_id"] != install.get("reservationId")
                or object_row["storage_reservation_id"] != operation_row["storage_reservation_id"]
                or install.get("ownership") != "owned"
                or install.get("taskId") != task_id
                or install.get("ownerId") != operation_id
                or install.get("ownerKind") != "graph"
                or install.get("byteLength") != object_row["byte_length"]
            ):
                raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The revoked artifact installation identity changed.", status=409)
            unfinished = self._conn.execute(
                "SELECT 1 FROM media_concept_layout_saves s"
                " WHERE s.task_id=? AND s.graph_generation_id=? AND s.phase<>?",
                (task_id, graph_generation_id, "complete"),
            ).fetchone()
            if unfinished is not None:
                raise MediaTaskStoreError(
                    "CONCEPT_STALE_BINDING",
                    "An unfinished layout save still owns the generation.",
                    status=409,
                )
            layout_row = self._conn.execute(
                "SELECT * FROM media_concept_layouts WHERE task_id=? AND graph_generation_id=?",
                (task_id, graph_generation_id),
            ).fetchone()
            owner_save = None
            layout_proven = True
            if layout_row is not None:
                owner_save = self._conn.execute(
                    "SELECT * FROM media_concept_layout_saves"
                    " WHERE task_id=? AND graph_generation_id=? AND new_path=? AND new_hash=?"
                    " AND new_reservation_id IS ? AND phase=?",
                    (
                        task_id,
                        graph_generation_id,
                        str(layout_row["relative_path"] or ""),
                        str(layout_row["layout_payload_sha256"] or ""),
                        layout_row["storage_reservation_id"],
                        "complete",
                    ),
                ).fetchone()
                if owner_save is None:
                    # The PAIRED layout has NO complete owning save: its
                    # own proof is absent and it is never collected.  The
                    # proof of the GRAPH is a different proof and it
                    # still settles.
                    layout_proven = False
                else:
                    install_intent = (
                        json.loads(owner_save["install_intent_json"])
                        if owner_save["install_intent_json"]
                        else {}
                    )
                    if not self.concept_layout_install_matches(
                        self._concept_layout_save(owner_save), self._concept_layout(layout_row)
                    ):
                        layout_proven = False
            return {
                "object": self._concept_object(object_row),
                "operation": self._concept_operation(operation_row),
                "layout": (
                    self._concept_layout(layout_row)
                    if (layout_row is not None and layout_proven)
                    else None
                ),
                "save": (
                    self._concept_layout_save(owner_save)
                    if (owner_save is not None and layout_proven)
                    else None
                ),
                "layoutProven": bool(layout_proven),
                "unprovenLayout": (
                    self._concept_layout(layout_row)
                    if (layout_row is not None and not layout_proven)
                    else None
                ),
            }

    @contextmanager
    def concept_cleanup_fence(self, task_id: str, operation_id: str, graph_generation_id: str):
        """The OWNING fence of ONE revoked generation cleanup.

        The exact proof of the generation is re-read and re-proved
        INSIDE the transaction that owns it and the bounded owned unlink
        and the absence check happen WHILE that ownership is fenced.
        No capacity call is ever made under this transaction: the
        capacity owner has its own lock and its own journal.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                yield self.prove_concept_revocation(
                    task_id, operation_id, graph_generation_id
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    @contextmanager
    def concept_operation_cleanup_fence(self, expected: dict[str, Any]):
        """Serialize unfinished-byte effects against the exact observed owner."""
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                current = self.concept_operation(str(expected["operationId"]))
                if current != expected:
                    raise MediaTaskStoreError("CONCEPT_OPERATION_CONFLICT", "The cleanup owner changed.", status=409)
                yield current
                if current["state"] not in {"published", "failed", "cancelled"}:
                    self._conn.execute(
                        "UPDATE media_concept_operations SET state='failed',failure_code=? WHERE operation_id=?",
                        ("CONCEPT_OPERATION_EXPIRED", current["operationId"]),
                    )
                    current["state"] = "failed"
                    current["failureCode"] = "CONCEPT_OPERATION_EXPIRED"
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def settle_concept_operation_cleanup(self, expected: dict[str, Any], cleanup_state: str) -> bool:
        with self._lock, self._conn:
            current = self.concept_operation(str(expected["operationId"]))
            if current is None or any(current.get(k) != expected.get(k) for k in (
                "state", "workerToken", "ownerPid", "ownerStart", "installIntent", "storageReservationId", "stagingRelativePath"
            )):
                return False
            self._conn.execute(
                "UPDATE media_concept_operations SET cleanup_state=?,updated_at=? WHERE operation_id=?",
                (cleanup_state, utc_now(), current["operationId"]),
            )
            return True

    def purge_concept_task(
        self, task_id: str, proofs: list[dict[str, Any]] | None = None
    ) -> int:
        """Remove the PROVEN rows of ONE purged task.

        The graph and the layout rows are removed only after their bytes
        and their charges are settled, so the exact postpurge reads are
        404 and never a permanent 410 of a row that no longer exists.

        The OPERATION, grant and send AUDIT of the task persists: the
        replay of a revoked operation stays 410 and never becomes a
        missing row.  An unfinished layout save keeps its files and its
        owner: its generation is never purged.

        The proofs are the EXPLICIT verified generations of the cleanup:
        the generation, the path, the hash and the reservation that were
        proved settled.  The purge never reselects the revoked ids of the
        task: a replaced or a mismatched proof retains its row.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                deleted_rows = 0
                for proof in proofs or []:
                    if proof.get("bytesAbsent") is not True or proof.get("capacityReleased") is not True:
                        continue
                    generation = str(proof.get("generation") or "")
                    if not generation:
                        continue
                    # The SAME rows and the SAME revoked identity are
                    # rechecked INSIDE the owning transaction.
                    obj = self._conn.execute(
                        "SELECT * FROM media_concept_objects"
                        " WHERE task_id=? AND graph_generation_id=?",
                        (task_id, generation),
                    ).fetchone()
                    if obj is None:
                        continue
                    if str(obj["visibility"] or "") != "revoked":
                        continue
                    if str(obj["relative_path"] or "") != str(proof.get("path") or ""):
                        continue
                    if str(obj["graph_bytes_sha256"] or "") != str(proof.get("hash") or ""):
                        continue
                    if str(obj["storage_reservation_id"] or "") != str(
                        proof.get("reservation") or ""
                    ):
                        continue
                    # The OWNER and the SEMANTIC identity of the artifact
                    # are the ones of the proof: a replaced or a foreign
                    # row is never purged.
                    if str(obj["owner_operation_id"] or "") != str(
                        proof.get("ownerOperationId") or ""
                    ):
                        continue
                    if str(obj["semantic_generation_id"] or "") != str(
                        proof.get("semanticGenerationId") or ""
                    ):
                        continue
                    if str(obj["graph_payload_sha256"] or "") != str(
                        proof.get("payloadHash") or ""
                    ):
                        continue
                    # An unfinished save never loses its generation.
                    unfinished = self._conn.execute(
                        "SELECT 1 FROM media_concept_layout_saves s"
                        " WHERE s.task_id=? AND s.graph_generation_id=? AND s.phase<>'complete'",
                        (task_id, generation),
                    ).fetchone()
                    if unfinished is not None:
                        continue
                    # The LAYOUT rows of this generation are purged ONLY
                    # with their OWN proof: a layout row without a
                    # matching proof is retained with its bytes and its
                    # charge, and it is NEVER deleted by the generation
                    # alone.
                    for layout_proof in proof.get("layouts") or []:
                        if layout_proof.get("bytesAbsent") is not True or layout_proof.get("capacityReleased") is not True:
                            continue
                        save = self._conn.execute(
                            "SELECT * FROM media_concept_layout_saves WHERE save_id=? AND task_id=?"
                            " AND graph_generation_id=? AND phase=?",
                            (layout_proof.get("saveId"), task_id, generation, "complete"),
                        ).fetchone()
                        if save is None:
                            continue
                        install = json.loads(save["install_intent_json"] or "{}")
                        if (save["new_path"] != layout_proof.get("path")
                            or save["new_hash"] != layout_proof.get("hash")
                            or save["new_reservation_id"] != layout_proof.get("reservation")
                            or install.get("byteSha256") != layout_proof.get("byteSha256")
                            or install.get("byteLength") != layout_proof.get("byteLength")):
                            continue
                        layout_row = self._conn.execute(
                            "SELECT * FROM media_concept_layouts"
                            " WHERE task_id=? AND graph_generation_id=?",
                            (task_id, generation),
                        ).fetchone()
                        if layout_row is None:
                            continue
                        if str(layout_row["relative_path"] or "") != str(
                            layout_proof.get("path") or ""
                        ):
                            continue
                        if str(layout_row["layout_payload_sha256"] or "") != str(
                            layout_proof.get("hash") or ""
                        ):
                            continue
                        if str(layout_row["storage_reservation_id"] or "") != str(
                            layout_proof.get("reservation") or ""
                        ):
                            continue
                        if int(layout_row["byte_length"] or 0) != int(
                            layout_proof.get("byteLength") or 0
                        ):
                            continue
                        self._conn.execute(
                            "DELETE FROM media_concept_layouts"
                            " WHERE task_id=? AND graph_generation_id=?"
                            " AND relative_path=? AND layout_payload_sha256=?",
                            (
                                task_id,
                                generation,
                                str(layout_row["relative_path"] or ""),
                                str(layout_row["layout_payload_sha256"] or ""),
                            ),
                        )
                    # The GRAPH row is deleted only when NO layout row of
                    # that generation is left: the paired rows are
                    # purged together and a partial settlement retains
                    # its exact rows and its retry facts.
                    remaining = self._conn.execute(
                        "SELECT 1 FROM media_concept_layouts"
                        " WHERE task_id=? AND graph_generation_id=?",
                        (task_id, generation),
                    ).fetchone()
                    if remaining is not None:
                        continue
                    # The FINISHED layout saves of the PURGED generation
                    # are the reconciled owners.
                    self._conn.execute(
                        "DELETE FROM media_concept_layout_saves"
                        " WHERE task_id=? AND graph_generation_id=? AND phase='complete'",
                        (task_id, generation),
                    )
                    self._conn.execute(
                        "DELETE FROM media_concept_layouts"
                        " WHERE task_id=? AND graph_generation_id=?",
                        (task_id, generation),
                    )
                    deleted_rows += int(
                        self._conn.execute(
                            "DELETE FROM media_concept_objects"
                            " WHERE task_id=? AND graph_generation_id=? AND visibility='revoked'",
                            (task_id, generation),
                        ).rowcount
                        or 0
                    )
                deleted = deleted_rows
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return int(deleted)

    def close_send_intent(
        self, intent_id: str, *, phase: str, receipt_json: str | None = None,
        expected_worker_token: str | None = None,
    ) -> dict[str, Any] | None:
        """Close ONE send intent that is not terminal.

        A HEALTHY send closes as 'terminal' with its receipt.  An UNPROVEN
        send is closed as 'uncertain': the durable ledger stays the count
        authority, the allowance is never refunded and the intent never
        becomes a witness again.
        """

        if phase not in {"terminal", "uncertain"}:
            raise ValueError("Invalid send intent phase")
        with self._lock, self._conn:
            if expected_worker_token is not None:
                owner = self._conn.execute(
                    "SELECT 1 FROM media_provider_send_intents i JOIN media_concept_operations o"
                    " ON o.operation_id=i.operation_id WHERE i.intent_id=? AND o.worker_token=?"
                    " AND i.owner_pid IS o.owner_pid AND i.owner_start IS o.owner_start",
                    (intent_id, expected_worker_token),
                ).fetchone()
                if owner is None:
                    return self.send_intent(intent_id)
            self._conn.execute(
                "UPDATE media_provider_send_intents SET phase=?,"
                "receipt_json=COALESCE(?,receipt_json),updated_at=?"
                " WHERE intent_id=? AND phase NOT IN ('terminal','uncertain')",
                (phase, receipt_json, utc_now(), intent_id),
            )
        return self.send_intent(intent_id)

    def reconcile_concept_send_intent(
        self, expected_intent: dict[str, Any], expected_operation: dict[str, Any]
    ) -> dict[str, Any] | None:
        """Recover an exact abandoned intent, retaining any durable failure audit."""
        intent_id = str(expected_intent.get("intentId") or "")
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                current = self.send_intent(intent_id)
                operation = self.concept_operation(str(expected_operation.get("operationId") or ""))
                if (current != expected_intent or operation != expected_operation
                    or not current or not operation
                    or current.get("operationId") != operation.get("operationId")
                    or current.get("ownerPid") != operation.get("ownerPid")
                    or current.get("ownerStart") != operation.get("ownerStart")):
                    raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The recovery owner changed.", status=409)
                receipt = operation.get("receipt")
                exact_receipt = (isinstance(receipt, dict)
                                 and receipt.get("intentId") == intent_id
                                 and receipt.get("operationId") == operation["operationId"])
                if current.get("phase") == "prepared" and exact_receipt:
                    if receipt.get("httpAttempts") != 0 or receipt.get("transportFinality") != "not_started":
                        raise MediaTaskStoreError("CONCEPT_STALE_BINDING", "The prepared intent lacks no-entry proof.", status=409)
                phase = "terminal" if exact_receipt and receipt.get("transportFinality") in {"closed", "not_started"} else "uncertain"
                self._conn.execute(
                    "UPDATE media_provider_send_intents SET phase=?,receipt_json=COALESCE(?,receipt_json),updated_at=?"
                    " WHERE intent_id=? AND phase IN ('prepared','admitted','dispatching')",
                    (phase, json.dumps(receipt, ensure_ascii=False, sort_keys=True, separators=(",", ":")) if exact_receipt else None,
                     utc_now(), intent_id),
                )
                self._conn.execute("COMMIT")
            except BaseException:
                self._conn.execute("ROLLBACK")
                raise
        return self.send_intent(intent_id)

    def close_concept_send_success(
        self,
        operation_id: str,
        intent_id: str,
        *,
        worker_token: str,
        request_sha256: str,
        receipt_json: str,
        receipt_sha256: str,
        counters_json: str,
    ) -> dict[str, Any]:
        """Persist the OBSERVED facts of ONE successful send.

        The validated receipt of the wire and the counters of the send
        become durable for the EXACT intent AND for the OWNING
        operation in ONE transaction: the two consumers never diverge
        and the facts exist BEFORE the fallible publication of the
        graph, so a reserve or a write failure never loses them.

        The transition matches the exact operation, the exact intent,
        the exact worker token and the exact request digest: an
        operation of another owner, a terminal operation, a terminal
        intent and a request of another send are never closed by it.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                operation = self._conn.execute(
                    "SELECT state,worker_token"
                    " FROM media_concept_operations WHERE operation_id=?",
                    (operation_id,),
                ).fetchone()
                if operation is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_NOT_FOUND", "The concept operation is missing.", status=404
                    )
                if str(operation["worker_token"] or "") != str(worker_token):
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_CONFLICT",
                        "The concept operation belongs to another owner.",
                        status=409,
                    )
                if str(operation["state"] or "") in {"published", "failed", "cancelled"}:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_CONFLICT",
                        "The concept operation is already terminal.",
                        status=409,
                    )
                intent = self._conn.execute(
                    "SELECT operation_id,phase,request_sha256"
                    " FROM media_provider_send_intents WHERE intent_id=?",
                    (intent_id,),
                ).fetchone()
                if intent is None or str(intent["operation_id"] or "") != str(operation_id):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The send intent belongs to another operation.",
                        status=409,
                    )
                if str(intent["request_sha256"] or "") != str(request_sha256):
                    raise MediaTaskStoreError(
                        "CONCEPT_STALE_BINDING",
                        "The request of the send intent moved.",
                        status=409,
                    )
                if str(intent["phase"] or "") in {"terminal", "uncertain"}:
                    raise MediaTaskStoreError(
                        "CONCEPT_OPERATION_CONFLICT",
                        "The send intent is already closed.",
                        status=409,
                    )
                # The OBSERVED facts become durable on BOTH consumers in
                # the SAME transaction: the receipt of the wire and the
                # counters of the send are the same bytes.
                self._conn.execute(
                    "UPDATE media_concept_operations SET receipt_json=?,receipt_sha256=?,"
                    "counters_json=?,updated_at=? WHERE operation_id=?",
                    (receipt_json, receipt_sha256, counters_json, now, operation_id),
                )
                self._conn.execute(
                    "UPDATE media_provider_send_intents SET phase=?,receipt_json=?,updated_at=?"
                    " WHERE intent_id=?",
                    ("terminal", receipt_json, now, intent_id),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_operation(operation_id) or {}

    @staticmethod
    def _concept_layout(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "taskId": row["task_id"],
            "graphGenerationId": row["graph_generation_id"],
            "layoutPayloadSha256": row["layout_payload_sha256"],
            "relativePath": row["relative_path"],
            "byteLength": row["byte_length"],
            "storageReservationId": row["storage_reservation_id"],
            "updatedAt": row["updated_at"],
        }

    def commit_concept_layout(
        self, *, task_id: str, graph_generation_id: str, layout_payload_sha256: str,
        relative_path: str, byte_length: int, storage_reservation_id: str | None,
        expected_layout_payload_sha256: str | None,
        save_id: str | None = None, owner_pid: int | None = None,
        owner_start: str | None = None, semantic_generation_id: str | None = None,
    ) -> dict[str, Any]:
        """The compare and swap of ONE generation bound layout.

        The comparison and the write happen inside ONE store transaction: a
        concurrent save with another prior digest loses and the winning row
        stays the truth.

        The comparison is NOT only the digest: the SAVE OWNER and the
        CURRENT semantic generation are proved as well, so a save that
        lost its owner or its generation never moves the pointer.
        """

        now = utc_now()
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                claimed_previous_path = ""
                claimed_previous_reservation_id = ""
                if save_id is not None:
                    save = self._conn.execute(
                        "SELECT * FROM media_concept_layout_saves WHERE save_id=?", (save_id,)
                    ).fetchone()
                    if save is None:
                        raise MediaTaskStoreError(
                            "CONCEPT_LAYOUT_CONFLICT", "The layout save is unknown.", status=409,
                        )
                    if str(save["phase"]) == "complete":
                        raise MediaTaskStoreError(
                            "CONCEPT_LAYOUT_CONFLICT",
                            "The layout save is already finished.",
                            status=409,
                        )
                    if owner_pid is not None and int(save["owner_pid"] or 0) != int(owner_pid):
                        raise MediaTaskStoreError(
                            "CONCEPT_LAYOUT_CONFLICT",
                            "The layout save belongs to another worker.",
                            status=409,
                        )
                    if owner_start is not None and str(save["owner_start"] or "") != str(owner_start):
                        raise MediaTaskStoreError(
                            "CONCEPT_LAYOUT_CONFLICT",
                            "The layout save belongs to another runtime epoch.",
                            status=409,
                        )
                    # The PRIOR pair that the CLAIM bound is the pair that
                    # this pointer replaces: the claim read it inside its
                    # own transaction and the commit proves that it did
                    # not move in between.
                    claimed_previous_path = str(save["previous_path"] or "")
                    claimed_previous_reservation_id = str(save["previous_reservation_id"] or "")
                # The REVOKE of the graph is a fence of the pointer: a
                # revoked generation never receives a new layout and a
                # revoked grant never keeps one.
                owned = self._conn.execute(
                    "SELECT visibility,owner_operation_id FROM media_concept_objects"
                    " WHERE task_id=? AND graph_generation_id=?",
                    (task_id, graph_generation_id),
                ).fetchone()
                if owned is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_NOT_FOUND", "The concept graph is unknown.", status=404,
                    )
                if str(owned["visibility"]) == "revoked":
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_REVOKED", "The concept graph is revoked.", status=410,
                    )
                grant = self._conn.execute(
                    "SELECT grant_state FROM media_concept_operations WHERE operation_id=?",
                    (str(owned["owner_operation_id"] or ""),),
                ).fetchone()
                if grant is not None and str(grant["grant_state"]) == "revoked":
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_REVOKED",
                        "The grant of the concept graph is revoked.",
                        status=410,
                    )
                if semantic_generation_id is not None:
                    head = self._head_row(task_id)
                    if head is None or str(head["semantic_generation_id"]) != str(
                        semantic_generation_id
                    ):
                        raise MediaTaskStoreError(
                            "CONCEPT_LAYOUT_STALE_GENERATION",
                            "The semantic head moved before the layout was published.",
                            status=409,
                        )
                row = self._conn.execute(
                    "SELECT * FROM media_concept_layouts WHERE task_id=? AND graph_generation_id=?",
                    (task_id, graph_generation_id),
                ).fetchone()
                current = row["layout_payload_sha256"] if row is not None else None
                previous_path = str(row["relative_path"]) if row is not None else None
                previous_reservation_id = (
                    str(row["storage_reservation_id"]) if row is not None else None
                )
                if save_id is not None and (
                    str(previous_path or "") != claimed_previous_path
                    or str(previous_reservation_id or "") != claimed_previous_reservation_id
                ):
                    # The layout that this save replaces MOVED after the
                    # claim: the pointer never follows a stale pair and
                    # the old bytes are never retired by guesswork.
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT",
                        "The layout changed before the save was published.",
                        status=409,
                    )
                if expected_layout_payload_sha256 is None:
                    if current is not None:
                        raise MediaTaskStoreError(
 "CONCEPT_LAYOUT_CONFLICT", "The layout of the generation already exists.", status=409,
                        )
                elif current != expected_layout_payload_sha256:
                    raise MediaTaskStoreError(
 "CONCEPT_LAYOUT_CONFLICT", "The layout changed before the save.", status=409,
                    )
                if row is None:
                    self._conn.execute(
                        "INSERT INTO media_concept_layouts"
                        "(task_id,graph_generation_id,layout_payload_sha256,relative_path,"
                        "byte_length,storage_reservation_id,updated_at) VALUES (?,?,?,?,?,?,?)",
                        (
                            task_id, graph_generation_id, layout_payload_sha256, relative_path,
                            byte_length, storage_reservation_id, now,
                        ),
                    )
                else:
                    self._conn.execute(
                        "UPDATE media_concept_layouts SET layout_payload_sha256=?,relative_path=?,"
                        "byte_length=?,storage_reservation_id=?,updated_at=?"
                        " WHERE task_id=? AND graph_generation_id=?",
                        (
                            layout_payload_sha256, relative_path, byte_length,
                            storage_reservation_id, now, task_id, graph_generation_id,
                        ),
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_layout(task_id, graph_generation_id) or {}

    @contextmanager
    def concept_layout_finalization_fence(
        self,
        *,
        task_id: str,
        graph_generation_id: str,
        save_id: str,
        expected_layout_payload_sha256: str,
        expected_relative_path: str,
        expected_storage_reservation_id: str | None,
        expected_worker_token: str | None = None,
        phase: str = "complete",
        cleanup_facts_json: str | None = None,
    ):
        """The FINAL owning transaction of ONE layout save.

        The fence proves, INSIDE ONE transaction, that the winner of THIS
        save is still the winner of the generation: the current source
        authority and its ORIGINAL policy and epoch, the grant of the
        operation that owns the graph, the current semantic head, the
        task and the generation, the owner of the save and the exact hash,
        path and reservation of the winning row.

        The response bytes are materialized INSIDE this fence and the save
        owner is completed and released in the SAME transaction: the
        success of the PATCH never depends on a transaction that has
        already ended, and a refusal never undoes the winner.
        """

        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                owned = self._conn.execute(
                    "SELECT * FROM media_concept_objects WHERE task_id=? AND graph_generation_id=?",
                    (task_id, graph_generation_id),
                ).fetchone()
                if owned is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_NOT_FOUND", "The concept graph is unknown.", status=404,
                    )
                if str(owned["visibility"]) == "revoked":
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_REVOKED", "The concept graph is revoked.", status=410,
                    )
                operation = self._conn.execute(
                    "SELECT * FROM media_concept_operations WHERE operation_id=?",
                    (str(owned["owner_operation_id"]),),
                ).fetchone()
                if operation is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_NOT_FOUND", "The concept graph has no owner.", status=404,
                    )
                if str(operation["grant_state"]) == "revoked":
                    raise MediaTaskStoreError(
                        "CONCEPT_GRAPH_REVOKED",
                        "The grant of the concept graph is revoked.",
                        status=410,
                    )
                # Reuse the full predicate inside THIS transaction; the save
                # token/winner below authorizes only this in-flight finalizer.
                try:
                    snapshot = self.concept_operation_binding(
                        task_id, str(operation["operation_id"]), current=True,
                        finalizing_save_id=save_id,
                    )
                except MediaTaskStoreError as error:
                    if error.code == "CONCEPT_STALE_BINDING":
                        raise MediaTaskStoreError("CONCEPT_LAYOUT_STALE_GENERATION", str(error), status=409) from error
                    raise
                if snapshot.get("object") != self._concept_object(owned):
                    raise MediaTaskStoreError("CONCEPT_LAYOUT_STALE_GENERATION", "The graph owner changed.", status=409)
                authority = snapshot["authority"]
                head = snapshot["head"]
                # The OWNER of this save: the live owner of the
                # generation, still bound to this task and generation.
                save = self._conn.execute(
                    "SELECT * FROM media_concept_layout_saves WHERE save_id=?", (save_id,)
                ).fetchone()
                if save is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT", "The layout save is unknown.", status=409,
                    )
                if str(save["task_id"]) != str(task_id) or str(
                    save["graph_generation_id"]
                ) != str(graph_generation_id):
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT",
                        "The layout save belongs to another generation.",
                        status=409,
                    )
                if str(save["phase"]) == "complete":
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT",
                        "The layout save is already complete.",
                        status=409,
                    )
                if expected_worker_token is not None and str(
                    save["worker_token"] or ""
                ) != str(expected_worker_token):
                    # The HANDLER TOKEN of this save is the persisted
                    # identity of its owner: a save of another worker
                    # never answers this fence.
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT",
                        "The layout save belongs to another worker.",
                        status=409,
                    )
                # The WINNING ROW of the generation must still be the one
                # that THIS save committed: its hash, its path and its
                # reservation are the exact pair of the save owner.
                winner = self._conn.execute(
                    "SELECT * FROM media_concept_layouts WHERE task_id=? AND graph_generation_id=?",
                    (task_id, graph_generation_id),
                ).fetchone()
                if winner is None:
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT", "The winning layout row is missing.", status=409,
                    )
                if (
                    str(winner["layout_payload_sha256"]) != str(expected_layout_payload_sha256)
                    or str(winner["relative_path"]) != str(expected_relative_path)
                    or str(winner["storage_reservation_id"] or "")
                    != str(expected_storage_reservation_id or "")
                    or str(save["new_hash"]) != str(expected_layout_payload_sha256)
                    or str(save["new_path"]) != str(expected_relative_path)
                    or str(save["new_reservation_id"] or "")
                    != str(expected_storage_reservation_id or "")
                ):
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT",
                        "The winning layout row changed before the response.",
                        status=409,
                    )
                yield {
                    "object": self._concept_object(owned),
                    "operation": operation,
                    "authority": authority,
                    "head": head,
                    "save": self._concept_layout_save(save),
                    "winner": self._concept_layout(winner),
                }
                # The owner of the save is completed and released in the
                # SAME transaction that proved the winner: the response
                # and the release of its owner are ONE committed fact.
                self._conn.execute(
                    "UPDATE media_concept_layout_saves SET phase=?,"
                    "cleanup_facts_json=COALESCE(?,cleanup_facts_json),updated_at=?"
                    " WHERE save_id=?",
                    (phase, cleanup_facts_json, utc_now(), save_id),
                )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise

    def begin_concept_layout_save(
        self, *, task_id: str, graph_generation_id: str, expected_hash: str | None,
        new_hash: str, new_path: str, previous_path: str | None,
        previous_reservation_id: str | None, new_reservation_id: str | None,
        owner_pid: int | None, owner_start: str | None, deadline_utc: str,
        worker_token: str, save_id: str | None = None,
        install_intent_json: str | None = None,
    ) -> dict[str, Any]:
        """Claim the ONE live layout save owner of a generation.

        The partial unique index keeps one live or unfinished owner until the
        final response or the reconciliation: a competing save does not
        reserve, write or release bytes.
        """

        now = utc_now()
        save_id = str(save_id or uuid.uuid4())
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                # The PRIOR pair of the generation is read INSIDE this
                # transaction: the claim binds the exact old bytes and
                # their capacity that the new save retires, and a read
                # that happened BEFORE the claim never decides it.
                current = self._conn.execute(
                    "SELECT layout_payload_sha256,relative_path,storage_reservation_id"
                    " FROM media_concept_layouts WHERE task_id=? AND graph_generation_id=?",
                    (task_id, graph_generation_id),
                ).fetchone()
                current_digest = (
                    str(current["layout_payload_sha256"]) if current is not None else None
                )
                if expected_hash is None:
                    if current is not None:
                        raise MediaTaskStoreError(
                            "CONCEPT_LAYOUT_CONFLICT",
                            "The layout of the generation already exists.",
                            status=409,
                        )
                elif current_digest != str(expected_hash):
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT",
                        "The layout changed before the save was claimed.",
                        status=409,
                    )
                claimed_previous_path = (
                    str(current["relative_path"]) if current is not None else None
                )
                claimed_previous_reservation_id = (
                    str(current["storage_reservation_id"]) if current is not None else None
                )
                self._conn.execute(
                    "INSERT INTO media_concept_layout_saves"
                    "(save_id,task_id,graph_generation_id,expected_hash,new_hash,new_path,"
                    "previous_path,previous_reservation_id,new_reservation_id,phase,owner_pid,"
                    "owner_start,deadline_utc,worker_token,worker_closed_at,install_intent_json,"
                    "cleanup_facts_json,created_at,updated_at)"
                    " VALUES (?,?,?,?,?,?,?,?,?,'prepared',?,?,?,?,NULL,?,NULL,?,?)",
                    (
                        save_id, task_id, graph_generation_id, expected_hash, new_hash, new_path,
                        claimed_previous_path, claimed_previous_reservation_id,
                        new_reservation_id, owner_pid,
                        owner_start, deadline_utc, worker_token, install_intent_json, now, now,
                    ),
                )
                self._conn.execute("COMMIT")
            except sqlite3.IntegrityError as error:
                self._conn.execute("ROLLBACK")
                raise MediaTaskStoreError(
                    "CONCEPT_LAYOUT_CONFLICT",
                    "Another layout save owns this generation.",
                    status=409,
                ) from error
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_layout_save(save_id) or {}

    @staticmethod
    def concept_layout_install_matches(
        save: dict[str, Any], pointer: dict[str, Any] | None = None, *, ownership: str = "owned"
    ) -> bool:
        """Exact installed layout identity shared by replies and cleanup."""
        intent = save.get("installIntent") or {}
        if not isinstance(intent, dict):
            return False
        task, generation, owner = save.get("taskId"), save.get("graphGenerationId"), save.get("saveId")
        length = intent.get("byteLength")
        expected = {
            "intentId": owner, "taskId": task, "ownerKind": "layout", "ownerId": owner,
            "finalPath": save.get("newPath"), "reservationId": save.get("newReservationId"),
            "ownership": ownership, "reusedOwnerId": None,
        }
        if not all(intent.get(key) == value for key, value in expected.items()):
            return False
        if not task or not generation or not owner or save.get("workerToken") != owner:
            return False
        if not isinstance(save.get("newReservationId"), str) or not save["newReservationId"]:
            return False
        if intent.get("stagingPath") != f"concept-staging/{task}/{owner}/layout.json":
            return False
        if save.get("newPath") != f"concept-layouts/{task}/{generation}/{owner}.json":
            return False
        if type(length) is not int or length <= 0 or not isinstance(intent.get("byteSha256"), str):
            return False
        if len(intent["byteSha256"]) != 64 or any(c not in "0123456789abcdef" for c in intent["byteSha256"]):
            return False
        if pointer is not None:
            if ownership != "owned":
                return False
            return all(pointer.get(key) == value for key, value in {
                "taskId": task, "graphGenerationId": generation,
                "relativePath": save.get("newPath"), "layoutPayloadSha256": save.get("newHash"),
                "storageReservationId": save.get("newReservationId"), "byteLength": length,
            }.items())
        return True

    def record_concept_layout_installation(
        self, save_id: str, *, worker_token: str, owner_pid: int,
        owner_start: str, expected_intent: dict[str, Any], ownership: str,
    ) -> dict[str, Any]:
        """Record a positive link or a known collision for the captured owner."""
        if ownership not in {"owned", "unexpected"}:
            raise ValueError("Invalid layout installation outcome")
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                current = self.concept_layout_save(save_id)
                if (not current or current.get("workerToken") != worker_token
                    or current.get("ownerPid") != owner_pid or current.get("ownerStart") != owner_start
                    or current.get("workerClosedAt") or current.get("installIntent") != expected_intent
                    or not self.concept_layout_install_matches(current, ownership="planned")):
                    raise MediaTaskStoreError("CONCEPT_LAYOUT_CONFLICT", "The installation owner changed.", status=409)
                intent = {**expected_intent, "ownership": ownership}
                self._conn.execute(
                    "UPDATE media_concept_layout_saves SET install_intent_json=?,updated_at=? WHERE save_id=?",
                    (json.dumps(intent, ensure_ascii=False, sort_keys=True, separators=(",", ":")), utc_now(), save_id),
                )
                self._conn.execute("COMMIT")
            except BaseException:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_layout_save(save_id) or {}

    @contextmanager
    def concept_layout_cleanup_fence(self, expected: dict[str, Any]):
        """Keep the exact save and its paired pointer stable during byte effects."""
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                current = self.concept_layout_save(str(expected.get("saveId") or ""))
                intent = (current or {}).get("installIntent") or {}
                ownership = intent.get("ownership") if isinstance(intent, dict) else None
                if (current != expected or ownership not in {"planned", "owned", "unexpected"}
                    or not self.concept_layout_install_matches(current or {}, ownership=ownership)):
                    raise MediaTaskStoreError("CONCEPT_LAYOUT_CONFLICT", "The layout cleanup owner changed.", status=409)
                winner = self.concept_layout(str(current["taskId"]), str(current["graphGenerationId"]))
                if winner and winner.get("relativePath") == current.get("newPath") and not self.concept_layout_install_matches(current, winner):
                    raise MediaTaskStoreError("CONCEPT_LAYOUT_CONFLICT", "The layout pointer changed.", status=409)
                yield current, winner
                self._conn.execute("COMMIT")
            except BaseException:
                self._conn.execute("ROLLBACK")
                raise

    def concept_layout_save(self, save_id: str) -> dict[str, Any] | None:
        """ONE layout save, when it exists."""

        with self._lock:
            row = self._conn.execute(
                "SELECT * FROM media_concept_layout_saves WHERE save_id=?", (save_id,)
            ).fetchone()
            if row is None:
                return None
            return self._concept_layout_save(row)

    def update_concept_layout_save(self, save_id: str, **fields: Any) -> dict[str, Any]:
        """Update the durable state of ONE layout save."""

        allowed = {
            "phase", "new_reservation_id", "previous_path",
            "previous_reservation_id", "install_intent_json", "cleanup_facts_json",
            "worker_closed_at",
        }
        unknown = sorted(set(fields) - allowed)
        if unknown:
            raise ValueError(f"unknown concept layout save fields: {unknown}")
        if not fields:
            return self.concept_layout_save(save_id) or {}
        assignments = ",".join(f"{name}=?" for name in fields)
        with self._lock:
            self._conn.execute("BEGIN IMMEDIATE")
            try:
                updated = self._conn.execute(
                    f"UPDATE media_concept_layout_saves SET {assignments},updated_at=?"
                    " WHERE save_id=?",
                    (*(fields[name] for name in fields), utc_now(), save_id),
                )
                if updated.rowcount != 1:
                    raise MediaTaskStoreError(
                        "CONCEPT_LAYOUT_CONFLICT", "The layout save is unknown.", status=409,
                    )
                self._conn.execute("COMMIT")
            except Exception:
                self._conn.execute("ROLLBACK")
                raise
        return self.concept_layout_save(save_id) or {}

    def concept_layout_saves(self, task_id: str) -> list[dict[str, Any]]:
        """The layout saves of ONE task."""

        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_concept_layout_saves WHERE task_id=? ORDER BY created_at,save_id",
                (task_id,),
            ).fetchall()
            return [self._concept_layout_save(row) for row in rows]

    def concept_layout_saves_for_recovery(self) -> list[dict[str, Any]]:
        """The layout saves that are NOT complete, across the tasks."""

        with self._lock:
            rows = self._conn.execute(
                "SELECT * FROM media_concept_layout_saves WHERE phase <> 'complete'"
                " ORDER BY created_at,save_id"
            ).fetchall()
            return [self._concept_layout_save(row) for row in rows]

    @staticmethod
    def _concept_layout_save(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "saveId": row["save_id"],
            "taskId": row["task_id"],
            "graphGenerationId": row["graph_generation_id"],
            "expectedHash": row["expected_hash"],
            "newHash": row["new_hash"],
            "newPath": row["new_path"],
            "previousPath": row["previous_path"],
            "previousReservationId": row["previous_reservation_id"],
            "newReservationId": row["new_reservation_id"],
            "phase": row["phase"],
            "ownerPid": row["owner_pid"],
            "ownerStart": row["owner_start"],
            "deadlineUtc": row["deadline_utc"],
            "workerToken": row["worker_token"],
            "workerClosedAt": row["worker_closed_at"],
            "installIntent": json.loads(row["install_intent_json"]) if row["install_intent_json"] else None,
            "cleanupFacts": json.loads(row["cleanup_facts_json"]) if row["cleanup_facts_json"] else None,
            "createdAt": row["created_at"],
            "updatedAt": row["updated_at"],
        }

    def record_concept_layout_cleanup(
        self, save_id: str, *, expected_worker_token: str, cleanup_facts_json: str
    ) -> None:
        """Record facts under the exact save fence without changing its phase."""
        with self._lock:
            updated = self._conn.execute(
                "UPDATE media_concept_layout_saves SET cleanup_facts_json=?,updated_at=?"
                " WHERE save_id=? AND worker_token=? AND phase<>'complete'",
                (cleanup_facts_json, utc_now(), save_id, expected_worker_token),
            )
            if updated.rowcount != 1:
                raise MediaTaskStoreError("CONCEPT_LAYOUT_CONFLICT", "The live cleanup owner changed.", status=409)

    def complete_concept_layout_save(
        self, save_id: str, *, phase: str, cleanup_facts_json: str | None = None
    ) -> dict[str, Any]:
        """Finish ONE layout save owner."""

        with self._lock:
            self._conn.execute(
                "UPDATE media_concept_layout_saves SET phase=?,cleanup_facts_json=COALESCE(?,cleanup_facts_json),"
                "updated_at=? WHERE save_id=?",
                (phase, cleanup_facts_json, utc_now(), save_id),
            )
        return self.concept_layout_save(save_id) or {}

    def recover_concept_operations(self, *, now: str | None = None) -> list[dict[str, Any]]:
        """The CLEANUP ONLY recovery of the durable concept state.

        It never sends, never creates a grant or a slot, never publishes a
        pending graph and never resets or refunds a budget.  It reports the
        abandoned owners so that the caller can close them with the actual
        owner finality.
        """

        stamp = now or utc_now()
        recovered: list[dict[str, Any]] = []
        with self._lock:
            rows = self._conn.execute(
                "SELECT operation_id,task_id,state,owner_pid,owner_start,cleanup_state"
                " FROM media_concept_operations"
                " WHERE state NOT IN ('published','failed','cancelled')"
                "    OR cleanup_state IS NULL OR cleanup_state <> 'complete'"
                " ORDER BY created_at,operation_id"
            ).fetchall()
            for row in rows:
                recovered.append({
                    "kind": "operation",
                    "operationId": row["operation_id"],
                    "taskId": row["task_id"],
                    "state": row["state"],
                    "ownerPid": row["owner_pid"],
                    "ownerStart": row["owner_start"],
                    "cleanupState": row["cleanup_state"],
                })
            saves = self._conn.execute(
                "SELECT save_id,task_id,graph_generation_id,phase,owner_pid,owner_start"
                " FROM media_concept_layout_saves WHERE phase <> 'complete' ORDER BY created_at,save_id"
            ).fetchall()
            for row in saves:
                recovered.append({
                    "kind": "layout_save",
                    "saveId": row["save_id"],
                    "taskId": row["task_id"],
                    "graphGenerationId": row["graph_generation_id"],
                    "phase": row["phase"],
                    "ownerPid": row["owner_pid"],
                    "ownerStart": row["owner_start"],
                })
            intents = self._conn.execute(
                "SELECT intent_id,task_id,phase,owner_pid,owner_start FROM media_provider_send_intents"
                " WHERE purpose='concept' AND phase NOT IN ('terminal') ORDER BY created_at,intent_id"
            ).fetchall()
            for row in intents:
                recovered.append({
                    "kind": "send_intent",
                    "intentId": row["intent_id"],
                    "taskId": row["task_id"],
                    "phase": row["phase"],
                    "ownerPid": row["owner_pid"],
                    "ownerStart": row["owner_start"],
                })
        return recovered
