#!/usr/bin/env python3
"""Check P1/P2 package integrity and shape fixtures, not product behavior."""

from __future__ import annotations

import argparse
import json
import re
from datetime import datetime
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker
from referencing import Registry, Resource

from verify_gc_b6ae_contracts import digest, load, require, schema_nodes, verify_manifest, verify as verify_d1


ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "docs/active/project/contracts/gc-b6b-source-proof"
D1_MANIFEST = "11a3ddc6e273b493819c750598f43e08c59c988a76ae7021b16b94283891c5bc"
CURRENT_D1_MANIFEST = "2fb531644ea0304d0b12e82bb8a72d186add590c97f5dada7460e9893ad7cbac"
SOURCE_PROOF_MANIFEST = "0f0ca0345717fe5f93a1e6b7d0934be4f76e6eecf426cba1347e43dccbb1964b"
CONTINUATION = "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/premux-reference-continuation"
CONTROL_PATH = "docs/active/project/design/v3-execution-control.json"
AMENDMENT_ID = "gc-b6b-premux-governance-continuation-20261112"
AMENDMENT_PROPOSAL = "56-premux-governance-reference-amendment-design.md"
AMENDMENT_PROPOSAL_SHA256 = "debd54ef62bab3f0398fc6126bd20d9d9fe33e491aa4b47006f424347616b065"
IMPLEMENTATION_SCOPE_SHA256 = "83669d51f7a07f7bc729999b14373f2f40829a1d37190104e721580e4813170b"
PREVIOUS_CONTINUATION = CONTINUATION.rsplit("/", 1)[0] + "/source-proof-reference-continuation"
PREVIOUS_RECORD_SHA256 = "84c2b248c2fa97c6c08abd6f6d9cf18b193a8086b6494c04d41a61b52deb2c7a"
PREVIOUS_REVIEW_SHA256 = "39e1d881f43c0ad5c68ae187b8128e743756ec97ffc4249d2ff2aedd289e9021"
PREVIOUS_D1_MANIFEST = "02dde15262fbc74e98516c161b2c34fd79fc5c74b9f68327e60ec8c32c991376"
PREVIOUS_D1_FILES = {
    "freeze.before.txt": "7d250f0b129ec787a4750a361a3d2d06188476ba897562f82e190238bf964635",
    "review.before.txt": "b8166384adacec52757340aef4ecd5ca0a730c8215358dd1f9fe44e155451bfb",
    "manifest.before.txt": PREVIOUS_D1_MANIFEST,
    "execution-checker.before.txt": "ea10a47f812a9ed7d793db4faa9fdeaa2cdd4b031fb88015c452dff0a8cd1cb6",
    "execution-tests.before.txt": "ee19a8168a3df68322952193dc59906e863074be042c016b26e2c98372121f7b",
}
D1_PATH = "docs/active/project/contracts/gc-b6ae"
BLOBS = {
    "source-proof-checker.before.txt": "scripts/verify_gc_b6b_source_proof_policy.py",
    "source-proof-tests.before.txt": "scripts/test_verify_gc_b6b_source_proof_policy.py",
    "d1-manifest.before.txt": f"{D1_PATH}/PAYLOAD_MANIFEST.sha256",
    "d1-freeze.before.txt": f"{D1_PATH}/freeze.json",
    "d1-review.before.txt": f"{D1_PATH}/independent-review.json",
    "execution-checker.before.txt": "scripts/verify_v3_execution_control.py",
    "execution-tests.before.txt": "scripts/test_verify_v3_execution_control.py",
}
SCHEMAS = ("local-processing-handoff.schema.json", "processing-owner-message.schema.json")
READONLY_REFERENCES = {
    "docs/active/project/contracts/gc-b6ae/PAYLOAD_MANIFEST.sha256",
    "docs/active/project/design/gc-b6b-subtitle-proof-recovery/00-architecture.md",
    "docs/active/project/design/gc-b6b-subtitle-proof-recovery/01-policy-decision.md",
    "docs/active/project/design/gc-b6b-subtitle-proof-recovery/03-implementation-packet.json",
    "docs/active/project/design/gc-b6b-subtitle-proof-recovery/04-claudecode-prompt.md",
    "scripts/verify_gc_b6b_source_proof_policy.py",
    "scripts/test_verify_gc_b6b_source_proof_policy.py",
}
SAFETY_RULES = {
    ("schemaVersion",): "navia-media-source-proof-policy/v1",
    ("policyId",): "navia-media-source-proof/v1",
    ("activation",): "approved_freeze_and_explicit_composition",
    ("consentPolicyId",): "bilibili-media-consent/v1",
    ("consentPolicyRevision",): 2,
    ("compatibility", "oldD1Unchanged"): True,
    ("compatibility", "oldGrantAutoUpgrade"): False,
    ("compatibility", "newWorkRequiresRevision"): 2,
    ("compatibility", "historicalBackfillAllowed"): False,
    ("compatibility", "newCloudPermission"): False,
    ("inputSelection", "firstSuccessfulRouteAuthoritative"): True,
    ("inputSelection", "auxiliaryTextPublished"): False,
    ("inputSelection", "subtitleTimeBasis"): "movie_time_unchanged",
    ("auxiliaryAsr", "maximumAttemptsPerAcquisition"): 1,
    ("auxiliaryAsr", "existingActualAsrConsumptionMeaningPreserved"): True,
    ("auxiliaryAsr", "nativeMaximumSeconds"): 14400,
    ("auxiliaryAsr", "waitingConsumesNativeBudget"): True,
    ("handoff", "inputKind"): "verified_portal_full_video",
    ("handoff", "beforeCommitRequiresCredentialAuthorityValid"): True,
    ("handoff", "cookiefileAndTemporaryCopiesReleased"): True,
    ("handoff", "naturalExpiryBeforeCommit"): "abort_and_cleanup",
    ("handoff", "naturalExpiryAfterCommit"): "credential_closed_local_processing_may_continue",
    ("handoff", "newCredentialAccessByLocalHandle"): False,
    ("handoff", "credentialAuthoritySwitchAllowed"): False,
    ("handoff", "leaseRenewalAllowed"): False,
    ("handoff", "rawLifetimeExtensionAllowed"): False,
    ("handoff", "automaticProcessingResumeAfterRestart"): False,
    ("handoff", "metadataIsAuthorization"): False,
    ("revocation", "revocationTokenDigestPersistenceAllowed"): False,
    ("revocation", "unusedLeaseReleaseCancelsOtherTask"): False,
    ("revocation", "localPollReadsCredentials"): False,
    ("hardLimits", "primarySources"): 6,
    ("hardLimits", "candidateRetries"): 0,
    ("hardLimits", "reserveSources"): 0,
    ("hardLimits", "providerRequestsPerAdapter"): 8,
    ("hardLimits", "newRawVideoCopies"): 0,
    ("hardLimits", "cleanupFailureMaySucceed"): False,
}


def _exact(value, keys, label):
    require(isinstance(value, dict) and set(value) == set(keys), f"{label} shape")
    return value


def _file(name: str) -> Path:
    require(isinstance(name, str) and name and not Path(name).is_absolute()
            and Path(name).as_posix() == name and not ({".", ".."} & set(name.split("/"))),
            "noncanonical governance path")
    current = ROOT
    for part in name.split("/"):
        current = current / part
        require(not current.is_symlink(), "linked governance path")
    require(current.is_file() and current.resolve().is_relative_to(ROOT), "missing governance file")
    return current


def _references(rows, keys=("path", "sha256")):
    require(isinstance(rows, list) and rows, "missing governance inventory")
    result = {}
    for row in rows:
        _exact(row, keys, "governance row")
        name = row[keys[0]]
        require(isinstance(name, str) and name not in result, "duplicate governance row")
        for key in keys[1:]:
            require(isinstance(row[key], str) and re.fullmatch(r"[a-f0-9]{64}", row[key]),
                    "invalid governance digest")
        result[name] = row
    return result


def _historical_d1(blobs: dict[str, Path], record: dict) -> None:
    old_manifest = blobs["d1-manifest.before.txt"]
    require(digest(old_manifest) == D1_MANIFEST, "historical D1 manifest drift")
    rows = []
    for line in old_manifest.read_text(encoding="utf-8").splitlines():
        match = re.fullmatch(r"([a-f0-9]{64})  ([A-Za-z0-9_./-]+)", line)
        require(match is not None, "historical D1 manifest row")
        rows.append({"path": match[2], "sha256": match[1]})
    inventory = _references(rows)
    metadata = {"freeze.json": blobs["d1-freeze.before.txt"],
                "independent-review.json": blobs["d1-review.before.txt"]}
    active = ROOT / D1_PATH
    actual = {p.relative_to(active).as_posix() for p in active.rglob("*") if p.is_file()
              and p.name != "PAYLOAD_MANIFEST.sha256"}
    require(set(inventory) == actual, "historical D1 file set drift")
    for name, row in inventory.items():
        require(not Path(name).is_absolute() and ".." not in Path(name).parts,
                "escaping historical D1 row")
        path = metadata.get(name) or _file(f"{D1_PATH}/{name}")
        require(digest(path) == row["sha256"], "historical D1 payload drift")
    old = load(metadata["freeze.json"])
    old_review = load(metadata["independent-review.json"])
    require(old.get("status") == "approved" and old.get("review", {}).get("sha256")
            == digest(metadata["independent-review.json"]), "historical D1 review link")
    require(old_review.get("reviewerRole") == "independent_codex"
            and old_review.get("contributed") is False and old_review.get("result") == "bounded_pass"
            and type(old_review.get("fatalOpen")) is int and old_review["fatalOpen"] == 0
            and type(old_review.get("majorOpen")) is int and old_review["majorOpen"] == 0,
            "historical D1 review refusal")
    package_rows = [row for row in rows if row["path"] not in metadata]
    package_rows.sort(key=lambda row: row["path"])
    old_refs = _references(old.get("references"))
    require(old_review.get("reviewed") == {
        "packageFiles": package_rows, "references": sorted(old_refs.values(), key=lambda row: row["path"])
    }, "historical D1 reviewed inventory drift")
    replacements = {BLOBS[name]: blobs[name] for name in (
        "execution-checker.before.txt", "execution-tests.before.txt")}
    for name, row in old_refs.items():
        require(digest(replacements.get(name) or _file(name)) == row["sha256"],
                "historical D1 reference drift")
    current = load(active / "freeze.json")
    current_refs = _references(current.get("references"))
    require(set(current_refs) == set(old_refs), "D1 reference set changed")
    differences = {name for name in old_refs if old_refs[name] != current_refs[name]}
    require(differences == set(replacements), "unapproved D1 reference replacement")
    amendment = current.get("governanceReferenceAmendment", {})
    require(amendment.get("previousManifestSha256") == D1_MANIFEST
            and amendment.get("previousFreezeSha256") == digest(metadata["freeze.json"])
            and amendment.get("previousReviewSha256") == digest(metadata["independent-review.json"])
            and amendment.get("proposalSha256") == record["d1AmendmentSha256"],
            "D1 amendment identity drift")
    require(amendment.get("changedReferences") == [
        {"path": name, "beforeSha256": old_refs[name]["sha256"],
         "afterSha256": current_refs[name]["sha256"]} for name in sorted(replacements)
    ], "D1 amendment replacement drift")
    normalized = {key: value for key, value in current.items()
                  if key not in {"amendedAt", "governanceReferenceAmendment"}}
    normalized["references"] = old["references"]
    normalized["review"] = old["review"]
    require(normalized == old, "D1 non-governance freeze delta")
    require(load(active / "independent-review.json")["reviewed"]["packageFiles"] == package_rows,
            "D1 public payload replacement")


def _preceding_d1(record: dict) -> None:
    previous = _exact(record["precedingContinuation"],
                      {"recordPath", "recordSha256", "reviewPath", "reviewSha256"},
                      "preceding continuation")
    for kind, expected in (("record", PREVIOUS_RECORD_SHA256),
                           ("review", PREVIOUS_REVIEW_SHA256)):
        leaf = "amendment.json" if kind == "record" else "review.json"
        require(previous[kind + "Path"] == f"{PREVIOUS_CONTINUATION}/{leaf}"
                and previous[kind + "Sha256"] == expected
                and digest(_file(previous[kind + "Path"])) == expected,
                "preceding continuation byte drift")
    preceding_record = load(_file(previous["recordPath"]))
    preceding_review = load(_file(previous["reviewPath"]))
    require(preceding_record["currentD1ManifestSha256"] == PREVIOUS_D1_MANIFEST
            and preceding_review["recordSha256"] == PREVIOUS_RECORD_SHA256
            and preceding_review["reviewed"] == preceding_record,
            "preceding continuation identity drift")

    state = _exact(record["precedingD1"],
                   {"manifestSha256", "files", "referenceChanges"}, "preceding D1")
    rows = _references(state["files"], ("name", "sha256"))
    require(state["manifestSha256"] == PREVIOUS_D1_MANIFEST
            and {name: row["sha256"] for name, row in rows.items()} == PREVIOUS_D1_FILES,
            "preceding D1 inventory drift")
    directory = ROOT / CONTINUATION / "previous-d1"
    require({p.name for p in directory.iterdir()} == set(PREVIOUS_D1_FILES),
            "preceding D1 filesystem set drift")
    files = {name: _file(f"{CONTINUATION}/previous-d1/{name}") for name in rows}
    for name, path in files.items():
        require(digest(path) == PREVIOUS_D1_FILES[name], "preceding D1 byte drift")

    manifest_rows = []
    for line in files["manifest.before.txt"].read_text(encoding="utf-8").splitlines():
        match = re.fullmatch(r"([a-f0-9]{64})  ([A-Za-z0-9_./-]+)", line)
        require(match is not None, "preceding D1 manifest row")
        manifest_rows.append({"path": match[2], "sha256": match[1]})
    inventory = _references(manifest_rows)
    metadata = {"freeze.json": files["freeze.before.txt"],
                "independent-review.json": files["review.before.txt"]}
    active = ROOT / D1_PATH
    actual = {p.relative_to(active).as_posix() for p in active.rglob("*")
              if p.is_file() and p.name != "PAYLOAD_MANIFEST.sha256"}
    require(set(inventory) == actual, "preceding D1 file set drift")
    for name, row in inventory.items():
        require(digest(metadata.get(name) or _file(f"{D1_PATH}/{name}")) == row["sha256"],
                "preceding D1 payload drift")

    freeze = load(files["freeze.before.txt"])
    review = load(files["review.before.txt"])
    refs = _references(freeze["references"])
    overrides = {"scripts/verify_v3_execution_control.py": files["execution-checker.before.txt"],
                 "scripts/test_verify_v3_execution_control.py": files["execution-tests.before.txt"]}
    require(freeze["status"] == "approved" and freeze["review"]["sha256"]
            == digest(files["review.before.txt"])
            and review["reviewerRole"] == "independent_codex"
            and review["contributed"] is False and review["result"] == "bounded_pass",
            "preceding D1 review drift")
    expected_package = sorted((row for row in manifest_rows if row["path"] not in metadata),
                              key=lambda row: row["path"])
    require(review["reviewed"] == {"packageFiles": expected_package,
                                   "references": sorted(refs.values(), key=lambda row: row["path"])},
            "preceding D1 reviewed inventory drift")
    for name, row in refs.items():
        require(digest(overrides.get(name) or _file(name)) == row["sha256"],
                "preceding D1 reference byte drift")
    current = load(active / "freeze.json")
    current_refs = _references(current["references"])
    require(set(current_refs) == set(refs), "preceding D1 reference set changed")
    require({name for name in refs if refs[name] != current_refs[name]} == set(overrides),
            "preceding D1 unapproved reference delta")
    expected_changes = [{"path": name, "beforeSha256": refs[name]["sha256"],
                         "afterSha256": current_refs[name]["sha256"]} for name in sorted(overrides)]
    require(state["referenceChanges"] == expected_changes, "preceding D1 reference changes drift")
    amendment = current["governanceReferenceAmendment"]
    require(amendment.get("immediatePreviousManifestSha256") == PREVIOUS_D1_MANIFEST
            and amendment.get("immediatePreviousFreezeSha256") == PREVIOUS_D1_FILES["freeze.before.txt"]
            and amendment.get("immediatePreviousReviewSha256") == PREVIOUS_D1_FILES["review.before.txt"],
            "preceding D1 linkage drift")


def _continuation_references() -> dict[str, dict]:
    directory = ROOT / CONTINUATION
    require({path.name for path in directory.iterdir()}
            == {"amendment.json", "review.json", "baseline", "previous-d1"},
            "continuation filesystem set drift")
    slot = load(_file(CONTROL_PATH)).get("sourceProofReferenceContinuation")
    _exact(slot, {"schemaVersion", "amendmentId", "status", "revoked", "recordPath",
                  "recordSha256", "reviewPath", "reviewSha256"}, "continuation authority")
    require(slot["schemaVersion"] == "navia-source-proof-reference-authority/v1"
            and slot["amendmentId"] == AMENDMENT_ID and slot["status"] == "approved"
            and slot["revoked"] is False, "continuation authority refused")
    for key, leaf in (("record", "amendment.json"), ("review", "review.json")):
        require(slot[key + "Path"] == f"{CONTINUATION}/{leaf}", "foreign continuation record")
        require(digest(_file(slot[key + "Path"])) == slot[key + "Sha256"],
                "continuation record digest drift")
    record = load(_file(slot["recordPath"]))
    _exact(record, {"schemaVersion", "amendmentId", "scope", "sourceProofManifestSha256",
                    "historicalD1ManifestSha256", "currentD1ManifestSha256", "blobs",
                    "continuations", "d1AmendmentSha256", "precedingContinuation",
                    "precedingD1", "implementationScopeSha256"}, "continuation record")
    require(record["schemaVersion"] == "navia-source-proof-reference-continuation/v2"
            and record["amendmentId"] == AMENDMENT_ID
            and record["scope"] == "governance_reference_continuity_only"
            and record["sourceProofManifestSha256"] == SOURCE_PROOF_MANIFEST
            and record["historicalD1ManifestSha256"] == D1_MANIFEST
            and record["currentD1ManifestSha256"] == CURRENT_D1_MANIFEST
            and record["d1AmendmentSha256"] == AMENDMENT_PROPOSAL_SHA256
            and record["implementationScopeSha256"] == IMPLEMENTATION_SCOPE_SHA256,
            "continuation scope drift")
    review = load(_file(slot["reviewPath"]))
    _exact(review, {"schemaVersion", "amendmentId", "result", "independent", "contributed",
                    "reviewers", "recordSha256", "reviewed"}, "continuation review")
    require(review["schemaVersion"] == "navia-source-proof-reference-review/v2"
            and review["amendmentId"] == AMENDMENT_ID and review["result"] == "bounded_pass"
            and review["independent"] is True and review["contributed"] is False
            and isinstance(review["reviewers"], list) and len(review["reviewers"]) == 2
            and all(isinstance(item, str) and item for item in review["reviewers"])
            and len(set(review["reviewers"])) == 2
            and review["recordSha256"] == slot["recordSha256"] and review["reviewed"] == record,
            "continuation independent review drift")
    blob_rows = _references(record["blobs"], ("name", "sha256"))
    require(set(blob_rows) == set(BLOBS), "continuation baseline set drift")
    baseline_root = ROOT / CONTINUATION / "baseline"
    require({p.name for p in baseline_root.iterdir()} == set(BLOBS),
            "continuation baseline filesystem set drift")
    blobs = {name: _file(f"{CONTINUATION}/baseline/{name}") for name in BLOBS}
    for name, path in blobs.items():
        require(digest(path) == blob_rows[name]["sha256"], "continuation baseline byte drift")
    references = _references(record["continuations"], ("path", "beforeSha256", "afterSha256"))
    expected = {BLOBS[name]: name for name in (
        "source-proof-checker.before.txt", "source-proof-tests.before.txt", "d1-manifest.before.txt")}
    require(set(references) == set(expected), "continuation replacement set drift")
    baseline_refs = _references(load(PACKAGE / "review-inputs.json")["references"])
    for name, blob in expected.items():
        require(references[name]["beforeSha256"] == baseline_refs[name]["sha256"] == digest(blobs[blob])
                and references[name]["afterSha256"] == digest(_file(name)),
                "continuation reference byte drift")
    require(digest(PACKAGE / "PAYLOAD_MANIFEST.sha256") == SOURCE_PROOF_MANIFEST,
            "SourceProof trust anchor drift")
    require(digest(_file(f"{D1_PATH}/PAYLOAD_MANIFEST.sha256")) == CURRENT_D1_MANIFEST,
            "current D1 identity drift")
    require(digest(_file(CONTINUATION.rsplit("/", 1)[0] + "/" + AMENDMENT_PROPOSAL))
            == record["d1AmendmentSha256"], "prior governance proposal drift")
    require(digest(_file(CONTINUATION.rsplit("/", 1)[0] + "/55-premux-diagnostic-before.json"))
            == IMPLEMENTATION_SCOPE_SHA256, "implementation scope byte drift")
    _historical_d1(blobs, record)
    _preceding_d1(record)
    verify_d1()
    return references


def validate_policy(policy: dict) -> None:
    for keys, expected in SAFETY_RULES.items():
        actual = policy
        for key in keys:
            require(isinstance(actual, dict) and key in actual, f"missing policy rule {'.'.join(keys)}")
            actual = actual[key]
        require(type(actual) is type(expected) and actual == expected, f"policy rule drift {'.'.join(keys)}")
    require(policy.get("amendments") == ["P1_auxiliary_local_asr", "P2_verified_local_input_handoff"], "amendment scope drift")
    require(policy.get("consentScopeIds") == [
        "bilibili_session_access", "temporary_media_download", "audio_local_processing",
        "frame_local_processing", "selected_frame_cloud_vision",
    ], "consent scopes drift")
    require(policy["auxiliaryAsr"].get("cleanupBeforeConsumptionPublication") == ["provider", "staging", "input_wav"],
            "cleanup publication order drift")


def verify_shapes(directory: Path) -> int:
    schemas = {name: load(directory / name) for name in SCHEMAS}
    checker = FormatChecker()

    @checker.checks("navia-utc-millisecond", raises=(ValueError, TypeError))
    def canonical_utc(value):
        if not isinstance(value, str):
            return True
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z", value) is None:
            return False
        parsed = datetime.fromisoformat(value.removesuffix("Z") + "+00:00")
        return parsed.isoformat(timespec="milliseconds").replace("+00:00", "Z") == value

    annotations = {"$schema", "$id", "$defs", "$anchor", "$dynamicAnchor", "$comment", "title", "description",
                   "default", "examples", "deprecated", "readOnly", "writeOnly", "then", "else"}
    for schema in schemas.values():
        require(schema.get("$schema") == "https://json-schema.org/draft/2020-12/schema", "schema dialect")
        require(isinstance(schema.get("$id"), str), "schema identity")
        Draft202012Validator.check_schema(schema)
        for node in schema_nodes(schema):
            require(not (set(node) - set(Draft202012Validator.VALIDATORS) - annotations), "unsupported schema keyword")
            if "format" in node:
                require(node["format"] in checker.checkers, "unsupported format assertion")
    registry = Registry().with_resources((schema["$id"], Resource.from_contents(schema)) for schema in schemas.values())
    validators = {name: Draft202012Validator(schema, registry=registry, format_checker=checker)
                  for name, schema in schemas.items()}
    fixtures = load(directory / "shape-fixtures.json")
    require(isinstance(fixtures, list) and fixtures, "empty shape fixtures")
    ids, coverage = set(), set()
    for row in fixtures:
        require(isinstance(row, dict) and set(row) == {"caseId", "schema", "valid", "instance"}, "fixture shape")
        require(isinstance(row["caseId"], str) and row["caseId"] and row["caseId"] not in ids, "fixture identity")
        require(row["schema"] in validators and type(row["valid"]) is bool, "fixture schema/result")
        ids.add(row["caseId"])
        coverage.add((row["schema"], row["valid"]))
        require(validators[row["schema"]].is_valid(row["instance"]) is row["valid"], f"fixture mismatch {row['caseId']}")
    require(coverage == {(name, expected) for name in SCHEMAS for expected in (False, True)}, "missing positive/negative schema coverage")
    return len(fixtures)


def verify(directory: Path = PACKAGE, *, draft: bool = False) -> dict:
    require(directory == PACKAGE and directory.resolve() == PACKAGE.resolve(), "foreign SourceProof directory")
    validate_policy(load(directory / "policy.json"))
    cases = verify_shapes(directory)
    continuations = _continuation_references()
    verify_manifest(ROOT / "docs/active/project/contracts/gc-b6ae")
    if draft:
        return {"status": "draft_shape_checks_only", "schemas": len(SCHEMAS), "shapeFixtures": cases, "implementationAllowed": False}
    payloads = verify_manifest(directory)
    freeze = load(directory / "freeze.json")
    review = load(directory / "independent-review.json")
    require(freeze.get("status") == "approved" and freeze.get("userDecisions") == ["P1", "P2"], "unapproved policy")
    require(freeze.get("contractChange") == "explicit_versioned_product_security_policy", "contract delta not acknowledged")
    require(review.get("independent") is True and review.get("result") == "bounded_pass", "independent review missing")
    require(freeze.get("reviewSha256") == digest(directory / "independent-review.json"), "review record drift")
    require(review.get("inputManifestSha256") == digest(directory / "review-inputs.json"), "review input drift")
    inputs = load(directory / "review-inputs.json")
    require(set(inputs) == {"packageFiles", "references"}, "review manifest shape")
    excluded = {"freeze.json", "independent-review.json", "review-inputs.json", "PAYLOAD_MANIFEST.sha256"}
    expected = [{"path": p.relative_to(directory).as_posix(), "sha256": digest(p)}
                for p in sorted(directory.rglob("*")) if p.is_file() and p.relative_to(directory).as_posix() not in excluded]
    require(inputs["packageFiles"] == expected and expected, "incomplete reviewed package set")
    for row in inputs["packageFiles"]:
        require(isinstance(row, dict) and set(row) == {"path", "sha256"}, "review input shape")
        name = row["path"]
        require(isinstance(name, str) and not Path(name).is_absolute() and ".." not in Path(name).parts, "escaping reviewed input")
        require(digest(directory / name) == row["sha256"], "reviewed package drift")
    references = inputs["references"]
    require(isinstance(references, list) and all(isinstance(row, dict) and set(row) == {"path", "sha256"} for row in references),
            "readonly reference shape")
    require(len(references) == len(READONLY_REFERENCES) and {row["path"] for row in references} == READONLY_REFERENCES,
            "incomplete readonly reference set")
    for row in references:
        name = row["path"]
        require(isinstance(name, str) and not Path(name).is_absolute() and ".." not in Path(name).parts, "escaping reviewed reference")
        require(not (ROOT / name).is_symlink(), "symlink readonly reference")
        if name in continuations:
            require(continuations[name]["beforeSha256"] == row["sha256"]
                    and digest(_file(name)) == continuations[name]["afterSha256"],
                    "continued readonly reference drift")
        else:
            require(digest(_file(name)) == row["sha256"], "readonly reviewed reference drift")
    packet_path = ROOT / "docs/active/project/design/gc-b6b-subtitle-proof-recovery/03-implementation-packet.json"
    packet = load(packet_path)
    source_set = packet["existingProductionFilesAllowed"] + packet["existingTestsAllowed"]
    require(len(source_set) == len(set(source_set)), "duplicate allowed source path")
    baseline = load(directory / "baseline-source-inputs.json")
    require(set(baseline.get("files", {})) == set(source_set), "baseline source set mismatch")
    require(all(isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) for value in baseline["files"].values()),
            "invalid baseline digest")
    # Source values intentionally describe the reviewed pre-implementation
    # baseline; authorized production changes must not require refreezing it.
    return {"status": "approved_policy_integrity_only", "schemas": len(SCHEMAS), "shapeFixtures": cases, "payloads": payloads,
            "productBehaviorProven": False}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--draft", action="store_true")
    args = parser.parse_args()
    print(json.dumps(verify(draft=args.draft), sort_keys=True))


if __name__ == "__main__":
    main()
