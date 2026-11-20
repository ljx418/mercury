#!/usr/bin/env python3
"""Validate the local D1 contract package, not product behavior or authorization."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path
from typing import Any
from urllib.parse import urldefrag

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

ROOT = Path(__file__).resolve().parents[1]
CONTRACT_ROOT = ROOT / "docs/active/project/contracts/gc-b6ae"
DRAFT = "https://json-schema.org/draft/2020-12/schema"
LEGACY_PROTOCOL = {
    "review-rubric.v1.md": "60a32cd9a9334a702a6b588ae864194426c82c7130d43cd2f979748e1255f5de",
    "review-prompt.v1.md": "6c1f53f2aab1981937aa0f97f8c95a9102ed0ff763e30212bc65ae89826e87d2",
}


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def _pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    result: dict[str, Any] = {}
    for key, value in pairs:
        require(key not in result, f"duplicate JSON key: {key}")
        result[key] = value
    return result


def _non_finite(value: str) -> None:
    raise ValueError(f"non-finite JSON number: {value}")


def load(path: Path) -> Any:
    require(not path.is_symlink(), "symlink contract file")
    return json.loads(path.read_text(encoding="utf-8"), object_pairs_hook=_pairs, parse_constant=_non_finite)


def digest(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def schema_nodes(schema: Any):
    if isinstance(schema, bool):
        return
    require(isinstance(schema, dict), "schema node is not an object or boolean")
    yield schema
    for key in ("properties", "patternProperties", "$defs", "dependentSchemas"):
        for child in schema.get(key, {}).values():
            yield from schema_nodes(child)
    for key in ("items", "contains", "additionalProperties", "unevaluatedProperties",
                "unevaluatedItems", "propertyNames", "if", "then", "else", "not"):
        if key in schema:
            yield from schema_nodes(schema[key])
    for key in ("allOf", "anyOf", "oneOf", "prefixItems"):
        for child in schema.get(key, []):
            yield from schema_nodes(child)


def check_schema(schema: dict[str, Any]) -> None:
    require(schema.get("$schema") == DRAFT, "wrong schema dialect")
    require(isinstance(schema.get("$id"), str), "missing schema id")
    Draft202012Validator.check_schema(schema)
    annotations = {"$schema", "$id", "$defs", "$anchor", "$dynamicAnchor", "$comment",
                   "title", "description", "default", "examples", "deprecated", "readOnly", "writeOnly"}
    known = set(Draft202012Validator.VALIDATORS) | annotations | {"then", "else"}
    for node in schema_nodes(schema):
        require(not (set(node) - known), f"unknown schema keywords: {sorted(set(node) - known)}")
        if "format" in node:
            require(node["format"] in FormatChecker.checkers, "unsupported format assertion")


def verify_manifest(directory: Path) -> int:
    manifest = directory / "PAYLOAD_MANIFEST.sha256"
    require(manifest.is_file() and not manifest.is_symlink(), "missing frozen manifest")
    actual = set()
    for path in directory.rglob("*"):
        require(not path.is_symlink(), "symlink in contract package")
        if path.is_file() and path != manifest:
            actual.add(path.relative_to(directory).as_posix())
    declared = set()
    for line in manifest.read_text(encoding="utf-8").splitlines():
        match = re.fullmatch(r"([a-f0-9]{64})  ([A-Za-z0-9_./-]+)", line)
        require(match is not None, "invalid manifest row")
        sha, name = match.groups()
        require(not name.startswith("/") and ".." not in Path(name).parts, "escaping manifest path")
        require(name not in declared, "duplicate manifest row")
        require(name in actual and digest(directory / name) == sha, "contract manifest drift")
        declared.add(name)
    require(declared == actual, "contract manifest set mismatch")
    return len(declared)


def review_inventory(directory: Path, references: list[dict[str, str]]) -> dict[str, Any]:
    excluded = {"freeze.json", "independent-review.json", "PAYLOAD_MANIFEST.sha256"}
    files = []
    for path in sorted(directory.rglob("*")):
        require(not path.is_symlink(), "symlink in reviewed package")
        if path.is_file() and path.relative_to(directory).as_posix() not in excluded:
            files.append({"path": path.relative_to(directory).as_posix(), "sha256": digest(path)})
    return {"packageFiles": files, "references": sorted(references, key=lambda row: row["path"])}


def verify_transport_policy(policy: dict[str, Any]) -> int:
    limits = policy["schemaTransport"]
    keys = {"inputBytes", "outputBytes", "milliseconds", "workerMemoryBytes", "metadataBytes",
            "artifactBytes", "semanticPngCount", "semanticPngBytesEach", "displayPngCount", "displayPngBytesEach"}
    require(set(limits) == keys, "schema transport policy shape")
    require(all(type(value) is int and value > 0 for value in limits.values()), "schema transport integer limits")
    base64_length = lambda size: 4 * ((size + 2) // 3)
    worst = (limits["metadataBytes"] + base64_length(limits["artifactBytes"])
             + limits["semanticPngCount"] * base64_length(limits["semanticPngBytesEach"])
             + limits["displayPngCount"] * base64_length(limits["displayPngBytesEach"]))
    require(worst <= limits["inputBytes"], "full permitted bundle exceeds schema transport")
    require(limits["inputBytes"] <= 268435456 and limits["outputBytes"] <= 65536
            and limits["milliseconds"] <= 20000 and limits["workerMemoryBytes"] <= 2147483648,
            "schema transport resource ceiling")
    return worst


def check_transport_length(length: int, policy: dict[str, Any]) -> None:
    require(type(length) is int and 0 <= length <= policy["schemaTransport"]["inputBytes"],
            "schema transport byte length exceeded")


def verify(directory: Path = CONTRACT_ROOT, *, draft: bool = False) -> dict[str, Any]:
    schemas: dict[str, dict[str, Any]] = {}
    resources: dict[str, Resource] = {}
    for path in sorted(directory.rglob("*.schema.json")):
        schema = load(path)
        check_schema(schema)
        uri = schema["$id"]
        require(uri not in schemas, "duplicate schema id")
        schemas[uri] = schema
        resources[uri] = Resource.from_contents(schema)
    require(schemas, "empty contract package")
    for path in sorted((ROOT / "docs/active/project/contracts").glob("*.schema.json")):
        schema = load(path)
        if "$id" in schema and schema.get("$schema") == DRAFT:
            require(schema["$id"] not in resources, "schema id shadows legacy contract")
            resources[schema["$id"]] = Resource.from_contents(schema)
    # An explicit registry has no network retrieval callback.
    registry = Registry().with_resources(resources.items())
    for schema in schemas.values():
        resolver = registry.resolver(schema["$id"])
        for node in schema_nodes(schema):
            for key in ("$ref", "$dynamicRef"):
                if key in node:
                    resolver.lookup(node[key])
    counts = {"positive": 0, "negative": 0}
    ids: set[str] = set()
    positive_schemas: set[str] = set()
    for path in sorted(directory.rglob("cases.json")):
        suite = load(path)
        require(set(suite) == {"schemaVersion", "cases"}, "case suite keys")
        require(suite["schemaVersion"] == "navia-contract-cases/v1", "case suite version")
        require(isinstance(suite["cases"], list) and suite["cases"], "empty case suite")
        for case in suite["cases"]:
            require(set(case) == {"id", "schema", "instance", "valid"}, "case keys")
            require(isinstance(case["id"], str) and case["id"] and case["id"] not in ids, "duplicate or missing case id")
            ids.add(case["id"])
            require(type(case["valid"]) is bool, "case expectation must be boolean")
            uri, fragment = urldefrag(case["schema"])
            require(uri in schemas and not fragment, "case must name a local root schema")
            validator = Draft202012Validator(schemas[uri], registry=registry, format_checker=FormatChecker())
            valid = validator.is_valid(case["instance"])
            require(valid == case["valid"], f"contract case disagrees: {case['id']}")
            counts["positive" if valid else "negative"] += 1
            if valid:
                positive_schemas.add(uri)
    require(counts["positive"] > 0 and counts["negative"] > 0, "positive and negative cases required")
    public = {uri for uri, schema in schemas.items() if "type" in schema or "oneOf" in schema or "$ref" in schema}
    require(public <= positive_schemas, f"schemas without positive cases: {sorted(public - positive_schemas)}")
    for name, sha in LEGACY_PROTOCOL.items():
        require(digest(ROOT / "scripts/stage_b_b5_3/protocol" / name) == sha, "legacy protocol drift")
    result: dict[str, Any] = {"schemas": len(schemas), "cases": len(ids), **counts,
                              "scope": "schema structure and supplied fixtures, not product semantic behavior",
                              "mode": "draft" if draft else "frozen"}
    if (directory / "policy.json").is_file():
        result["maximumEncodedBundleBytes"] = verify_transport_policy(load(directory / "policy.json"))
    if not draft:
        freeze = load(directory / "freeze.json")
        require(freeze.get("schemaVersion") == "navia-gc-b6ae-freeze/v1", "invalid freeze version")
        require(freeze.get("status") == "approved", "contract freeze not approved")
        require(freeze.get("contractChange") == "explicit_versioned_product_and_acceptance_changes", "contract change not explicit")
        require(freeze.get("implementationAllowed") is True, "freeze does not allow implementation")
        require(freeze.get("visibleActionAllowed") is False, "contract gate cannot grant visible actions")
        require(freeze.get("review", {}).get("independent") is True, "independent contract review required")
        require(freeze.get("review", {}).get("result") == "bounded_pass", "contract review not positive")
        require(freeze["review"].get("record") == "independent-review.json", "unexpected contract review record")
        review_path = directory / "independent-review.json"
        require(review_path.is_file() and digest(review_path) == freeze["review"].get("sha256"), "contract review identity drift")
        review = load(review_path)
        require(review.get("reviewerRole") == "independent_codex" and review.get("contributed") is False,
                "reviewer is not independent of the contract authoring")
        require(review.get("result") == "bounded_pass" and type(review.get("majorOpen")) is int
                and review["majorOpen"] == 0 and type(review.get("fatalOpen")) is int and review["fatalOpen"] == 0,
                "contract review has open blocking findings")
        require(load(directory / "policy.json").get("status") == "approved", "policy not approved")
        references = freeze.get("references")
        require(isinstance(references, list) and references, "freeze references missing")
        reference_paths: set[str] = set()
        for reference in references:
            require(isinstance(reference, dict) and set(reference) == {"path", "sha256"}, "freeze reference shape")
            name = reference["path"]
            script_references = {"scripts/verify_gc_b6ae_contracts.py", "scripts/test_verify_gc_b6ae_contracts.py",
                                 "scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py",
                                 "scripts/test_verify_v3_execution_control.py"}
            require(isinstance(name, str) and (name.startswith("docs/active/project/") or name in script_references)
                    and ".." not in Path(name).parts and name not in reference_paths,
                    "freeze reference path invalid")
            reference_paths.add(name)
            path = ROOT / name
            require(path.is_file() and not path.is_symlink() and path.resolve().is_relative_to(ROOT.resolve())
                    and digest(path) == reference["sha256"], "freeze reference drift")
        required_references = {
            "docs/active/project/design/gc-b6ae-d1-contract-freeze/01-security-and-integration.md",
            "docs/active/project/design/gc-b6ae-d1-contract-freeze/02-implementation-packet.md",
            "docs/active/project/design/gc-b6ae-d1-contract-freeze/03-claudecode-prompt.md",
            "docs/active/project/design/gc-b6ae-chapter-representations/PAYLOAD_MANIFEST.sha256",
        }
        require(required_references <= reference_paths, "implementation authority references missing")
        verify_manifest(ROOT / "docs/active/project/design/gc-b6ae-chapter-representations")
        for authority in load(directory / "product/semantic-obligations.json")["existingAuthority"]:
            require({"path": authority["path"], "sha256": authority["sha256"]} in references,
                    "legacy contract authority not bound")
        require(review.get("reviewed") == review_inventory(directory, references),
                "review does not bind current contract and authority bytes")
        result["manifestFiles"] = verify_manifest(directory)
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft", action="store_true", help="Check candidates without granting frozen authority")
    parser.add_argument("--directory", type=Path, default=CONTRACT_ROOT)
    args = parser.parse_args()
    try:
        result = verify(args.directory, draft=args.draft)
    except Exception as exc:
        parser.exit(1, f"GC-B6AE contract check failed: {type(exc).__name__}: {exc}\n")
    print(json.dumps(result, ensure_ascii=True, sort_keys=True))


if __name__ == "__main__":
    main()
