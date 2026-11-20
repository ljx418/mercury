from __future__ import annotations

from copy import deepcopy
import json
import shutil
from pathlib import Path
import hashlib

import pytest

from verify_gc_b6b_source_proof_policy import PACKAGE, load, validate_policy, verify, verify_shapes
import verify_gc_b6b_source_proof_policy as checker


def test_draft_is_not_implementation_or_behavior_approval():
    result = verify(draft=True)
    assert result["status"] == "draft_shape_checks_only"
    assert result["implementationAllowed"] is False
    assert result["schemas"] == 2
    assert result["shapeFixtures"] > 0


def test_actual_frozen_package_and_repeatable_integrity():
    for _ in range(2):
        result = verify()
        assert result["status"] == "approved_policy_integrity_only"
        assert result["productBehaviorProven"] is False
    assert checker.digest(PACKAGE / "PAYLOAD_MANIFEST.sha256") == checker.SOURCE_PROOF_MANIFEST


def _json_bytes(value):
    return (json.dumps(value, indent=2) + "\n").encode()


def _sha(raw):
    return hashlib.sha256(raw).hexdigest()


def _poison(monkeypatch, replacements):
    # Replace only filesystem reads of named files. Production has no injectable
    # authority root; real positives above use the untouched admitted repository.
    read_bytes, read_text = Path.read_bytes, Path.read_text
    values = {str(path): raw for path, raw in replacements.items()}
    monkeypatch.setattr(Path, "read_bytes", lambda path: values[str(path)]
                        if str(path) in values else read_bytes(path))
    monkeypatch.setattr(Path, "read_text", lambda path, *a, **kw:
                        values[str(path)].decode(kw.get("encoding") or "utf-8")
                        if str(path) in values else read_text(path, *a, **kw))


def _authority():
    control = load(checker.ROOT / checker.CONTROL_PATH)
    slot = control["sourceProofReferenceContinuation"]
    record_path = checker.ROOT / slot["recordPath"]
    review_path = checker.ROOT / slot["reviewPath"]
    return control, record_path, load(record_path), review_path, load(review_path)


@pytest.mark.parametrize("mutation", ["missing", "extra"])
def test_continuation_root_requires_exact_entries(monkeypatch, mutation):
    root = checker.ROOT / checker.CONTINUATION
    original = Path.iterdir

    def entries(path):
        values = list(original(path))
        if path == root:
            if mutation == "missing":
                values = [item for item in values if item.name != "baseline"]
            else:
                values.append(root / "unapproved.txt")
        return iter(values)

    monkeypatch.setattr(Path, "iterdir", entries)
    with pytest.raises(ValueError, match="continuation filesystem set drift"):
        verify(draft=True)


@pytest.mark.parametrize("mutation", ["missing", "unapproved", "revoked", "wrong_type",
                                     "unknown_key", "foreign_record", "foreign_review", "stale_digest"])
def test_fixed_trusted_control_refuses_invalid_authority(monkeypatch, mutation):
    control, *_ = _authority()
    slot = control["sourceProofReferenceContinuation"]
    if mutation == "missing":
        del control["sourceProofReferenceContinuation"]
    elif mutation == "unapproved":
        slot["status"] = "proposed"
    elif mutation == "revoked":
        slot["revoked"] = True
    elif mutation == "wrong_type":
        slot["revoked"] = 0
    elif mutation == "unknown_key":
        slot["approval"] = True
    elif mutation == "foreign_record":
        slot["recordPath"] = "untrusted/amendment.json"
    elif mutation == "foreign_review":
        slot["reviewPath"] = "untrusted/review.json"
    else:
        slot["recordSha256"] = "0" * 64
    _poison(monkeypatch, {checker.ROOT / checker.CONTROL_PATH: _json_bytes(control)})
    with pytest.raises(ValueError):
        verify(draft=True)


@pytest.mark.parametrize("mutation", ["extra_substitution", "missing_substitution", "duplicate_substitution",
    "wrong_before", "wrong_after", "missing_blob", "extra_blob", "duplicate_blob",
    "bad_digest_type", "foreign_scope", "wrong_package", "wrong_current_d1", "unknown_key",
    "missing_predecessor", "foreign_predecessor", "wrong_previous_manifest",
    "missing_previous_file", "duplicate_previous_file", "wrong_previous_file",
    "wrong_immediate_reference", "missing_immediate_reference", "wrong_implementation_scope"])
def test_even_control_pinned_records_cannot_expand_continuation(monkeypatch, mutation):
    control, record_path, record, review_path, review = _authority()
    if mutation == "extra_substitution":
        record["continuations"].append({"path": "unapproved/file", "beforeSha256": "0" * 64,
                                         "afterSha256": "1" * 64})
    elif mutation == "missing_substitution":
        record["continuations"].pop()
    elif mutation == "duplicate_substitution":
        record["continuations"].append(deepcopy(record["continuations"][0]))
    elif mutation in {"wrong_before", "wrong_after"}:
        record["continuations"][0]["beforeSha256" if mutation == "wrong_before" else "afterSha256"] = "0" * 64
    elif mutation == "missing_blob":
        record["blobs"].pop()
    elif mutation == "extra_blob":
        record["blobs"].append({"name": "unapproved.txt", "sha256": "0" * 64})
    elif mutation == "duplicate_blob":
        record["blobs"].append(deepcopy(record["blobs"][0]))
    elif mutation == "bad_digest_type":
        record["blobs"][0]["sha256"] = None
    elif mutation == "foreign_scope":
        record["scope"] = "product_approval"
    elif mutation == "wrong_package":
        record["sourceProofManifestSha256"] = "0" * 64
    elif mutation == "wrong_current_d1":
        record["currentD1ManifestSha256"] = "0" * 64
    elif mutation == "missing_predecessor":
        del record["precedingD1"]
    elif mutation == "foreign_predecessor":
        record["precedingContinuation"]["recordPath"] = "untrusted/amendment.json"
    elif mutation == "wrong_previous_manifest":
        record["precedingD1"]["manifestSha256"] = "0" * 64
    elif mutation == "missing_previous_file":
        record["precedingD1"]["files"].pop()
    elif mutation == "duplicate_previous_file":
        record["precedingD1"]["files"].append(deepcopy(record["precedingD1"]["files"][0]))
    elif mutation == "wrong_previous_file":
        record["precedingD1"]["files"][0]["sha256"] = "0" * 64
    elif mutation == "wrong_immediate_reference":
        record["precedingD1"]["referenceChanges"][0]["beforeSha256"] = "0" * 64
    elif mutation == "missing_immediate_reference":
        record["precedingD1"]["referenceChanges"].pop()
    elif mutation == "wrong_implementation_scope":
        record["implementationScopeSha256"] = "0" * 64
    else:
        record["implementationAllowed"] = True
    raw = _json_bytes(record)
    slot = control["sourceProofReferenceContinuation"]
    slot["recordSha256"] = _sha(raw)
    review["recordSha256"] = _sha(raw)
    review["reviewed"] = record
    review_raw = _json_bytes(review)
    slot["reviewSha256"] = _sha(review_raw)
    _poison(monkeypatch, {checker.ROOT / checker.CONTROL_PATH: _json_bytes(control),
                          record_path: raw, review_path: review_raw})
    with pytest.raises(ValueError):
        verify()


@pytest.mark.parametrize("name", sorted(checker.BLOBS))
def test_each_historical_blob_is_byte_bound(monkeypatch, name):
    path = checker.ROOT / checker.CONTINUATION / "baseline" / name
    _poison(monkeypatch, {path: path.read_bytes() + b"\n"})
    with pytest.raises(ValueError, match="baseline byte drift"):
        verify(draft=True)


@pytest.mark.parametrize("name", sorted(checker.PREVIOUS_D1_FILES))
def test_each_immediate_predecessor_blob_is_byte_bound(monkeypatch, name):
    path = checker.ROOT / checker.CONTINUATION / "previous-d1" / name
    _poison(monkeypatch, {path: path.read_bytes() + b"\n"})
    with pytest.raises(ValueError, match="preceding D1 byte drift"):
        verify(draft=True)


@pytest.mark.parametrize("leaf", ["amendment.json", "review.json"])
def test_original_approved_continuation_remains_immutable(monkeypatch, leaf):
    path = checker.ROOT / checker.PREVIOUS_CONTINUATION / leaf
    _poison(monkeypatch, {path: path.read_bytes() + b"\n"})
    with pytest.raises(ValueError, match="preceding continuation byte drift"):
        verify(draft=True)


def test_self_recomputed_caller_record_is_not_authority(monkeypatch):
    _, record_path, record, _, _ = _authority()
    record["continuations"][0]["afterSha256"] = "0" * 64
    raw = _json_bytes(record)
    assert _sha(raw) != checker.digest(record_path)
    _poison(monkeypatch, {record_path: raw})
    with pytest.raises(ValueError, match="record digest drift"):
        verify()


@pytest.mark.parametrize("mutation", ["not_independent", "contributor", "not_passed", "duplicate_reviewers",
                                     "wrong_record", "wrong_inventory", "unknown_key"])
def test_pinned_review_still_requires_exact_independent_scope(monkeypatch, mutation):
    control, _, _, review_path, review = _authority()
    if mutation == "not_independent":
        review["independent"] = False
    elif mutation == "contributor":
        review["contributed"] = True
    elif mutation == "not_passed":
        review["result"] = "proposed"
    elif mutation == "duplicate_reviewers":
        review["reviewers"] = ["same", "same"]
    elif mutation == "wrong_record":
        review["recordSha256"] = "0" * 64
    elif mutation == "wrong_inventory":
        review["reviewed"] = {}
    else:
        review["implementationAllowed"] = True
    raw = _json_bytes(review)
    control["sourceProofReferenceContinuation"]["reviewSha256"] = _sha(raw)
    _poison(monkeypatch, {checker.ROOT / checker.CONTROL_PATH: _json_bytes(control), review_path: raw})
    with pytest.raises(ValueError):
        verify()


@pytest.mark.parametrize("kind", ["current_source", "unchanged_reference", "public_payload", "current_d1"])
def test_actual_byte_drift_is_never_ignored(monkeypatch, kind):
    names = {
        "current_source": "scripts/verify_gc_b6b_source_proof_policy.py",
        "unchanged_reference": "docs/active/project/design/gc-b6b-subtitle-proof-recovery/04-claudecode-prompt.md",
        "public_payload": PACKAGE.relative_to(checker.ROOT).as_posix() + "/policy.json",
        "current_d1": checker.D1_PATH + "/policy.json",
    }
    path = checker.ROOT / names[kind]
    _poison(monkeypatch, {path: path.read_bytes() + b"\n"})
    with pytest.raises(ValueError):
        verify()


def test_foreign_package_cannot_select_its_own_authority(tmp_path):
    with pytest.raises(ValueError, match="foreign SourceProof directory"):
        verify(tmp_path, draft=True)


def test_duplicate_authority_json_keys_are_refused(monkeypatch):
    path = checker.ROOT / checker.CONTROL_PATH
    _poison(monkeypatch, {path: b'{"sourceProofReferenceContinuation":null,"sourceProofReferenceContinuation":{}}'})
    with pytest.raises(ValueError, match="duplicate JSON key"):
        verify(draft=True)


@pytest.mark.parametrize("name", ["../escape", "/outside", "a//b", "./a", "a/../b"])
def test_private_file_resolver_rejects_noncanonical_paths(name):
    with pytest.raises(ValueError):
        checker._file(name)


def test_private_file_resolver_refuses_linked_ancestor(tmp_path, monkeypatch):
    outside = tmp_path / "outside"
    outside.mkdir()
    (outside / "file").write_bytes(b"not authority")
    root = tmp_path / "repository"
    root.mkdir()
    (root / "linked").symlink_to(outside, target_is_directory=True)
    monkeypatch.setattr(checker, "ROOT", root)
    with pytest.raises(ValueError, match="linked governance path"):
        checker._file("linked/file")


@pytest.mark.parametrize("group,key,value", [
    ("compatibility", "oldGrantAutoUpgrade", True),
    ("compatibility", "newWorkRequiresRevision", 1),
    ("auxiliaryAsr", "maximumAttemptsPerAcquisition", 2),
    ("auxiliaryAsr", "nativeMaximumSeconds", 14401),
    ("handoff", "leaseRenewalAllowed", True),
    ("handoff", "metadataIsAuthorization", True),
    ("handoff", "beforeCommitRequiresCredentialAuthorityValid", False),
    ("revocation", "revocationTokenDigestPersistenceAllowed", True),
    ("hardLimits", "providerRequestsPerAdapter", 9),
    ("hardLimits", "candidateRetries", 1),
    ("hardLimits", "cleanupFailureMaySucceed", 0),
])
def test_selected_safety_rule_drift_is_rejected(group, key, value):
    policy = deepcopy(load(PACKAGE / "policy.json"))
    policy[group][key] = value
    with pytest.raises(ValueError):
        validate_policy(policy)


def test_shapes_cover_both_schemas_positive_and_negative():
    assert verify_shapes(PACKAGE) == len(load(PACKAGE / "shape-fixtures.json"))


@pytest.mark.parametrize("mutation", ["unknown_format", "unknown_keyword", "missing_negative_coverage"])
def test_schema_assertions_do_not_silently_skip(tmp_path, mutation):
    root = tmp_path / "policy"
    shutil.copytree(PACKAGE, root)
    path = root / "local-processing-handoff.schema.json"
    schema = load(path)
    if mutation == "unknown_format":
        schema["$defs"]["utc"]["format"] = "unsupported-private-time"
        path.write_text(json.dumps(schema), encoding="utf-8")
    elif mutation == "unknown_keyword":
        schema["$defs"]["utc"]["unsupportedAssertion"] = True
        path.write_text(json.dumps(schema), encoding="utf-8")
    else:
        fixtures = [row for row in load(root / "shape-fixtures.json") if row["valid"]]
        (root / "shape-fixtures.json").write_text(json.dumps(fixtures), encoding="utf-8")
    with pytest.raises(ValueError):
        verify_shapes(root)
