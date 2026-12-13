"""The C3-only local contract registry of the concept graph.

The concept graph uses its OWN approved contract package.  The frozen
GC-B6AE display loader is neither touched nor reused: the C3 package has
its own schemas, its own freeze and its own manifest.

The loader is LOCAL and OFFLINE:

* it verifies the approved freeze and the exact payload manifest;
* it registers ONLY the local schema identifiers, with a registry that has NO
  retrieval callback, so a schema can never be fetched over the network;
* it parses every document with a bounded STRICT JSON reader: a duplicate
  key, a non finite number, a trailing document or an invalid UTF-8 byte is
  a refusal and never a silent acceptance.

The PROPOSED package is never loaded by a Runtime consumer.
"""

from __future__ import annotations

import copy
import hashlib
import json
import os
from pathlib import Path
from types import MappingProxyType
from typing import Any, Dict, Optional, Tuple

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource


__all__ = [
    "CONCEPT_GRAPH_CONTRACT_IDS",
    "ConceptGraphContractError",
    "concept_graph_contract_root",
    "concept_graph_package",
    "concept_graph_policy",
    "strict_json_bytes",
    "strict_json_loads",
]


#: The EXACT local schema identifiers of the approved C3 package.  A schema
#: that is not in this set is never registered.
CONCEPT_GRAPH_CONTRACT_IDS: Tuple[str, ...] = (
    "https://navia.local/contracts/gc-c3-concept-graph/candidate/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/definitions/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/error/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/graph/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/journal-continuity/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/layout-request/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/layout/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/operation/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/receipt/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/request/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/status/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/transport/v1",
    "https://navia.local/contracts/gc-c3-concept-graph/wire/v1",
)

#: The contract identifiers that the concept graph uses by name.
CONTRACT_CANDIDATE = "https://navia.local/contracts/gc-c3-concept-graph/candidate/v1"
CONTRACT_DEFINITIONS = "https://navia.local/contracts/gc-c3-concept-graph/definitions/v1"
CONTRACT_ERROR = "https://navia.local/contracts/gc-c3-concept-graph/error/v1"
CONTRACT_GRAPH = "https://navia.local/contracts/gc-c3-concept-graph/graph/v1"
CONTRACT_JOURNAL_CONTINUITY = "https://navia.local/contracts/gc-c3-concept-graph/journal-continuity/v1"
CONTRACT_LAYOUT = "https://navia.local/contracts/gc-c3-concept-graph/layout/v1"
CONTRACT_LAYOUT_REQUEST = "https://navia.local/contracts/gc-c3-concept-graph/layout-request/v1"
CONTRACT_OPERATION = "https://navia.local/contracts/gc-c3-concept-graph/operation/v1"
CONTRACT_RECEIPT = "https://navia.local/contracts/gc-c3-concept-graph/receipt/v1"
CONTRACT_REQUEST = "https://navia.local/contracts/gc-c3-concept-graph/request/v1"
CONTRACT_STATUS = "https://navia.local/contracts/gc-c3-concept-graph/status/v1"
CONTRACT_TRANSPORT = "https://navia.local/contracts/gc-c3-concept-graph/transport/v1"
CONTRACT_WIRE = "https://navia.local/contracts/gc-c3-concept-graph/wire/v1"

#: The bounded read of every contract document.
MAX_CONTRACT_BYTES = 262144

MINIMAX_CONTENT_PROFILE = "minimax_chat_object_v1"
MINIMAX_GUIDED_PROFILE = "minimax_guided_tool_v1"
DEEPSEEK_TOOL_PROFILE = "deepseek_beta_strict_tool_v1"
DEEPSEEK_C3_QUALIFIED_SCHEMA_SHA256 = "435bf4cf6dfd6c20c130d869b5eddc771b3ee0ef193501a3e26f262e5d1dcc71"
GUIDED_TRANSPORT_MARKER = (
    "navia-c3-wire/v3; producing=openai_chat_object; response=minimax_guided_tool_v1; "
    "deepseek=deepseek_beta_strict_tool_v1; one-completion; no-tool-execution"
)
FLAT_CANDIDATE_ENCODING = "flat_candidate_v1"
SCOPED_CANDIDATE_ENCODING = "evidence_scoped_assertions_v1"
SCOPED_WIRE_VERSION = "navia-concept-evidence-assertions/v1"
SCOPED_TRANSPORT_MARKER = (
    "navia-c3-wire/v4; producing=openai_chat_object; response=minimax_guided_tool_v1; "
    "deepseek=deepseek_beta_strict_tool_v1; encoding=evidence_scoped_assertions_v1; "
    "one-completion; no-tool-execution"
)
NODE_ROWS_CANDIDATE_ENCODING = "evidence_scoped_node_rows_v1"
NODE_ROWS_WIRE_VERSION = "navia-concept-evidence-assertions-node-rows/v1"
NODE_ROWS_TRANSPORT_MARKER = (
    "navia-c3-wire/v8; producing=openai_chat_object; response=minimax_guided_tool_v1; "
    "deepseek=deepseek_beta_strict_tool_v1; encoding=evidence_scoped_node_rows_v1; "
    "one-completion; no-tool-execution"
)
NODE_ROW_FIELDS = ("candidateKey", "label", "kind", "seekMs")
LEGACY_TRANSPORT_SHA256 = "a6fae0f551cce531d539415948aaf9cb8f903a2b33f929e62cc4327a58109531"

#: The EXACT payload set of the approved package.  The manifest, the
#: freeze payload list and the review binding must all agree with it: a
#: file that is not in this set is never read, and a file of this set that
#: is missing is a refusal.
APPROVED_PACKAGE_PAYLOADS: Tuple[str, ...] = (
    "candidate.schema.json",
    "contract.md",
    "definitions.schema.json",
    "error.schema.json",
    "graph.schema.json",
    "independent-review.json",
    "journal-continuity.schema.json",
    "layout-request.schema.json",
    "layout.schema.json",
    "operation.schema.json",
    "policy.json",
    "README.md",
    "receipt.schema.json",
    "request.schema.json",
    "status.schema.json",
    "transport.schema.json",
    "wire.schema.json",
)

#: The EXACT schema documents of the approved package.
APPROVED_PACKAGE_SCHEMAS: Tuple[str, ...] = (
    "candidate.schema.json",
    "definitions.schema.json",
    "error.schema.json",
    "graph.schema.json",
    "journal-continuity.schema.json",
    "layout-request.schema.json",
    "layout.schema.json",
    "operation.schema.json",
    "receipt.schema.json",
    "request.schema.json",
    "status.schema.json",
    "transport.schema.json",
    "wire.schema.json",
)

#: The EXACT non-schema documents of the approved package.
APPROVED_PACKAGE_DOCUMENTS: Tuple[str, ...] = (
    "contract.md",
    "freeze.json",
    "independent-review.json",
    "policy.json",
    "README.md",
)

#: The independent review result that admits the OFFLINE implementation.
APPROVED_REVIEW_RESULT = "READY_FOR_OFFLINE_IMPLEMENTATION"


def canonical_bytes(value: Any) -> bytes:
    """The canonical UTF-8 JSON bytes of a value."""

    return json.dumps(
        value, ensure_ascii=False, sort_keys=True, separators=(",", ":"), allow_nan=False
    ).encode("utf-8")


def canonical_hash(value: Any) -> str:
    """The SHA-256 of the canonical UTF-8 JSON bytes of a value."""

    return hashlib.sha256(canonical_bytes(value)).hexdigest()


class ConceptGraphContractError(RuntimeError):
    """The refusal of the C3 contract owner.

    It carries the stable CONCEPT_* code of the refusal and never a path, a
    body or a secret.
    """

    def __init__(self, code: str, detail: str = "", *, diagnostic_stage: str | None = None) -> None:
        super().__init__(detail or code)
        self.code = code
        self.detail = detail
        self.diagnostic_stage = diagnostic_stage


class StrictConceptGraphTransport:
    """The qualified strict-tool shape layered over the unchanged scoped object schema."""

    def __init__(self, package: ConceptGraphContractPackage, model_schema: dict[str, Any]) -> None:
        if package.candidate_encoding() != SCOPED_CANDIDATE_ENCODING:
            raise ConceptGraphContractError("CONCEPT_INTERNAL_FAILURE", "strict projection requires scoped objects")
        schema = copy.deepcopy(model_schema)
        try:
            props = schema["properties"]
            props["schemaVersion"] = {"type": "string", "enum": [props["schemaVersion"]["const"]]}
            assertions = props["assertions"]
            group = assertions["items"]["properties"]
            # These constraints remain authoritative in the full local decode below.
            for array in (assertions, group["evidenceIds"], group["nodes"], group["edges"]):
                del array["minItems"], array["maxItems"]
            del group["evidenceIds"]["uniqueItems"]
            node = group["nodes"]["items"]["properties"]
            del node["label"]["minLength"], node["label"]["maxLength"]
            node["kind"]["type"] = "string"
            integer, null = node["seekMs"]["anyOf"]
            if null != {"type": "null"}:
                raise ValueError
            node["seekMs"]["anyOf"] = [integer, {"type": "string", "enum": ["no_seek"]}]
        except (KeyError, IndexError, TypeError, ValueError) as error:
            raise ConceptGraphContractError("CONCEPT_INTERNAL_FAILURE", "strict projection source drift") from error
        if canonical_hash(schema) != DEEPSEEK_C3_QUALIFIED_SCHEMA_SHA256:
            raise ConceptGraphContractError("CONCEPT_INTERNAL_FAILURE", "strict projection digest drift")
        self._package = package
        self._validator = Draft202012Validator(schema)

    def schema(self) -> dict[str, Any]:
        return copy.deepcopy(self._validator.schema)

    def decode(self, wire: Any) -> dict[str, Any]:
        if not self._validator.is_valid(wire):
            raise ConceptGraphContractError(
                "CONCEPT_GRAPH_INVALID", "the candidate is not the approved shape",
                diagnostic_stage="wire_validation",
            )
        canonical = copy.deepcopy(wire)
        for group in canonical["assertions"]:
            for node in group["nodes"]:
                if node["seekMs"] == "no_seek":
                    node["seekMs"] = None
        return self._package.decode_candidate(canonical)


def _reject_duplicate_keys(pairs: list) -> Dict[str, Any]:
    result: Dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise ConceptGraphContractError(
                "CONCEPT_REQUEST_INVALID", "a duplicate JSON object key was refused"
            )
        result[key] = value
    return result


def _reject_constant(token: str) -> Any:
    raise ConceptGraphContractError(
        "CONCEPT_REQUEST_INVALID", "a non finite JSON number was refused"
    )


def strict_json_loads(text: str) -> Any:
    """Parse a STRICT JSON document.

    A duplicate object key, a non finite number, an invalid UTF-8 sequence
    and a trailing document are refusals.
    """

    try:
        return json.loads(
            text,
            object_pairs_hook=_reject_duplicate_keys,
            parse_constant=_reject_constant,
        )
    except ConceptGraphContractError:
        raise
    except ValueError as error:
        raise ConceptGraphContractError(
            "CONCEPT_REQUEST_INVALID", "the document is not strict JSON"
        ) from error


def strict_json_bytes(data: bytes) -> Any:
    """Parse a bounded STRICT JSON document from bytes."""

    if len(data) > MAX_CONTRACT_BYTES:
        raise ConceptGraphContractError(
            "CONCEPT_REQUEST_INVALID", "the document exceeds the bounded read"
        )
    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError as error:
        raise ConceptGraphContractError(
            "CONCEPT_REQUEST_INVALID", "the document is not valid UTF-8"
        ) from error
    return strict_json_loads(text)


def concept_graph_contract_root() -> Path:
    """The root of the APPROVED C3 contract package.

    The proposed package is never returned: a Runtime consumer must never
    point at a proposal.
    """

    configured = os.environ.get("NAVIA_CONCEPT_GRAPH_CONTRACT_ROOT")
    if configured:
        return Path(configured)
    repository = Path(__file__).resolve().parents[6]
    return repository / "docs" / "active" / "project" / "contracts" / "gc-c3-concept-graph-scoped-v6"


def _read_bounded(path: Path) -> bytes:
    """Read ONE file within the bound, BEFORE the bytes are consumed."""

    try:
        with path.open("rb") as handle:
            data = handle.read(MAX_CONTRACT_BYTES + 1)
    except OSError as error:
        raise ConceptGraphContractError(
            "CONCEPT_INTERNAL_FAILURE", "a contract document could not be read"
        ) from error
    if len(data) > MAX_CONTRACT_BYTES:
        raise ConceptGraphContractError(
            "CONCEPT_INTERNAL_FAILURE", "a contract document exceeds the bounded read"
        )
    return data


def _parse_manifest(data: bytes) -> Dict[str, str]:
    """The EXACT name to digest map of the payload manifest."""

    try:
        text = data.decode("utf-8")
    except UnicodeDecodeError as error:
        raise ConceptGraphContractError(
            "CONCEPT_INTERNAL_FAILURE", "the payload manifest is not valid UTF-8"
        ) from error
    entries: Dict[str, str] = {}
    for line in text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        parts = stripped.split("  ", 1)
        if len(parts) != 2:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the payload manifest is malformed"
            )
        expected, name = parts[0].strip(), parts[1].strip()
        if not expected or not name or name in entries:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the payload manifest is malformed"
            )
        if "/" in name or "\\" in name or name in {".", ".."}:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the payload manifest names a foreign path"
            )
        entries[name] = expected
    return entries


class ConceptGraphContractPackage:
    """The approved C3 contract package, loaded once and kept immutable."""

    def __init__(self, root: Optional[Path] = None) -> None:
        self.root = Path(root) if root else concept_graph_contract_root()
        self._schemas: Dict[str, dict] = {}
        self._validators: Dict[str, Draft202012Validator] = {}
        self._policy: Optional[dict] = None
        self._documents: Dict[str, bytes] = {}
        self._transport_schema_sha256: Optional[str] = None
        self._load()

    def _load(self) -> None:
        # ONE bounded immutable snapshot: every payload is read exactly
        # once, within the bound, and the verified bytes are the ONLY
        # source of every later answer.  A file outside the verified set
        # is never read and a verified file is never re-read.
        manifest = _parse_manifest(_read_bounded(self.root / "PAYLOAD_MANIFEST.sha256"))
        expected_files = set(APPROVED_PACKAGE_PAYLOADS) | {"freeze.json"}
        if set(manifest) != expected_files:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the payload manifest is not the approved set"
            )
        documents: Dict[str, bytes] = {}
        for name in sorted(expected_files):
            data = _read_bounded(self.root / name)
            if hashlib.sha256(data).hexdigest() != manifest[name]:
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "a manifested payload digest changed"
                )
            documents[name] = data
        self._documents = documents
        freeze = strict_json_loads(documents["freeze.json"].decode("utf-8"))
        if not isinstance(freeze, dict):
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the freeze document is malformed"
            )
        if freeze.get("status") != "approved" or freeze.get("implementationAllowed") is not True:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the C3 contract package is not approved"
            )
        self._verify_freeze(freeze, manifest)
        resources: Dict[str, Resource] = {}
        for name in APPROVED_PACKAGE_SCHEMAS:
            schema = strict_json_loads(documents[name].decode("utf-8"))
            uri = schema.get("$id")
            if uri not in CONCEPT_GRAPH_CONTRACT_IDS:
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "a contract schema identifier is not approved"
                )
            if uri in self._schemas:
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "a duplicate contract schema id"
                )
            self._schemas[uri] = schema
            resources[uri] = Resource.from_contents(schema)
        missing = [uri for uri in CONCEPT_GRAPH_CONTRACT_IDS if uri not in resources]
        if missing:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "an approved contract schema is missing"
            )
        # A LOCAL registry: there is no retrieval callback, so a schema can
        # never be fetched over the network.
        self._registry = Registry().with_resources(resources.items())
        self._validate_transport_profiles()

    def _validate_transport_profiles(self) -> None:
        profiles = self.policy().get("conceptTransportProfiles")
        encoding = self.policy().get("candidateEncoding", FLAT_CANDIDATE_ENCODING)
        if profiles is None and self.transport_schema_sha256() == LEGACY_TRANSPORT_SHA256:
            if encoding != FLAT_CANDIDATE_ENCODING:
                raise ConceptGraphContractError("CONCEPT_INTERNAL_FAILURE", "legacy encoding mismatch")
            self._candidate_encoding = encoding
            self._concept_transport_profiles = MappingProxyType({
                "openai_chat_object": MINIMAX_CONTENT_PROFILE,
                "deepseek_beta_strict_tool_v1": DEEPSEEK_TOOL_PROFILE,
            })
            return
        expected = {"openai_chat_object": MINIMAX_GUIDED_PROFILE,
                    "deepseek_beta_strict_tool_v1": DEEPSEEK_TOOL_PROFILE}
        marker = self.transport_schema().get("$comment")
        if profiles != expected or (encoding, marker) not in {
            (FLAT_CANDIDATE_ENCODING, GUIDED_TRANSPORT_MARKER),
            (SCOPED_CANDIDATE_ENCODING, SCOPED_TRANSPORT_MARKER),
            (NODE_ROWS_CANDIDATE_ENCODING, NODE_ROWS_TRANSPORT_MARKER),
        }:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the C3 transport profile declaration is inconsistent"
            )
        scoped_version = {
            SCOPED_CANDIDATE_ENCODING: SCOPED_WIRE_VERSION,
            NODE_ROWS_CANDIDATE_ENCODING: NODE_ROWS_WIRE_VERSION,
        }.get(encoding)
        if scoped_version is not None and (
            self.policy().get("modelWireSchemaVersion") != scoped_version
            or self.transport_schema().get("properties", {}).get("schemaVersion", {}).get("const")
            != scoped_version
        ):
            raise ConceptGraphContractError("CONCEPT_INTERNAL_FAILURE", "scoped wire version mismatch")
        if encoding == NODE_ROWS_CANDIDATE_ENCODING:
            self._validate_node_rows_schema()
        self._candidate_encoding = encoding
        self._concept_transport_profiles = MappingProxyType(dict(expected))

    def _validate_node_rows_schema(self) -> None:
        # The mapper relies on the frozen schema rejecting any non-four-item row.
        try:
            row = self.transport_schema()["properties"]["assertions"]["items"]["properties"]["nodes"]["items"]
            prefix = row["prefixItems"]
            if (row["type"] == "array" and row["minItems"] == len(NODE_ROW_FIELDS)
                    and row["items"] is False and isinstance(prefix, list)
                    and len(prefix) == len(NODE_ROW_FIELDS)
                    and all(isinstance(field, dict) for field in prefix)):
                return
        except (KeyError, TypeError):
            pass
        raise ConceptGraphContractError("CONCEPT_INTERNAL_FAILURE", "the node row schema is inconsistent")

    def candidate_encoding(self) -> str:
        if self._candidate_encoding not in {
            FLAT_CANDIDATE_ENCODING, SCOPED_CANDIDATE_ENCODING, NODE_ROWS_CANDIDATE_ENCODING,
        }:
            raise ConceptGraphContractError("CONCEPT_INTERNAL_FAILURE", "unknown candidate encoding")
        return self._candidate_encoding

    def decode_candidate(self, wire: Any) -> Any:
        """Expand declared lexical citation scope, never repair a flat candidate."""

        encoding = self.candidate_encoding()
        if encoding == FLAT_CANDIDATE_ENCODING:
            return wire
        try:
            self.validate(CONTRACT_TRANSPORT, wire)
        except ConceptGraphContractError as error:
            error.diagnostic_stage = "wire_validation"
            raise
        if encoding == NODE_ROWS_CANDIDATE_ENCODING:
            wire = {
                **wire,
                "schemaVersion": SCOPED_WIRE_VERSION,
                "assertions": [
                    {**group, "nodes": [dict(zip(NODE_ROW_FIELDS, row, strict=True)) for row in group["nodes"]]}
                    for group in wire["assertions"]
                ],
            }
        groups = wire["assertions"]
        if wire["status"] == "insufficient":
            if groups:
                raise ConceptGraphContractError("CONCEPT_GRAPH_INVALID", "insufficient contains assertions", diagnostic_stage="scope_expansion")
            return {"schemaVersion": "navia-concept-candidate/v1", "status": "insufficient",
                    "nodes": [], "edges": []}
        if not groups:
            raise ConceptGraphContractError("CONCEPT_GRAPH_INVALID", "generated has no assertions", diagnostic_stage="scope_expansion")
        nodes, edges, seen = [], [], set()
        for group in groups:
            local = set()
            for node in group["nodes"]:
                key = node["candidateKey"]
                if key in seen:
                    raise ConceptGraphContractError("CONCEPT_GRAPH_INVALID", "a candidate key is duplicated", diagnostic_stage="scope_expansion")
                seen.add(key)
                local.add(key)
                nodes.append({**node, "evidenceIds": list(group["evidenceIds"])})
            for edge in group["edges"]:
                if edge["sourceKey"] not in local or edge["targetKey"] not in local:
                    raise ConceptGraphContractError("CONCEPT_GRAPH_INVALID", "an edge endpoint does not exist in its assertion", diagnostic_stage="scope_expansion")
                edges.append({**edge, "evidenceIds": list(group["evidenceIds"])})
        return {"schemaVersion": "navia-concept-candidate/v1", "status": "generated",
                "nodes": nodes, "edges": edges}

    def concept_transport_profile(self, recipient: Dict[str, Any]) -> str:
        mode = recipient.get("structureMode")
        if not isinstance(mode, str) or mode not in self._concept_transport_profiles:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the producing recipient has no C3 transport profile"
            )
        profile = self._concept_transport_profiles[mode]
        if self._candidate_encoding == NODE_ROWS_CANDIDATE_ENCODING and profile != MINIMAX_GUIDED_PROFILE:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the producing recipient is not qualified for the node row wire"
            )
        return profile

    def _verify_freeze(self, freeze: dict, manifest: Dict[str, str]) -> None:
        """Cross-check the freeze payloads and the approved review binding.

        The freeze document and the payload manifest must agree on EVERY
        approved payload, and the freeze must bind the independent review
        that admits the offline implementation.
        """

        payloads = freeze.get("payloads")
        if not isinstance(payloads, list) or not payloads:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the freeze document has no payload list"
            )
        listed: Dict[str, str] = {}
        for entry in payloads:
            if not isinstance(entry, dict):
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "the freeze payload list is malformed"
                )
            name = entry.get("file")
            digest = entry.get("sha256")
            if not isinstance(name, str) or not isinstance(digest, str):
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "the freeze payload list is malformed"
                )
            listed[name] = digest
        if set(listed) != set(APPROVED_PACKAGE_PAYLOADS):
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the freeze payload list is not the approved set"
            )
        for name, digest in listed.items():
            if manifest.get(name) != digest:
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "the freeze and the manifest disagree"
                )
        approval = freeze.get("approval")
        if not isinstance(approval, dict):
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the freeze document has no approval"
            )
        if approval.get("result") != APPROVED_REVIEW_RESULT:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the freeze does not admit the implementation"
            )
        review_name = approval.get("independentReview")
        review_digest = approval.get("independentReviewSha256")
        if not isinstance(review_name, str) or not isinstance(review_digest, str):
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the freeze binds no independent review"
            )
        if review_name not in manifest or manifest[review_name] != review_digest:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the freeze binds another review payload"
            )
        review = strict_json_loads(self._documents[review_name].decode("utf-8"))
        if not isinstance(review, dict) or review.get("result") != APPROVED_REVIEW_RESULT:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the independent review does not admit the implementation"
            )
        if review.get("independent") is not True:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the bound review is not independent"
            )

    def schema(self, schema_id: str) -> dict:
        try:
            return self._schemas[schema_id]
        except KeyError as error:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "an unknown contract schema"
            ) from error

    def validator(self, schema_id: str) -> Draft202012Validator:
        if schema_id not in self._validators:
            self._validators[schema_id] = Draft202012Validator(
                self.schema(schema_id),
                registry=self._registry,
                format_checker=FormatChecker(),
            )
        return self._validators[schema_id]

    def validate(self, schema_id: str, instance: Any) -> None:
        """Validate an instance and refuse the first violation."""

        validator = self.validator(schema_id)
        errors = sorted(validator.iter_errors(instance), key=lambda error: list(error.path))
        if errors:
            first = errors[0]
            raise ConceptGraphContractError(
                "CONCEPT_GRAPH_INVALID",
                f"the contract document is not satisfied: {first.message}",
            )

    def is_valid(self, schema_id: str, instance: Any) -> bool:
        try:
            self.validate(schema_id, instance)
        except ConceptGraphContractError:
            return False
        return True

    def policy(self) -> dict:
        """The approved product policy of the concept graph."""

        if self._policy is None:
            document = strict_json_loads(
                self._documents["policy.json"].decode("utf-8")
            )
            if not isinstance(document, dict):
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "the policy document is malformed"
                )
            if document.get("status") != "APPROVED":
                raise ConceptGraphContractError(
                    "CONCEPT_INTERNAL_FAILURE", "the product policy is not approved"
                )
            self._policy = document
        return self._policy

    def system_prompt(self) -> str:
        prompt = self.policy().get("systemPrompt")
        if not isinstance(prompt, str) or not prompt:
            raise ConceptGraphContractError(
                "CONCEPT_INTERNAL_FAILURE", "the approved system prompt is missing"
            )
        return prompt

    def system_prompt_sha256(self) -> str:
        return hashlib.sha256(self.system_prompt().encode("utf-8")).hexdigest()

    def transport_schema_sha256(self) -> str:
        """The digest of the EXACT installed transport schema bytes."""

        if self._transport_schema_sha256 is None:
            data = self._documents["transport.schema.json"]
            self._transport_schema_sha256 = hashlib.sha256(data).hexdigest()
        return self._transport_schema_sha256

    def transport_schema(self) -> dict:
        return self.schema(CONTRACT_TRANSPORT)


_PACKAGE: Optional[ConceptGraphContractPackage] = None


def concept_graph_package() -> ConceptGraphContractPackage:
    """The approved C3 contract package, loaded once."""

    global _PACKAGE
    if _PACKAGE is None:
        _PACKAGE = ConceptGraphContractPackage()
    return _PACKAGE


def concept_graph_policy() -> dict:
    """The approved product policy of the concept graph."""

    return concept_graph_package().policy()
