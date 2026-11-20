from __future__ import annotations

import json
from pathlib import Path

import pytest

from verify_gc_b6ae_contracts import DRAFT, check_schema, digest, load, verify_manifest
import verify_gc_b6ae_contracts as contracts


def test_schema_rejects_unknown_keyword_at_nested_node():
    schema = {"$schema": DRAFT, "$id": "urn:test", "type": "object",
              "properties": {"x": {"type": "string", "minLenght": 2}}}
    with pytest.raises(ValueError, match="unknown schema keywords"):
        check_schema(schema)


def test_property_names_are_not_schema_keywords():
    check_schema({"$schema": DRAFT, "$id": "urn:test", "type": "object",
                  "properties": {"notAnImplementedKeyword": {"type": "string"}}})


def test_schema_rejects_unknown_format():
    with pytest.raises(ValueError, match="unsupported format"):
        check_schema({"$schema": DRAFT, "$id": "urn:test", "type": "string", "format": "imaginary"})


def test_schema_rejects_wrong_dialect():
    with pytest.raises(ValueError, match="dialect"):
        check_schema({"$schema": "http://json-schema.org/draft-07/schema#", "$id": "urn:test"})


@pytest.mark.parametrize("body", ['{"x":1,"x":2}', '{"x":NaN}', '{"x":Infinity}'])
def test_json_rejects_ambiguous_input(tmp_path: Path, body: str):
    path = tmp_path / "input.json"
    path.write_text(body, encoding="utf-8")
    with pytest.raises(ValueError):
        load(path)


def test_manifest_exact_bytes_and_file_set(tmp_path: Path):
    payload = tmp_path / "payload.json"
    payload.write_text(json.dumps({"valid": True}), encoding="utf-8")
    manifest = tmp_path / "PAYLOAD_MANIFEST.sha256"
    manifest.write_text(f"{digest(payload)}  payload.json\n", encoding="utf-8")
    assert verify_manifest(tmp_path) == 1
    (tmp_path / "extra.json").write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError, match="set mismatch"):
        verify_manifest(tmp_path)
    (tmp_path / "extra.json").unlink()
    payload.write_text("{}", encoding="utf-8")
    with pytest.raises(ValueError, match="drift"):
        verify_manifest(tmp_path)


@pytest.mark.parametrize("name", ["../outside", "/absolute"])
def test_manifest_rejects_path_escape(tmp_path: Path, name: str):
    (tmp_path / "PAYLOAD_MANIFEST.sha256").write_text(f"{'a' * 64}  {name}\n", encoding="utf-8")
    with pytest.raises(ValueError, match="escaping"):
        verify_manifest(tmp_path)


def test_manifest_rejects_duplicate(tmp_path: Path):
    payload = tmp_path / "p"
    payload.write_text("content", encoding="utf-8")
    row = f"{digest(payload)}  p\n"
    (tmp_path / "PAYLOAD_MANIFEST.sha256").write_text(row * 2, encoding="utf-8")
    with pytest.raises(ValueError, match="duplicate"):
        verify_manifest(tmp_path)


def test_json_rejects_symlink(tmp_path: Path):
    target = tmp_path / "target.json"
    target.write_text("{}", encoding="utf-8")
    link = tmp_path / "link.json"
    link.symlink_to(target)
    with pytest.raises(ValueError, match="symlink"):
        load(link)


def frozen_fixture(tmp_path: Path, monkeypatch):
    monkeypatch.setattr(contracts, "ROOT", tmp_path)
    monkeypatch.setattr(contracts, "LEGACY_PROTOCOL", {})
    package = tmp_path / "docs/active/project/contracts/gc-b6ae"

    def put(path, value):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(value), encoding="utf-8")

    put(package / "example.schema.json", {"$schema": DRAFT, "$id": "urn:example", "type": "integer"})
    put(package / "cases.json", {"schemaVersion": "navia-contract-cases/v1", "cases": [
        {"id": "positive", "schema": "urn:example", "instance": 1, "valid": True},
        {"id": "negative", "schema": "urn:example", "instance": "1", "valid": False}]})
    put(package / "product/semantic-obligations.json", {"existingAuthority": []})
    policy = load(contracts.CONTRACT_ROOT / "policy.json")
    policy["status"] = "approved"
    put(package / "policy.json", policy)
    review = {"reviewerRole": "independent_codex", "contributed": False,
              "result": "bounded_pass", "majorOpen": 0, "fatalOpen": 0}
    put(package / "independent-review.json", review)
    design = tmp_path / "docs/active/project/design"
    references = []
    for name in ("01-security-and-integration.md", "02-implementation-packet.md", "03-claudecode-prompt.md"):
        path = design / "gc-b6ae-d1-contract-freeze" / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("synthetic authority\n", encoding="utf-8")
        references.append({"path": path.relative_to(tmp_path).as_posix(), "sha256": digest(path)})
    d0 = design / "gc-b6ae-chapter-representations"
    d0.mkdir()
    (d0 / "payload.md").write_text("synthetic D0", encoding="utf-8")
    (d0 / "PAYLOAD_MANIFEST.sha256").write_text(f"{digest(d0 / 'payload.md')}  payload.md\n", encoding="utf-8")
    references.append({"path": (d0 / "PAYLOAD_MANIFEST.sha256").relative_to(tmp_path).as_posix(),
                       "sha256": digest(d0 / "PAYLOAD_MANIFEST.sha256")})
    put(package / "freeze.json", {"schemaVersion": "navia-gc-b6ae-freeze/v1", "status": "approved",
        "contractChange": "explicit_versioned_product_and_acceptance_changes",
        "implementationAllowed": True, "visibleActionAllowed": False,
        "review": {"independent": True, "result": "bounded_pass", "record": "independent-review.json",
                   "sha256": digest(package / "independent-review.json")}, "references": references})
    review["reviewed"] = contracts.review_inventory(package, references)
    put(package / "independent-review.json", review)
    freeze = load(package / "freeze.json")
    freeze["review"]["sha256"] = digest(package / "independent-review.json")
    put(package / "freeze.json", freeze)

    def seal():
        (package / "PAYLOAD_MANIFEST.sha256").write_text("".join(
            f"{digest(path)}  {path.relative_to(package).as_posix()}\n"
            for path in sorted(package.rglob("*")) if path.is_file() and path.name != "PAYLOAD_MANIFEST.sha256"
        ), encoding="utf-8")

    seal()
    return package, put, seal


def test_frozen_package_checks_real_authority_and_manifest(tmp_path, monkeypatch):
    package, _, _ = frozen_fixture(tmp_path, monkeypatch)
    assert contracts.verify(package)["mode"] == "frozen"


@pytest.mark.parametrize("field,value", [
    ("status", "candidate"), ("implementationAllowed", False),
    ("visibleActionAllowed", True), ("references", [])])
def test_self_consistent_manifest_cannot_enable_bad_freeze(tmp_path, monkeypatch, field, value):
    package, put, seal = frozen_fixture(tmp_path, monkeypatch)
    freeze = load(package / "freeze.json")
    freeze[field] = value
    put(package / "freeze.json", freeze)
    seal()
    with pytest.raises(ValueError):
        contracts.verify(package)


@pytest.mark.parametrize("field,value", [("contributed", True), ("majorOpen", 1), ("fatalOpen", True)])
def test_resealed_review_still_requires_independence_and_zero_findings(tmp_path, monkeypatch, field, value):
    package, put, seal = frozen_fixture(tmp_path, monkeypatch)
    review = load(package / "independent-review.json")
    review[field] = value
    put(package / "independent-review.json", review)
    freeze = load(package / "freeze.json")
    freeze["review"]["sha256"] = digest(package / "independent-review.json")
    put(package / "freeze.json", freeze)
    seal()
    with pytest.raises(ValueError):
        contracts.verify(package)


def test_external_authority_byte_drift_is_fatal(tmp_path, monkeypatch):
    package, _, _ = frozen_fixture(tmp_path, monkeypatch)
    ref = load(package / "freeze.json")["references"][0]
    (tmp_path / ref["path"]).write_text("changed scope", encoding="utf-8")
    with pytest.raises(ValueError, match="reference drift"):
        contracts.verify(package)


def test_d0_payload_drift_is_detected_without_manifest_change(tmp_path, monkeypatch):
    package, _, _ = frozen_fixture(tmp_path, monkeypatch)
    (tmp_path / "docs/active/project/design/gc-b6ae-chapter-representations/payload.md").write_text("changed", encoding="utf-8")
    with pytest.raises(ValueError, match="manifest drift"):
        contracts.verify(package)


def test_resealed_contract_cannot_reuse_previous_review(tmp_path, monkeypatch):
    package, put, seal = frozen_fixture(tmp_path, monkeypatch)
    schema = load(package / "example.schema.json")
    schema["maximum"] = 10
    put(package / "example.schema.json", schema)
    seal()
    with pytest.raises(ValueError, match="review does not bind"):
        contracts.verify(package)


def test_resealed_reference_cannot_reuse_previous_review(tmp_path, monkeypatch):
    package, put, seal = frozen_fixture(tmp_path, monkeypatch)
    freeze = load(package / "freeze.json")
    ref = freeze["references"][0]
    path = tmp_path / ref["path"]
    path.write_text("new permitted scope", encoding="utf-8")
    ref["sha256"] = digest(path)
    put(package / "freeze.json", freeze)
    seal()
    with pytest.raises(ValueError, match="review does not bind"):
        contracts.verify(package)


def test_transport_accounts_for_all_binary_base64_expansion():
    policy = load(contracts.CONTRACT_ROOT / "policy.json")
    assert contracts.verify_transport_policy(policy) == 262843080
    policy["schemaTransport"]["inputBytes"] = 16777216
    with pytest.raises(ValueError, match="full permitted bundle"):
        contracts.verify_transport_policy(policy)


def test_transport_exact_and_one_over():
    policy = load(contracts.CONTRACT_ROOT / "policy.json")
    maximum = policy["schemaTransport"]["inputBytes"]
    contracts.check_transport_length(maximum, policy)
    with pytest.raises(ValueError, match="byte length"):
        contracts.check_transport_length(maximum + 1, policy)
    with pytest.raises(ValueError, match="byte length"):
        contracts.check_transport_length(True, policy)


def test_twelve_one_mib_binary_shape_exceeds_old_limit_but_fits_new_limit():
    # This is a schema/encoding-size fixture, not PNG or complete bundle validation.
    import base64
    from jsonschema import Draft202012Validator
    from referencing import Registry, Resource
    schemas = [load(path) for path in contracts.CONTRACT_ROOT.rglob("*.schema.json")]
    schemas += [load(path) for path in (contracts.ROOT / "docs/active/project/contracts").glob("*.schema.json")]
    resources = [(schema["$id"], Resource.from_contents(schema)) for schema in schemas
                 if "$id" in schema and schema.get("$schema") == DRAFT]
    registry = Registry().with_resources(resources)
    defs = next(schema for schema in schemas if schema.get("$id") ==
                "https://navia.local/contracts/gc-b6ae/acceptance/definitions/v2")
    validator = Draft202012Validator({"$ref": defs["$id"] + "#/$defs/PngBase64"}, registry=registry)
    value = base64.b64encode(bytes(1024 * 1024)).decode("ascii")
    assert validator.is_valid(value)
    payload = json.dumps({"displayPngs": [value] * 12}, separators=(",", ":")).encode("utf-8")
    assert len(payload) > 16777216
    contracts.check_transport_length(len(payload), load(contracts.CONTRACT_ROOT / "policy.json"))
