"""The privacy-safe Stage B chapter diagnostic.

It records FACTS about a rejected candidate: shapes, counts, enums and
booleans. It NEVER records a Provider response, a transcript, an evidence
text, a title, a Cookie, a key, a private path, raw media or an evidence id.

Every value it produces is one of:

* an integer (a count, a timestamp, an index),
* a boolean,
* an enum from a frozen vocabulary,
* a key name taken from the FROZEN candidate vocabulary (a model's unknown
  key is counted, never named — a rogue key could carry text).

It is an internal diagnostic: it never changes a public endpoint, a public
schema or a public error envelope.
"""

from __future__ import annotations

import math
import re
from itertools import islice
from typing import Any

from .quality import (
    assess_chapter_balance,
    chapter_anchors,
    chapter_balance_constraints,
    chapter_balance_requirements,
    substantive_region_count,
)


_CONCEPT_FAILURE_MESSAGES = {
    "The provider response is not strict JSON.": "envelope_json",
    "The provider response is not an object.": "envelope_type",
    "The provider answer has not exactly one choice.": "choice_count",
    "The provider choice is malformed.": "choice_type",
    "The provider answer has no finish reason.": "finish_absent",
    "The provider answer is truncated.": "finish_incomplete",
    "The provider message is malformed.": "message_type",
    "The provider answer has not exactly one tool call.": "tool_count",
    "The provider called another tool.": "tool_name",
    "The provider tool arguments are malformed.": "tool_arguments_type",
    "The provider tool arguments are not strict JSON.": "tool_arguments_json",
    "The provider answered with a tool call.": "unexpected_tool",
    "The provider content is absent.": "content_absent",
    "The provider content is not strict JSON.": "content_json",
    "The provider content is not an object.": "content_type",
    "the candidate is not an object": "candidate_type",
    "the candidate is not the approved shape": "candidate_schema",
    "a candidate key is duplicated": "node_key_duplicate",
    "a node cites an evidence that does not exist": "node_reference",
    "a node time is outside its cited evidence": "node_seek",
    "a derived node identity collides": "node_identity_duplicate",
    "an edge endpoint does not exist": "edge_endpoint",
    "a self edge is refused": "edge_self",
    "an edge relation is unknown": "edge_relation",
    "an edge cites an evidence that does not exist": "edge_reference",
    "an edge does not cite evidence of both of its endpoints": "edge_witness",
    "a derived edge identity collides": "edge_identity_duplicate",
    "the graph exceeds the bounded size": "graph_size",
}
CONCEPT_FAILURE_CLASSES = (*_CONCEPT_FAILURE_MESSAGES.values(), "unknown")
CONCEPT_VALIDATION_STAGES = (
    "response_unpack", "wire_validation", "scope_expansion", "final_candidate", "publication_validation", "unknown"
)
_CONCEPT_FINISH_CATEGORIES = {
    "length": "output_limit",
    "content_filter": "filtered",
    "insufficient_system_resource": "provider_capacity",
    "aborted": "aborted",
}
_CONCEPT_FINISH_CATEGORY_VALUES = (*_CONCEPT_FINISH_CATEGORIES.values(), "unknown")
_CONCEPT_FIELDS = frozenset({"schemaVersion", "status", "assertions", "nodes", "edges", "candidateKey",
    "label", "kind", "evidenceIds", "seekMs", "sourceKey", "targetKey", "relation"})
_CONCEPT_KEYWORDS = frozenset({"type", "const", "enum", "required", "additionalProperties",
    "minLength", "maxLength", "pattern", "minItems", "maxItems", "uniqueItems",
    "minimum", "maximum", "oneOf", "anyOf", "allOf"})


def classify_incomplete_concept_finish(reason: str) -> str:
    return _CONCEPT_FINISH_CATEGORIES.get(reason, "unknown")


def build_concept_failure_diagnostic(
    error: BaseException, candidate: Any = None, validator: Any = None, *,
    validation_stage: str | None = None,
) -> dict[str, Any]:
    """Classify a refusal, never its dynamic message, candidate text or unknown keys."""
    result: dict[str, Any] = {
        "failureClass": _CONCEPT_FAILURE_MESSAGES.get(str(error), "unknown"),
        "nodeCount": len(candidate["nodes"]) if isinstance(candidate, dict) and isinstance(candidate.get("nodes"), list) else None,
        "edgeCount": len(candidate["edges"]) if isinstance(candidate, dict) and isinstance(candidate.get("edges"), list) else None,
        "violations": [],
    }
    finish_category = getattr(error, "concept_finish_category", None)
    if (validation_stage == "response_unpack" and result["failureClass"] == "finish_incomplete"
            and candidate is None and isinstance(finish_category, str)
            and finish_category in _CONCEPT_FINISH_CATEGORY_VALUES):
        result["finishCategory"] = finish_category
    if validator is not None and candidate is not None:
        for violation in islice(validator.iter_errors(candidate), 8):
            # oneOf contexts are already produced by jsonschema; inspect at most eight.
            for entry in islice(iter((violation, *islice(violation.context, 7))), 8 - len(result["violations"])):
                result["violations"].append({
                    "keyword": entry.validator if entry.validator in _CONCEPT_KEYWORDS else "unknown",
                    "location": ["item" if isinstance(value, int) else value if value in _CONCEPT_FIELDS else "unknown"
                        for value in islice(entry.absolute_path, 8)],
                })
            if len(result["violations"]) == 8:
                break
    return result

# --- the PRIVATE Provider transport record --------------------------------

#: The schema of the CURRENT private chapter stage.  It is the exact v2
#: profile: the ten existing fields plus the required provider transport.
STAGE_SCHEMA_VERSION = "v3-media-grounded-chapter-diagnostic/v2"

#: The schema of the HISTORICAL private chapter stage.  Its bytes and its
#: meaning remain and they are never upgraded implicitly.
HISTORICAL_STAGE_SCHEMA_VERSION = "v3-media-grounded-chapter-diagnostic/v1"

#: The schema of the CURRENT private chapter diagnostic set envelope.  Its
#: raw keys are unchanged: schemaVersion, taskId and stages.
DIAGNOSTIC_SET_SCHEMA_VERSION = "v3-media-grounded-chapter-diagnostic-set/v2"

#: The schema of the HISTORICAL private chapter diagnostic set envelope.
#: It contains ONLY the strict historical v1 stages.
HISTORICAL_DIAGNOSTIC_SET_SCHEMA_VERSION = "v3-media-grounded-chapter-diagnostic-set/v1"

#: The schema of the PRIVATE Provider transport record.  It is an INTERNAL
#: record: it carries no response body, no header, no URL, no model, no
#: Provider identity, no path, no token, no key value, no length and no
#: digest.
PROVIDER_TRANSPORT_SCHEMA_VERSION = "navia-private-provider-transport/v1"

#: The EXACT key set of the private Provider transport record.
PROVIDER_TRANSPORT_KEYS = ("schemaVersion", "attemptCountKnown", "attempts")

#: The EXACT key set of ONE attempt record.
PROVIDER_TRANSPORT_ATTEMPT_KEYS = ("upstreamHttpStatus", "errorFamily")

#: The BOUNDED number of attempt records of ONE adapter instance.  It is
#: the SAME unchanged request budget of the adapter and it is never a newly
#: claimed global cap.
PROVIDER_TRANSPORT_MAX_ATTEMPTS = 8

#: The CLOSED families of an ACTUAL Provider HTTP attempt.
TRANSPORT_ERROR_FAMILY_NONE = "none"
TRANSPORT_ERROR_FAMILY_HTTP_ERROR = "http_error"
TRANSPORT_ERROR_FAMILY_TIMEOUT = "timeout"
TRANSPORT_ERROR_FAMILY_TRANSPORT_ERROR = "transport_error"
TRANSPORT_ERROR_FAMILY_RESPONSE_INVALID = "response_invalid"
TRANSPORT_ERROR_FAMILY_UNKNOWN = "unknown"

TRANSPORT_ERROR_FAMILIES = (
    TRANSPORT_ERROR_FAMILY_NONE,
    TRANSPORT_ERROR_FAMILY_HTTP_ERROR,
    TRANSPORT_ERROR_FAMILY_TIMEOUT,
    TRANSPORT_ERROR_FAMILY_TRANSPORT_ERROR,
    TRANSPORT_ERROR_FAMILY_RESPONSE_INVALID,
    TRANSPORT_ERROR_FAMILY_UNKNOWN,
)


def validated_upstream_status(value: Any) -> int | None:
    """The validated upstream HTTP status of an ACTUAL response.

    Only an integer between 100 and 599 is a status: a boolean, a string
    and every other value is no observed status.
    """

    if type(value) is not int or isinstance(value, bool):
        return None
    if 100 <= value <= 599:
        return value
    return None


def build_provider_transport(
    *, attempt_count_known: bool, attempts: list[Any] | None = None
) -> dict[str, Any]:
    """The EXACT private Provider transport record of ONE stage.

    A KNOWN count carries the ordered ACTUAL attempt observations of the
    adapter instance.  An UNKNOWN count carries an empty list: it means
    uninstrumented and it is never a zero physical request count.

    An attempt that is not EXACTLY validated never enters the record: a
    BOOLEAN is not a status, an unknown family is not a family, a
    successful family without an observed status is never an inferred
    success and the list never exceeds the unchanged request budget of
    the adapter.
    """

    known = type(attempt_count_known) is bool and attempt_count_known
    records: list[dict[str, Any]] = []
    if known:
        for attempt in attempts or []:
            if len(records) >= PROVIDER_TRANSPORT_MAX_ATTEMPTS:
                break
            if not isinstance(attempt, dict) or set(attempt) != set(PROVIDER_TRANSPORT_ATTEMPT_KEYS):
                continue
            status = attempt.get("upstreamHttpStatus")
            family = attempt.get("errorFamily")
            if status is not None and (
                type(status) is not int or isinstance(status, bool) or not 100 <= status <= 599
            ):
                continue
            if family not in TRANSPORT_ERROR_FAMILIES:
                continue
            # The COMBINATION rule: a successful family REQUIRES an
            # observed status and it is never inferred from an absent one.
            if family == TRANSPORT_ERROR_FAMILY_NONE and status is None:
                continue
            records.append({"upstreamHttpStatus": status, "errorFamily": family})
    return {
        "schemaVersion": PROVIDER_TRANSPORT_SCHEMA_VERSION,
        "attemptCountKnown": known,
        "attempts": records,
    }


def provider_transport_is_valid(
    value: Any, *, expected_attempt_count: int | None = None
) -> bool:
    """TRUE for an EXACT, validated private Provider transport record.

    The record is validated as a WHOLE: the exact key set, the exact
    schema, the strict boolean, the bounded list, the exact attempt keys,
    the validated status, the closed family and the combination rule.

    When the actual outbound attempt count of the stage is known, a KNOWN
    transport count MUST agree with it: the length of the attempt list is
    the count and a disagreement is never a partial success.
    """

    if not isinstance(value, dict) or set(value) != set(PROVIDER_TRANSPORT_KEYS):
        return False
    if value["schemaVersion"] != PROVIDER_TRANSPORT_SCHEMA_VERSION:
        return False
    known = value["attemptCountKnown"]
    if type(known) is not bool:
        return False
    attempts = value["attempts"]
    if not isinstance(attempts, list):
        return False
    if len(attempts) > PROVIDER_TRANSPORT_MAX_ATTEMPTS:
        return False
    if not known and attempts:
        # An UNKNOWN count carries an empty list: it is uninstrumented and
        # it is never a zero physical request count.
        return False
    for attempt in attempts:
        if not isinstance(attempt, dict) or set(attempt) != set(PROVIDER_TRANSPORT_ATTEMPT_KEYS):
            return False
        status = attempt["upstreamHttpStatus"]
        if status is not None and (
            type(status) is not int or isinstance(status, bool) or not 100 <= status <= 599
        ):
            return False
        family = attempt["errorFamily"]
        if family not in TRANSPORT_ERROR_FAMILIES:
            return False
        if family == TRANSPORT_ERROR_FAMILY_NONE and status is None:
            return False
    if known and expected_attempt_count is not None:
        if type(expected_attempt_count) is not int or isinstance(expected_attempt_count, bool):
            return False
        if expected_attempt_count < 0:
            return False
        if len(attempts) != expected_attempt_count:
            return False
    return True

#: The FROZEN candidate vocabulary. A key outside it is counted, not named.
TOP_LEVEL_KEYS = frozenset({
    "brief", "claims", "chapters", "unresolvedEvidenceConflict",
})
BRIEF_KEYS = frozenset({"text", "evidenceIds"})
CLAIM_KEYS = frozenset({"text", "evidenceIds"})
CHAPTER_KEYS = frozenset({"title", "thesis", "evidenceIds", "relationToPrevious"})
RELATIONS = frozenset({
    "opening", "continuation", "contrast", "cause_effect", "example", "conclusion",
})

#: The frozen chapter bounds (the independent validator's bounds).
MIN_CHAPTERS = 2
MAX_CHAPTERS = 12

#: The frozen claim bounds (the independent validator's bounds).
MIN_CLAIMS = 2
MAX_CLAIMS = 8

#: The frozen normalized text ranges of every candidate text field.
TEXT_RANGES = {
    "brief": (20, 100),
    "claim": (8, 240),
    "chapterTitle": (4, 80),
    "chapterThesis": (8, 500),
}

#: The frozen text TYPE classes.
TEXT_TYPES = frozenset({"absent", "null", "string", "not_a_string"})

#: The frozen normalized text LENGTH buckets.
TEXT_LENGTH_BUCKETS = frozenset({"unknown", "empty", "too_short", "in_range", "too_long"})

#: The frozen evidence-id CONTAINER classes.  The EMPTY list is its OWN
#: class: it is never a plain list and it is never a missing array.
EVIDENCE_IDS_CONTAINERS = frozenset({
    "absent", "null", "list", "empty_list", "not_a_list",
})

#: The schema version of the frozen candidate contract block.
CANDIDATE_CONTRACT_SCHEMA = "v3-media-candidate-contract/v1"

#: The frozen shape violation classes.
SHAPE_VIOLATIONS = frozenset({
    "none",
    "not_an_object",
    "top_level_key_set",
    "brief_shape",
    "brief_value_domain",
    "claims_shape",
    "claim_field_set",
    "claim_value_domain",
    "chapters_shape",
    "chapter_count",
    "chapter_field_set",
    "chapter_value_domain",
    "relation_enum",
    "conflict_flag",
})

#: The frozen container classes.
CONTAINER_TYPES = frozenset({"absent", "list", "not_a_list"})


def _key_class(keys: Any, allowed: frozenset[str]) -> dict[str, Any]:
    """The allowlisted classification of a key set.

    The ALLOWED key names may be named (a frozen vocabulary). The UNKNOWN key
    names are only counted: a model may put arbitrary text in a key.
    """
    if not isinstance(keys, (list, tuple, set, frozenset)):
        return {"present": False, "presentCount": 0, "missingCount": 0, "unknownCount": 0}
    names = {str(item) for item in keys}
    return {
        "present": sorted(names & allowed),
        "presentCount": len(names & allowed),
        "missingCount": len(allowed - names),
        "unknownCount": len(names - allowed),
    }


def _field_class(names: set[str], allowed: frozenset[str]) -> str:
    """The class of ONE nested object's key set."""
    if names == set(allowed):
        return "exact"
    if names - set(allowed):
        return "has_unknown_fields"
    return "missing_fields"


def _text_in_range(value: Any, minimum: int, maximum: int) -> bool:
    return isinstance(value, str) and minimum <= len(" ".join(value.split()).strip()) <= maximum


def _evidence_ids_shape(value: Any) -> bool:
    return (
        isinstance(value, list)
        and bool(value)
        and all(isinstance(item, str) and bool(item) for item in value)
    )


def text_type_class(value: Any, present: bool = True) -> str:
    """The privacy-safe TYPE class of ONE text value.

    It is an enum: the text itself is never inspected beyond its type.
    """
    if not present:
        return "absent"
    if value is None:
        return "null"
    if isinstance(value, str):
        return "string"
    return "not_a_string"


def text_length_bucket(value: Any, minimum: int, maximum: int, present: bool = True) -> str:
    """The privacy-safe normalized LENGTH bucket of ONE text value.

    The bucket is a frozen enum: the exact length is never persisted.
    """
    if not present or value is None or not isinstance(value, str):
        return "unknown"
    length = len(" ".join(value.split()).strip())
    if length == 0:
        return "empty"
    if length < minimum:
        return "too_short"
    if length > maximum:
        return "too_long"
    return "in_range"


def evidence_ids_container_class(value: Any, present: bool = True) -> str:
    """The privacy-safe CONTAINER class of ONE evidence-id array."""
    if not present:
        return "absent"
    if value is None:
        return "null"
    if isinstance(value, list):
        return "list" if value else "empty_list"
    return "not_a_list"


def evidence_ids_item_counts(value: Any, known_ids: set[str] | None = None) -> dict[str, int]:
    """The privacy-safe ITEM counts of ONE evidence-id array.

    The counts are the only facts: no id is ever counted by its value.
    """
    if not isinstance(value, list):
        return {
            "evidenceIdsItemCount": 0,
            "evidenceIdsEmptyItemCount": 0,
            "evidenceIdsNonStringItemCount": 0,
            "unknownEvidenceReferenceCount": 0,
        }
    empty = 0
    non_string = 0
    unknown = 0
    for item in value:
        if not isinstance(item, str):
            non_string += 1
            continue
        if not item.strip():
            empty += 1
            continue
        if known_ids is not None and item not in known_ids:
            unknown += 1
    return {
        "evidenceIdsItemCount": len(value),
        "evidenceIdsEmptyItemCount": empty,
        "evidenceIdsNonStringItemCount": non_string,
        "unknownEvidenceReferenceCount": unknown,
    }


def brief_value_domain_diagnostic(brief: Any, known_ids: set[str] | None = None) -> dict[str, Any]:
    """The privacy-safe VALUE-DOMAIN facts of the brief.

    It identifies the failing subdomain with enums and counts only: the text
    type, the normalized length bucket, the evidence-id container class, the
    empty and non-string item counts and the unknown-reference count. It never
    records the text, an evidence id or a Provider value.
    """
    present = isinstance(brief, dict)
    text = brief.get("text") if present else None
    evidence_ids = brief.get("evidenceIds") if present else None
    minimum, maximum = TEXT_RANGES["brief"]
    return {
        "textType": text_type_class(text, present=present),
        "textLengthBucket": text_length_bucket(text, minimum, maximum, present=present),
        "evidenceIdsContainer": evidence_ids_container_class(evidence_ids, present=present),
        **evidence_ids_item_counts(evidence_ids, known_ids),
    }


def collection_value_domain_diagnostic(
    items: Any,
    *,
    text_range: tuple[int, int],
    known_ids: set[str] | None = None,
) -> dict[str, Any]:
    """The privacy-safe VALUE-DOMAIN facts of a claim or chapter collection.

    It follows the same pattern as the brief: the counts of the items that
    break the text domain, the counts that break the evidence-id domain, the
    unknown-reference count and the distinct frozen classes of both.
    """
    values = items if isinstance(items, list) else []
    minimum, maximum = text_range
    text_invalid = 0
    evidence_ids_invalid = 0
    unknown_references = 0
    text_types: list[str] = []
    text_buckets: list[str] = []
    containers: list[str] = []
    for item in values:
        if not isinstance(item, dict):
            text_invalid += 1
            text_types.append("not_a_string")
            text_buckets.append("unknown")
            containers.append("absent")
            continue
        text = item.get("text")
        evidence_ids = item.get("evidenceIds")
        bucket = text_length_bucket(text, minimum, maximum)
        if bucket not in ("in_range",):
            text_invalid += 1
        text_types.append(text_type_class(text))
        text_buckets.append(bucket)
        container = evidence_ids_container_class(evidence_ids)
        containers.append(container)
        counts = evidence_ids_item_counts(evidence_ids, known_ids)
        unknown_references += counts["unknownEvidenceReferenceCount"]
        if container != "list" or counts["evidenceIdsEmptyItemCount"] or counts["evidenceIdsNonStringItemCount"]:
            evidence_ids_invalid += 1
    return {
        "itemCount": len(values),
        "textInvalidItemCount": text_invalid,
        "evidenceIdsInvalidItemCount": evidence_ids_invalid,
        "unknownEvidenceReferenceCount": unknown_references,
        "textTypeClasses": sorted(set(text_types)),
        "textLengthBucketClasses": sorted(set(text_buckets)),
        "evidenceIdsContainerClasses": sorted(set(containers)),
    }


def chapter_value_domain_diagnostic(
    chapters: Any,
    known_ids: set[str] | None = None,
) -> dict[str, Any]:
    """The privacy-safe VALUE-DOMAIN facts of the chapter collection.

    A chapter carries TWO texts with two different frozen ranges, so both are
    reported. The diagnostic names neither of the candidate's own field names:
    a key name of the candidate is never reproduced, only counted.
    """
    values = chapters if isinstance(chapters, list) else []
    name_minimum, name_maximum = TEXT_RANGES["chapterTitle"]
    statement_minimum, statement_maximum = TEXT_RANGES["chapterThesis"]
    name_invalid = 0
    statement_invalid = 0
    evidence_ids_invalid = 0
    unknown_references = 0
    name_buckets: list[str] = []
    statement_buckets: list[str] = []
    containers: list[str] = []
    for item in values:
        if not isinstance(item, dict):
            name_invalid += 1
            statement_invalid += 1
            name_buckets.append("unknown")
            statement_buckets.append("unknown")
            containers.append("absent")
            continue
        name_bucket = text_length_bucket(item.get("title"), name_minimum, name_maximum)
        statement_bucket = text_length_bucket(item.get("thesis"), statement_minimum, statement_maximum)
        if name_bucket != "in_range":
            name_invalid += 1
        if statement_bucket != "in_range":
            statement_invalid += 1
        name_buckets.append(name_bucket)
        statement_buckets.append(statement_bucket)
        evidence_ids = item.get("evidenceIds")
        container = evidence_ids_container_class(evidence_ids)
        containers.append(container)
        counts = evidence_ids_item_counts(evidence_ids, known_ids)
        unknown_references += counts["unknownEvidenceReferenceCount"]
        if container != "list" or counts["evidenceIdsEmptyItemCount"] or counts["evidenceIdsNonStringItemCount"]:
            evidence_ids_invalid += 1
    return {
        "itemCount": len(values),
        "chapterNameInvalidItemCount": name_invalid,
        "chapterStatementInvalidItemCount": statement_invalid,
        "evidenceIdsInvalidItemCount": evidence_ids_invalid,
        "unknownEvidenceReferenceCount": unknown_references,
        "chapterNameLengthBucketClasses": sorted(set(name_buckets)),
        "chapterStatementLengthBucketClasses": sorted(set(statement_buckets)),
        "evidenceIdsContainerClasses": sorted(set(containers)),
    }


def candidate_shape_diagnostic(candidate: Any, evidence: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """The shape facts of a candidate.

    Candidate text is never recorded. Values are inspected only for the
    frozen type/length domains and non-empty evidence-id array shape.

    EVERY nested object is checked, not only the first one: the brief, EVERY
    claim and EVERY chapter must carry the EXACT frozen key set, and the
    conflict flag must be a REAL boolean. A missing or a null conflict flag is
    a violation: the frozen candidate schema requires it.

    The VALUE-DOMAIN facts identify the failing subdomain of a value-domain
    violation with enums and counts only.
    """
    if not isinstance(candidate, dict):
        return {
            "candidateType": type(candidate).__name__,
            "topLevel": _key_class(None, TOP_LEVEL_KEYS),
            "brief": _key_class(None, BRIEF_KEYS),
            "claims": {"count": 0, "itemShapeClasses": []},
            "chapters": {
                "containerType": "absent",
                "count": 0,
                "fieldSetClasses": [],
                "invalidChapterIndexes": [],
                "invalidRelationCount": 0,
            },
            "conflictFlagType": "absent",
            "shapeViolation": "not_an_object",
        }

    brief = candidate.get("brief")
    claims = candidate.get("claims")
    chapters = candidate.get("chapters")
    conflict = candidate.get("unresolvedEvidenceConflict")

    if isinstance(chapters, list):
        container_type = "list"
    elif chapters is None:
        container_type = "absent"
    else:
        container_type = "not_a_list"

    # EVERY claim is classified, not only the first one.
    claim_classes: list[str] = []
    if isinstance(claims, list):
        for claim in claims:
            if not isinstance(claim, dict):
                claim_classes.append("not_an_object")
                continue
            claim_classes.append(_field_class({str(key) for key in claim.keys()}, CLAIM_KEYS))

    chapter_field_classes: list[str] = []
    invalid_indexes: list[int] = []
    invalid_relations = 0
    if isinstance(chapters, list):
        for index, chapter in enumerate(chapters):
            if not isinstance(chapter, dict):
                chapter_field_classes.append("not_an_object")
                invalid_indexes.append(index)
                continue
            names = {str(key) for key in chapter.keys()}
            field_class = _field_class(names, CHAPTER_KEYS)
            chapter_field_classes.append(field_class)
            if field_class != "exact":
                invalid_indexes.append(index)
            relation = chapter.get("relationToPrevious")
            if not isinstance(relation, str) or relation not in RELATIONS:
                invalid_relations += 1
                if index not in invalid_indexes:
                    invalid_indexes.append(index)

    top = _key_class(list(candidate.keys()), TOP_LEVEL_KEYS)
    brief_class = _key_class(
        list(brief.keys()) if isinstance(brief, dict) else None,
        BRIEF_KEYS,
    )
    known_ids = {
        str(item.get("evidenceId"))
        for item in (evidence or [])
        if isinstance(item, dict) and item.get("evidenceId") is not None
    } or None
    brief_domain = brief_value_domain_diagnostic(brief, known_ids)
    claims_domain = collection_value_domain_diagnostic(
        claims,
        text_range=TEXT_RANGES["claim"],
        known_ids=known_ids,
    )
    chapters_domain = chapter_value_domain_diagnostic(chapters, known_ids=known_ids)

    violation = "none"
    if top["presentCount"] != len(TOP_LEVEL_KEYS) or top["unknownCount"] or top["missingCount"]:
        violation = "top_level_key_set"
    elif not isinstance(brief, dict) or brief_class["unknownCount"] or brief_class["missingCount"]:
        violation = "brief_shape"
    elif (
        not _text_in_range(brief.get("text"), 20, 100)
        or not _evidence_ids_shape(brief.get("evidenceIds"))
        or brief_domain["unknownEvidenceReferenceCount"]
    ):
        violation = "brief_value_domain"
    elif not isinstance(claims, list) or not 2 <= len(claims) <= 8:
        violation = "claims_shape"
    elif any(entry != "exact" for entry in claim_classes):
        violation = "claim_field_set"
    elif any(
        not _text_in_range(claim.get("text"), 8, 240)
        or not _evidence_ids_shape(claim.get("evidenceIds"))
        for claim in claims
    ) or claims_domain["unknownEvidenceReferenceCount"]:
        violation = "claim_value_domain"
    elif container_type != "list":
        violation = "chapters_shape"
    elif not MIN_CHAPTERS <= len(chapters) <= MAX_CHAPTERS:
        violation = "chapter_count"
    elif any(entry != "exact" for entry in chapter_field_classes):
        violation = "chapter_field_set"
    elif any(
        not _text_in_range(chapter.get("title"), 4, 80)
        or not _text_in_range(chapter.get("thesis"), 8, 500)
        or not _evidence_ids_shape(chapter.get("evidenceIds"))
        for chapter in chapters
    ) or chapters_domain["unknownEvidenceReferenceCount"]:
        violation = "chapter_value_domain"
    elif invalid_relations:
        violation = "relation_enum"
    elif not isinstance(conflict, bool):
        # The conflict flag must be a REAL boolean: a missing or a null flag
        # is a violation, never a default.
        violation = "conflict_flag"

    return {
        "candidateType": "object",
        "topLevel": top,
        "brief": {
            **brief_class,
            "valueDomain": brief_domain,
        },
        "claims": {
            "count": len(claims) if isinstance(claims, list) else 0,
            "itemShapeClasses": claim_classes,
            "valueDomain": claims_domain,
        },
        "chapters": {
            "containerType": container_type,
            "count": len(chapters) if isinstance(chapters, list) else 0,
            "fieldSetClasses": chapter_field_classes,
            "invalidChapterIndexes": invalid_indexes,
            "invalidRelationCount": invalid_relations,
            "valueDomain": chapters_domain,
        },
        "conflictFlagType": (
            "boolean" if isinstance(conflict, bool)
            else ("absent" if conflict is None else "not_a_boolean")
        ),
        "shapeViolation": violation,
    }


def evidence_capacity_diagnostic(evidence: list[dict[str, Any]]) -> dict[str, Any]:
    """The temporal capacity of the evidence catalog.

    A frame and the OCR text of the SAME frame share a start timestamp. That
    does not by itself prevent two strictly increasing anchors, so the
    diagnostic reports the DISTINCT starts, not the item count.
    """
    starts: list[int] = []
    for item in evidence or []:
        try:
            starts.append(int(item["timestampStartMs"]))
        except (KeyError, TypeError, ValueError):
            continue
    counts: dict[int, int] = {}
    for value in starts:
        counts[value] = counts.get(value, 0) + 1
    duplicate_groups = [multiplicity for multiplicity in counts.values() if multiplicity > 1]
    distinct = sorted(counts)
    return {
        "evidenceCount": len(starts),
        "distinctStartCount": len(distinct),
        "duplicateStartGroupCount": len(duplicate_groups),
        "maximumDuplicateStartMultiplicity": max(duplicate_groups) if duplicate_groups else 0,
        "firstStartMs": distinct[0] if distinct else None,
        "lastStartMs": distinct[-1] if distinct else None,
        "hasTwoStrictlyIncreasingAnchors": len(distinct) >= 2,
    }


def anchor_diagnostic(candidate: Any, evidence: list[dict[str, Any]]) -> dict[str, Any]:
    """The chapter anchor facts of a candidate against the evidence catalog.

    The anchor VALUES are counts and booleans only: no evidence id and no
    text ever enters the diagnostic.
    """
    by_id = {
        str(item.get("evidenceId")): item
        for item in (evidence or [])
        if isinstance(item, dict) and item.get("evidenceId") is not None
    }
    chapters = candidate.get("chapters") if isinstance(candidate, dict) else None
    anchors: list[int] = []
    unknown_reference = False
    if isinstance(chapters, list):
        for chapter in chapters:
            ids = chapter.get("evidenceIds") if isinstance(chapter, dict) else None
            if not isinstance(ids, list) or not ids:
                unknown_reference = True
                continue
            starts = []
            for evidence_id in ids:
                item = by_id.get(str(evidence_id))
                if item is None:
                    unknown_reference = True
                    continue
                try:
                    starts.append(int(item["timestampStartMs"]))
                except (KeyError, TypeError, ValueError):
                    unknown_reference = True
            if starts:
                anchors.append(min(starts))
    duplicate_anchors = len(anchors) - len(set(anchors))
    non_increasing = 0
    for index in range(1, len(anchors)):
        if anchors[index] <= anchors[index - 1]:
            non_increasing += 1
    first_ids = chapters[0].get("evidenceIds") if isinstance(chapters, list) and chapters and isinstance(chapters[0], dict) else None
    last_ids = chapters[-1].get("evidenceIds") if isinstance(chapters, list) and chapters and isinstance(chapters[-1], dict) else None
    first_evidence = evidence[0].get("evidenceId") if evidence else None
    last_evidence = evidence[-1].get("evidenceId") if evidence else None
    return {
        "chapterAnchorCount": len(anchors),
        "duplicateAnchorCount": duplicate_anchors,
        "nonIncreasingAnchorCount": non_increasing,
        "unknownEvidenceReference": unknown_reference,
        "firstChapterIncludesBoundaryEvidence": (
            isinstance(first_ids, list) and first_evidence is not None
            and str(first_evidence) in {str(item) for item in first_ids}
        ),
        "lastChapterIncludesBoundaryEvidence": (
            isinstance(last_ids, list) and last_evidence is not None
            and str(last_evidence) in {str(item) for item in last_ids}
        ),
    }


def repair_diagnostic(*, repair_attempt_count: int, final_outcome: str) -> dict[str, Any]:
    """The bounded repair outcome. An enum and a count."""
    return {
        "repairAttemptCount": int(repair_attempt_count),
        "finalOutcome": str(final_outcome),
    }


def chapter_balance_diagnostic(candidate: Any, evidence: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    """The privacy-safe chapter-balance facts of a candidate.

    The assessment is the SHARED owner: the adapter's pre-validator and the
    independent validator may never disagree about a balance fact. The
    projection carries a chapter count, two ratios, a region count and a
    stable violation class/code. It never carries a title, a thesis, a claim
    text, an evidence id, a Provider identity, a path, a prompt, a response,
    a secret or raw media.
    """
    items = [item for item in (evidence or []) if isinstance(item, dict)]
    if not items:
        assessment = assess_chapter_balance(
            anchors=[],
            span_start_ms=0,
            span_end_ms=0,
            substantive_region_count=0,
        )
        return assessment.as_diagnostic()
    starts = []
    ends = []
    for item in items:
        try:
            starts.append(int(item["timestampStartMs"]))
            ends.append(int(item["timestampEndMs"]))
        except (KeyError, TypeError, ValueError):
            continue
    if not starts:
        assessment = assess_chapter_balance(
            anchors=[],
            span_start_ms=0,
            span_end_ms=0,
            substantive_region_count=0,
        )
        return assessment.as_diagnostic()
    span_start = min(starts)
    span_end = max(ends)
    assessment = assess_chapter_balance(
        anchors=chapter_anchors(candidate, items),
        span_start_ms=span_start,
        span_end_ms=span_end,
        substantive_region_count=substantive_region_count(
            items,
            span_start_ms=span_start,
            span_end_ms=span_end,
        ),
    )
    return assessment.as_diagnostic()


def quality_diagnostic(
    candidate: Any,
    evidence: list[dict[str, Any]] | None = None,
    *,
    repair_attempt_count: int = 0,
) -> dict[str, Any]:
    """The privacy-safe QUALITY facts of a rejected candidate.

    The brief coverage and the unresolved conflict are recorded as counts,
    region names, length buckets and stable reasons. No text, no evidence id,
    no path, no Provider identity, no prompt, no response, no secret and no
    raw media ever enters the diagnostic, and the facts NEVER change the
    disposition of the candidate.
    """
    from .quality import brief_coverage_diagnostic, conflict_diagnostic

    items = list(evidence or [])
    coverage: dict[str, Any] = {
        "eligibleClaimCount": 0,
        "testedCombinationCounts": {"2": 0, "3": 0},
        "coveredRegionCount": 0,
        "requiredRegionCount": 0,
        "substantiveRegions": [],
        "textLengthBuckets": [],
        "maxCoveredRegionCount": 0,
        "fullRegionSubsetCount": 0,
        "fullRegionSubsetCountAfterLengthFilter": 0,
        "reason": "not_evaluated",
    }
    if items:
        try:
            coverage = brief_coverage_diagnostic(
                candidate,
                items,
                task_id="",
                task_revision=0,
                media_duration_ms=0,
            )
        except Exception:
            coverage = {
                "eligibleClaimCount": 0,
                "testedCombinationCounts": {"2": 0, "3": 0},
                "coveredRegionCount": 0,
                "requiredRegionCount": 0,
                "substantiveRegions": [],
                "textLengthBuckets": [],
                "maxCoveredRegionCount": 0,
                "fullRegionSubsetCount": 0,
                "fullRegionSubsetCountAfterLengthFilter": 0,
                "reason": "not_evaluated",
            }
    return {
        "briefCoverage": coverage,
        "unresolvedConflict": conflict_diagnostic(
            candidate,
            repair_attempt_count=repair_attempt_count,
        ),
    }


def build_stage_b_diagnostic(
    *,
    stage: str,
    failure_code: str | None,
    candidate: Any = None,
    evidence: list[dict[str, Any]] | None = None,
    repair_attempt_count: int = 0,
    final_outcome: str = "fail_closed",
    provider_outbound_http_attempts: int | None = None,
    provider_transport: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """The complete redacted diagnostic of one validation stage.

    `provider_outbound_http_attempts` is the ACTUAL number of outbound
    Provider HTTP attempts the adapter made, counted at the request
    boundary. It is a COUNT only: no response text, no prompt, no evidence
    id, no path and no secret ever enters the diagnostic.

    GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE: the stage is the CURRENT v2
    profile.  It carries the exact existing ten fields PLUS the REQUIRED
    `providerTransport`: the transport field is the ONLY placement of the
    Provider transport facts and it is never an optional sidecar.
    """
    diagnostic: dict[str, Any] = {
        "schemaVersion": STAGE_SCHEMA_VERSION,
        "stage": str(stage),
        "failureCode": str(failure_code) if failure_code else None,
        "candidateShape": candidate_shape_diagnostic(candidate, evidence),
        "evidenceCapacity": evidence_capacity_diagnostic(evidence or []),
        "anchors": anchor_diagnostic(candidate, evidence or []),
        "chapterBalance": chapter_balance_diagnostic(candidate, evidence or []),
        "quality": quality_diagnostic(
            candidate,
            evidence or [],
            repair_attempt_count=repair_attempt_count,
        ),
        "repair": repair_diagnostic(
            repair_attempt_count=repair_attempt_count,
            final_outcome=final_outcome,
        ),
        "providerOutboundHttpAttempts": (
            int(provider_outbound_http_attempts)
            if isinstance(provider_outbound_http_attempts, int)
            and not isinstance(provider_outbound_http_attempts, bool)
            and provider_outbound_http_attempts >= 0
            else None
        ),
        "providerTransport": (
            dict(provider_transport)
            if provider_transport_is_valid(
                provider_transport,
                expected_attempt_count=(
                    provider_outbound_http_attempts
                    if isinstance(provider_outbound_http_attempts, int)
                    and not isinstance(provider_outbound_http_attempts, bool)
                    and provider_outbound_http_attempts >= 0
                    else None
                ),
            )
            else build_provider_transport(attempt_count_known=False)
        ),
    }
    return diagnostic


# ---------------------------------------------------------------------------
# The ONE admission of a private chapter diagnostic SET.
# ---------------------------------------------------------------------------

#: The EXACT key set of the CURRENT private chapter stage.
CHAPTER_STAGE_KEYS = (
    "schemaVersion", "stage", "failureCode", "candidateShape",
    "evidenceCapacity", "anchors", "chapterBalance", "quality", "repair",
    "providerOutboundHttpAttempts", "providerTransport",
)

#: The EXACT key set of the private diagnostic SET envelope.
CHAPTER_SET_KEYS = ("schemaVersion", "taskId", "stages")

#: The CLOSED vocabulary of the stages this owner writes.  A stage outside
#: it is never admitted: the owner never writes it and a foreign stage is
#: never retained.
CHAPTER_STAGES = frozenset({
    "provider_attempt", "validator_initial", "provider_bounded_repair",
    "validator_bounded_repair", "provider_conflict_resolution",
    "initial_candidate", "bounded_repair", "conflict_resolution",
    "shape_regeneration", "temporal_repair", "chapter_balance_repair",
    "candidate_enforcement",
})

#: The CLOSED outcomes of ONE stage.
STAGE_OUTCOMES = frozenset({"fail_closed", "recovering", "recovered"})

#: The FROZEN V2.1 FailureCode enum of the product.  It is the owner's own
#: vocabulary and it is never a prefix pattern.
V21_FAILURE_CODES = frozenset({
    "V3510B_CONSENT_REQUIRED",
    "V3510B_TASK_REVISION_CONFLICT",
    "V3510B_EVIDENCE_CATALOG_CHANGED",
    "V3510B_EVIDENCE_UNCLOSED",
    "V3510B_BRIEF_LENGTH_INVALID",
    "V3510B_BRIEF_RAW_PREFIX",
    "V3510B_BRIEF_COVERAGE_INSUFFICIENT",
    "V3510B_CLAIM_EVIDENCE_UNCLOSED",
    "V3510B_CLAIM_DUPLICATE",
    "V3510B_CHAPTER_TIME_INVALID",
    "V3510B_CHAPTER_COVERAGE_INSUFFICIENT",
    "V3510B_CHAPTER_IMBALANCE",
    "V3510B_ENDING_EVIDENCE_MISSING",
    "V3510B_EVIDENCE_CONFLICT_UNRESOLVED",
    "V3510B_PROVIDER_TIMEOUT",
    "V3510B_PROVIDER_RESPONSE_INVALID",
    "V3510B_SOURCE_BLOCKED",
})

#: The EXPLICIT private raw adapter codes.  They are the real producers of
#: the adapter's own refusals and they are bound to those producers: no
#: arbitrary prefix is ever admitted.
PRIVATE_ADAPTER_FAILURE_CODES = frozenset({
    "V352_ASK_EVIDENCE_UNCLOSED",
    "V352_ASK_RESPONSE_INVALID",
    "V352_ASK_VISUAL_EVIDENCE_INVALID",
    "V352_SYNTHESIS_CREDENTIAL_REGION_MISMATCH",
    "V352_SYNTHESIS_EVIDENCE_UNCLOSED",
    "V352_SYNTHESIS_INPUT_INVALID",
    "V352_SYNTHESIS_PROVIDER_UNAVAILABLE",
    "V352_SYNTHESIS_RESPONSE_INVALID",
    "V352_SYNTHESIS_STYLE_INVALID",
    "V352_SYNTHESIS_TASK_UNSUPPORTED",
    "V352_SYNTHESIS_TIMEOUT",
    "V352_SYNTHESIS_TIME_INVALID",
})

#: The CLOSED vocabulary of a stage's failure code.
FAILURE_CODES = V21_FAILURE_CODES | PRIVATE_ADAPTER_FAILURE_CODES

#: The CLOSED type classes of a candidate.  The builder emits the type
#: name of the value it really received and a JSON candidate can only be
#: one of these.
CANDIDATE_TYPES = frozenset({
    "object", "dict", "list", "str", "int", "float", "bool", "NoneType",
})

#: The CLOSED classes of ONE nested key set.
FIELD_CLASSES = frozenset({
    "exact", "has_unknown_fields", "missing_fields", "not_an_object",
})

#: The CLOSED class of the conflict flag.
CONFLICT_FLAG_TYPES = frozenset({"boolean", "absent", "not_a_boolean"})

#: The CLOSED balance classes of the owner.
BALANCE_VIOLATION_CLASSES = frozenset({
    "chapter_start_concentration", "chapter_span_ratio",
})

#: The CLOSED reasons of the brief coverage and of the unresolved conflict.
COVERAGE_REASONS = frozenset({
    "candidate_not_preparable", "valid_claim_subset_exists",
    "no_eligible_claims", "no_full_region_subset",
    "length_rule_rejected_all", "not_evaluated",
})
CONFLICT_REASONS = frozenset({
    "unresolved_conflict_disclosed", "no_conflict_disclosed",
    "conflict_flag_absent_or_invalid",
})

#: The CLOSED region names and the CLOSED length buckets of the QUALITY
#: coverage.  They are the quality owner's own vocabulary and they are
#: never the diagnostic's own text buckets.
COVERAGE_REGION_NAMES = frozenset({"opening", "middle", "ending"})
COVERAGE_LENGTH_BUCKETS = frozenset({"under-20", "20-39", "40-80", "over-80"})

#: The EXACT nested vocabulary of the OWNER's own builders.  A key outside
#: it is never admitted: a private field, a raw value and a foreign
#: structure can never enter a private record.
_KEY_CLASS_KEYS = frozenset({
    "present", "presentCount", "missingCount", "unknownCount",
})
_BRIEF_VALUE_DOMAIN_KEYS = frozenset({
    "textType", "textLengthBucket", "evidenceIdsContainer",
    "evidenceIdsItemCount", "evidenceIdsEmptyItemCount",
    "evidenceIdsNonStringItemCount", "unknownEvidenceReferenceCount",
})
_COLLECTION_VALUE_DOMAIN_KEYS = frozenset({
    "itemCount", "textInvalidItemCount", "evidenceIdsInvalidItemCount",
    "unknownEvidenceReferenceCount", "textTypeClasses",
    "textLengthBucketClasses", "evidenceIdsContainerClasses",
})
_CHAPTER_VALUE_DOMAIN_KEYS = frozenset({
    "itemCount", "chapterNameInvalidItemCount",
    "chapterStatementInvalidItemCount", "evidenceIdsInvalidItemCount",
    "unknownEvidenceReferenceCount", "chapterNameLengthBucketClasses",
    "chapterStatementLengthBucketClasses", "evidenceIdsContainerClasses",
})
_CANDIDATE_SHAPE_KEYS = frozenset({
    "candidateType", "topLevel", "brief", "claims", "chapters",
    "conflictFlagType", "shapeViolation",
})
_CLAIMS_SHAPE_KEYS = frozenset({"count", "itemShapeClasses"})
_CHAPTERS_SHAPE_KEYS = frozenset({
    "containerType", "count", "fieldSetClasses", "invalidChapterIndexes",
    "invalidRelationCount",
})
_EVIDENCE_CAPACITY_KEYS = frozenset({
    "evidenceCount", "distinctStartCount", "duplicateStartGroupCount",
    "maximumDuplicateStartMultiplicity", "firstStartMs", "lastStartMs",
    "hasTwoStrictlyIncreasingAnchors",
})
_ANCHOR_KEYS = frozenset({
    "chapterAnchorCount", "duplicateAnchorCount", "nonIncreasingAnchorCount",
    "unknownEvidenceReference", "firstChapterIncludesBoundaryEvidence",
    "lastChapterIncludesBoundaryEvidence",
})
_CHAPTER_BALANCE_KEYS = frozenset({
    "chapterCount", "startConcentration", "maximumChapterSpanRatio",
    "substantiveRegionCount", "violationClass", "violationCode",
})
_QUALITY_KEYS = frozenset({"briefCoverage", "unresolvedConflict"})
_COVERAGE_KEYS = frozenset({
    "eligibleClaimCount", "testedCombinationCounts", "coveredRegionCount",
    "requiredRegionCount", "substantiveRegions", "textLengthBuckets",
    "maxCoveredRegionCount", "fullRegionSubsetCount",
    "fullRegionSubsetCountAfterLengthFilter", "reason",
})
_COMBINATION_COUNT_KEYS = frozenset({"2", "3"})
_CONFLICT_KEYS = frozenset({
    "conflictDisclosed", "repairAttemptCount", "repairAttemptBound", "reason",
})
_REPAIR_KEYS = frozenset({"repairAttemptCount", "finalOutcome"})


def _is_count(value: Any) -> bool:
    """TRUE for a nonnegative integer count.  A boolean is never a count."""

    return type(value) is int and not isinstance(value, bool) and value >= 0


def _is_measure(value: Any) -> bool:
    """TRUE for a FINITE number.  A boolean, a NaN and an infinity are not."""

    if isinstance(value, bool):
        return False
    if type(value) is int:
        return True
    if type(value) is float:
        return math.isfinite(value)
    return False


def _is_optional_measure(value: Any) -> bool:
    """TRUE for a finite measurement or for the legitimate UNKNOWN (null)."""

    return value is None or _is_measure(value)


def _is_label(value: Any, allowed: frozenset[str]) -> bool:
    """TRUE for a label of a CLOSED vocabulary.

    The TYPE is checked BEFORE the membership: a list or an object is
    never an unhashable member test and the admission never raises.
    """

    return isinstance(value, str) and value in allowed


def _is_label_list(value: Any, allowed: frozenset[str] | None = None) -> bool:
    """TRUE for a list of plain labels of a CLOSED vocabulary."""

    if not isinstance(value, list):
        return False
    for item in value:
        if not isinstance(item, str):
            return False
        if allowed is not None and item not in allowed:
            return False
    return True


def _is_present_class(value: Any, present_allowed: frozenset[str] | None) -> bool:
    """TRUE for the ABSENT key class or for the present label list.

    The owner emits ``present: false`` for an absent key set and the
    present key NAMES for a present one: both are legitimate facts.
    """

    if value is False:
        return True
    if present_allowed is None:
        return _is_label_list(value)
    return _is_label_list(value, present_allowed)


def _key_class_is_admissible(
    value: Any,
    value_domain_keys: frozenset[str] | None = None,
    present_allowed: frozenset[str] | None = None,
) -> bool:
    """TRUE for an EXACT key-class structure of the owner."""

    if not isinstance(value, dict):
        return False
    keys = set(value)
    if keys != set(_KEY_CLASS_KEYS) and not (
        value_domain_keys is not None
        and keys == set(_KEY_CLASS_KEYS) | {"valueDomain"}
    ):
        return False
    if not _is_count(value["presentCount"]):
        return False
    if not _is_count(value["missingCount"]):
        return False
    if not _is_count(value["unknownCount"]):
        return False
    if not _is_present_class(value["present"], present_allowed):
        return False
    if "valueDomain" in value:
        domain = value["valueDomain"]
        if not isinstance(domain, dict) or set(domain) != set(value_domain_keys or ()):
            return False
    return True


def _brief_value_domain_is_admissible(value: Any) -> bool:
    """TRUE for the EXACT brief value-domain facts of the owner."""

    if not isinstance(value, dict) or set(value) != set(_BRIEF_VALUE_DOMAIN_KEYS):
        return False
    if not _is_label(value["textType"], TEXT_TYPES):
        return False
    if not _is_label(value["textLengthBucket"], TEXT_LENGTH_BUCKETS):
        return False
    if not _is_label(value["evidenceIdsContainer"], EVIDENCE_IDS_CONTAINERS):
        return False
    for key in (
        "evidenceIdsItemCount", "evidenceIdsEmptyItemCount",
        "evidenceIdsNonStringItemCount", "unknownEvidenceReferenceCount",
    ):
        if not _is_count(value[key]):
            return False
    return True


def _collection_value_domain_is_admissible(value: Any) -> bool:
    """TRUE for the EXACT collection value-domain facts of the owner."""

    if not isinstance(value, dict):
        return False
    if set(value) != set(_COLLECTION_VALUE_DOMAIN_KEYS):
        return False
    for key in (
        "itemCount", "textInvalidItemCount", "evidenceIdsInvalidItemCount",
        "unknownEvidenceReferenceCount",
    ):
        if not _is_count(value[key]):
            return False
    if not _is_label_list(value["textTypeClasses"], TEXT_TYPES):
        return False
    if not _is_label_list(value["textLengthBucketClasses"], TEXT_LENGTH_BUCKETS):
        return False
    if not _is_label_list(value["evidenceIdsContainerClasses"], EVIDENCE_IDS_CONTAINERS):
        return False
    return True


def _chapter_value_domain_is_admissible(value: Any) -> bool:
    """TRUE for the EXACT chapter value-domain facts of the owner."""

    if not isinstance(value, dict):
        return False
    if set(value) != set(_CHAPTER_VALUE_DOMAIN_KEYS):
        return False
    for key in (
        "itemCount", "chapterNameInvalidItemCount",
        "chapterStatementInvalidItemCount", "evidenceIdsInvalidItemCount",
        "unknownEvidenceReferenceCount",
    ):
        if not _is_count(value[key]):
            return False
    if not _is_label_list(value["chapterNameLengthBucketClasses"], TEXT_LENGTH_BUCKETS):
        return False
    if not _is_label_list(value["chapterStatementLengthBucketClasses"], TEXT_LENGTH_BUCKETS):
        return False
    if not _is_label_list(value["evidenceIdsContainerClasses"], EVIDENCE_IDS_CONTAINERS):
        return False
    return True


def _candidate_shape_is_admissible(value: Any) -> bool:
    """TRUE for an EXACT candidate-shape structure of the owner."""

    if not isinstance(value, dict) or set(value) != set(_CANDIDATE_SHAPE_KEYS):
        return False
    if not _is_label(value["candidateType"], CANDIDATE_TYPES):
        return False
    if not _is_label(value["conflictFlagType"], CONFLICT_FLAG_TYPES):
        return False
    if not _is_label(value["shapeViolation"], SHAPE_VIOLATIONS):
        return False
    if not _key_class_is_admissible(value["topLevel"], present_allowed=TOP_LEVEL_KEYS):
        return False
    brief = value["brief"]
    if not _key_class_is_admissible(
        brief, _BRIEF_VALUE_DOMAIN_KEYS, present_allowed=BRIEF_KEYS,
    ):
        return False
    if "valueDomain" in brief and not _brief_value_domain_is_admissible(
        brief["valueDomain"]
    ):
        return False
    claims = value["claims"]
    if not isinstance(claims, dict):
        return False
    claims_keys = set(claims)
    if claims_keys != set(_CLAIMS_SHAPE_KEYS) and claims_keys != (
        set(_CLAIMS_SHAPE_KEYS) | {"valueDomain"}
    ):
        return False
    if not _is_count(claims["count"]):
        return False
    if not _is_label_list(claims["itemShapeClasses"], FIELD_CLASSES):
        return False
    if "valueDomain" in claims and not _collection_value_domain_is_admissible(
        claims["valueDomain"]
    ):
        return False
    chapters = value["chapters"]
    if not isinstance(chapters, dict):
        return False
    chapters_keys = set(chapters)
    if chapters_keys != set(_CHAPTERS_SHAPE_KEYS) and chapters_keys != (
        set(_CHAPTERS_SHAPE_KEYS) | {"valueDomain"}
    ):
        return False
    if not _is_label(chapters["containerType"], CONTAINER_TYPES):
        return False
    if not _is_count(chapters["count"]):
        return False
    if not _is_label_list(chapters["fieldSetClasses"], FIELD_CLASSES):
        return False
    if not _is_count(chapters["invalidRelationCount"]):
        return False
    indexes = chapters["invalidChapterIndexes"]
    if not isinstance(indexes, list):
        return False
    if not all(type(item) is int and not isinstance(item, bool) and item >= 0 for item in indexes):
        return False
    if "valueDomain" in chapters and not _chapter_value_domain_is_admissible(
        chapters["valueDomain"]
    ):
        return False
    return True


def _evidence_capacity_is_admissible(value: Any) -> bool:
    """TRUE for an EXACT evidence-capacity structure of the owner."""

    if not isinstance(value, dict) or set(value) != set(_EVIDENCE_CAPACITY_KEYS):
        return False
    for key in (
        "evidenceCount", "distinctStartCount", "duplicateStartGroupCount",
        "maximumDuplicateStartMultiplicity",
    ):
        if not _is_count(value[key]):
            return False
    # The evidence timestamps are the LEGITIMATE UNKNOWN facts of an empty
    # catalog: they stay null and they are never coerced into a zero.
    for key in ("firstStartMs", "lastStartMs"):
        if not _is_optional_measure(value[key]):
            return False
    if not isinstance(value["hasTwoStrictlyIncreasingAnchors"], bool):
        return False
    return True


def _anchors_are_admissible(value: Any) -> bool:
    """TRUE for an EXACT anchor structure of the owner."""

    if not isinstance(value, dict) or set(value) != set(_ANCHOR_KEYS):
        return False
    for key in (
        "chapterAnchorCount", "duplicateAnchorCount", "nonIncreasingAnchorCount",
    ):
        if not _is_count(value[key]):
            return False
    for key in (
        "unknownEvidenceReference", "firstChapterIncludesBoundaryEvidence",
        "lastChapterIncludesBoundaryEvidence",
    ):
        if not isinstance(value[key], bool):
            return False
    return True


def _chapter_balance_is_admissible(value: Any) -> bool:
    """TRUE for an EXACT chapter-balance structure of the owner."""

    if not isinstance(value, dict) or set(value) != set(_CHAPTER_BALANCE_KEYS):
        return False
    if not _is_count(value["chapterCount"]):
        return False
    if not _is_count(value["substantiveRegionCount"]):
        return False
    if not _is_measure(value["startConcentration"]):
        return False
    if not _is_measure(value["maximumChapterSpanRatio"]):
        return False
    violation_class = value["violationClass"]
    if violation_class is not None and not _is_label(
        violation_class, BALANCE_VIOLATION_CLASSES
    ):
        return False
    violation_code = value["violationCode"]
    if violation_code is not None and not _is_label(violation_code, FAILURE_CODES):
        return False
    return True


def _quality_is_admissible(value: Any) -> bool:
    """TRUE for an EXACT quality structure of the owner."""

    if not isinstance(value, dict) or set(value) != set(_QUALITY_KEYS):
        return False
    coverage = value["briefCoverage"]
    if not isinstance(coverage, dict) or set(coverage) != set(_COVERAGE_KEYS):
        return False
    for key in (
        "eligibleClaimCount", "coveredRegionCount", "requiredRegionCount",
        "maxCoveredRegionCount", "fullRegionSubsetCount",
        "fullRegionSubsetCountAfterLengthFilter",
    ):
        if not _is_count(coverage[key]):
            return False
    if not _is_label(coverage["reason"], COVERAGE_REASONS):
        return False
    combinations = coverage["testedCombinationCounts"]
    if not isinstance(combinations, dict) or set(combinations) != set(_COMBINATION_COUNT_KEYS):
        return False
    for item in combinations.values():
        if not _is_count(item):
            return False
    if not _is_label_list(coverage["substantiveRegions"], COVERAGE_REGION_NAMES):
        return False
    if not _is_label_list(coverage["textLengthBuckets"], COVERAGE_LENGTH_BUCKETS):
        return False
    conflict = value["unresolvedConflict"]
    if not isinstance(conflict, dict) or set(conflict) != set(_CONFLICT_KEYS):
        return False
    if conflict["conflictDisclosed"] is not None and not isinstance(
        conflict["conflictDisclosed"], bool
    ):
        return False
    if not _is_count(conflict["repairAttemptCount"]):
        return False
    if not _is_count(conflict["repairAttemptBound"]):
        return False
    if not _is_label(conflict["reason"], CONFLICT_REASONS):
        return False
    return True


def _repair_is_admissible(value: Any) -> bool:
    """TRUE for an EXACT repair structure of the owner."""

    if not isinstance(value, dict) or set(value) != set(_REPAIR_KEYS):
        return False
    if not _is_count(value["repairAttemptCount"]):
        return False
    if not _is_label(value["finalOutcome"], STAGE_OUTCOMES):
        return False
    return True


def chapter_diagnostic_stage_is_admissible(stage: Any) -> bool:
    """TRUE for an EXACT, validated private chapter stage.

    The stage is validated as a WHOLE: the exact key set, the exact
    version, the closed stage vocabulary, the closed failure code, the
    nested privacy vocabulary AND the closed value domains of the owner's
    own builders, the types, the transport record and the count
    agreement.

    The admission is TOTAL: a malformed, an unhashable or a poisoned
    value returns FALSE and it never raises, so it can never mask the
    original service failure nor lose the newly collected terminal facts.
    """

    try:
        if not isinstance(stage, dict) or set(stage) != set(CHAPTER_STAGE_KEYS):
            return False
        if stage["schemaVersion"] != STAGE_SCHEMA_VERSION:
            return False
        if not _is_label(stage["stage"], CHAPTER_STAGES):
            return False
        failure = stage["failureCode"]
        if failure is not None and not _is_label(failure, FAILURE_CODES):
            return False
        if not _candidate_shape_is_admissible(stage["candidateShape"]):
            return False
        if not _evidence_capacity_is_admissible(stage["evidenceCapacity"]):
            return False
        if not _anchors_are_admissible(stage["anchors"]):
            return False
        if not _chapter_balance_is_admissible(stage["chapterBalance"]):
            return False
        if not _quality_is_admissible(stage["quality"]):
            return False
        if not _repair_is_admissible(stage["repair"]):
            return False
        count = stage["providerOutboundHttpAttempts"]
        if count is not None and not _is_count(count):
            return False
        return provider_transport_is_valid(
            stage["providerTransport"], expected_attempt_count=count,
        )
    except Exception:  # noqa: BLE001 - the admission is TOTAL, never raising
        return False


def chapter_diagnostic_set_is_admissible(value: Any) -> bool:
    """TRUE for an EXACT, validated private chapter diagnostic SET.

    The envelope is EXACT, the version is the CURRENT one and EVERY
    stage is admissible.  A malformed, a mixed or a historical set is
    refused WHOLESALE: it is never repaired, never partially retained
    and never merged into another record.
    """

    try:
        if not isinstance(value, dict) or set(value) != set(CHAPTER_SET_KEYS):
            return False
        if value["schemaVersion"] != DIAGNOSTIC_SET_SCHEMA_VERSION:
            return False
        task_id = value["taskId"]
        if not isinstance(task_id, str) or not task_id:
            return False
        stages = value["stages"]
        if not isinstance(stages, list) or not stages:
            return False
        for stage in stages:
            if not chapter_diagnostic_stage_is_admissible(stage):
                return False
        return True
    except Exception:  # noqa: BLE001 - the admission is TOTAL, never raising
        return False
def candidate_contract_trustworthy(
    candidate: Any,
    evidence: list[dict[str, Any]] | None = None,
) -> bool:
    """TRUE when the STRUCTURE of a candidate may be handed back to the Provider.

    The trust always requires the exact frozen key vocabulary and safe
    container types. When the current evidence catalog is supplied, every
    evidence reference must also belong to that catalog. An unknown reference
    is Provider output, but it is not authorized context and must not be fed
    back into a repair request where it can become self-reinforcing.

    A candidate with an UNKNOWN key or an invalid container type is NOT
    trusted: it may hold arbitrary Provider text, so the caller must fall
    back to the trusted partial context.
    """
    if not isinstance(candidate, dict):
        return False
    if set(candidate.keys()) != set(TOP_LEVEL_KEYS):
        return False
    brief = candidate.get("brief")
    if not isinstance(brief, dict) or set(brief.keys()) != set(BRIEF_KEYS):
        return False
    if not _trusted_evidence_id_array(brief.get("evidenceIds")):
        return False
    if not isinstance(brief.get("text"), str):
        return False
    claims = candidate.get("claims")
    if not isinstance(claims, list):
        return False
    for claim in claims:
        if not isinstance(claim, dict) or set(claim.keys()) != set(CLAIM_KEYS):
            return False
        if not _trusted_evidence_id_array(claim.get("evidenceIds")) or not isinstance(claim.get("text"), str):
            return False
    chapters = candidate.get("chapters")
    if not isinstance(chapters, list):
        return False
    for chapter in chapters:
        if not isinstance(chapter, dict) or set(chapter.keys()) != set(CHAPTER_KEYS):
            return False
        if not _trusted_evidence_id_array(chapter.get("evidenceIds")):
            return False
        if not isinstance(chapter.get("title"), str) or not isinstance(chapter.get("thesis"), str):
            return False
        if not isinstance(chapter.get("relationToPrevious"), str):
            return False
    if not isinstance(candidate.get("unresolvedEvidenceConflict"), bool):
        return False
    if evidence is not None:
        known_ids = {
            item.get("evidenceId")
            for item in evidence
            if isinstance(item, dict) and isinstance(item.get("evidenceId"), str)
        }
        arrays = [brief.get("evidenceIds")]
        arrays.extend(claim.get("evidenceIds") for claim in claims)
        arrays.extend(chapter.get("evidenceIds") for chapter in chapters)
        if any(
            not values
            or any(not value or value not in known_ids for value in values)
            for values in arrays
        ):
            return False
    return True


def _trusted_evidence_id_array(value: Any) -> bool:
    """Structural trust permits only a list of strings.

    Empty strings and unknown identifiers remain value-domain defects that the
    same Provider may repair. Nested objects and other non-string values are
    untrusted structure and must never be reflected into a repair request.
    """
    return isinstance(value, list) and all(isinstance(item, str) for item in value)


def candidate_contract_requirements(
    *,
    evidence: list[dict[str, Any]],
    chapter_count: int | None = None,
    target_claim_count: int | None = None,
    target_chapter_count: int | None = None,
) -> dict[str, Any]:
    """The COMPLETE frozen V2.1 candidate requirements.

    It is the SINGLE owner of the candidate contract: the initial synthesis,
    the shape regeneration, the temporal repair, the balance regeneration and
    `repair_v2` all compose THIS block, so a targeted repair may never
    regress an invariant it does not address.

    The block is PURE and it is the ONLY place where the contract is
    written. It covers the exact key sets, every text length range, the
    evidence-id array shape and membership, the claim and chapter counts, the
    relation enum, the real boolean conflict flag, the first and the last
    boundary evidence, the strictly increasing chapter anchors and the
    chapter-balance constraints that are APPLICABLE to this candidate.
    """
    ids = [
        str(item.get("evidenceId"))
        for item in (evidence or [])
        if isinstance(item, dict) and item.get("evidenceId") is not None
    ]
    first_id = ids[0] if ids else None
    last_id = ids[-1] if ids else None
    region_count = 0
    if ids:
        items = [item for item in (evidence or []) if isinstance(item, dict)]
        try:
            region_count = substantive_region_count(
                items,
                span_start_ms=min(int(item["timestampStartMs"]) for item in items),
                span_end_ms=max(int(item["timestampEndMs"]) for item in items),
            )
        except (KeyError, TypeError, ValueError):
            region_count = 0
    claims_count: dict[str, Any] = {"minimum": MIN_CLAIMS, "maximum": MAX_CLAIMS}
    chapters_count: dict[str, Any] = {"minimum": MIN_CHAPTERS, "maximum": MAX_CHAPTERS}
    if target_claim_count is not None:
        claims_count["target"] = int(target_claim_count)
    if target_chapter_count is not None:
        chapters_count["target"] = int(target_chapter_count)
    requirements = [
        "输出必须严格只含 brief、claims、chapters、unresolvedEvidenceConflict 四个顶层字段。",
        "brief 只含 text 与 evidenceIds；text 为 20 至 100 个 Unicode 字符；evidenceIds 为非空字符串数组。",
        f"claims 为 {MIN_CLAIMS} 至 {MAX_CLAIMS} 条；每条只含 text 与 evidenceIds；text 为 8 至 240 个 Unicode 字符；evidenceIds 为非空字符串数组。",
        f"chapters 为 {MIN_CHAPTERS} 至 {MAX_CHAPTERS} 章；每章只含 title、thesis、evidenceIds、relationToPrevious；title 为 4 至 80 个 Unicode 字符；thesis 为 8 至 500 个 Unicode 字符；evidenceIds 为非空字符串数组。",
        "relationToPrevious 只能是 opening、continuation、contrast、cause_effect、example、conclusion 之一。",
        "unresolvedEvidenceConflict 必须是真正的布尔值，不得省略或置空。",
        "所有 evidenceId 必须逐字复制 evidenceIndex 中的值，禁止创造、改写或缩写 ID；只能引用 evidenceIndex 中存在的证据。",
    ]
    if first_id is not None:
        requirements.append(f"第一章 evidenceIds 必须包含最早证据 {first_id}。")
    if last_id is not None:
        requirements.append(f"最后一章 evidenceIds 必须包含最晚证据 {last_id}。")
    requirements.append("每章最早 evidenceId 的 startMs 必须严格递增。")
    requirements.extend(chapter_balance_requirements(chapter_count, region_count))
    requirements.append("不得输出 Markdown、内部推理、外部知识、原始媒体、路径、Cookie 或密钥。")
    return {
        "schemaVersion": CANDIDATE_CONTRACT_SCHEMA,
        "outputKeys": {
            "top": sorted(TOP_LEVEL_KEYS),
            "brief": sorted(BRIEF_KEYS),
            "claim": sorted(CLAIM_KEYS),
            "chapter": sorted(CHAPTER_KEYS),
        },
        "textRanges": {
            "brief": list(TEXT_RANGES["brief"]),
            "claim": list(TEXT_RANGES["claim"]),
            "chapterTitle": list(TEXT_RANGES["chapterTitle"]),
            "chapterThesis": list(TEXT_RANGES["chapterThesis"]),
        },
        "counts": {"claims": claims_count, "chapters": chapters_count},
        "evidenceIds": {
            "mustBe": "a non-empty array of strings",
            "mustReferenceOnly": "the evidenceIds of evidenceIndex",
        },
        "relations": sorted(RELATIONS),
        "conflictFlag": {"type": "boolean", "required": True},
        "boundaryEvidence": {"firstEvidenceId": first_id, "lastEvidenceId": last_id},
        "anchorOrder": "strictly increasing",
        "chapterBalance": chapter_balance_constraints(
            int(chapter_count) if chapter_count is not None else 0,
            region_count,
        ),
        "requirements": requirements,
    }


def stage_b_candidate_shape_violation(
    candidate: Any,
    evidence: list[dict[str, Any]] | None = None,
) -> str | None:
    """The frozen shape violation of a candidate, or None when it conforms.

    The adapter uses it to ENFORCE the shape before a candidate is handed to
    the independent validator. The validator stays authoritative: this check
    never accepts a candidate, it only refuses a malformed one earlier.
    """
    diagnostic = candidate_shape_diagnostic(candidate, evidence)
    violation = diagnostic.get("shapeViolation")
    return None if violation == "none" else str(violation)
