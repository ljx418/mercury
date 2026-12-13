"""The frozen GC-B6AE contract loader and validator.

The product validates its new documents against the *approved* contract
package (``docs/active/project/contracts/gc-b6ae``) with a complete
``jsonschema`` Draft 2020-12 validator.  The registry is local: no schema is
ever retrieved over the network, and every ``$ref`` is resolved against the
sealed package bytes.

Two obligations are enforced here that a JSON Schema cannot express:

* duplicate JSON keys, ``NaN`` and ``Infinity`` are rejected *before* the
  parser discards the evidence (``JSON-01``);
* the canonical encoding is the frozen one: UTF-8, sorted keys, no
  whitespace, no ``NaN``.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
from pathlib import Path
from typing import Any, Dict, Iterable, Optional

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

__all__ = [
    "CONTRACT_SCHEMA_IDS",
    "DisplayContractError",
    "canonical_bytes",
    "canonical_hash",
    "sha256_hex",
    "strict_json_loads",
    "strict_request_json_loads",
    "contract_root",
    "ContractPackage",
    "package",
]

DRAFT = "https://json-schema.org/draft/2020-12/schema"

#: The schema identifiers the product and the acceptance harness dispatch on.
CONTRACT_SCHEMA_IDS = {
    "binding": "https://navia.local/contracts/gc-b6ae/product/binding/v1",
    "chapter": "https://navia.local/contracts/gc-b6ae/product/chapter/v1",
    "counters": "https://navia.local/contracts/gc-b6ae/product/counters/v1",
    "definitions": "https://navia.local/contracts/gc-b6ae/product/definitions/v1",
    "displayError": "https://navia.local/contracts/gc-b6ae/product/display-error/v1",
    "frame": "https://navia.local/contracts/gc-b6ae/product/frame/v1",
    "manifest": "https://navia.local/contracts/gc-b6ae/product/manifest/v1",
    "mappingReceipt": "https://navia.local/contracts/gc-b6ae/product/mapping-receipt/v1",
    "operation": "https://navia.local/contracts/gc-b6ae/product/operation/v1",
    "rational": "https://navia.local/contracts/gc-b6ae/product/rational/v1",
    "request": "https://navia.local/contracts/gc-b6ae/product/request/v1",
    "seekReceipt": "https://navia.local/contracts/gc-b6ae/product/seek-receipt/v1",
    "semanticProjection": "https://navia.local/contracts/gc-b6ae/product/semantic-projection/v1",
    "sourceConsumptionReceipt": "https://navia.local/contracts/gc-b6ae/product/source-consumption-receipt/v1",
    "timelineMapping": "https://navia.local/contracts/gc-b6ae/product/timeline-mapping/v1",
    "workspace": "https://navia.local/contracts/gc-b6ae/product/workspace/v2",
    "boundedMappingReceipt": "https://navia.local/contracts/gc-audio-timing-bounded-v3/mapping-receipt/v1",
}

#: The unchanged legacy authorities the new contracts reference live next to
#: the approved package, in ``docs/active/project/contracts``.


class DisplayContractError(ValueError):
    """Raised when a document does not satisfy the frozen contract."""

    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message


def canonical_bytes(value: Any) -> bytes:
    """Return the frozen canonical encoding of a new object."""

    return json.dumps(
        value,
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
        allow_nan=False,
    ).encode("utf-8")


def canonical_hash(value: Any) -> str:
    """Return the SHA-256 of the canonical encoding."""

    return hashlib.sha256(canonical_bytes(value)).hexdigest()


def sha256_hex(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def _reject_duplicates(pairs: Iterable) -> Dict[str, Any]:
    result: Dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise DisplayContractError("DISPLAY_REQUEST_INVALID", f"duplicate JSON key: {key}")
        result[key] = value
    return result


def _reject_constant(token: str) -> None:
    raise DisplayContractError("DISPLAY_REQUEST_INVALID", f"non-finite JSON number: {token}")


def strict_json_loads(text: str) -> Any:
    """Parse JSON, refusing duplicate keys and non-finite numbers."""

    return json.loads(text, object_pairs_hook=_reject_duplicates, parse_constant=_reject_constant)


def strict_request_json_loads(text: str) -> Any:
    """Preserve forbidden raw-token evidence at the new request boundary."""

    def integer(token: str) -> int:
        value = int(token)
        if token == "-0" or abs(value) > 9007199254740991:
            raise DisplayContractError("DISPLAY_REQUEST_INVALID", "invalid numeric transport")
        return value

    def floating(token: str) -> float:
        value = float(token)
        if (not math.isfinite(value)
                or (value == 0.0 and math.copysign(1.0, value) < 0)
                or (value.is_integer() and abs(value) > 9007199254740991)):
            raise DisplayContractError("DISPLAY_REQUEST_INVALID", "invalid numeric transport")
        return value

    def strings(value: Any) -> None:
        if isinstance(value, str):
            if any(0xD800 <= ord(character) <= 0xDFFF for character in value):
                raise DisplayContractError("DISPLAY_REQUEST_INVALID", "invalid string transport")
        elif isinstance(value, dict):
            for key, item in value.items():
                strings(key)
                strings(item)
        elif isinstance(value, list):
            for item in value:
                strings(item)

    result = json.loads(text, object_pairs_hook=_reject_duplicates, parse_constant=_reject_constant,
                        parse_int=integer, parse_float=floating)
    strings(result)
    return result


def contract_root() -> Path:
    """Return the root of the approved contract package."""

    configured = os.environ.get("NAVIA_DISPLAY_CONTRACT_ROOT")
    if configured:
        return Path(configured)
    repository = Path(__file__).resolve().parents[6]
    return repository / "docs/active/project/contracts/gc-b6ae"


class ContractPackage:
    """The approved contract package, loaded once and kept immutable."""

    def __init__(self, root: Optional[Path] = None) -> None:
        self.root = Path(root) if root else contract_root()
        self._schemas: Dict[str, dict] = {}
        self._validators: Dict[str, Draft202012Validator] = {}
        self._load()

    def _load(self) -> None:
        resources: Dict[str, Resource] = {}
        paths = list(self.root.rglob("*.schema.json"))
        bounded = self.root.parent / "gc-audio-timing-bounded-v3"
        if bounded.is_dir():
            freeze = strict_json_loads((bounded / "freeze.json").read_text(encoding="utf-8"))
            if (freeze.get("status") != "approved" or freeze.get("profileId") != "bounded-audio-10ms/v3"
                    or freeze.get("implementationAllowed") is not True):
                raise DisplayContractError("DISPLAY_CONTRACT_INVALID", "bounded audio contract is not frozen")
            for row in freeze["artifacts"] + [freeze["review"]]:
                if row["file"] not in {"mapping-receipt.schema.json", "policy.json", "semantics.md", "independent-review.json"}:
                    raise DisplayContractError("DISPLAY_CONTRACT_INVALID", "bounded contract reference invalid")
                if sha256_hex((bounded / row["file"]).read_bytes()) != row["sha256"]:
                    raise DisplayContractError("DISPLAY_CONTRACT_INVALID", "bounded audio contract drift")
            review = strict_json_loads((bounded / "independent-review.json").read_text(encoding="utf-8"))
            if review.get("independent") is not True or review.get("result") != "READY_FOR_FREEZE":
                raise DisplayContractError("DISPLAY_CONTRACT_INVALID", "bounded contract review invalid")
            inherited = freeze.get("inheritedSemantics")
            if (not isinstance(inherited, dict) or inherited.get("file") != "../gc-audio-timing-bounded-v2/semantics.md"
                    or sha256_hex((self.root.parent / "gc-audio-timing-bounded-v2/semantics.md").read_bytes()) != inherited.get("sha256")
                    or sha256_hex((self.root.parent / "gc-audio-timing-bounded/semantics.md").read_bytes()) != "a5d0b88257a604ff0c01294274745b81193e72665e696f11207338ac126129f1"):
                raise DisplayContractError("DISPLAY_CONTRACT_INVALID", "bounded inherited semantics drift")
            paths.append(bounded / "mapping-receipt.schema.json")
        for path in sorted(paths):
            schema = strict_json_loads(path.read_text(encoding="utf-8"))
            uri = schema.get("$id")
            if not isinstance(uri, str):
                continue
            if uri in resources:
                raise DisplayContractError(
                    "DISPLAY_CONTRACT_INVALID", f"duplicate contract schema id: {uri}"
                )
            self._schemas[uri] = schema
            resources[uri] = Resource.from_contents(schema)
        legacy_root = self.root.parent
        if legacy_root.is_dir():
            for path in sorted(legacy_root.glob("*.schema.json")):
                schema = strict_json_loads(path.read_text(encoding="utf-8"))
                uri = schema.get("$id")
                if isinstance(uri, str) and uri not in resources:
                    resources[uri] = Resource.from_contents(schema)
        if not resources:
            raise DisplayContractError(
                "DISPLAY_CONTRACT_INVALID", "the contract package is empty"
            )
        # A local registry: there is no retrieval callback, so a schema can
        # never be fetched over the network.
        self._registry = Registry().with_resources(resources.items())

    def schema(self, schema_id: str) -> dict:
        try:
            return self._schemas[schema_id]
        except KeyError as error:
            raise DisplayContractError(
                "DISPLAY_CONTRACT_INVALID", f"unknown contract schema: {schema_id}"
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
        """Validate an instance, raising :class:`DisplayContractError`."""

        validator = self.validator(schema_id)
        errors = sorted(validator.iter_errors(instance), key=lambda error: list(error.path))
        if errors:
            first = errors[0]
            path = "/".join(str(part) for part in first.path)
            location = f" at {path}" if path else ""
            raise DisplayContractError(
                "DISPLAY_CONTRACT_INVALID",
                f"{schema_id} is not satisfied{location}: {first.message}",
            )

    def is_valid(self, schema_id: str, instance: Any) -> bool:
        try:
            self.validate(schema_id, instance)
        except DisplayContractError:
            return False
        return True


_PACKAGE: Optional[ContractPackage] = None


def validate_mapping_receipt(receipt: Any) -> None:
    """Explicit old/exact versus USER-selected bounded qualification dispatch."""
    version = receipt.get("schemaVersion") if isinstance(receipt, dict) else None
    if version == "navia-mapping-receipt/v1":
        schema = CONTRACT_SCHEMA_IDS["mappingReceipt"]
    elif version == "navia-mapping-receipt/bounded-audio-v3":
        schema = CONTRACT_SCHEMA_IDS["boundedMappingReceipt"]
    else:
        raise DisplayContractError("DISPLAY_CONTRACT_INVALID", "unknown mapping receipt version")
    package().validate(schema, receipt)
    if version == "navia-mapping-receipt/bounded-audio-v3":
        from ..acquisition.audio_timing import validate_summary
        from .rational import to_fraction

        validate_summary(receipt["audioTiming"], to_fraction(receipt["audioOutputOrigin"]))


def package() -> ContractPackage:
    """Return the process wide contract package."""

    global _PACKAGE
    if _PACKAGE is None:
        _PACKAGE = ContractPackage()
    return _PACKAGE
