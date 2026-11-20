#!/usr/bin/env python3
"""The prepared Python schema validation child of the GC-B6AE acceptance harness.

The Node harness never validates a new bundle with a hand written JSON Schema
subset.  It sends the canonical instance to this short lived, controlled
child, which validates it with the complete ``jsonschema`` Draft 2020-12
validator against the *sealed* contract package.

The contract of this child is deliberately narrow:

* stdin carries one canonical JSON document;
* stdout carries ONE object with a pass boolean and an allowlisted list of
  problem categories -- never content, never a path, never an exception
  text;
* the memory of the child is hard limited, and a limit that cannot be
  applied is fatal: the child never claims a bound it does not have;
* the schema registry is local: a schema can never be retrieved over the
  network;
* the RAW source tokens are checked before the validator can discard the
  evidence: a duplicate key, a negative zero, an unsafe integer, an
  overflowing exponent, a lone surrogate, an invalid UTF-8 sequence and a
  non canonical base64 are all refused.
"""

from __future__ import annotations

import json
import math
import os
import resource
import sys
from typing import Any, Dict, List

#: The allowlisted problem categories.  Nothing else may leave this child.
CATEGORIES = (
    "not_json",
    "duplicate_key",
    "non_finite",
    "unknown_schema",
    "schema_invalid",
    "payload_too_large",
    "internal_error",
    "invalid_utf8",
    "lone_surrogate",
    "negative_zero",
    "unsafe_integer",
    "invalid_base64",
)

#: The hard memory limit of the validation child.
MEMORY_LIMIT_BYTES = 2147483648

#: The largest document this child accepts on stdin.
INPUT_LIMIT_BYTES = 268435456

#: The largest integer the canonical form admits.
MAX_SAFE_INTEGER = 2 ** 53 - 1

#: The canonical UTC spelling of a ledger instant.
CANONICAL_UTC = "%Y-%m-%dT%H:%M:%S."


class _Refusal(Exception):
    def __init__(self, category: str) -> None:
        super().__init__(category)
        self.category = category


def _reject_duplicates(pairs: List[Any]) -> Dict[str, Any]:
    result: Dict[str, Any] = {}
    for key, value in pairs:
        if key in result:
            raise _Refusal("duplicate_key")
        result[key] = value
    return result


def _reject_constant(token: str) -> None:
    raise _Refusal("non_finite")


def _parse_int(token: str) -> int:
    """Parse an integer token and refuse the ones the canonical form forbids."""

    if token.startswith("-"):
        digits = token[1:]
        if digits == "0":
            raise _Refusal("negative_zero")
    value = int(token)
    if abs(value) > MAX_SAFE_INTEGER:
        raise _Refusal("unsafe_integer")
    return value


def _parse_float(token: str) -> float:
    """Parse a float token and refuse the ones the canonical form forbids."""

    value = float(token)
    if not math.isfinite(value):
        raise _Refusal("non_finite")
    if value == 0.0 and math.copysign(1.0, value) < 0:
        raise _Refusal("negative_zero")
    # An INTEGRAL float token carries the same safe range rule as an integer
    # token: "1e20" is an integer value outside the safe range.
    if value.is_integer() and abs(value) > MAX_SAFE_INTEGER:
        raise _Refusal("unsafe_integer")
    return value


def _read_stdin() -> bytes:
    data = sys.stdin.buffer.read(INPUT_LIMIT_BYTES + 1)
    if len(data) > INPUT_LIMIT_BYTES:
        raise _Refusal("payload_too_large")
    return data


def _walk_strings(value: Any):
    """Yield every string of the parsed document."""

    if isinstance(value, str):
        yield value
    elif isinstance(value, dict):
        for key, item in value.items():
            yield key
            yield from _walk_strings(item)
    elif isinstance(value, list):
        for item in value:
            yield from _walk_strings(item)


def _assert_no_lone_surrogate(payload: Any) -> None:
    for text in _walk_strings(payload):
        for character in text:
            if 0xD800 <= ord(character) <= 0xDFFF:
                raise _Refusal("lone_surrogate")


def _canonical_base64_bytes(value: str) -> bytes:
    import base64
    import binascii

    if not isinstance(value, str):
        raise _Refusal("invalid_base64")
    if len(value) % 4 != 0:
        raise _Refusal("invalid_base64")
    try:
        decoded = base64.b64decode(value, validate=True)
    except (binascii.Error, ValueError) as error:
        raise _Refusal("invalid_base64") from error
    if base64.b64encode(decoded).decode("ascii") != value:
        raise _Refusal("invalid_base64")
    return decoded


def _assert_canonical_base64(payload: Any) -> None:
    """Every base64 field of the document must be the canonical spelling."""

    if isinstance(payload, dict):
        for key, item in payload.items():
            if isinstance(key, str) and key.endswith("Base64") and isinstance(item, str):
                _canonical_base64_bytes(item)
            _assert_canonical_base64(item)
    elif isinstance(payload, list):
        for item in payload:
            _assert_canonical_base64(item)


def _assert_canonical_instants(payload: Any) -> None:
    """A ledger ``at`` must be a real Gregorian UTC instant.

    The lexical pattern of the schema is not enough: ``2026-02-30T00:00:00.000Z``
    matches the pattern but is not a date.  The instant must also survive a
    strict parse and format round trip.
    """

    from datetime import datetime, timezone

    if isinstance(payload, dict):
        for key, item in payload.items():
            if key == "at" and isinstance(item, str):
                try:
                    parsed = datetime.strptime(item, "%Y-%m-%dT%H:%M:%S.%fZ")
                except ValueError as error:
                    raise _Refusal("schema_invalid") from error
                parsed = parsed.replace(tzinfo=timezone.utc)
                if parsed.strftime(CANONICAL_UTC) + f"{parsed.microsecond // 1000:03d}Z" != item:
                    raise _Refusal("schema_invalid")
            _assert_canonical_instants(item)
    elif isinstance(payload, list):
        for item in payload:
            _assert_canonical_instants(item)


def _load_package(root: str):
    from jsonschema import Draft202012Validator, FormatChecker
    from referencing import Registry, Resource

    schemas: Dict[str, dict] = {}
    resources: Dict[str, Resource] = {}
    for base, _directories, files in os.walk(root):
        for name in sorted(files):
            if not name.endswith(".schema.json"):
                continue
            path = os.path.join(base, name)
            with open(path, "r", encoding="utf-8") as handle:
                schema = json.load(handle)
            uri = schema.get("$id")
            if not isinstance(uri, str):
                continue
            if uri in resources:
                raise _Refusal("internal_error")
            schemas[uri] = schema
            resources[uri] = Resource.from_contents(schema)
    legacy = os.path.join(os.path.dirname(os.path.abspath(root)), "")
    if os.path.isdir(legacy):
        for name in sorted(os.listdir(legacy)):
            if not name.endswith(".schema.json"):
                continue
            with open(os.path.join(legacy, name), "r", encoding="utf-8") as handle:
                schema = json.load(handle)
            uri = schema.get("$id")
            if isinstance(uri, str) and uri not in resources:
                resources[uri] = Resource.from_contents(schema)
    if not resources:
        raise _Refusal("unknown_schema")
    # A local registry: there is no retrieval callback, so a schema can never
    # be fetched over the network.
    registry = Registry().with_resources(resources.items())
    return schemas, registry


def main() -> int:
    categories: List[str] = []
    ok = False
    try:
        # The memory bound is FATAL when it cannot be applied: the child
        # never claims a bound it does not have.
        try:
            resource.setrlimit(resource.RLIMIT_AS, (MEMORY_LIMIT_BYTES, MEMORY_LIMIT_BYTES))
        except (OSError, ValueError) as error:
            raise _Refusal("internal_error") from error
        current_soft, current_hard = resource.getrlimit(resource.RLIMIT_AS)
        if current_soft == resource.RLIM_INFINITY:
            raise _Refusal("internal_error")
        os.environ["no_proxy"] = "*"
        raw = _read_stdin()
        try:
            text = raw.decode("utf-8")
        except UnicodeDecodeError:
            categories = ["invalid_utf8"]
        else:
            try:
                payload = json.loads(
                    text,
                    object_pairs_hook=_reject_duplicates,
                    parse_constant=_reject_constant,
                    parse_int=_parse_int,
                    parse_float=_parse_float,
                )
            except _Refusal as refusal:
                categories = [refusal.category]
            except ValueError:
                categories = ["not_json"]
            else:
                try:
                    _assert_no_lone_surrogate(payload)
                    _assert_canonical_base64(payload)
                except _Refusal as refusal:
                    categories = [refusal.category]
                else:
                    if not isinstance(payload, dict) or set(payload) != {"schemaId", "instance"}:
                        categories = ["not_json"]
                    else:
                        root = os.environ.get("NAVIA_DISPLAY_CONTRACT_ROOT", "")
                        if not root or not os.path.isdir(root):
                            categories = ["unknown_schema"]
                        else:
                            schemas, registry = _load_package(root)
                            schema_id = payload["schemaId"]
                            if schema_id not in schemas:
                                categories = ["unknown_schema"]
                            else:
                                from jsonschema import Draft202012Validator, FormatChecker

                                validator = Draft202012Validator(
                                    schemas[schema_id], registry=registry, format_checker=FormatChecker()
                                )
                                ok = validator.is_valid(payload["instance"])
                                if ok:
                                    try:
                                        _assert_canonical_instants(payload["instance"])
                                    except _Refusal as refusal:
                                        ok = False
                                        categories = [refusal.category]
                                if not ok and not categories:
                                    categories = ["schema_invalid"]
    except _Refusal as refusal:
        categories = [refusal.category]
    except Exception:  # pragma: no cover - defensive
        categories = ["internal_error"]
    finally:
        allowed = [category for category in categories if category in CATEGORIES]
        sys.stdout.write(
            json.dumps(
                {"ok": bool(ok), "categories": allowed},
                ensure_ascii=True,
                sort_keys=True,
                separators=(",", ":"),
            )
        )
        sys.stdout.flush()
    return 0


if __name__ == "__main__":
    sys.exit(main())
