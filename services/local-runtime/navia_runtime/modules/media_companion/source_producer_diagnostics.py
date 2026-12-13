"""The PRIVATE source-producer diagnostic owner.

One internal owner records the ACTUAL reached decision and the FIRST
refusal of the source consumption producer chain:

    pending proof -> mapping finalization -> callback dispatch ->
    qualification -> atomic write completion

The facts are STRUCTURAL only: a stage, an outcome and a fixed refusal
enum.  There is no URL, path, command, response or error body, source or
evidence text, credential, media, vector, sample or Provider identity, and
no caller supplied key is ever accepted.

The record is bound to ONE task and ONE acquisition, it lives under the OWN
private root and it is written ATOMICALLY.  Persistence is BEST EFFORT: a
failed write changes no legacy return or exception, it never creates a
qualified source document and it never reads media again.

The trace belongs to ONE execution: it is created by the downloader for ONE
acquisition and it travels with that execution.  It is never a cross-call or
cross-task cache, and no stage is ever reported as reached when it was not.
"""

from __future__ import annotations

import json
import hashlib
import os
import re
import secrets
import stat
from pathlib import Path
from typing import Any, Optional

#: The CANONICAL owner task identity of a media task.
TASK_ID_PATTERN = re.compile(r"media_task_[0-9a-f]{32}")

#: The schema of the private producer diagnostic.
#:
#: v6 binds the exact private failure capsule of the SHARED refusal
#: catalog to the v5 transport facts.  Historical records retain their own
#: versions and are never read as current v6 facts.
SCHEMA_VERSION = "navia-media-source-producer-diagnostic/v6"

#: Historical versions remain distinct from current producer evidence.
HISTORICAL_SCHEMA_VERSION = "navia-media-source-producer-diagnostic/v5"
OLDER_SCHEMA_VERSION = "navia-media-source-producer-diagnostic/v4"
OLDEST_SCHEMA_VERSION = "navia-media-source-producer-diagnostic/v3"

#: The file name of the private producer diagnostic.
DIAGNOSTIC_FILENAME = "source-producer-diagnostic.json"

#: The private directory of the producer diagnostics.
DIAGNOSTIC_DIRECTORY = "source-producer"

# --- the FIXED stages of the producer chain -------------------------------

STAGE_PENDING_PROOF = "pending_proof"
STAGE_MAPPING_FINALIZATION = "mapping_finalization"
STAGE_CALLBACK_DISPATCH = "callback_dispatch"
STAGE_QUALIFICATION = "qualification"
STAGE_WRITE_COMPLETION = "write_completion"

#: The EXACT stage list, in the order of the chain.
STAGES = (
    STAGE_PENDING_PROOF,
    STAGE_MAPPING_FINALIZATION,
    STAGE_CALLBACK_DISPATCH,
    STAGE_QUALIFICATION,
    STAGE_WRITE_COMPLETION,
)

# --- the FIXED outcome enums ----------------------------------------------

#: The stage was reached and it produced its own result.
OUTCOME_REACHED = "reached"
#: The stage was reached and it refused with its first refusal.
OUTCOME_REFUSED = "refused"
#: The stage was never reached: it stays unknown, never a success or a zero.
OUTCOME_UNREACHED = "unreached"

OUTCOMES = (OUTCOME_REACHED, OUTCOME_REFUSED, OUTCOME_UNREACHED)

# --- the FIXED first-refusal enums ----------------------------------------

REFUSAL_NONE = "none"

# pending proof
REFUSAL_PENDING_PROOF_MISSING = "pending_proof_missing"
REFUSAL_PENDING_PROOF_CONTEXT = "pending_proof_context_mismatch"
REFUSAL_PENDING_PROOF_CACHE = "pending_proof_cache_entry_mismatch"
REFUSAL_PENDING_PROOF_SELECTION = "pending_proof_selected_representations_missing"
REFUSAL_PENDING_PROOF_UNEXPECTED = "pending_proof_unexpected_error"
# GC-B6B-SOURCE-READINESS-REPAIR: the ACTUAL creation predicates.  They
# are recorded where they are really evaluated, so the pending proof's
# absence is never one undifferentiated code.
REFUSAL_PENDING_PROOF_CONTEXT_UNAVAILABLE = "pending_proof_context_unavailable"
REFUSAL_PENDING_PROOF_IDENTITY_UNAVAILABLE = "pending_proof_identity_unavailable"
REFUSAL_PENDING_PROOF_LINEAGE_ABSENT = "pending_proof_lineage_absent"
REFUSAL_PENDING_PROOF_ENTRY_ABSENT = "pending_proof_cache_entry_absent"
# GC-B6B-SOURCE-READINESS-REPAIR: the ACTUAL transport-observation
# predicates.  They are fixed enums: no exception text, no path, no format
# id, no sample and no credential ever enters a record.
REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT = "pending_proof_observation_absent"
REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH = "pending_proof_observation_source_mismatch"
REFUSAL_PENDING_PROOF_OBSERVATION_POSTPROCESSOR_ABSENT = "pending_proof_observation_postprocessor_absent"
REFUSAL_PENDING_PROOF_OBSERVATION_INVALID = "pending_proof_observation_invalid"
REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED = "pending_proof_observation_transform_unproved"
REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED = "pending_proof_observation_budget_exhausted"

# mapping finalization
REFUSAL_MAPPING_PROOF_FAILED = "mapping_proof_failed"
REFUSAL_MAPPING_PROOF_TIME_EXHAUSTED = "mapping_proof_time_exhausted"
REFUSAL_MAPPING_PROOF_SIZE_EXHAUSTED = "mapping_proof_size_exhausted"
REFUSAL_MAPPING_PROOF_INVALID_STATE = "mapping_proof_invalid_state"
REFUSAL_MAPPING_ARTIFACT_UNAVAILABLE = "mapping_artifact_unavailable"
REFUSAL_MAPPING_CACHE_BINDING_FAILED = "mapping_cache_binding_failed"
REFUSAL_MAPPING_NOT_BOUND = "mapping_receipt_not_bound"

# callback dispatch
REFUSAL_CALLBACK_NOT_CONFIGURED = "callback_not_configured"
REFUSAL_CALLBACK_NO_CONTEXT = "callback_no_acquisition_context"
REFUSAL_CALLBACK_NO_CACHE_ENTRY = "callback_no_cache_entry"
REFUSAL_CALLBACK_NO_PROVENANCE = "callback_no_cache_provenance"
REFUSAL_CALLBACK_UNEXPECTED = "callback_unexpected_error"

# qualification
REFUSAL_QUALIFICATION_OBSERVATIONS = "qualification_observations_mismatch"
REFUSAL_QUALIFICATION_MAPPING = "qualification_mapping_receipt_rejected"
REFUSAL_QUALIFICATION_AUTHORITY = "qualification_source_authority_mismatch"
QUALIFICATION_AUTHORITY_REFUSALS = (
    "qualification_authority_route",
    "qualification_authority_identity",
    "qualification_authority_adapter",
    "qualification_authority_missing",
    "qualification_authority_task",
    "qualification_authority_source",
    "qualification_authority_consent",
    "qualification_authority_state",
)
REFUSAL_QUALIFICATION_CONTEXT = "qualification_acquisition_context_mismatch"
REFUSAL_QUALIFICATION_GENERATION = "qualification_dependency_generation_mismatch"
REFUSAL_QUALIFICATION_CACHE = "qualification_cache_entry_mismatch"
REFUSAL_QUALIFICATION_PROVENANCE = "qualification_provenance_mismatch"
REFUSAL_QUALIFICATION_EXTRACTION = "qualification_audio_extraction_mismatch"
REFUSAL_QUALIFICATION_UNEXPECTED = "qualification_unexpected_error"

# atomic write completion
REFUSAL_WRITE_ROUTE = "write_local_route_refused"
REFUSAL_WRITE_CONTRACT = "write_contract_rejected"
REFUSAL_WRITE_LIFETIME = "write_lifetime_rejected"
REFUSAL_WRITE_FAILED = "write_failed"
REFUSAL_WRITE_MAPPING_FAILED = "write_mapping_failed"

#: The EXACT refusal vocabulary of every stage.
REFUSALS = (
    REFUSAL_NONE,
    REFUSAL_PENDING_PROOF_MISSING,
    REFUSAL_PENDING_PROOF_CONTEXT,
    REFUSAL_PENDING_PROOF_CACHE,
    REFUSAL_PENDING_PROOF_SELECTION,
    REFUSAL_PENDING_PROOF_UNEXPECTED,
    REFUSAL_PENDING_PROOF_CONTEXT_UNAVAILABLE,
    REFUSAL_PENDING_PROOF_IDENTITY_UNAVAILABLE,
    REFUSAL_PENDING_PROOF_LINEAGE_ABSENT,
    REFUSAL_PENDING_PROOF_ENTRY_ABSENT,
    REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
    REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH,
    REFUSAL_PENDING_PROOF_OBSERVATION_POSTPROCESSOR_ABSENT,
    REFUSAL_PENDING_PROOF_OBSERVATION_INVALID,
    REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED,
    REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED,
    REFUSAL_MAPPING_PROOF_FAILED,
    REFUSAL_MAPPING_NOT_BOUND,
    REFUSAL_CALLBACK_NOT_CONFIGURED,
    REFUSAL_CALLBACK_NO_CONTEXT,
    REFUSAL_CALLBACK_NO_CACHE_ENTRY,
    REFUSAL_CALLBACK_NO_PROVENANCE,
    REFUSAL_CALLBACK_UNEXPECTED,
    REFUSAL_QUALIFICATION_OBSERVATIONS,
    REFUSAL_QUALIFICATION_MAPPING,
    REFUSAL_QUALIFICATION_AUTHORITY,
    *QUALIFICATION_AUTHORITY_REFUSALS,
    REFUSAL_QUALIFICATION_CONTEXT,
    REFUSAL_QUALIFICATION_GENERATION,
    REFUSAL_QUALIFICATION_CACHE,
    REFUSAL_QUALIFICATION_PROVENANCE,
    REFUSAL_QUALIFICATION_EXTRACTION,
    REFUSAL_QUALIFICATION_UNEXPECTED,
    REFUSAL_WRITE_ROUTE,
    REFUSAL_WRITE_CONTRACT,
    REFUSAL_WRITE_LIFETIME,
    REFUSAL_WRITE_FAILED,
    REFUSAL_WRITE_MAPPING_FAILED,
)

#: The EXACT key set of the private producer diagnostic.
#:
#: The record is versioned to the STABLE owner binding: the acquisition task,
#: the once-created acquisition record and the consumed source identity.  It
#: carries NO outline revision: the producer work and the final outline
#: observation are different moments and the task revision advances between
#: them.
RECORD_KEYS = (
    "schemaVersion",
    "taskId",
    "acquisitionRecordId",
    "sourceIdentityDigest",
    "stages",
    "observation",
)

#: The EXACT key set of one stage fact.
STAGE_KEYS = ("outcome", "refusal")

# --- the EXACT observation facts of the download composition --------------

#: The CLOSED states of the private observation descriptor.  They describe
#: the ACTUAL create/chmod boundary of the download composition and never
#: a guessed or an inferred state.
OBSERVATION_DESCRIPTOR_NOT_CHECKED = "not_checked"
OBSERVATION_DESCRIPTOR_OWNER_UNAVAILABLE = "owner_unavailable"
OBSERVATION_DESCRIPTOR_RECORDER_UNCONFIGURED = "recorder_unconfigured"
OBSERVATION_DESCRIPTOR_CREATE_FAILED = "create_failed"
OBSERVATION_DESCRIPTOR_PERMISSION_FAILED = "permission_failed"
OBSERVATION_DESCRIPTOR_READY = "ready"

OBSERVATION_DESCRIPTOR_STATES = (
    OBSERVATION_DESCRIPTOR_NOT_CHECKED,
    OBSERVATION_DESCRIPTOR_OWNER_UNAVAILABLE,
    OBSERVATION_DESCRIPTOR_RECORDER_UNCONFIGURED,
    OBSERVATION_DESCRIPTOR_CREATE_FAILED,
    OBSERVATION_DESCRIPTOR_PERMISSION_FAILED,
    OBSERVATION_DESCRIPTOR_READY,
)

#: The CLOSED phases of the ACTUAL observation.  They are boundary facts:
#: the phase that was actually entered last, never an inferred one.
OBSERVATION_PHASE_NOT_ENTERED = "not_entered"
OBSERVATION_PHASE_SELECTION = "selection"
OBSERVATION_PHASE_POSTPROCESSOR = "postprocessor"
OBSERVATION_PHASE_TRANSPORT_READ = "transport_read"
OBSERVATION_PHASE_BUDGET_IMPORT = "budget_import"
OBSERVATION_PHASE_VIDEO_OBSERVATION = "video_observation"
OBSERVATION_PHASE_AUDIO_OBSERVATION = "audio_observation"
OBSERVATION_PHASE_SERIALIZATION = "serialization"
OBSERVATION_PHASE_COMPLETE = "complete"

OBSERVATION_PHASES = (
    OBSERVATION_PHASE_NOT_ENTERED,
    OBSERVATION_PHASE_SELECTION,
    OBSERVATION_PHASE_POSTPROCESSOR,
    OBSERVATION_PHASE_TRANSPORT_READ,
    OBSERVATION_PHASE_BUDGET_IMPORT,
    OBSERVATION_PHASE_VIDEO_OBSERVATION,
    OBSERVATION_PHASE_AUDIO_OBSERVATION,
    OBSERVATION_PHASE_SERIALIZATION,
    OBSERVATION_PHASE_COMPLETE,
)

#: The CLOSED families of an ACTUAL exception.  They are OWNED type
#: classes: no dynamic class name, no message, no errno and no path ever
#: enters a record.
OBSERVATION_EXCEPTION_NONE = "none"
OBSERVATION_EXCEPTION_ATTRIBUTE = "attribute"
OBSERVATION_EXCEPTION_OS = "os"
OBSERVATION_EXCEPTION_TIMELINE = "timeline"
OBSERVATION_EXCEPTION_VALUE = "value"
OBSERVATION_EXCEPTION_OTHER = "other"

OBSERVATION_EXCEPTION_FAMILIES = (
    OBSERVATION_EXCEPTION_NONE,
    OBSERVATION_EXCEPTION_ATTRIBUTE,
    OBSERVATION_EXCEPTION_OS,
    OBSERVATION_EXCEPTION_TIMELINE,
    OBSERVATION_EXCEPTION_VALUE,
    OBSERVATION_EXCEPTION_OTHER,
)

#: The CLOSED classes of an observation cause.  The OWNED cause of the
#: budget owner is the only source: an untagged failure stays untagged.
OBSERVATION_CAUSE_NONE = "none"
OBSERVATION_CAUSE_TIME_EXHAUSTED = "time_exhausted"
OBSERVATION_CAUSE_SIZE_EXHAUSTED = "size_exhausted"
OBSERVATION_CAUSE_INVALID = "invalid"
OBSERVATION_CAUSE_UNTAGGED = "untagged"

OBSERVATION_CAUSES = (
    OBSERVATION_CAUSE_NONE,
    OBSERVATION_CAUSE_TIME_EXHAUSTED,
    OBSERVATION_CAUSE_SIZE_EXHAUSTED,
    OBSERVATION_CAUSE_INVALID,
    OBSERVATION_CAUSE_UNTAGGED,
)

#: The EXACT key set of the private observation object.
OBSERVATION_KEYS = (
    "descriptorState",
    "lastObservationPhase",
    "exceptionFamily",
    "causeClass",
    "enteredCount",
    "completedCount",
    "transport",
)

#: The EXACT relative name of the SHARED runtime refusal catalog.  It is
#: the ONE finite map of the refusing conditions: the Python codec and the
#: Node runner read the SAME file, there is no duplicated tag range and
#: there is no accept-any-tag rule.
REFUSAL_CATALOG_FILENAME = "timeline_refusal_predicates.json"
#: The EXACT package directory of the shared catalog.  The catalog is the
#: data file of the acquisition package that owns the refusing conditions.
REFUSAL_CATALOG_PACKAGE = "acquisition"
#: The schema of the shared runtime refusal catalog.
REFUSAL_CATALOG_SCHEMA = "navia-timeline-refusal-predicates/internal-v1"
#: The EXACT key set of the shared catalog document.
REFUSAL_CATALOG_KEYS = ("predicates", "schemaVersion", "sourceBeforeSha256")
#: The EXACT key set of ONE predicate row of the shared catalog.
REFUSAL_CATALOG_ROW_KEYS = (
    "id", "function", "line", "column", "callFamily", "callAstSha256",
    "expectedOwnerCode",
)
#: The INDEPENDENTLY FROZEN canonical digest of the shared catalog.  It is
#: the AUTHORITY of the catalog: a digest that is recomputed from the rows
#: that were read is self-signing and it is never an authority.
REFUSAL_CATALOG_CANONICAL_SHA256 = (
    "73f2c68c93dfbb0efbbcebe3baf54e5ea94202e753becf0bc4821f78c9006f95"
)
#: The INDEPENDENTLY FROZEN digest of the BEFORE source of the owner that
#: owns the refusing conditions.  The catalog binds that exact source and
#: no other one.
REFUSAL_CATALOG_SOURCE_BEFORE_SHA256 = (
    "c082625ef14c3244f040c46c177315b82514d34b1d82feba4c0aa431f77ae8ef"
)
#: The schema of the CURRENT private failure capsule.
PREMUX_FAILURE_SCHEMA = "navia-premux-failure/internal-v2"
#: The schema of the HISTORICAL v1 private failure capsule.
PREMUX_FAILURE_V1_SCHEMA = "navia-premux-failure/internal-v1"
PREMUX_SUCCESS_SCHEMA = "navia-premux-observation/internal-v1"
PREMUX_FAILURE_MAXIMUM_BYTES = 512
PREMUX_TRANSPORT_MAXIMUM_BYTES = 16 * 1024**2
#: The EXACT key set of the CURRENT failure capsule.
PREMUX_FAILURE_KEYS = (
    "schemaVersion", "invocationId", "operation", "exceptionFamily",
    "causeClass", "ownerCode", "predicateCode", "wrappedExceptionFamily",
    "catalogSha256",
)
PREMUX_SUCCESS_KEYS = ("schemaVersion", "inputObservation", "inputAudioObservation",
                       "configuration", "initialBudget", "completedBudget")
#: The EXACT key set of the wrapper failure facts: the capsule without its
#: schema and without its invocation identity.
PREMUX_FAILURE_FIELDS = (
    "operation", "exceptionFamily", "causeClass", "ownerCode", "predicateCode",
    "wrappedExceptionFamily", "catalogSha256",
)
#: The EXACT key set of the HISTORICAL v1 wrapper failure facts.
PREMUX_FAILURE_V1_FIELDS = ("operation", "exceptionFamily", "causeClass")
#: The EXACT profiles of the private failure capsule.  The CURRENT profile
#: is the default of every reader and the HISTORICAL v1 profile is
#: EXPLICIT: a raw v1 capsule never becomes current typed evidence.
PREMUX_FAILURE_PROFILES = (PREMUX_FAILURE_SCHEMA, PREMUX_FAILURE_V1_SCHEMA)
#: The EXACT operations of the CURRENT capsule: the seven existing
#: operations plus the five inner phases.
PREMUX_FAILURE_OPERATIONS = (
    "occupied_descriptor", "budget_initialization", "merge_observation", "encoding",
    "owner_revalidation", "transport_write", "final_budget_check",
    "video_observation", "video_serialization", "audio_observation",
    "audio_serialization", "merge_document_encoding",
)
#: The EXACT operations of the HISTORICAL v1 capsule.
PREMUX_FAILURE_OPERATIONS_V1 = (
    "occupied_descriptor", "budget_initialization", "merge_observation", "encoding",
    "owner_revalidation", "transport_write", "final_budget_check",
)
#: The EXACT owner codes of a private refusal.
OWNER_CODE_TIME_MAPPING_UNSUPPORTED = "DISPLAY_TIME_MAPPING_UNSUPPORTED"
OWNER_CODE_SOURCE_UNAVAILABLE = "DISPLAY_SOURCE_UNAVAILABLE"
OWNER_CODES = (OWNER_CODE_TIME_MAPPING_UNSUPPORTED, OWNER_CODE_SOURCE_UNAVAILABLE)
TRANSPORT_KEYS = ("readState", "byteCount", "payloadClass", "wrapperFailure")
TRANSPORT_PAYLOAD_CLASSES = (
    "empty", "legacy_invalid", "invalid_json", "invalid_envelope",
    "success_envelope", "failure_envelope",
)


def _canonical_catalog_bytes(document: Any) -> Optional[bytes]:
    """The canonical bytes of ONE parsed catalog document.

    The canonical encoding of a deeply nested document is a BOUNDED
    failure of the encoder: it is contained here and it never escapes the
    diagnostic boundary.  The suppression is EXACT: a recursion failure
    of the encoder is the only added cause and a broad BaseException
    catch is never used.
    """

    try:
        return json.dumps(
            document, sort_keys=True, separators=(",", ":"), ensure_ascii=True
        ).encode("utf-8")
    except (TypeError, ValueError, RecursionError):
        return None


def load_refusal_catalog() -> Optional[dict[str, Any]]:
    """The SHARED refusal catalog, loaded lazily at the diagnostic boundary.

    The load is BEST EFFORT: a missing, a malformed or a drifted catalog
    makes the CURRENT diagnostic facts unavailable and it never changes the
    legacy behaviour, the native dispatch or a public contract.  The
    catalog is read as data and it is never imported and never executed.
    """

    try:
        raw = (Path(__file__).resolve().parent / REFUSAL_CATALOG_PACKAGE
               / REFUSAL_CATALOG_FILENAME).read_bytes()
    except OSError:
        return None
    try:
        document = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, ValueError, RecursionError):
        # A deeply nested document is a BOUNDED parser failure: the
        # CURRENT facts are unavailable and the legacy behaviour, the
        # native dispatch and the public contract are unchanged.
        return None
    if not isinstance(document, dict) or set(document) != set(REFUSAL_CATALOG_KEYS):
        return None
    if document["schemaVersion"] != REFUSAL_CATALOG_SCHEMA:
        return None
    source = document["sourceBeforeSha256"]
    if not isinstance(source, str) or re.fullmatch(r"[0-9a-f]{64}", source) is None:
        return None
    if source != REFUSAL_CATALOG_SOURCE_BEFORE_SHA256:
        return None
    rows = document["predicates"]
    if not isinstance(rows, list) or not rows:
        return None
    index: dict[str, dict[str, Any]] = {}
    for row in rows:
        if not isinstance(row, dict) or set(row) != set(REFUSAL_CATALOG_ROW_KEYS):
            return None
        identifier = row["id"]
        if not isinstance(identifier, str) or identifier in index:
            return None
        index[identifier] = row
    canonical = _canonical_catalog_bytes(document)
    if canonical is None:
        return None
    digest = hashlib.sha256(canonical).hexdigest()
    if digest != REFUSAL_CATALOG_CANONICAL_SHA256:
        # The catalog is MUTATED or it is re-signed by its own rows: the
        # frozen digest is the authority and a recomputed one never is.
        return None
    return {
        "rows": index,
        "sha256": digest,
        "sourceBeforeSha256": source,
    }


def _exception_family(error: BaseException) -> str:
    """The ACTUAL class family of ONE exception.

    The family is the ordered actual class of the exception and it never
    includes a library name, a message, a path, an argument or an
    identifier.
    """

    from .acquisition import timeline_provenance as timeline

    if isinstance(error, timeline.TimelineProvenanceError):
        return OBSERVATION_EXCEPTION_TIMELINE
    if isinstance(error, AttributeError):
        return OBSERVATION_EXCEPTION_ATTRIBUTE
    if isinstance(error, OSError):
        return OBSERVATION_EXCEPTION_OS
    if isinstance(error, ValueError):
        return OBSERVATION_EXCEPTION_VALUE
    return OBSERVATION_EXCEPTION_OTHER


def _wrapper_failure_v1_is_admissible(value: Any) -> bool:
    """TRUE for the HISTORICAL v1 wrapper failure facts."""

    return (isinstance(value, dict) and set(value) == set(PREMUX_FAILURE_V1_FIELDS)
            and all(isinstance(value[key], str) for key in PREMUX_FAILURE_V1_FIELDS)
            and value["operation"] in PREMUX_FAILURE_OPERATIONS_V1
            and value["exceptionFamily"] in OBSERVATION_EXCEPTION_FAMILIES[1:]
            and value["causeClass"] in OBSERVATION_CAUSES[1:]
            and (value["exceptionFamily"] == OBSERVATION_EXCEPTION_TIMELINE
                 or value["causeClass"] == OBSERVATION_CAUSE_UNTAGGED))


def _wrapper_failure_v2_is_admissible(
    value: Any, *, catalog: Optional[dict[str, Any]] = None,
) -> bool:
    """TRUE for the CURRENT wrapper failure facts.

    The facts are the exact seven capsule fields.  Every enum is closed,
    every relation is exact and a predicate is admitted only with the
    owner code that its own catalog row declares.
    """

    if not isinstance(value, dict) or set(value) != set(PREMUX_FAILURE_FIELDS):
        return False
    if catalog is None:
        # The CURRENT facts require the frozen catalog that was really
        # loaded: without it they are unavailable and never admitted.
        return False
    operation = value["operation"]
    if not isinstance(operation, str) or operation not in PREMUX_FAILURE_OPERATIONS:
        return False
    family = value["exceptionFamily"]
    if not isinstance(family, str) or family not in OBSERVATION_EXCEPTION_FAMILIES[1:]:
        return False
    cause = value["causeClass"]
    if not isinstance(cause, str) or cause not in OBSERVATION_CAUSES[1:]:
        return False
    if family != OBSERVATION_EXCEPTION_TIMELINE and cause != OBSERVATION_CAUSE_UNTAGGED:
        return False
    owner = value["ownerCode"]
    if owner is not None and (not isinstance(owner, str) or owner not in OWNER_CODES):
        return False
    if family != OBSERVATION_EXCEPTION_TIMELINE and owner is not None:
        return False
    predicate = value["predicateCode"]
    if predicate is not None and not isinstance(predicate, str):
        return False
    if (family != OBSERVATION_EXCEPTION_TIMELINE or owner is None) and predicate is not None:
        return False
    wrapped = value["wrappedExceptionFamily"]
    if wrapped is not None and (
        not isinstance(wrapped, str) or wrapped not in OBSERVATION_EXCEPTION_FAMILIES[1:]
    ):
        return False
    if family != OBSERVATION_EXCEPTION_TIMELINE and wrapped is not None:
        return False
    digest = value["catalogSha256"]
    if not isinstance(digest, str) or re.fullmatch(r"[0-9a-f]{64}", digest) is None:
        return False
    if digest != catalog["sha256"]:
        return False
    if predicate is not None:
        row = catalog["rows"].get(predicate)
        if not isinstance(row, dict) or row.get("expectedOwnerCode") != owner:
            return False
    return True


def premux_failure_is_admissible(
    value: Any, *, expected_invocation_id: str | None, descriptor_bound: bool,
    encoded_size: int, catalog: Optional[dict[str, Any]] = None,
    profile: str = PREMUX_FAILURE_SCHEMA,
) -> bool:
    """TRUE for an EXACT private failure capsule.

    The PROFILE selects the exact shape.  The CURRENT profile is the
    default of every reader and it requires the nine-field CURRENT
    capsule.  The HISTORICAL v1 profile is EXPLICIT and it never makes a
    raw v1 capsule current typed evidence: there is never an old-or-new
    key union and a historical capsule is never upgraded.
    """

    if (descriptor_bound is not True or not isinstance(expected_invocation_id, str)
        or re.fullmatch(r"[0-9a-f]{32}", expected_invocation_id) is None
        or type(encoded_size) is not int or not 0 < encoded_size <= PREMUX_FAILURE_MAXIMUM_BYTES
        or not isinstance(value, dict) or profile not in PREMUX_FAILURE_PROFILES):
        return False
    if profile == PREMUX_FAILURE_V1_SCHEMA:
        if value.get("schemaVersion") != PREMUX_FAILURE_V1_SCHEMA:
            return False
        if set(value) != set(("schemaVersion", "invocationId") + PREMUX_FAILURE_V1_FIELDS):
            return False
        return (value["invocationId"] == expected_invocation_id
                and _wrapper_failure_v1_is_admissible(
                    {key: value[key] for key in PREMUX_FAILURE_V1_FIELDS}))
    if set(value) != set(PREMUX_FAILURE_KEYS):
        return False
    if value.get("schemaVersion") != PREMUX_FAILURE_SCHEMA:
        return False
    if value["invocationId"] != expected_invocation_id:
        return False
    if catalog is None:
        catalog = load_refusal_catalog()
    if catalog is None:
        # The CURRENT capsule requires the frozen catalog: a missing, a
        # malformed or a drifted catalog makes the CURRENT facts
        # unavailable and it never admits an arbitrary caller digest.
        return False
    return _wrapper_failure_v2_is_admissible(
        {key: value[key] for key in PREMUX_FAILURE_FIELDS}, catalog=catalog)


def encode_premux_failure(error: Exception, *, operation: str, invocation_id: str) -> bytes:
    """Encode the fixed private failure facts of ONE refusal.

    The facts are the EXACT CURRENT capsule: the operation that was really
    entered, the actual exception family, the true owner's cause class,
    the owner's own code, the explicit catalog predicate, the direct
    wrapped family and the digest of the catalog that was really read.

    A missing, a malformed or a drifted catalog makes the CURRENT facts
    unavailable: the caller keeps its existing best-effort INVALID
    fallback and its native dispatch.
    """
    from .acquisition import timeline_provenance as timeline

    catalog = load_refusal_catalog()
    if catalog is None:
        raise ValueError("the shared refusal catalog is unavailable")
    family = _exception_family(error)
    cause = OBSERVATION_CAUSE_UNTAGGED
    owner_code = None
    predicate_code = None
    wrapped = None
    if isinstance(error, timeline.TimelineProvenanceError):
        owner_code = error.code if error.code in OWNER_CODES else None
        if error.cause == timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED:
            cause = OBSERVATION_CAUSE_TIME_EXHAUSTED
        elif error.cause == timeline.OBSERVATION_CAUSE_SIZE_EXHAUSTED:
            cause = OBSERVATION_CAUSE_SIZE_EXHAUSTED
        elif error.cause in (
            timeline.OBSERVATION_CAUSE_CLOCK_INVALID, timeline.OBSERVATION_CAUSE_METADATA_MALFORMED,
            timeline.OBSERVATION_CAUSE_STATE_MALFORMED, timeline.OBSERVATION_CAUSE_STATE_FOREIGN,
            timeline.OBSERVATION_CAUSE_STATE_ROLLBACK,
        ):
            cause = OBSERVATION_CAUSE_INVALID
        explicit = error.__cause__
        if explicit is not None:
            wrapped = _exception_family(explicit)
        if owner_code is not None:
            tag = getattr(error, "predicate_code", None)
            row = catalog["rows"].get(tag) if isinstance(tag, str) else None
            if isinstance(row, dict) and row.get("expectedOwnerCode") == owner_code:
                predicate_code = row["id"]
    document = {
        "schemaVersion": PREMUX_FAILURE_SCHEMA, "invocationId": invocation_id,
        "operation": operation, "exceptionFamily": family, "causeClass": cause,
        "ownerCode": owner_code, "predicateCode": predicate_code,
        "wrappedExceptionFamily": wrapped, "catalogSha256": catalog["sha256"],
    }
    payload = json.dumps(document, sort_keys=True, separators=(",", ":")).encode("ascii")
    if not premux_failure_is_admissible(document, expected_invocation_id=invocation_id,
                                       descriptor_bound=True, encoded_size=len(payload),
                                       catalog=catalog):
        raise ValueError("invalid private failure facts")
    return payload


def mapping_proof_refusal(error: Exception) -> str:
    """Project only a typed cause from the active mapping proof owner."""
    from .acquisition import timeline_provenance as timeline

    if not isinstance(error, timeline.TimelineProvenanceError) or error.code != OWNER_CODE_TIME_MAPPING_UNSUPPORTED:
        return REFUSAL_MAPPING_PROOF_FAILED
    if error.cause == timeline.OBSERVATION_CAUSE_TIME_EXHAUSTED:
        return REFUSAL_MAPPING_PROOF_TIME_EXHAUSTED
    if error.cause == timeline.OBSERVATION_CAUSE_SIZE_EXHAUSTED:
        return REFUSAL_MAPPING_PROOF_SIZE_EXHAUSTED
    if error.cause in (
        timeline.OBSERVATION_CAUSE_CLOCK_INVALID,
        timeline.OBSERVATION_CAUSE_METADATA_MALFORMED,
        timeline.OBSERVATION_CAUSE_STATE_MALFORMED,
        timeline.OBSERVATION_CAUSE_STATE_FOREIGN,
        timeline.OBSERVATION_CAUSE_STATE_ROLLBACK,
    ):
        return REFUSAL_MAPPING_PROOF_INVALID_STATE
    return REFUSAL_MAPPING_PROOF_FAILED


def default_transport_fact() -> dict[str, Any]:
    return {"readState": "not_read", "byteCount": None,
            "payloadClass": "not_checked", "wrapperFailure": None}


def transport_fact_is_admissible(value: Any, *, version: str = SCHEMA_VERSION) -> bool:
    """TRUE for an EXACT private transport fact.

    The CURRENT record carries the seven-field wrapper failure and the
    HISTORICAL records keep their own accepted shapes.  The record version
    selects the profile and there is never an old-or-new key union.
    """

    if not isinstance(value, dict) or set(value) != set(TRANSPORT_KEYS):
        return False
    if value["readState"] in ("not_read", "read_failed"):
        return (value["byteCount"] is None and value["payloadClass"] == "not_checked"
                and value["wrapperFailure"] is None)
    size = value["byteCount"]
    if (value["readState"] != "read" or type(size) is not int
        or not 0 <= size <= PREMUX_TRANSPORT_MAXIMUM_BYTES
        or value["payloadClass"] not in TRANSPORT_PAYLOAD_CLASSES):
        return False
    if (size == 0) != (value["payloadClass"] == "empty"):
        return False
    if value["payloadClass"] == "failure_envelope":
        if size > PREMUX_FAILURE_MAXIMUM_BYTES:
            return False
        if version == SCHEMA_VERSION:
            return _wrapper_failure_v2_is_admissible(
                value["wrapperFailure"], catalog=load_refusal_catalog())
        if version == HISTORICAL_SCHEMA_VERSION:
            # The HISTORICAL producer-v5 record carries the v1 wrapper facts
            # of its own profile: that reading is SEPARATE from the CURRENT
            # capsule and it never makes a raw v1 capsule current evidence.
            return _wrapper_failure_v1_is_admissible(value["wrapperFailure"])
        return False
    if value["payloadClass"] == "legacy_invalid" and size != len(b"INVALID"):
        return False
    return value["wrapperFailure"] is None


def transport_read_fact(
    payload: bytes, *, parsed: bool, document: Any = None,
    expected_invocation_id: str | None = None, descriptor_bound: bool = False,
) -> dict[str, Any]:
    if not isinstance(payload, bytes) or len(payload) > PREMUX_TRANSPORT_MAXIMUM_BYTES:
        raise ValueError("unbounded private transport read")
    wrapper = None
    if not payload:
        kind = "empty"
    elif payload == b"INVALID":
        kind = "legacy_invalid"
    elif parsed is not True:
        # A strict decoder refusal, not a claim about the syntax alone.
        kind = "invalid_json"
    elif premux_failure_is_admissible(document, expected_invocation_id=expected_invocation_id,
                                     descriptor_bound=descriptor_bound, encoded_size=len(payload),
                                     profile=PREMUX_FAILURE_SCHEMA):
        # The CURRENT parent transport requires the CURRENT capsule: a raw
        # HISTORICAL v1 capsule is never current typed evidence.
        kind = "failure_envelope"
        wrapper = {key: document[key] for key in PREMUX_FAILURE_FIELDS}
    elif (isinstance(document, dict) and set(document) == set(PREMUX_SUCCESS_KEYS)
          and document["schemaVersion"] == PREMUX_SUCCESS_SCHEMA):
        kind = "success_envelope"
    else:
        kind = "invalid_envelope"
    return {"readState": "read", "byteCount": len(payload),
            "payloadClass": kind, "wrapperFailure": wrapper}

#: The EXACT refusal vocabulary of EVERY stage.  A stage may only carry a
#: refusal of its own vocabulary and its outcome and its refusal must agree.
STAGE_REFUSALS = {
    STAGE_PENDING_PROOF: (
        REFUSAL_NONE,
        REFUSAL_PENDING_PROOF_MISSING,
        REFUSAL_PENDING_PROOF_CONTEXT,
        REFUSAL_PENDING_PROOF_CACHE,
        REFUSAL_PENDING_PROOF_SELECTION,
        REFUSAL_PENDING_PROOF_UNEXPECTED,
        REFUSAL_PENDING_PROOF_CONTEXT_UNAVAILABLE,
        REFUSAL_PENDING_PROOF_IDENTITY_UNAVAILABLE,
        REFUSAL_PENDING_PROOF_LINEAGE_ABSENT,
        REFUSAL_PENDING_PROOF_ENTRY_ABSENT,
        REFUSAL_PENDING_PROOF_OBSERVATION_ABSENT,
        REFUSAL_PENDING_PROOF_OBSERVATION_SOURCE_MISMATCH,
        REFUSAL_PENDING_PROOF_OBSERVATION_POSTPROCESSOR_ABSENT,
        REFUSAL_PENDING_PROOF_OBSERVATION_INVALID,
        REFUSAL_PENDING_PROOF_OBSERVATION_TRANSFORM_UNPROVED,
        REFUSAL_PENDING_PROOF_OBSERVATION_BUDGET_EXHAUSTED,
    ),
    STAGE_MAPPING_FINALIZATION: (
        REFUSAL_NONE,
        REFUSAL_MAPPING_PROOF_FAILED,
        REFUSAL_MAPPING_PROOF_TIME_EXHAUSTED,
        REFUSAL_MAPPING_PROOF_SIZE_EXHAUSTED,
        REFUSAL_MAPPING_PROOF_INVALID_STATE,
        REFUSAL_MAPPING_ARTIFACT_UNAVAILABLE,
        REFUSAL_MAPPING_CACHE_BINDING_FAILED,
        REFUSAL_MAPPING_NOT_BOUND,
    ),
    STAGE_CALLBACK_DISPATCH: (
        REFUSAL_NONE,
        REFUSAL_CALLBACK_NOT_CONFIGURED,
        REFUSAL_CALLBACK_NO_CONTEXT,
        REFUSAL_CALLBACK_NO_CACHE_ENTRY,
        REFUSAL_CALLBACK_NO_PROVENANCE,
        REFUSAL_CALLBACK_UNEXPECTED,
    ),
    STAGE_QUALIFICATION: (
        REFUSAL_NONE,
        REFUSAL_QUALIFICATION_OBSERVATIONS,
        REFUSAL_QUALIFICATION_MAPPING,
        REFUSAL_QUALIFICATION_AUTHORITY,
        *QUALIFICATION_AUTHORITY_REFUSALS,
        REFUSAL_QUALIFICATION_CONTEXT,
        REFUSAL_QUALIFICATION_GENERATION,
        REFUSAL_QUALIFICATION_CACHE,
        REFUSAL_QUALIFICATION_PROVENANCE,
        REFUSAL_QUALIFICATION_EXTRACTION,
        REFUSAL_QUALIFICATION_UNEXPECTED,
    ),
    STAGE_WRITE_COMPLETION: (
        REFUSAL_NONE,
        REFUSAL_WRITE_ROUTE,
        REFUSAL_WRITE_CONTRACT,
        REFUSAL_WRITE_LIFETIME,
        REFUSAL_WRITE_FAILED,
        REFUSAL_WRITE_MAPPING_FAILED,
    ),
}


def source_identity_digest(source_identity: str | None) -> str | None:
    """The one-way digest of a source identity.

    The identity itself stays private: only its digest is ever recorded.
    """

    if not isinstance(source_identity, str) or not source_identity:
        return None
    import hashlib

    return hashlib.sha256(source_identity.encode("utf-8")).hexdigest()


def producer_diagnostic_path(private_root: Path | str | None, task_id: str) -> Path:
    """The EXACT private path of ONE task's producer diagnostic.

    The task identity is the CANONICAL owner identity: it can never carry a
    path separator, a traversal or an absolute path, so the joined path can
    never escape the owned private root.
    """

    if private_root is None:
        raise ValueError("the producer diagnostic needs an owned private root")
    if not isinstance(task_id, str) or not TASK_ID_PATTERN.fullmatch(task_id):
        raise ValueError("the producer diagnostic needs a canonical task identity")
    return (
        Path(private_root)
        / DIAGNOSTIC_DIRECTORY
        / task_id
        / DIAGNOSTIC_FILENAME
    )


def _linked_or_missing(directory: Path) -> bool:
    """TRUE when a directory component is missing, a link or not a directory.

    The check is the OWNED non-link discipline of the project: every
    component of the path is inspected with ``lstat`` and a link is never
    followed and never written through.
    """

    try:
        status = os.lstat(directory)
    except OSError:
        return True
    if os.path.islink(directory):
        return True
    return not os.path.isdir(directory)


def _has_linked_ancestor(path: Path) -> bool:
    """TRUE when ANY ancestor of a path is a symbolic link.

    The walk never resolves a link and it never stops at the first missing
    component: a not yet created directory is legitimate while an installed
    link is not.
    """

    current = Path(path).absolute()
    while True:
        try:
            os.lstat(current)
        except OSError:
            parent = current.parent
            if parent == current:
                return False
            current = parent
            continue
        if os.path.islink(current):
            return True
        parent = current.parent
        if parent == current:
            return False
        current = parent


def record_is_admissible(record: Any) -> bool:
    """TRUE when the record satisfies the OWN admission rules.

    The rules are the OWNER's own: the exact key set, the exact types, the
    refusal vocabulary of EVERY stage and the relationship between an
    outcome and its refusal.  A cross-stage refusal, a reached stage that
    carries a refusal, a refused stage without a refusal, a missing stage
    and an UNBOUND owner tuple are all refused.

    The SAME rule is applied by the writer BEFORE it creates, writes or
    replaces a file and by the reader BEFORE it accepts a record: there is
    no second, looser admission.
    """

    if not isinstance(record, dict) or set(record) != set(RECORD_KEYS):
        return False
    if record["schemaVersion"] != SCHEMA_VERSION:
        return False
    task_id = record["taskId"]
    if not isinstance(task_id, str) or TASK_ID_PATTERN.fullmatch(task_id) is None:
        return False
    acquisition = record["acquisitionRecordId"]
    if not isinstance(acquisition, str) or not acquisition:
        return False
    digest = record["sourceIdentityDigest"]
    if not isinstance(digest, str) or not digest:
        return False
    stages = record["stages"]
    if not isinstance(stages, dict) or set(stages) != set(STAGES):
        return False
    observation = record["observation"]
    if not isinstance(observation, dict) or set(observation) != set(OBSERVATION_KEYS):
        return False
    if observation["descriptorState"] not in OBSERVATION_DESCRIPTOR_STATES:
        return False
    if observation["lastObservationPhase"] not in OBSERVATION_PHASES:
        return False
    if observation["exceptionFamily"] not in OBSERVATION_EXCEPTION_FAMILIES:
        return False
    if observation["causeClass"] not in OBSERVATION_CAUSES:
        return False
    entered = observation["enteredCount"]
    completed = observation["completedCount"]
    if type(entered) is not int or isinstance(entered, bool) or entered < 0:
        return False
    if type(completed) is not int or isinstance(completed, bool) or completed < 0:
        return False
    if completed > entered:
        return False
    if not transport_fact_is_admissible(observation["transport"]):
        return False
    for stage in STAGES:
        fact = stages[stage]
        if not isinstance(fact, dict) or set(fact) != set(STAGE_KEYS):
            return False
        outcome = fact["outcome"]
        refusal = fact["refusal"]
        if not isinstance(outcome, str) or outcome not in OUTCOMES:
            return False
        # The refusal must belong to the vocabulary of ITS OWN stage: a
        # cross-stage refusal code is never admitted.
        if not isinstance(refusal, str) or refusal not in STAGE_REFUSALS[stage]:
            return False
        # The outcome and its refusal must agree.
        if outcome == OUTCOME_UNREACHED and refusal != REFUSAL_NONE:
            return False
        if outcome == OUTCOME_REACHED and refusal != REFUSAL_NONE:
            return False
        if outcome == OUTCOME_REFUSED and refusal == REFUSAL_NONE:
            return False
    return True


class ProducerTrace:
    """The PRIVATE facts of ONE producer execution.

    The trace is created for ONE acquisition and it is handed down with that
    execution.  A stage that was never reached stays ``unreached``: it is
    never a success and never a zero.
    """

    def __init__(
        self,
        *,
        task_id: str,
        acquisition_record_id: str | None = None,
        source_identity: str | None = None,
        owner_resolved: bool = True,
    ) -> None:
        self._task_id = task_id
        self._acquisition_record_id = acquisition_record_id
        self._source_identity_digest = source_identity_digest(source_identity)
        # Whether the OWN owner identity of this execution could be
        # resolved.  An UNKNOWN owner is never retagged: the identity stays
        # absent and the record is no evidence.
        self._owner_resolved = bool(owner_resolved)
        self._stages: dict[str, dict[str, str]] = {
            stage: {"outcome": OUTCOME_UNREACHED, "refusal": REFUSAL_NONE}
            for stage in STAGES
        }
        # The ACTUAL observation facts of THIS download composition.  They
        # are boundary facts: the descriptor state that was really
        # reached, the phase that was really entered last, the OWNED type
        # family and cause of a refusal and the boundary counters.
        self._observation: dict[str, Any] = {
            "descriptorState": OBSERVATION_DESCRIPTOR_NOT_CHECKED,
            "lastObservationPhase": OBSERVATION_PHASE_NOT_ENTERED,
            "exceptionFamily": OBSERVATION_EXCEPTION_NONE,
            "causeClass": OBSERVATION_CAUSE_NONE,
            "enteredCount": 0,
            "completedCount": 0,
            "transport": default_transport_fact(),
        }
        self._persisted = False
        self._bound = False

    # -- the private identity ---------------------------------------------

    @property
    def task_id(self) -> str:
        return self._task_id

    @property
    def acquisition_record_id(self) -> str | None:
        return self._acquisition_record_id

    def bind_owner_tuple(
        self, *, acquisition_record_id: str, source_identity: str | None = None
    ) -> None:
        """Bind the STABLE owner tuple of THIS producer execution.

        The values are the ACTUAL owner values: the once-created acquisition
        record id of the acquisition owner and the consumed source identity.
        The binding happens ONCE: a later observation that disagrees can never
        retag the record, and an unresolvable owner identity leaves the
        identity absent.
        """

        if self._bound:
            return
        if not self._owner_resolved:
            # The OWN owner identity of this execution is UNKNOWN: it is
            # never filled in from another seam and the record stays
            # unbound.
            return
        self._bound = True
        self._acquisition_record_id = acquisition_record_id
        if source_identity is not None:
            self._source_identity_digest = source_identity_digest(source_identity)

    # -- the stage facts ----------------------------------------------------

    def reach(self, stage: str) -> None:
        """Record that a stage was reached and produced its own result.

        The diagnostic NEVER raises into the product path: an unknown stage
        is ignored and the legacy result of the caller is unchanged.
        """

        if stage not in self._stages:
            return
        fact = self._stages[stage]
        if fact["outcome"] != OUTCOME_UNREACHED:
            # The FIRST decision of a stage wins: a later observation never
            # rewrites an earlier one.
            return
        fact["outcome"] = OUTCOME_REACHED
        fact["refusal"] = REFUSAL_NONE

    def refuse(self, stage: str, refusal: str) -> None:
        """Record the FIRST refusal of a stage.

        The refusal must belong to the vocabulary of ITS OWN stage: a
        foreign or unknown refusal is ignored and it never raises into the
        product path.
        """

        if stage not in self._stages:
            return
        if refusal not in STAGE_REFUSALS.get(stage, ()):
            return
        fact = self._stages[stage]
        if fact["outcome"] != OUTCOME_UNREACHED:
            return
        fact["outcome"] = OUTCOME_REFUSED
        fact["refusal"] = refusal

    def stage_fact(self, stage: str) -> dict[str, str]:
        """The fact of ONE stage."""

        if stage not in self._stages:
            raise ValueError("unknown producer stage")
        return dict(self._stages[stage])

    # -- the observation facts ---------------------------------------------

    def observe_descriptor(self, state: str) -> None:
        """Record the ACTUAL state of the private observation descriptor.

        The state is the CLOSED vocabulary of the create/chmod boundary:
        an unknown state is ignored and it never raises into the product
        path.
        """

        if state not in OBSERVATION_DESCRIPTOR_STATES:
            return
        self._observation["descriptorState"] = state

    def observe_phase(self, phase: str) -> None:
        """Record the ACTUAL observation phase that was entered.

        The phase is monotonic in the composed chain: a LATER phase
        replaces an earlier one and an earlier phase never overwrites a
        later one.
        """

        if phase not in OBSERVATION_PHASES:
            return
        current = self._observation["lastObservationPhase"]
        if current == OBSERVATION_PHASE_COMPLETE:
            return
        try:
            reached = OBSERVATION_PHASES.index(phase)
            already = OBSERVATION_PHASES.index(current)
        except ValueError:
            return
        if reached > already:
            self._observation["lastObservationPhase"] = phase

    def observe_entered(self) -> None:
        """Count ONE entered observation boundary."""

        self._observation["enteredCount"] = int(self._observation["enteredCount"]) + 1

    def observe_completed(self) -> None:
        """Count ONE completed observation boundary."""

        self._observation["completedCount"] = int(self._observation["completedCount"]) + 1

    def observe_exception(self, family: str, cause: str = OBSERVATION_CAUSE_UNTAGGED) -> None:
        """Record the OWNED type family and cause of an observation refusal.

        The family and the cause are the CLOSED vocabularies: no dynamic
        class name, no message, no errno, no path and no identifier ever
        enters the record.
        """

        if family not in OBSERVATION_EXCEPTION_FAMILIES:
            return
        if cause not in OBSERVATION_CAUSES:
            return
        self._observation["exceptionFamily"] = family
        self._observation["causeClass"] = cause

    def observation_fact(self) -> dict[str, Any]:
        """The observation facts of THIS execution."""

        result = dict(self._observation)
        transport = dict(result["transport"])
        if transport["wrapperFailure"] is not None:
            transport["wrapperFailure"] = dict(transport["wrapperFailure"])
        result["transport"] = transport
        return result

    def observe_transport(self, fact: dict[str, Any]) -> None:
        """Retain only a complete closed fact, without sharing caller state."""
        if not transport_fact_is_admissible(fact):
            return
        value = dict(fact)
        if value["wrapperFailure"] is not None:
            value["wrapperFailure"] = dict(value["wrapperFailure"])
        self._observation["transport"] = value

    # -- the record ---------------------------------------------------------

    def snapshot(self) -> dict[str, Any]:
        """The private record of this execution."""

        return {
            "schemaVersion": SCHEMA_VERSION,
            "taskId": self._task_id,
            "acquisitionRecordId": self._acquisition_record_id,
            "sourceIdentityDigest": self._source_identity_digest,
            "observation": self.observation_fact(),
            "stages": {
                stage: {
                    "outcome": self._stages[stage]["outcome"],
                    "refusal": self._stages[stage]["refusal"],
                }
                for stage in STAGES
            },
        }

    def persist(self, private_root: Path | str | None) -> Optional[dict[str, Any]]:
        """Write the private record ATOMICALLY.  It is best effort.

        A failed write is never fatal: the legacy return and exception of
        the caller stay exactly the same and no qualified source document is
        created by it.

        The OWNED non-link discipline is applied to EVERY ancestor: a linked
        root, subdirectory or task directory is refused BEFORE a temporary is
        created, so an installed link can never redirect the write outside
        the owned root.
        """

        if self._persisted or private_root is None:
            return None
        record = self.snapshot()
        # The OWN invariant of this owner is enforced BEFORE any file is
        # created, written or replaced: an UNRESOLVED, UNBOUND or invalid
        # record is never persisted.  An existing valid record of the SAME
        # task therefore keeps its EXACT bytes: a later invocation without a
        # resolved owner never replaces stronger actual facts.
        if not record_is_admissible(record):
            return None
        temporary: Optional[Path] = None
        try:
            path = producer_diagnostic_path(private_root, self._task_id)
            root = Path(private_root)
            # The EXACT owned containment: the record path is inside the
            # owned root and the canonical task identity can never carry a
            # traversal or an absolute path.
            if not path.resolve().is_relative_to(root.resolve()):
                return None
            # EVERY ancestor of the owned root and of the diagnostics
            # directory is inspected BEFORE anything is created: an installed
            # link can never redirect the write outside the owned root.
            if _has_linked_ancestor(root) or _has_linked_ancestor(path.parent.parent):
                return None
            path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            # The CREATED components are real directories and never links.
            for directory in (root, path.parent.parent, path.parent):
                if _linked_or_missing(directory):
                    return None
            if path.is_symlink():
                return None
            temporary = path.with_name(f"{path.name}.tmp.{secrets.token_hex(8)}")
            payload = json.dumps(
                record, ensure_ascii=False, sort_keys=True, separators=(",", ":")
            )
            descriptor = os.open(
                temporary, os.O_CREAT | os.O_EXCL | os.O_WRONLY | os.O_NOFOLLOW, 0o600
            )
            try:
                os.write(descriptor, payload.encode("utf-8"))
                os.fsync(descriptor)
            finally:
                os.close(descriptor)
            temporary.replace(path)
            self._persisted = True
            return record
        except (OSError, ValueError, TypeError):
            # A failed persistence is BEST EFFORT: the legacy result of the
            # caller is unchanged and only this temporary is cleaned.
            if temporary is not None:
                try:
                    temporary.unlink()
                except OSError:
                    pass
            return None


def read_producer_diagnostic(
    private_root: Path | str | None, task_id: str
) -> Optional[dict[str, Any]]:
    """Read the private producer diagnostic of ONE task.

    A missing, foreign, malformed or unbound record stays absent: it is
    never reconstructed and never filled in.
    """

    if private_root is None or not isinstance(task_id, str) or not task_id:
        return None
    try:
        path = producer_diagnostic_path(private_root, task_id)
        for component in (path.parent, path.parent.parent):
            status = os.lstat(component)
            if not stat.S_ISDIR(status.st_mode) or os.path.islink(component):
                return None
        if os.path.islink(path):
            return None
        record = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError, TypeError):
        return None
    # The SAME admission rule as the writer: an exact key set, the exact
    # types, the refusal vocabulary of EVERY stage, the agreement of an
    # outcome and its refusal and a BOUND owner tuple.
    if not record_is_admissible(record):
        return None
    if record["taskId"] != task_id:
        return None
    return record
