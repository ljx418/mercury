"""The display representation operation owner.

This module owns the complete lifecycle of one *display generation*: the
admission of a request, the single decode, the atomic publication of the
immutable manifest and PNGs, the cancellation, the recovery and the reads.

The frozen V2.1 semantic bytes, catalog, citations, quality block and
provider receipt are never modified.  A display generation is a separate
immutable object that is *bound* to those bytes.

Every transition is durable and every publication is fenced: the head, the
source receipt, the expiry, the dependency generation and the cancel flag are
re-verified inside the commit transaction, so a head that moved while the
worker was decoding can never publish.
"""

from __future__ import annotations

import contextlib
import hashlib
import json
import logging
import os
import shutil
import stat
import threading
import time
import uuid
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Sequence

from ..task_store import MediaTaskStore, MediaTaskStoreError, _check_display_deadline, process_start_token
from ..media_cache import MediaCacheError
from . import contracts
from .capability import decoder_identity
from .admission import DisplayAdmissionIntents
from .identity import derive_uuid, new_uuid
from .isolation import DecodeSandbox, DecodeWindow, SandboxError, SandboxLimits, SandboxOutcome
from .journal import EVENT_STAGE, synchronize_display_event_projection
from .rational import canonical, requested_target_for_window, to_fraction
from .storage import DisplayStorageAccountant, StorageQuotaError

logger = logging.getLogger(__name__)

__all__ = [
    "DisplayOperationError",
    "DisplayRepresentationService",
    "REQUEST_SCHEMA_ID",
    "OPERATION_SCHEMA_ID",
    "MANIFEST_SCHEMA_ID",
    "WORKSPACE_SCHEMA_ID",
]

REQUEST_SCHEMA_ID = contracts.CONTRACT_SCHEMA_IDS["request"]
OPERATION_SCHEMA_ID = contracts.CONTRACT_SCHEMA_IDS["operation"]
MANIFEST_SCHEMA_ID = contracts.CONTRACT_SCHEMA_IDS["manifest"]
WORKSPACE_SCHEMA_ID = contracts.CONTRACT_SCHEMA_IDS["workspace"]

#: The PRIVATE structural diagnostic of ONE binding decision.
#:
#: It is a record and never a gate, never a public schema field and never an
#: authority.  Its exact fields and its exact enum values are owned here and
#: the runner accepts exactly them.
SEMANTIC_BINDING_DIAGNOSTIC_SCHEMA = "v3-media-semantic-binding-diagnostic/v1"
SEMANTIC_BINDING_DIAGNOSTIC_FILENAME = "semantic-binding-diagnostic.json"

#: The EXACT branches of the binding decision.
BINDING_BRANCH_NO_HEAD = "no_head"
BINDING_BRANCH_MISSING_SEMANTIC_RECORD = "missing_semantic_record"
BINDING_BRANCH_SOURCE_UNQUALIFIED = "source_unqualified"
BINDING_BRANCH_BOUND = "bound"
BINDING_BRANCHES = (
    BINDING_BRANCH_NO_HEAD,
    BINDING_BRANCH_MISSING_SEMANTIC_RECORD,
    BINDING_BRANCH_SOURCE_UNQUALIFIED,
    BINDING_BRANCH_BOUND,
)

#: The FIXED structural facts of the source validation.
#:
#: They are a CLOSED vocabulary owned HERE, by the owner of the private
#: diagnostic: a skipped, an unavailable and an unvalidated dependency is
#: NEVER "false" and NEVER a proved zero.  The runner accepts exactly these
#: values.
SOURCE_FACT_PRESENT = "present"
SOURCE_FACT_ABSENT = "absent"
SOURCE_FACT_INVALID = "invalid"
SOURCE_FACT_UNAVAILABLE = "unavailable"
SOURCE_FACT_NOT_APPLICABLE = "not_applicable"
SOURCE_FACT_NOT_CHECKED = "not_checked"

#: The EXACT allowed values of every structural source fact.
SOURCE_FACT_VALUES = (
    SOURCE_FACT_PRESENT,
    SOURCE_FACT_ABSENT,
    SOURCE_FACT_INVALID,
    SOURCE_FACT_UNAVAILABLE,
    SOURCE_FACT_NOT_APPLICABLE,
    SOURCE_FACT_NOT_CHECKED,
)

#: The EXACT keys of the structural source facts.  They carry no identifier,
#: no path, no text, no count and no Provider identity.
SOURCE_FACT_KEYS = (
    "sourceDocument",
    "sourceMapping",
    "sourceExtraction",
    "sourceAsrConsumption",
    "sourceAudioOrigin",
    "inputAuthority",
)

#: The public failure codes of the display operation.
DISPLAY_ERROR_CODES = (
    "DISPLAY_SOURCE_UNAVAILABLE",
    "DISPLAY_SOURCE_DRIFT",
    "DISPLAY_STALE_BINDING",
    "DISPLAY_REVOKED",
    "DISPLAY_TIME_MAPPING_UNSUPPORTED",
    "DISPLAY_FRAME_TIME_AMBIGUOUS",
    "DISPLAY_WINDOW_UNCOVERED",
    "DISPLAY_BUDGET_EXHAUSTED",
    "DISPLAY_DECODE_FAILED",
    "DISPLAY_CLEANUP_FAILED",
    "DISPLAY_RECOVERY_ABORTED",
    "DISPLAY_STORAGE_QUOTA_EXCEEDED",
)

#: The operation states of the frozen contract.
_OPERATION_STATES = {
    "reserved",
    "decoding",
    "staged",
    "cleaning",
    "aborting",
    "committed",
    "failed",
    "cancelled",
    "stale",
}

_TERMINAL_OPERATION_STATES = {"committed", "failed", "cancelled", "stale"}


def _utc_now() -> str:
    """Return the canonical UTC instant of the product."""

    from datetime import UTC, datetime

    return datetime.now(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _directory_bytes(path: Path) -> int:
    """Return the physical size of a directory tree.

    The measurement is the real byte count of the installed files: the
    capacity that is charged is always the physical one.
    """

    base = Path(path)
    try:
        metadata = base.lstat()
    except FileNotFoundError:
        return 0
    if not stat.S_ISDIR(metadata.st_mode):
        raise OSError("The measured root is not a directory")
    total = 0
    pending = [base]
    while pending:
        with os.scandir(pending.pop()) as entries:
            for entry in entries:
                metadata = entry.stat(follow_symlinks=False)
                if stat.S_ISDIR(metadata.st_mode):
                    pending.append(Path(entry.path))
                elif stat.S_ISREG(metadata.st_mode):
                    total += metadata.st_size
                else:
                    raise OSError("The measured tree contains an unsupported entry")
    return total


def _create_owned_temporary(directory: Path) -> tuple[int, Path]:
    """Create ONE unique owned temporary regular file.

    The file is created EXCLUSIVELY inside the owned directory, so it can
    never follow a link and it can never replace another owner's file.
    """

    for _attempt in range(16):
        candidate = directory / f".semantic-binding-{os.getpid()}-{uuid.uuid4().hex}.tmp"
        try:
            descriptor = os.open(candidate, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            continue
        return descriptor, candidate
    raise OSError("the owned temporary could not be created")


class DisplayOperationError(RuntimeError):
    """Raised for a display operation failure with a stable public code."""

    def __init__(self, code: str, message: str, *, status: int = 400):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status = status


@dataclass
class _DecodedChapter:
    chapter_index: int
    start_ms: int
    end_ms: int
    frame_id: str
    decoded_pts: int
    decode_ordinal: int
    stream_index: int
    time_base: Dict[str, str]
    timeline_time: Dict[str, str]
    png_sha256: str
    pixel_sha256: str
    byte_length: int
    width_px: int
    height_px: int
    png_path: Path


class DisplayRepresentationService:
    """The owner of the display generation lifecycle."""

    def __init__(
        self,
        *,
        store: MediaTaskStore,
        accountant: DisplayStorageAccountant,
        private_root: Path,
        cache: Any = None,
        input_authority: Any = None,
        comprehension: Any = None,
        sandbox_factory: Callable[[], DecodeSandbox] | None = None,
        operation_milliseconds: int = 120000,
        cleanup_reserved_milliseconds: int = 5000,
        reader_milliseconds: int = 30000,
        dependency_generation_resolver: Callable[[str], str | None] | None = None,
        dependency_generation_guard: Callable[[str], Any] | None = None,
    ) -> None:
        self._store = store
        self._accountant = accountant
        self._private_root = Path(private_root)
        self._cache = cache
        self._input_authority = input_authority
        self._comprehension = comprehension
        self._sandbox_factory = sandbox_factory or (
            lambda: DecodeSandbox(tool_root=self._accountant._tool_root)
        )
        self._operation_milliseconds = int(operation_milliseconds)
        self._cleanup_reserved_milliseconds = int(cleanup_reserved_milliseconds)
        self._reader_milliseconds = int(reader_milliseconds)
        self._dependency_generation_resolver = dependency_generation_resolver
        self._dependency_generation_guard = dependency_generation_guard
        self._generations_root = self._private_root / "display-generations"
        # The running worker of every operation, so a cancellation can
        # really stop the decoder instead of only changing a database row.
        self._workers: Dict[str, DecodeSandbox] = {}
        self._workers_lock = threading.Lock()
        # A durable event that could not be committed or projected LATCHES
        # the operation: the acceptance side could not prove the display
        # facts, so the operation may not publish.
        self._journal_latched = False
        self._admission_intents = DisplayAdmissionIntents(
            self._private_root, store_path=self._store.db_path,
            accounting_root=self._accountant._tool_root,
        )

    # ------------------------------------------------------------------
    # admission
    # ------------------------------------------------------------------
    def request(self, task_id: str, body: Dict[str, Any]) -> Dict[str, Any]:
        """Admit one display request.

        The request is validated against the frozen contract before anything
        is reserved, and the operation slot is unique per semantic generation
        and policy.
        """

        started_ns = time.monotonic_ns()
        deadline_ns = started_ns + self._operation_milliseconds * 1000000
        self._require_time(started_ns, deadline_ns)
        contracts.package().validate(REQUEST_SCHEMA_ID, body)
        self._require_time(started_ns, deadline_ns)
        expected = body["expected"]
        policy_id = body["policyId"]
        if policy_id != "chapter-display-local-v1":
            raise DisplayOperationError(
                "DISPLAY_STALE_BINDING", "The requested display policy is not available.", status=409
            )
        self._require_time(started_ns, deadline_ns)
        request_sha256 = contracts.canonical_hash(
            {key: value for key, value in body.items() if key != "idempotencyKey"}
        )
        idempotency_key = body["idempotencyKey"]

        self._require_time(started_ns, deadline_ns)
        existing = self._store.display_operation_for_slot(
            task_id, expected["semanticGenerationId"], policy_id
        )
        if existing is not None:
            if existing["idempotencyKey"] == idempotency_key:
                if existing["requestSha256"] != request_sha256:
                    raise DisplayOperationError(
                        "DISPLAY_OPERATION_CONFLICT",
                        "The idempotency key is bound to a different request.",
                        status=409,
                    )
                self._journal(task_id, existing["operationId"], "displayOperation", 1)
                return self._operation_document(existing)
            raise DisplayOperationError(
                "DISPLAY_OPERATION_CONFLICT",
                "This semantic generation already owns a display operation.",
                status=409,
            )

        self._require_time(started_ns, deadline_ns)
        head = self._store.head(task_id)
        if head is None or not head.get("semanticGenerationId"):
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The task has no published semantic generation.", status=422
            )
        self._require_time(started_ns, deadline_ns)
        receipt = self._source_receipt(task_id)
        if receipt is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE",
                "The task has no proved source consumption receipt.",
                status=422,
            )
        self._require_time(started_ns, deadline_ns)
        current = self.current_binding(task_id)
        if current is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The task has no current semantic binding.", status=422
            )
        self._require_matching_binding(expected, current)
        if receipt["route"] != "portal_cache":
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE",
                "The new display operation does not support a local import.",
                status=422,
            )

        self._require_time(started_ns, deadline_ns)
        fence = self._observed_fence(task_id, receipt)
        self._require_time(started_ns, deadline_ns)
        operation_id = new_uuid()
        reservation_id = self._admission_intents.prepare(task_id, operation_id, request_sha256)
        # The capacity is reserved *before* the slot, so a full tool root
        # never consumes the single operation of a generation.  The check
        # and the reservation are ONE atomic step: a refused admission
        # leaves no reservation behind and a second Runtime cannot slip
        # between the check and the reservation.
        try:
            self._require_time(started_ns, deadline_ns)
            self._accountant.reserve(scope="display", task_id=task_id, reservation_id=reservation_id)
            self._require_time(started_ns, deadline_ns)
        except StorageQuotaError as error:
            self._admission_intents.abandon(operation_id, self._store, self._accountant)
            raise DisplayOperationError(
                "DISPLAY_STORAGE_QUOTA_EXCEEDED", str(error), status=507
            ) from error
        except Exception:
            self._admission_intents.abandon(operation_id, self._store, self._accountant)
            raise

        try:
            self._require_time(started_ns, deadline_ns)
            operation = self._store.reserve_display_operation(
                task_id,
                operation_id=operation_id,
                semantic_generation_id=expected["semanticGenerationId"],
                policy_id=policy_id,
                request_sha256=request_sha256,
                idempotency_key=idempotency_key,
                binding=expected,
                counters=self._empty_counters(),
                cache_entry_generation=fence["cacheEntryGeneration"],
                source_expires_at_utc=fence["sourceExpiresAtUtc"],
                source_created_at_utc=fence["sourceCreatedAtUtc"],
                consent_revision=fence["consentRevision"],
                dependency_generation=fence["dependencyGeneration"],
                source_media_sha256=fence["sourceMediaSha256"],
                authority_epoch=fence["authorityEpoch"],
                source_binding_id=fence["sourceBindingId"],
                storage_reservation_id=reservation_id,
                operation_started_monotonic_ns=started_ns,
                operation_deadline_monotonic_ns=deadline_ns,
            )
            owns_operation = operation["operationId"] == operation_id
            if owns_operation:
                self._admission_intents.confirm(operation_id, self._store)
            else:
                # Another identical request won the slot. Its durable row is
                # the replay authority; this request owns only its unused intent.
                self._admission_intents.abandon(operation_id, self._store, self._accountant)
                operation_id = operation["operationId"]
        except MediaTaskStoreError as error:
            # The slot was not taken: the reserved capacity never materialised
            # and is free again.
            self._admission_intents.abandon(operation_id, self._store, self._accountant)
            raise DisplayOperationError(error.code, str(error), status=error.status) from error
        except Exception:
            self._admission_intents.abandon(operation_id, self._store, self._accountant)
            raise
        # GC-B6AE-C (H03): the durable acceptance is journaled BEFORE the
        # decode starts, so an operation that fails later still carries its
        # reservation in the durable journal.
        try:
            if owns_operation:
                self._require_work_time(operation)
            self._journal(task_id, operation_id, "displayOperation", 1)
            if owns_operation:
                self._require_work_time(operation)
            return self._operation_document(operation)
        except DisplayOperationError as error:
            if owns_operation:
                self._fail(
                    operation_id, error.code, sandbox=None, lease=None,
                    staged_root=self._generations_root / task_id / operation_id,
                    reservation_id=reservation_id, installed_generation_id=None,
                    task_id=task_id, measured_counters={},
                )
            raise

    def _require_time(self, started_ns: int | None, deadline_ns: int | None, *, work: bool = True) -> int:
        try:
            return _check_display_deadline(
                started_ns, deadline_ns,
                cleanup_reserved_ns=self._cleanup_reserved_milliseconds * 1000000 if work else 0,
            )
        except MediaTaskStoreError as error:
            raise DisplayOperationError(error.code, str(error), status=error.status) from error

    def _require_work_time(self, operation: Dict[str, Any]) -> int:
        return self._require_time(
            operation.get("operationStartedMonotonicNs"), operation.get("operationDeadlineMonotonicNs"),
        )

    def _require_total_time(self, operation: Dict[str, Any]) -> int:
        return self._require_time(
            operation.get("operationStartedMonotonicNs"), operation.get("operationDeadlineMonotonicNs"), work=False,
        )

    def _journal(self, task_id: str, operation_id: str, event: str, count: int) -> None:
        """Append ONE durable display event.

        The SEQUENCE belongs to the task store: the event is committed in the
        store's own transaction and the private projection is written from
        that committed row.  A failure of either step is LATCHED: the
        operation can no longer publish, because the acceptance side would
        not be able to prove the display facts.
        """

        stage = EVENT_STAGE[event]
        try:
            if event == "decodeAttempt":
                self._store.record_display_event(
                    operation_id, event=event, count=count, stage=stage,
                )
            rows = self._store.display_events(operation_id)
            if not rows or not any(row["event"] == event and row["count"] == count for row in rows):
                raise ValueError("the transaction did not retain the display event")
        except Exception:
            self._journal_latched = True
            logger.exception("the durable display event could not be committed")
            raise DisplayOperationError("DISPLAY_CLEANUP_FAILED", "The durable display event is unavailable.", status=500)
        try:
            synchronize_display_event_projection(
                self._private_root,
                task_id,
                operation_id,
                rows,
            )
        except Exception:
            self._journal_latched = True
            logger.exception("the durable display event could not be projected")
            raise DisplayOperationError("DISPLAY_CLEANUP_FAILED", "The display event projection is unavailable.", status=500)

    def _observed_fence(self, task_id: str, receipt: Dict[str, Any]) -> Dict[str, Any]:
        """Return the durable source facts that the commit will re-verify.

        The facts are read from the durable owners: the cache row, the
        consumption receipt, the source authority and the dependency
        manager.  A fact that cannot be observed is a refusal, never a
        placeholder.
        """

        head = self._store.head(task_id) or {}
        entry = None
        if self._cache is not None:
            entry = self._cache.entry_state(str(receipt["sourceIdentity"]))
        if entry is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The cached source is absent.", status=422
            )
        if entry.get("revoked"):
            raise DisplayOperationError(
                "DISPLAY_REVOKED", "The cached source was revoked.", status=422
            )
        from ..source_lifetime import parse_source_lifetime
        from datetime import datetime
        try:
            parse_source_lifetime(
                entry["createdAt"], entry["expiresAt"],
                now=datetime.fromisoformat(_utc_now().replace("Z", "+00:00")),
            )
        except ValueError as error:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The cached source lifetime is invalid.", status=409
            ) from error
        if entry["createdAt"] != receipt["createdAtUtc"] or entry["expiresAt"] != receipt["expiresAtUtc"]:
            raise DisplayOperationError("DISPLAY_SOURCE_DRIFT", "The original source lifetime changed.", status=409)
        if str(entry["contentSha256"]) != str(receipt["sourceMediaSha256"]):
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The cached source does not match the receipt.", status=409
            )
        dependency_generation = str(receipt.get("dependencyGeneration") or "")
        observed_dependency = self._current_dependency_generation(task_id)
        if self._dependency_generation_resolver is not None and observed_dependency is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The current dependency generation is unverifiable.", status=422
            )
        if observed_dependency is not None and observed_dependency != dependency_generation:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The dependency generation moved.", status=409
            )
        return {
            "cacheEntryGeneration": str(entry["cacheEntryGeneration"]),
            "sourceExpiresAtUtc": str(entry["expiresAt"]),
            "sourceCreatedAtUtc": str(entry["createdAt"]),
            "consentRevision": int(receipt.get("consentRevision") or 0),
            "dependencyGeneration": dependency_generation,
            "sourceMediaSha256": str(receipt["sourceMediaSha256"]),
            "authorityEpoch": int(head.get("authorityEpoch", 0)),
            "sourceBindingId": str(receipt.get("sourceBindingId") or ""),
        }

    def _current_dependency_generation(self, task_id: str) -> Optional[str]:
        """Return the CURRENT verified dependency generation, if it is known."""

        if self._dependency_generation_resolver is None:
            return None
        try:
            generation = self._dependency_generation_resolver(task_id)
        except Exception:  # noqa: BLE001 - an unverifiable generation is a refusal
            return None
        return generation if isinstance(generation, str) and generation else None

    def existing_operation(
        self, task_id: str, semantic_generation_id: str, policy_id: str
    ) -> Optional[Dict[str, Any]]:
        """Return the operation slot of a semantic generation, if it has one."""

        return self._store.display_operation_for_slot(
            task_id, semantic_generation_id, policy_id
        )

    # ------------------------------------------------------------------
    # execution
    # ------------------------------------------------------------------
    def operation(self, task_id: str, operation_id: str) -> Optional[Dict[str, Any]]:
        """Return the public document of one operation."""

        operation = self._store.display_operation(operation_id)
        if operation is None or operation["taskId"] != task_id:
            return None
        return self._operation_document(operation)

    def _decode_failure_code(self, code: str, operation_id: str, lease: Any) -> str:
        if (code == "DISPLAY_OPERATION_STALE" and lease is not None
                and not self._store.display_operation_cancel_requested(operation_id)
                and self._cache.is_revoked(lease.source_identity, lease.cache_entry_generation)):
            return "DISPLAY_REVOKED"
        return code

    def execute(self, task_id: str, operation_id: str) -> Dict[str, Any]:
        """Run the single decode of an accepted operation and publish it.

        The operation owns ONE monotonic deadline that covers the admission,
        the decode, the install and the reserved cleanup.  The publication
        happens only after the cleanup was *verified*: the worker is gone,
        the descriptors are closed and the staged bytes are removed.
        """

        operation = self._store.display_operation(operation_id)
        if operation is None or operation["taskId"] != task_id:
            raise DisplayOperationError(
                "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
            )
        if operation["state"] in _TERMINAL_OPERATION_STATES:
            return self._operation_document(operation)
        if operation["state"] != "reserved":
            raise DisplayOperationError(
                "DISPLAY_OPERATION_STALE", "The display operation already started.", status=409
            )
        if (operation.get("operationOwnerPid") != os.getpid()
                or operation.get("operationOwnerStart") != process_start_token(os.getpid())):
            raise DisplayOperationError(
                "DISPLAY_OPERATION_STALE", "The display operation belongs to another Runtime.", status=409
            )

        self._store.transition_display_operation(
            operation_id, expected_state="reserved", new_state="decoding"
        )
        reservation_id = operation.get("storageReservationId")
        lease = None
        sandbox = None
        staged_root = self._generations_root / task_id / operation_id
        installed_generation_id: Optional[str] = None
        cleanup_verified = False
        measured_counters: Dict[str, Any] = {}
        measurements_complete = False
        try:
            self._require_work_time(operation)
            receipt = self._source_receipt(task_id)
            if receipt is None:
                raise DisplayOperationError(
                    "DISPLAY_SOURCE_UNAVAILABLE", "The source consumption receipt is absent.", status=422
                )
            self._require_work_time(operation)
            lease = self._borrow_source(task_id, receipt, operation_id)
            self._require_work_time(operation)
            derivative = self._load_derivative(task_id, operation["semanticGenerationId"])
            self._require_work_time(operation)
            chapters = self._derivative_chapters(derivative)
            windows = [
                DecodeWindow(
                    chapter_index=index,
                    start_ms=int(chapter["startMs"]),
                    end_ms=int(chapter["endMs"]),
                )
                for index, chapter in enumerate(chapters)
            ]
            timeline = receipt["timelineMapping"]
            # GC-B6AE-C (H03): every chapter attempt is reserved BEFORE the
            # decoder is entered, so a failed start is still counted.
            for _attempt in range(len(windows)):
                self._require_work_time(operation)
                self._journal(task_id, operation_id, "decodeAttempt", 1)
            self._require_work_time(operation)
            sandbox = self._sandbox_factory()
            sandbox.bind_owned_work_root(staged_root)
            sandbox.bind_input_read_charge(
                self._store.display_operation(operation_id)["counters"]["inputBytesRead"]
            )
            sandbox.bind_cancel_check(
                lambda: self._store.display_operation_cancel_requested(operation_id)
                or self._cache.is_revoked(receipt["sourceIdentity"], lease.cache_entry_generation)
            )
            with self._workers_lock:
                self._workers[operation_id] = sandbox
            if self._store.display_operation_cancel_requested(operation_id):
                raise DisplayOperationError(
                    "DISPLAY_OPERATION_STALE", "The display operation was cancelled.", status=409
                )
            self._require_work_time(operation)
            outcome = sandbox.decode(
                source_fd=lease.descriptor,
                windows=windows,
                timeline=timeline,
                output_dir=staged_root / "frames",
                # DecodeSandbox already subtracts its cleanup reserve once.
                deadline_monotonic=operation["operationDeadlineMonotonicNs"] / 1000000000,
            )
            measurements_complete = outcome.counters_complete is True
            if outcome.ok and not measurements_complete:
                measured_counters = dict(outcome.counters or {})
                raise DisplayOperationError(
                    "DISPLAY_DECODE_FAILED", "The worker measurements are incomplete.", status=422,
                )
            if not outcome.ok:
                measured_counters = dict(outcome.counters or {})
                failure_code = self._decode_failure_code(
                    outcome.error_code or "DISPLAY_DECODE_FAILED", operation_id, lease,
                )
                raise DisplayOperationError(
                    failure_code,
                    outcome.detail or "The display decode failed.",
                    status=422,
                )
            measured_counters = dict(outcome.counters or {})
            self._require_work_time(operation)
            decoded = self._decoded_chapters(outcome, chapters)
            self._require_work_time(operation)
            manifest = self._build_manifest(
                task_id=task_id,
                operation=operation,
                receipt=receipt,
                derivative=derivative,
                chapters=chapters,
                decoded=decoded,
                timeline=timeline,
            )
            self._require_work_time(operation)
            installed_generation_id = derive_uuid(
                "navia-display-generation/v1", task_id, operation["semanticGenerationId"],
                contracts.canonical_hash(manifest),
            )
            self._require_work_time(operation)
            self._store.set_operation_installation(operation_id, installed_generation_id)
            self._require_work_time(operation)
            self._install_generation(
                task_id, operation["semanticGenerationId"], manifest, decoded, staged_root,
                operation=operation,
            )
            self._require_work_time(operation)
            # A worker reply does not attest later source-verification reads.
            measurements_complete = False
            self._verify_source_after_work(operation_id, lease, measured_counters)
            measurements_complete = True
            publication = self._prepare_publication(
                task_id, operation_id, manifest, decoded, outcome.counters,
            )
            self._require_work_time(operation)
            physical_bytes = self._generation_bytes(task_id, installed_generation_id)
            self._require_work_time(operation)
            self._store.transition_display_operation(
                operation_id, expected_state="decoding", new_state="staged",
                counters=publication["counters"],
                measurements_complete=measurements_complete,
            )
            self._require_work_time(operation)
            self._store.transition_display_operation(
                operation_id, expected_state="staged", new_state="cleaning"
            )
            self._require_total_time(operation)
            # The cleanup is verified BEFORE the publication: the worker is
            # stopped, its descriptors are closed and the staged bytes are
            # really gone.
            cleanup_verified = self._verify_cleanup(sandbox, lease, staged_root)
            lease = None
            if not cleanup_verified:
                raise DisplayOperationError(
                    "DISPLAY_CLEANUP_FAILED",
                    "The display operation could not verify its cleanup.",
                    status=422,
                )
            # The fence is observed AGAIN, immediately before the commit: the
            # source may have been revoked, expired or replaced while the
            # worker was decoding.
            self._require_total_time(operation)
            if self._journal_latched:
                raise DisplayOperationError(
                    "DISPLAY_CLEANUP_FAILED",
                    "The durable display events are incomplete.",
                    status=422,
                )
            observed_fence = self._observed_fence(task_id, receipt)
            self._require_total_time(operation)
            # Capacity and the SQL publication are the final durable commits.
            # Cleanup is already proved; a SQL failure still owns this charge
            # until _fail verifies deletion of the uncommitted installation.
            if reservation_id:
                self._accountant.settle(
                    reservation_id, actual_bytes=physical_bytes,
                )
            self._require_total_time(operation)
            committed = self._publish(
                task_id, operation_id, manifest, decoded, outcome.counters, lease, observed_fence,
                prepared=publication,
            )
            reservation_id = None
            # The publication is journaled with the PUBLISHED frame count.
            self._journal(
                task_id,
                operation_id,
                "pngPublished",
                len(decoded),
            )
            return committed
        except DisplayOperationError as error:
            self._fail(
                operation_id,
                error.code,
                sandbox=sandbox,
                lease=lease,
                staged_root=staged_root,
                reservation_id=reservation_id,
                installed_generation_id=installed_generation_id,
                task_id=task_id,
                measured_counters=measured_counters,
                measurements_complete=measurements_complete,
            )
            lease = None
            raise
        except StorageQuotaError as error:
            self._fail(
                operation_id,
                "DISPLAY_STORAGE_QUOTA_EXCEEDED",
                sandbox=sandbox,
                lease=lease,
                staged_root=staged_root,
                reservation_id=reservation_id,
                installed_generation_id=installed_generation_id,
                task_id=task_id,
                measured_counters=measured_counters,
                measurements_complete=measurements_complete,
            )
            lease = None
            raise DisplayOperationError(
                "DISPLAY_STORAGE_QUOTA_EXCEEDED", str(error), status=507
            ) from error
        except SandboxError as error:
            if getattr(error, "counters", None) is not None:
                measured_counters = dict(error.counters)
            measurements_complete = (bool(measured_counters)
                                     and getattr(error, "counters_complete", False) is True)
            failure_code = self._decode_failure_code(error.code, operation_id, lease)
            self._fail(
                operation_id,
                failure_code,
                sandbox=sandbox,
                lease=lease,
                staged_root=staged_root,
                reservation_id=reservation_id,
                installed_generation_id=installed_generation_id,
                task_id=task_id,
                measured_counters=measured_counters,
                measurements_complete=measurements_complete,
            )
            lease = None
            raise DisplayOperationError(failure_code, error.message, status=422) from error
        except Exception as error:  # pragma: no cover - defensive
            self._fail(
                operation_id,
                "DISPLAY_DECODE_FAILED",
                sandbox=sandbox,
                lease=lease,
                staged_root=staged_root,
                reservation_id=reservation_id,
                installed_generation_id=installed_generation_id,
                task_id=task_id,
                measured_counters=measured_counters,
                measurements_complete=measurements_complete,
            )
            lease = None
            raise DisplayOperationError(
                "DISPLAY_DECODE_FAILED", f"{type(error).__name__}: {error}", status=500
            ) from error
        finally:
            with self._workers_lock:
                self._workers.pop(operation_id, None)
            if lease is not None:
                self._release_source(lease)
            # Failure cleanup owns capacity release. A finally block cannot
            # assume that a failed staging removal means no bytes were written.

    def _release_unclaimed_reservation(self, reservation_id: str) -> None:
        try:
            owned = self._store.has_display_reservation(reservation_id)
        except Exception:
            # An unknown commit outcome is not proof of an unused slot.
            return
        if not owned:
            self._accountant.release_unused(reservation_id)

    def _fail(
        self,
        operation_id: str,
        failure_code: str,
        *,
        sandbox: Optional[DecodeSandbox],
        lease: Any,
        staged_root: Path,
        reservation_id: Optional[str],
        installed_generation_id: Optional[str],
        task_id: str,
        measured_counters: Dict[str, Any],
        measurements_complete: bool | None = None,
    ) -> None:
        """Close a failed operation with ONE owner.

        The cleanup is verified, the MEASURED counters are persisted and
        the capacity is settled against the bytes that are physically left.
        """

        current = self._store.display_operation(operation_id)
        if current is not None and current["state"] == "committed":
            # A post-commit accounting/response failure cannot roll back or
            # free the published generation. Startup reconciles its capacity.
            return
        cleanup_verified = self._verify_cleanup(sandbox, lease, staged_root)
        if current is None or not current.get("installationOwnershipKnown"):
            # A migrated deadline-less row cannot prove that staging was its
            # only physical output. Keep the existing recovery/quota barrier.
            cleanup_verified = False
        if installed_generation_id is not None:
            installed = self._generations_root / task_id / installed_generation_id
            try:
                if self._store.display_generation(task_id, installed_generation_id) is None:
                    if installed.exists():
                        shutil.rmtree(installed)
                    cleanup_verified = cleanup_verified and not installed.exists()
            except OSError:
                cleanup_verified = False
        if cleanup_verified and reservation_id:
            try:
                self._accountant.release(reservation_id, verified_deleted=True)
            except (OSError, StorageQuotaError):
                cleanup_verified = False
        elif reservation_id:
            self._settle_failed_capacity(reservation_id, installed_generation_id, staged_root, task_id)
        counters = {**self._empty_counters(), **(current or {}).get("counters", {})}
        verification_bytes = counters["inputBytesRead"]
        if current is not None and current.get("measurementsComplete") is True:
            # Atomic staging already included this worker's reads.
            verification_bytes -= int(measured_counters.get("inputBytesRead", 0))
        counters.update({key: int(value) for key, value in measured_counters.items()
                         if isinstance(value, (int, float)) and key not in {"sourceBorrowAttempts", "decodeAttempts"}})
        counters["inputBytesRead"] = verification_bytes + int(measured_counters.get("inputBytesRead", 0))
        started_ns = (current or {}).get("operationStartedMonotonicNs")
        now_ns = time.monotonic_ns()
        if type(started_ns) is int and 0 <= started_ns <= now_ns:
            counters["elapsedMs"] = (now_ns - started_ns) // 1000000
        try:
            self._store.persist_display_counters(
                operation_id, counters, measurements_complete=measurements_complete,
            )
        except Exception:  # pragma: no cover - durable uncertainty stays visible
            measurements_complete = False
            self._journal_latched = True
            logger.exception("Display failure counters could not be persisted")
        self._abort(
            operation_id, failure_code, cleanup_verified=cleanup_verified,
            measurements_complete=measurements_complete,
        )

    def _verify_cleanup(
        self, sandbox: Optional[DecodeSandbox], lease: Any, staged_root: Path
    ) -> bool:
        """Prove that the worker, the descriptors and the staged bytes are gone.

        The cleanup is *verified*, never assumed: a worker that is still
        alive, a lease that is still open or a staging directory that is
        still visible makes the publication impossible.  The lease is
        released here, because the descriptor is part of the cleanup.
        """

        if sandbox is not None:
            if sandbox.running:
                sandbox.cancel()
            if sandbox.running:
                return False
        if lease is not None:
            self._release_source(lease)
            if not getattr(lease, "released", False):
                return False
        try:
            if staged_root.exists():
                shutil.rmtree(staged_root)
        except OSError:
            return False
        return not staged_root.exists()

    def _settle_failed_capacity(
        self,
        reservation_id: Optional[str],
        installed_generation_id: Optional[str],
        staged_root: Path,
        task_id: str,
    ) -> None:
        """Charge a failed operation whose physical bytes could not be removed.

        An installed generation whose deletion failed keeps its capacity
        occupied: the usage is never under-charged.
        """

        if reservation_id is None:
            return
        physical = 0
        try:
            if installed_generation_id is not None:
                physical += self._generation_bytes(task_id, installed_generation_id)
            if staged_root.exists():
                physical += _directory_bytes(staged_root)
        except OSError:
            return
        if physical <= 0:
            # Bytes alone cannot prove worker/descriptor cleanup. Retain the
            # reservation until the cleanup owner has verified all barriers.
            return
        try:
            self._accountant.settle(reservation_id, actual_bytes=physical)
        except StorageQuotaError:
            # Keep the original reservation instead of double-charging it.
            logger.warning("Display failed capacity settlement remains pending")

    def _abort(self, operation_id: str, failure_code: str, *, cleanup_verified: bool = False,
               measurements_complete: bool | None = None) -> None:
        """Abort an operation from whatever state it actually reached.

        The abort is driven by the durable state, so a failure after the
        staging step still closes the operation instead of leaving it open.

        The frozen operation contract decides the terminal combination:
        a cleanup that was not verified DOMINATES the failure code, a
        clean cancellation carries no failure code, and a stale source is
        reported as stale.
        """

        current = self._store.display_operation(operation_id)
        if current is None:
            return
        state = current["state"]
        if state in {"committed", "failed", "cancelled", "stale"}:
            return
        cancelled_by_request = bool(current.get("cancelRequested"))
        if not cleanup_verified:
            # The cleanup failure dominates every other terminal cause.
            failure_code = "DISPLAY_CLEANUP_FAILED"
            cleanup_state = "incomplete"
            target_state = "failed"
        elif cancelled_by_request:
            failure_code = None
            cleanup_state = "complete"
            target_state = "cancelled"
        elif failure_code in {"DISPLAY_REVOKED", "DISPLAY_STALE_BINDING", "DISPLAY_SOURCE_DRIFT"}:
            cleanup_state = "complete"
            target_state = "stale"
        else:
            cleanup_state = "complete"
            target_state = "failed"
        if state != "aborting":
            try:
                self._store.transition_display_operation(
                    operation_id,
                    expected_state=state,
                    new_state="aborting",
                    failure_code=failure_code,
                    cleanup_state="pending",
                )
            except MediaTaskStoreError:
                return
        try:
            self._store.transition_display_operation(
                operation_id,
                expected_state="aborting",
                new_state=target_state,
                failure_code=failure_code,
                cleanup_state=cleanup_state,
                clear_failure_code=failure_code is None,
                measurements_complete=measurements_complete,
            )
        except MediaTaskStoreError:
            pass

    # ------------------------------------------------------------------
    # cancellation
    # ------------------------------------------------------------------
    def cancel(self, task_id: str, operation_id: str) -> Dict[str, Any]:
        """Cancel an operation and really stop its worker.

        The cancel request is latched durably first, so a worker that is
        still decoding observes it.  The worker is then stopped and the
        terminal state is only written once the worker and its descriptors
        are really gone.
        """

        operation = self._store.display_operation(operation_id)
        if operation is None or operation["taskId"] != task_id:
            raise DisplayOperationError(
                "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
            )
        if operation["state"] in _TERMINAL_OPERATION_STATES:
            return self._operation_document(operation)
        self._store.cancel_display_operation(operation_id)
        with self._workers_lock:
            sandbox = self._workers.get(operation_id)
        if sandbox is not None:
            sandbox.cancel()
            with self._workers_lock:
                self._workers.pop(operation_id, None)
            # The owner of the worker writes the terminal state once its own
            # cleanup is verified; the cancellation waits for it.
            deadline = time.monotonic() + 30.0
            while time.monotonic() < deadline:
                current = self._store.display_operation(operation_id)
                if current is not None and current["state"] in _TERMINAL_OPERATION_STATES:
                    return self._operation_document(current)
                time.sleep(0.005)
        claimed = self._store.claim_reserved_display_cancellation(operation_id)
        if claimed is not None:
            self._fail(
                operation_id, "DISPLAY_OPERATION_STALE", sandbox=None, lease=None,
                staged_root=self._recovery_target(task_id, operation_id),
                reservation_id=claimed.get("storageReservationId"),
                installed_generation_id=claimed.get("installationGenerationId"),
                task_id=task_id, measured_counters={},
            )
        # A different Runtime's executing owner must close its own worker.
        # A cancel request is not an acknowledgement of resource cleanup.
        return self._operation_document(self._store.display_operation(operation_id))

    # ------------------------------------------------------------------
    # reads
    # ------------------------------------------------------------------
    def workspace(self, task_id: str) -> Dict[str, Any]:
        """Return the current workspace document of a task."""

        task = self._store.get(task_id)
        head = self._store.head(task_id)
        semantic_state = "before_publication"
        binding = None
        projection = None
        display = {
            "state": "unavailable",
            "operationId": None,
            "generationId": None,
            "manifestSha256": None,
        }
        # ONE decision path assembles the binding AND its structural facts.
        # The public states are unchanged: a published semantic generation
        # without a NEW source provenance is a LEGACY READ ONLY product, it
        # stays readable through v1 and it never gets a display generation.
        binding, branch, _facts = self._binding_decision(task_id)
        if branch == BINDING_BRANCH_BOUND:
            semantic_state = "current"
            projection = self._semantic_projection(task_id)
            operation = self._latest_operation(task_id)
            if (operation is not None and operation["semanticGenerationId"] == binding["semanticGenerationId"]
                    and operation["binding"] == binding
                    and (operation["state"] != "committed"
                         or head.get("displayGenerationId") == operation["displayGenerationId"])):
                display = self._display_state(operation)
        elif branch != BINDING_BRANCH_NO_HEAD:
            semantic_state = "legacy_readonly"
        if self._store.head(task_id) != head:
            raise DisplayOperationError("DISPLAY_STALE_BINDING", "The workspace head changed during its read.", status=409)
        workspace = {
            "schemaVersion": "navia-media-workspace/v2",
            "semanticState": semantic_state,
            "binding": binding,
            "semanticProjection": projection,
            "display": display,
        }
        contracts.package().validate(WORKSPACE_SCHEMA_ID, workspace)
        return workspace

    def display_generation(self, task_id: str, generation_id: str) -> Dict[str, Any]:
        """Return the immutable manifest of a published display generation."""

        try:
            lease = self._store.open_read_lease(
                task_id, generation_id,
                owner_epoch=int((self._store.head(task_id) or {}).get("authorityEpoch", 0)),
                ttl_milliseconds=self._reader_milliseconds,
            )
        except MediaTaskStoreError as error:
            raise DisplayOperationError(error.code, str(error), status=error.status) from error
        try:
            self._require_usable_lease(lease)
            manifest = self._read_display_generation(task_id, generation_id)
            self._require_usable_lease(lease)
            return manifest
        finally:
            self._store.close_read_lease(lease["leaseId"])

    def _read_display_generation(self, task_id: str, generation_id: str) -> Dict[str, Any]:
        if self._store.generation_readers_revoked(task_id, generation_id):
            raise DisplayOperationError(
                "DISPLAY_REVOKED", "The display generation was revoked.", status=410
            )
        head = self._store.head(task_id)
        if head is None or head.get("displayGenerationId") != generation_id:
            raise DisplayOperationError(
                "DISPLAY_STALE_BINDING", "The display generation is not the current one.", status=410
            )
        record = self._store.display_generation(task_id, generation_id)
        if record is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The display generation was not found.", status=404
            )
        path = self._private_root / record["relativePath"]
        try:
            payload = path.read_bytes()
        except OSError as error:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The display manifest is unreadable.", status=404
            ) from error
        if hashlib.sha256(payload).hexdigest() != record["manifestSha256"]:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The display manifest does not match its digest.", status=409
            )
        return json.loads(payload.decode("utf-8"))

    def frame_bytes(self, task_id: str, generation_id: str, frame_id: str) -> bytes:
        """Return the committed PNG bytes of one display frame.

        The read holds a bounded authenticated reader lease, so a deletion
        that waits for its readers can never race this read.  The lease is
        re-verified *before* and *after* the bytes are read: a lease that
        was revoked or that expired while the bytes were read never returns
        them.
        """

        try:
            lease = self._store.open_read_lease(
                task_id,
                generation_id,
                owner_epoch=int((self._store.head(task_id) or {}).get("authorityEpoch", 0)),
                ttl_milliseconds=self._reader_milliseconds,
            )
        except MediaTaskStoreError as error:
            raise DisplayOperationError(error.code, str(error), status=error.status) from error
        try:
            self._require_usable_lease(lease)
            payload = self._read_frame_bytes(task_id, generation_id, frame_id)
            self._require_usable_lease(lease)
            return payload
        finally:
            self._store.close_read_lease(lease["leaseId"])

    def _require_usable_lease(self, lease: Dict[str, Any]) -> None:
        """Refuse a read whose lease is no longer usable."""

        state = self._store.read_lease_state(str(lease["leaseId"]))
        if state.get("state") != "active":
            raise DisplayOperationError(
                "DISPLAY_REVOKED",
                "The display generation was revoked while it was read.",
                status=410,
            )

    def delete_display_generation(self, task_id: str, generation_id: str) -> Dict[str, Any]:
        """Delete one owned display generation.

        The deletion is a BARRIER: the readers are revoked first, the
        deletion is only acknowledged when every reader really closed its
        lease, and the capacity is released only after the bytes are proven
        to be gone.  A failed deletion keeps the capacity occupied.
        """

        record = self._store.display_generation(task_id, generation_id)
        if record is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The display generation was not found.", status=404
            )
        self._store.revoke_read_leases(task_id, generation_id=generation_id)
        if not self._store.await_readers_closed(
            task_id, timeout_milliseconds=self._reader_milliseconds, generation_id=generation_id
        ):
            raise DisplayOperationError(
                "DISPLAY_CLEANUP_FAILED",
                "The display generation still has an open reader.",
                status=409,
            )
        directory = self._recovery_target(task_id, generation_id)
        removed = not directory.exists() and not directory.is_symlink()
        if not removed:
            try:
                if directory.is_symlink() or not directory.is_dir():
                    raise OSError("The generation is not an owned directory")
                shutil.rmtree(directory)
                removed = not directory.exists() and not directory.is_symlink()
            except OSError:
                removed = False
        if not removed:
            raise DisplayOperationError(
                "DISPLAY_CLEANUP_FAILED",
                "The display generation could not be deleted.",
                status=409,
            )
        try:
            for operation in self._store.committed_display_reservations():
                if (operation["taskId"] == task_id
                        and operation["displayGenerationId"] == generation_id):
                    self._accountant.release(
                        operation["storageReservationId"], verified_deleted=True
                    )
        except (OSError, ValueError, StorageQuotaError) as error:
            raise DisplayOperationError(
                "DISPLAY_CLEANUP_FAILED", "The deleted generation remains charged.", status=409
            ) from error
        return {"taskId": task_id, "generationId": generation_id, "deleted": True}

    def recover(self) -> List[Dict[str, Any]]:
        """Recover the unfinished display operations of a restarted Runtime.

        The recovery is cleanup only: it never decodes again, never restores
        a consumed operation slot and never publishes.  The staged bytes of
        every recovered operation are removed and their capacity is settled
        against what is physically left.
        """

        recovered: List[Dict[str, Any]] = []
        self._admission_intents.recover(self._store, self._accountant)
        for committed in self._store.committed_display_reservations():
            try:
                synchronize_display_event_projection(self._private_root, committed["taskId"],
                                                     committed["operationId"],
                                                     self._store.display_events(committed["operationId"]))
                target = self._recovery_target(committed["taskId"], committed["displayGenerationId"])
                if target.is_dir() and not target.is_symlink():
                    self._accountant.settle(
                        committed["storageReservationId"], actual_bytes=_directory_bytes(target)
                    )
            except (OSError, ValueError, StorageQuotaError):
                # Keep the existing reservation; publication is never replayed.
                logger.warning("Display capacity reconciliation remains pending")
        for record in self._store.recover_display_operations():
            operation_id = str(record["operationId"])
            task_id = str(record["taskId"])
            cleanup_state = "complete"
            try:
                if not record.get("installationOwnershipKnown"):
                    raise OSError("Legacy installation ownership is unknown")
                staged_root = self._recovery_target(task_id, operation_id)
                synchronize_display_event_projection(self._private_root, task_id, operation_id,
                                                     self._store.display_events(operation_id))
                targets = [staged_root]
                generation_id = record.get("installationGenerationId")
                if generation_id:
                    # Never delete a published object, even if private
                    # operation metadata is corrupted or stale.
                    if self._store.display_generation(task_id, generation_id) is not None:
                        raise OSError("The installation is already published")
                    targets.append(self._recovery_target(task_id, generation_id))
                for target in targets:
                    if target.parent.resolve() != (self._generations_root / task_id).resolve():
                        raise OSError("The cleanup target escaped its task")
                    if target.is_symlink():
                        raise OSError("The cleanup target is a symbolic link")
                    if target.exists():
                        shutil.rmtree(target)
                    if target.exists() or target.is_symlink():
                        raise OSError("The cleanup target remains")
                reservation_id = record.get("storageReservationId")
                if reservation_id:
                    self._accountant.release(reservation_id, verified_deleted=True)
            except (OSError, ValueError, StorageQuotaError):
                # Keep the reservation occupied and retry cleanup at the next
                # startup. An unknown physical remainder is never zero bytes.
                cleanup_state = "incomplete"
            final = self._store.finish_operation_cleanup(operation_id, cleanup_state)
            self._store.release_display_recovery_owner(operation_id)
            recovered.append(
                {
                    "operationId": operation_id,
                    "taskId": task_id,
                    "failureCode": "DISPLAY_RECOVERY_ABORTED",
                    "cleanupState": final["cleanupState"],
                }
            )
        return recovered

    def _recovery_target(self, task_id: str, object_id: str) -> Path:
        if (not isinstance(task_id, str) or not task_id.startswith("media_task_")
                or len(task_id) != 43 or any(char not in "0123456789abcdef" for char in task_id[11:])):
            raise ValueError("The recovery task identity is invalid")
        if not isinstance(object_id, str) or str(uuid.UUID(object_id)) != object_id:
            raise ValueError("The recovery object identity is invalid")
        task_root = self._generations_root / task_id
        if self._generations_root.is_symlink() or task_root.is_symlink():
            raise OSError("The recovery parent is a symbolic link")
        if task_root.resolve().parent != self._generations_root.resolve():
            raise OSError("The recovery parent escaped its root")
        return task_root / object_id

    def _read_frame_bytes(self, task_id: str, generation_id: str, frame_id: str) -> bytes:
        manifest = self.display_generation(task_id, generation_id)
        frame = None
        for candidate in manifest["frames"]:
            if candidate["frameId"] == frame_id:
                frame = candidate
                break
        if frame is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The display frame was not found.", status=404
            )
        path = self._private_root / "display-generations" / task_id / generation_id / "frames" / f"{frame_id}.png"
        try:
            payload = path.read_bytes()
        except OSError as error:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The display frame is unreadable.", status=404
            ) from error
        if hashlib.sha256(payload).hexdigest() != frame["pngSha256"]:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The display frame does not match its digest.", status=409
            )
        return payload

    def derivative_bytes(self, task_id: str, generation_id: str) -> bytes:
        """Return the exact original V2.1 bytes of a semantic generation."""

        record = self._store.semantic_generation(task_id, generation_id)
        if record is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The semantic generation was not found.", status=404
            )
        path = self._private_root / record["relativePath"]
        try:
            payload = path.read_bytes()
        except OSError as error:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The derivative is unreadable.", status=404
            ) from error
        if hashlib.sha256(payload).hexdigest() != record["derivativeSha256"]:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The derivative does not match its digest.", status=409
            )
        return payload

    # ------------------------------------------------------------------
    # authorities
    # ------------------------------------------------------------------
    def current_binding(self, task_id: str) -> Optional[Dict[str, Any]]:
        """Assemble the authoritative binding of the current semantic head."""

        binding, _branch, _facts = self._binding_decision(task_id)
        return binding

    def _binding_decision(
        self, task_id: str
    ) -> tuple[Optional[Dict[str, Any]], str, Dict[str, str]]:
        """The binding of the current semantic head AND its structural facts.

        The binding and its diagnostic come from ONE decision path: the head,
        the semantic record and the source receipt are read exactly as they
        always were, in the same order, and they are never re-read for a
        friendlier verdict.
        """

        facts: Dict[str, str] = {
            "sourceDocument": SOURCE_FACT_NOT_CHECKED,
            "sourceMapping": SOURCE_FACT_NOT_CHECKED,
            "sourceExtraction": SOURCE_FACT_NOT_CHECKED,
            "sourceAsrConsumption": SOURCE_FACT_NOT_CHECKED,
            "sourceAudioOrigin": SOURCE_FACT_NOT_CHECKED,
            "inputAuthority": (
                SOURCE_FACT_PRESENT if self._input_authority is not None else SOURCE_FACT_UNAVAILABLE
            ),
        }
        head = self._store.head(task_id)
        if head is None or not head.get("semanticGenerationId"):
            self._write_binding_diagnostic(task_id, BINDING_BRANCH_NO_HEAD, facts)
            return None, BINDING_BRANCH_NO_HEAD, facts
        record = self._store.semantic_generation(task_id, head["semanticGenerationId"])
        if record is None:
            self._write_binding_diagnostic(
                task_id, BINDING_BRANCH_MISSING_SEMANTIC_RECORD, facts
            )
            return None, BINDING_BRANCH_MISSING_SEMANTIC_RECORD, facts
        receipt, source_facts = self._source_receipt_with_facts(task_id)
        facts.update(source_facts)
        if receipt is None:
            # Without a proved consumption there is no complete binding.
            self._write_binding_diagnostic(
                task_id, BINDING_BRANCH_SOURCE_UNQUALIFIED, facts
            )
            return None, BINDING_BRANCH_SOURCE_UNQUALIFIED, facts
        task = self._store.get(task_id)
        binding = {
            "taskId": task_id,
            "taskRevision": record["taskRevision"],
            "sourceIdentity": task["sourceIdentity"],
            "sourceBindingId": receipt["sourceBindingId"] if receipt else "",
            "sourceMediaSha256": receipt["sourceMediaSha256"] if receipt else "",
            "dependencyGeneration": receipt["dependencyGeneration"] if receipt else "",
            "semanticGenerationId": record["generationId"],
            "evidenceCatalogSha256": record["evidenceCatalogSha256"],
            "derivativeSha256": record["derivativeSha256"],
            "providerReceiptSha256": record["providerReceiptSha256"],
            "authorityEpoch": int(head["authorityEpoch"]),
        }
        self._write_binding_diagnostic(task_id, BINDING_BRANCH_BOUND, facts)
        return binding, BINDING_BRANCH_BOUND, facts

    def _source_receipt_with_facts(
        self, task_id: str
    ) -> tuple[Optional[Dict[str, Any]], Dict[str, str]]:
        """The source receipt of a task and the FIXED facts of its validation.

        The facts come from the SAME validation execution as the receipt: an
        owner that does not expose them leaves them unchecked.  The receipt
        itself and its refusal order are unchanged.
        """

        facts: Dict[str, str] = {
            "sourceDocument": SOURCE_FACT_NOT_CHECKED,
            "sourceMapping": SOURCE_FACT_NOT_CHECKED,
            "sourceExtraction": SOURCE_FACT_NOT_CHECKED,
            "sourceAsrConsumption": SOURCE_FACT_NOT_CHECKED,
            "sourceAudioOrigin": SOURCE_FACT_NOT_CHECKED,
            "inputAuthority": (
                SOURCE_FACT_PRESENT if self._input_authority is not None else SOURCE_FACT_UNAVAILABLE
            ),
        }
        if self._input_authority is None:
            return None, facts
        decision = getattr(self._input_authority, "source_consumption_decision", None)
        if not callable(decision):
            receipt = self._input_authority.load_source_consumption(task_id)
            return receipt, facts
        result = decision(task_id)
        if isinstance(result, tuple) and len(result) == 2:
            receipt, observed = result
            if isinstance(observed, dict):
                for key in SOURCE_FACT_KEYS:
                    value = observed.get(key)
                    if isinstance(value, str) and value in SOURCE_FACT_VALUES:
                        facts[key] = value
            return receipt, facts
        return self._input_authority.load_source_consumption(task_id), facts

    def _write_binding_diagnostic(
        self, task_id: str, branch: str, facts: Dict[str, str]
    ) -> None:
        """Persist the PRIVATE structural diagnostic of ONE binding decision.

        It is a record and never a gate: a failed write must not change the
        product result, must not mask the original exception, must not extend
        a source lease, must not postpone the raw deletion, must not start
        work and must not make a blocked binding valid.
        """

        payload = {
            "schemaVersion": SEMANTIC_BINDING_DIAGNOSTIC_SCHEMA,
            "taskId": task_id,
            "bindingBranch": branch if branch in BINDING_BRANCHES else BINDING_BRANCH_NO_HEAD,
            "sourceFacts": {
                key: (
                    facts.get(key)
                    if isinstance(facts.get(key), str) and facts.get(key) in SOURCE_FACT_VALUES
                    else SOURCE_FACT_NOT_CHECKED
                )
                for key in SOURCE_FACT_KEYS
            },
        }
        temporary: Optional[Path] = None
        try:
            # Every owned component is validated and a LINK is refused: the
            # temporary file can never follow a link into another owner's
            # record.
            self._require_owned_directory(self._private_root)
            diagnostics_root = self._private_root / "diagnostics"
            diagnostics_root.mkdir(parents=False, exist_ok=True, mode=0o700)
            self._require_owned_directory(diagnostics_root)
            directory = diagnostics_root / task_id
            directory.mkdir(parents=False, exist_ok=True, mode=0o700)
            self._require_owned_directory(directory)
            target = directory / SEMANTIC_BINDING_DIAGNOSTIC_FILENAME
            if os.path.islink(target):
                raise OSError("the diagnostic target is a link")
            descriptor, temporary = _create_owned_temporary(directory)
            with os.fdopen(descriptor, "wb") as handle:
                handle.write(
                    json.dumps(
                        payload, ensure_ascii=False, sort_keys=True, separators=(",", ":")
                    ).encode("utf-8")
                )
                handle.flush()
                os.fsync(handle.fileno())
            # The publication is ATOMIC: the record is never half written.
            os.replace(temporary, target)
            temporary = None
        except OSError:
            # The diagnostic is a record, never a gate: a failed write must
            # not change the result the caller sees.  The warning carries NO
            # path and NO identifier.
            logger.warning("V3510B_BINDING_DIAGNOSTIC_WRITE_FAILED")
        finally:
            if temporary is not None:
                # ONLY that temporary is cleaned.
                try:
                    os.unlink(temporary)
                except OSError:
                    pass

    @staticmethod
    def _require_owned_directory(path: Path) -> None:
        """Require an OWNED directory component: no link and a real directory."""

        try:
            status = os.lstat(path)
        except OSError as error:
            raise OSError("the owned directory is unavailable") from error
        if os.path.islink(path) or not os.path.isdir(path):
            raise OSError("the owned directory is not an owned directory")

    @staticmethod
    def _require_matching_binding(expected: Dict[str, Any], current: Dict[str, Any]) -> None:
        """Compare every binding field; no truthy shortcut is allowed."""

        for field, value in current.items():
            if expected.get(field) != value:
                raise DisplayOperationError(
                    "DISPLAY_STALE_BINDING",
                    f"The expected binding does not match the current {field}.",
                    status=409,
                )
        for field in expected:
            if field not in current:
                raise DisplayOperationError(
                    "DISPLAY_STALE_BINDING",
                    f"The expected binding carries an unknown {field}.",
                    status=409,
                )

    def _source_receipt(self, task_id: str) -> Optional[Dict[str, Any]]:
        if self._input_authority is None:
            return None
        return self._input_authority.load_source_consumption(task_id)

    def _borrow_source(self, task_id: str, receipt: Dict[str, Any], operation_id: str):
        if self._cache is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The media cache is unavailable.", status=422
            )
        source_identity = receipt["sourceIdentity"]
        self._store.add_display_work_counter(operation_id, "sourceBorrowAttempts", 1)
        operation = self._store.display_operation(operation_id)

        def account_verification_read(count: int) -> None:
            self._store.add_display_work_counter(operation_id, "inputBytesRead", count)
            self._require_work_time(operation)
            if self._cache.is_revoked(source_identity, receipt["cacheEntryGeneration"]):
                raise DisplayOperationError("DISPLAY_REVOKED", "The source generation was revoked.", status=410)

        try:
            lease = self._cache.borrow_exact(
                source_identity, operation_id=operation_id,
                on_verification_read=account_verification_read,
            )
        except DisplayOperationError:
            raise
        except Exception as error:
            # A cache failure is reported with the display vocabulary, never
            # with an internal cache code.
            cache_code = str(getattr(error, "code", ""))
            code = (
                "DISPLAY_SOURCE_DRIFT"
                if cache_code.endswith("_DRIFTED")
                else "DISPLAY_SOURCE_UNAVAILABLE"
            )
            raise DisplayOperationError(code, str(error), status=422) from error
        if (lease.content_sha256 != receipt["sourceMediaSha256"]
                or lease.created_at != receipt["createdAtUtc"] or lease.expires_at != receipt["expiresAtUtc"]):
            self._cache.release_lease(lease)
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The cached media does not match the consumption receipt.", status=409
            )
        return lease

    def _release_source(self, lease) -> None:
        try:
            self._cache.release_lease(lease)
        except Exception:  # pragma: no cover - defensive
            pass

    def _verify_source_after_work(
        self, operation_id: str, lease: Any, measured_counters: Dict[str, Any],
    ) -> None:
        """Recheck the original FD within the same read/work allowance."""

        operation = self._store.display_operation(operation_id)
        self._require_work_time(operation)
        decoder_reads = measured_counters.get("inputBytesRead", 0)
        if type(decoder_reads) is not int or decoder_reads < 0:
            raise DisplayOperationError(
                "DISPLAY_DECODE_FAILED", "The worker read measurement is invalid.", status=422,
            )
        maximum = SandboxLimits().input_bytes_read
        prior_reads = operation["counters"]["inputBytesRead"]
        if prior_reads + decoder_reads + lease.byte_length > maximum:
            raise DisplayOperationError(
                "DISPLAY_BUDGET_EXHAUSTED", "Source verification exceeds the original read allowance.", status=422,
            )

        def check_live_work() -> None:
            self._require_work_time(operation)
            if self._store.display_operation_cancel_requested(operation_id):
                raise DisplayOperationError(
                    "DISPLAY_OPERATION_STALE", "The display operation was cancelled.", status=409,
                )
            if self._cache.is_revoked(lease.source_identity, lease.cache_entry_generation):
                raise DisplayOperationError("DISPLAY_REVOKED", "The source generation was revoked.", status=410)

        def account_read(count: int) -> None:
            try:
                self._store.add_display_work_counter(operation_id, "inputBytesRead", count)
            except Exception as error:
                raise DisplayOperationError(
                    "DISPLAY_DECODE_FAILED", "Source read accounting could not be persisted.", status=500,
                ) from error
            current = self._store.display_operation(operation_id)
            if current["counters"]["inputBytesRead"] + decoder_reads > maximum:
                raise DisplayOperationError(
                    "DISPLAY_BUDGET_EXHAUSTED", "The original read allowance was exhausted.", status=422,
                )
            check_live_work()

        check_live_work()
        try:
            self._cache.validate_lease(
                lease, max_bytes=lease.byte_length, on_verification_read=account_read,
            )
        except MediaCacheError as error:
            if error.code == "V3_MEDIA_CACHE_SOURCE_REVOKED":
                code = "DISPLAY_REVOKED"
            elif error.code in {"V3_MEDIA_CACHE_SOURCE_MISSING", "V3_MEDIA_CACHE_EXPIRED", "V3_MEDIA_CACHE_LEASE_RELEASED"}:
                code = "DISPLAY_SOURCE_UNAVAILABLE"
            else:
                code = "DISPLAY_SOURCE_DRIFT"
            raise DisplayOperationError(code, "The original source could not be verified.", status=422) from error
        check_live_work()

    # ------------------------------------------------------------------
    # internals
    # ------------------------------------------------------------------
    def _empty_counters(self) -> Dict[str, int]:
        return {
            "sourceBorrowAttempts": 0,
            "decodeAttempts": 0,
            "decodedFrames": 0,
            "inputBytesRead": 0,
            "pngCount": 0,
            "pngBytes": 0,
            "elapsedMs": 0,
            "providerCalls": 0,
            "ocrCalls": 0,
            "vlmCalls": 0,
            "downloads": 0,
            "uploads": 0,
        }

    def _load_derivative(self, task_id: str, generation_id: str) -> Dict[str, Any]:
        record = self._store.semantic_generation(task_id, generation_id)
        if record is None:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The semantic generation was not found.", status=404
            )
        path = self._private_root / record["relativePath"]
        try:
            payload = path.read_bytes()
        except OSError as error:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The derivative is unreadable.", status=404
            ) from error
        if hashlib.sha256(payload).hexdigest() != record["derivativeSha256"]:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_DRIFT", "The derivative does not match its digest.", status=409
            )
        return json.loads(payload.decode("utf-8"))

    @staticmethod
    def _derivative_chapters(derivative: Dict[str, Any]) -> List[Dict[str, Any]]:
        chapters = derivative.get("chapters")
        if not isinstance(chapters, list) or not chapters:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The derivative carries no chapters.", status=422
            )
        if not 2 <= len(chapters) <= 12:
            raise DisplayOperationError(
                "DISPLAY_SOURCE_UNAVAILABLE", "The derivative chapter count is out of range.", status=422
            )
        return chapters

    def _decoded_chapters(
        self, outcome: SandboxOutcome, chapters: Sequence[Dict[str, Any]]
    ) -> List[_DecodedChapter]:
        by_index = {int(frame["chapterIndex"]): frame for frame in outcome.frames}
        decoded: List[_DecodedChapter] = []
        for index in range(len(chapters)):
            frame = by_index.get(index)
            if frame is None:
                raise DisplayOperationError(
                    "DISPLAY_WINDOW_UNCOVERED", "A chapter has no decoded frame.", status=422
                )
            decoded.append(
                _DecodedChapter(
                    chapter_index=index,
                    start_ms=int(chapters[index]["startMs"]),
                    end_ms=int(chapters[index]["endMs"]),
                    frame_id=derive_uuid(
                        "navia-display-frame/v1",
                        index,
                        frame["pngSha256"],
                        frame["decodedPts"],
                    ),
                    decoded_pts=int(frame["decodedPts"]),
                    decode_ordinal=int(frame["decodeOrdinal"]),
                    stream_index=int(frame["streamIndex"]),
                    time_base=dict(frame["timeBase"]),
                    timeline_time=dict(frame["timelineTime"]),
                    png_sha256=str(frame["pngSha256"]),
                    pixel_sha256=str(frame["pixelSha256"]),
                    byte_length=int(frame["byteLength"]),
                    width_px=int(frame["widthPx"]),
                    height_px=int(frame["heightPx"]),
                    png_path=Path(frame["pngPath"]),
                )
            )
        return decoded

    def _build_manifest(
        self,
        *,
        task_id: str,
        operation: Dict[str, Any],
        receipt: Dict[str, Any],
        derivative: Dict[str, Any],
        chapters: Sequence[Dict[str, Any]],
        decoded: Sequence[_DecodedChapter],
        timeline: Dict[str, Any],
    ) -> Dict[str, Any]:
        binding = operation["binding"]
        manifest_chapters = []
        manifest_frames = []
        for chapter, frame in zip(chapters, decoded):
            seek_target = requested_target_for_window(int(chapter["startMs"]), int(chapter["endMs"]))
            requested = requested_target_for_window(int(chapter["startMs"]), int(chapter["endMs"]))
            manifest_chapters.append(
                {
                    "chapterId": chapter["chapterId"],
                    "order": chapter["order"],
                    "startMs": chapter["startMs"],
                    "endMs": chapter["endMs"],
                    "evidenceIds": list(chapter["evidenceIds"]),
                    "frameId": frame.frame_id,
                    "seekTarget": dict(frame.timeline_time),
                }
            )
            manifest_frames.append(
                {
                    "frameId": frame.frame_id,
                    "sourceEvidenceId": None,
                    "requestedTarget": requested,
                    "streamIndex": frame.stream_index,
                    "decodedPts": str(frame.decoded_pts),
                    "decodeOrdinal": frame.decode_ordinal,
                    "timeBase": dict(frame.time_base),
                    "timelineTime": dict(frame.timeline_time),
                    "pngSha256": frame.png_sha256,
                    "pixelSha256": frame.pixel_sha256,
                    "byteLength": frame.byte_length,
                    "widthPx": frame.width_px,
                    "heightPx": frame.height_px,
                    "pixelTransformId": "navia-rgb24-fit1280-png-v1",
                }
            )
            del seek_target
        manifest = {
            "schemaVersion": "navia-display-manifest/v1",
            "binding": binding,
            "policyId": "chapter-display-local-v1",
            "decoderIdentitySha256": self._decoder_identity(),
            "timelineMapping": timeline,
            "chapters": manifest_chapters,
            "frames": manifest_frames,
        }
        contracts.package().validate(MANIFEST_SCHEMA_ID, manifest)
        return manifest

    @staticmethod
    def _decoder_identity() -> str:
        return decoder_identity()["libraryContent"]["contentSha256"]

    def _install_generation(
        self,
        task_id: str,
        semantic_generation_id: str,
        manifest: Dict[str, Any],
        decoded: Sequence[_DecodedChapter],
        staged_root: Path,
        *,
        operation: Optional[Dict[str, Any]] = None,
    ) -> str:
        """Install the immutable manifest and PNGs, then fsync them."""

        if operation is None:
            operation = self._store.display_operation_for_slot(
                task_id, semantic_generation_id, "chapter-display-local-v1"
            ) or {}
        self._require_work_time(operation)
        generation_id = derive_uuid(
            "navia-display-generation/v1",
            task_id,
            semantic_generation_id,
            contracts.canonical_hash(manifest),
        )
        self._require_work_time(operation)
        target = self._generations_root / task_id / generation_id
        target.mkdir(parents=True, exist_ok=True, mode=0o700)
        self._require_work_time(operation)
        frames_dir = target / "frames"
        frames_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        for frame in decoded:
            self._require_work_time(operation)
            destination = frames_dir / f"{frame.frame_id}.png"
            # Both trees are owned under the same generation root. Moving
            # preserves the single reserved physical copy; EXDEV must fail.
            os.replace(frame.png_path, destination)
            self._require_work_time(operation)
            os.chmod(destination, 0o600)
            self._require_work_time(operation)
            self._fsync(destination)
        self._require_work_time(operation)
        manifest_path = target / "manifest.json"
        payload = contracts.canonical_bytes(manifest)
        self._require_work_time(operation)
        temporary = manifest_path.with_name("manifest.json.tmp")
        descriptor = os.open(temporary, os.O_CREAT | os.O_TRUNC | os.O_WRONLY, 0o600)
        try:
            self._require_work_time(operation)
            os.write(descriptor, payload)
            self._require_work_time(operation)
            os.fsync(descriptor)
        finally:
            os.close(descriptor)
        self._require_work_time(operation)
        temporary.replace(manifest_path)
        self._require_work_time(operation)
        self._fsync(manifest_path)
        self._require_work_time(operation)
        self._fsync_directory(target)
        self._require_work_time(operation)
        return generation_id

    @staticmethod
    def _fsync(path: Path) -> None:
        descriptor = os.open(path, os.O_RDONLY)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)

    @staticmethod
    def _fsync_directory(path: Path) -> None:
        descriptor = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
        try:
            os.fsync(descriptor)
        finally:
            os.close(descriptor)

    def _generation_bytes(self, task_id: str, generation_id: str) -> int:
        """Return the PHYSICAL size of one installed display generation."""

        base = self._generations_root / task_id / generation_id
        return _directory_bytes(base)

    def _prepare_publication(
        self,
        task_id: str,
        operation_id: str,
        manifest: Dict[str, Any],
        decoded: Sequence[_DecodedChapter],
        measured_counters: Optional[Dict[str, Any]] = None,
        lease: Any = None,
    ) -> Dict[str, Any]:
        """Finish budgeted hashing/projection before entering cleanup-only time."""

        operation = self._store.display_operation(operation_id)
        if operation is None:
            raise DisplayOperationError(
                "DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404
            )
        self._require_work_time(operation)
        generation_id = derive_uuid(
            "navia-display-generation/v1",
            task_id,
            operation["semanticGenerationId"],
            contracts.canonical_hash(manifest),
        )
        self._require_work_time(operation)
        payload = contracts.canonical_bytes(manifest)
        self._require_work_time(operation)
        manifest_sha256 = hashlib.sha256(payload).hexdigest()
        relative = (
            self._generations_root / task_id / generation_id / "manifest.json"
        ).relative_to(self._private_root).as_posix()
        counters = {**self._empty_counters(), **operation["counters"]}
        # The decode attempts are the CHAPTER RESERVATIONS, not the number of
        # selected images: a failed start is still a charged attempt.
        counters["pngCount"] = len(decoded)
        counters["pngBytes"] = sum(frame.byte_length for frame in decoded)
        if measured_counters:
            # The measured counters are the authority; they are never clamped
            # down to a schema maximum.  The decoded frame count is the
            # MEASURED one: it includes the preroll and the discarded
            # frames, never only the published ones.
            counters["decodedFrames"] = int(
                measured_counters.get("decodedFrames", len(decoded))
            )
            counters["inputBytesRead"] += int(measured_counters.get("inputBytesRead", 0))
            counters["elapsedMs"] = int(measured_counters.get("elapsedMs", 0))
        else:
            counters["decodedFrames"] = len(decoded)
        self._require_work_time(operation)
        binding = self.current_binding(task_id)
        self._require_work_time(operation)
        epoch = int((self._store.head(task_id) or {}).get("authorityEpoch", 0))
        measured_ns = self._require_work_time(operation)
        counters["elapsedMs"] = (measured_ns - operation["operationStartedMonotonicNs"]) // 1000000
        try:
            contracts.package().validate(contracts.CONTRACT_SCHEMA_IDS["counters"], counters)
        except contracts.DisplayContractError as error:
            raise DisplayOperationError(
                "DISPLAY_BUDGET_EXHAUSTED", "The measured display work exceeds its counter contract.", status=422,
            ) from error
        return {
            "expected_semantic_generation_id": operation["semanticGenerationId"],
            "display_generation_id": generation_id, "manifest_sha256": manifest_sha256,
            "relative_path": relative, "byte_length": len(payload), "counters": counters,
            "observed_binding": binding, "observed_authority_epoch": epoch,
        }

    def _publish(
        self, task_id: str, operation_id: str, manifest: Dict[str, Any], decoded: Sequence[_DecodedChapter],
        measured_counters: Optional[Dict[str, Any]] = None, lease: Any = None,
        fence: Optional[Dict[str, Any]] = None, *, prepared: Optional[Dict[str, Any]] = None,
    ) -> Dict[str, Any]:
        """Commit under the absolute deadline and the unchanged live source fences."""
        operation = self._store.display_operation(operation_id)
        if operation is None:
            raise DisplayOperationError("DISPLAY_OPERATION_NOT_FOUND", "The display operation was not found.", status=404)
        if prepared is None:
            prepared = self._prepare_publication(task_id, operation_id, manifest, decoded, measured_counters, lease)
        self._require_total_time(operation)
        observed = fence or {}
        try:
            guard = (self._dependency_generation_guard(task_id)
                     if self._dependency_generation_guard is not None else contextlib.nullcontext())
            with guard:
                self._require_total_time(operation)
                committed = self._store.commit_display_generation(
                    operation_id,
                    **prepared,
                    observed_cache_entry_generation=observed.get("cacheEntryGeneration"),
                    observed_source_expires_at_utc=observed.get("sourceExpiresAtUtc"),
                    observed_source_created_at_utc=observed.get("sourceCreatedAtUtc"),
                    observed_consent_revision=observed.get("consentRevision"),
                    observed_dependency_generation=observed.get("dependencyGeneration"),
                    observed_source_media_sha256=observed.get("sourceMediaSha256"),
                    current_dependency_generation=(
                        self._current_dependency_generation
                        if self._dependency_generation_resolver is not None else None
                    ),
                )
        except MediaTaskStoreError as error:
            raise DisplayOperationError(error.code, str(error), status=error.status) from error
        return self._operation_document(committed)

    def _latest_operation(self, task_id: str) -> Optional[Dict[str, Any]]:
        return self._store.latest_display_operation(task_id)

    def _display_state(self, operation: Dict[str, Any]) -> Dict[str, Any]:
        state = operation["state"]
        if state in {"reserved", "decoding", "staged", "cleaning", "aborting"}:
            display_state = "pending"
        elif state == "committed":
            display_state = (
                "unavailable" if self._store.generation_readers_revoked(
                    operation["taskId"], operation["displayGenerationId"]
                ) else "committed"
            )
        elif state == "cancelled":
            display_state = "cancelled"
        elif state == "failed":
            display_state = "failed"
        else:
            display_state = "unavailable"
        return {
            "state": display_state,
            "operationId": operation["operationId"],
            "generationId": operation["displayGenerationId"],
            "manifestSha256": operation["manifestSha256"],
        }

    def _semantic_projection(self, task_id: str) -> Optional[Dict[str, Any]]:
        """The V2.1 semantic projection of a task, when it exists.

        The projection is the product's own semantic document: it is never
        a workspace projection under another name.
        """

        if self._comprehension is None:
            return None
        builder = getattr(self._comprehension, "semantic_projection", None)
        if callable(builder):
            return builder(task_id)
        return None

    def _operation_document(self, operation: Dict[str, Any]) -> Dict[str, Any]:
        document = {
            "schemaVersion": "navia-display-operation/v1",
            "operationId": operation["operationId"],
            "requestSha256": operation["requestSha256"],
            "binding": operation["binding"],
            "policyId": operation["policyId"],
            "state": operation["state"],
            "failureCode": operation["failureCode"],
            "displayGenerationId": operation["displayGenerationId"],
            "manifestSha256": operation["manifestSha256"],
            "cleanupState": operation["cleanupState"],
            "counters": operation["counters"],
        }
        contracts.package().validate(OPERATION_SCHEMA_ID, document)
        return document
