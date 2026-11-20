#!/usr/bin/env python3
"""Validate the active V3 execution coordinate and documentation links."""

from __future__ import annotations

import argparse
import hashlib
import json
import re
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
CONTROL = ROOT / "docs/active/project/design/v3-execution-control.json"
TEMPORARY_CODEX_AUTHORITY = "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/27-codex-temporary-takeover.md"
TEMPORARY_CODEX_AUTHORITY_SHA256 = "2ddcf29f61db838952fd4d7d9bb487225f0d4b8da264361582227ce130743c80"
TEMPORARY_CODEX_SCOPE = "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/55-premux-diagnostic-before.json"
TEMPORARY_CODEX_SCOPE_SHA256 = "83669d51f7a07f7bc729999b14373f2f40829a1d37190104e721580e4813170b"


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def validate_implementation_owner(data: dict[str, Any], gate: dict[str, Any], root: Path) -> None:
    takeover = data.get("temporaryImplementationTakeover")
    if gate.get("owner") != "Codex":
        require(gate.get("owner") == "ClaudeCode", "product implementation owner must be ClaudeCode or a bound temporary Codex takeover")
        require(gate.get("temporaryCodexTakeoverActivated") is not True,
                "temporary Codex takeover owner disagrees")
        require(not isinstance(takeover, dict) or "active" not in takeover
                or takeover["active"] is False,
                "active or malformed Codex takeover cannot be relabeled as a legacy owner")
        return

    require(isinstance(takeover, dict), "temporary Codex takeover is missing")
    require(gate.get("temporaryCodexTakeoverActivated") is True,
            "temporary Codex takeover is not activated")
    for field, expected in (
        ("active", True), ("revoked", False), ("quotaRestoredByUser", False),
        ("originalCLIIdle", True), ("claudeDispatchAllowed", False),
        ("independentAcceptanceRequired", True),
    ):
        require(takeover.get(field) is expected, f"temporary Codex takeover {field} is invalid")
    require(takeover.get("approvedBy") == "user" and takeover.get("owner") == "Codex",
            "temporary Codex takeover lacks explicit user authority")
    require(data.get("coordinate", {}).get("stage") == "Stage B"
            and takeover.get("scope") == "Development and acceptance BEFORE Stage C"
            and takeover.get("expiresOn") == "USER notification ClaudeCode quota restored",
            "temporary Codex takeover is outside its before-Stage-C scope")
    require(takeover.get("authority") == TEMPORARY_CODEX_AUTHORITY
            and takeover.get("authoritySha256") == TEMPORARY_CODEX_AUTHORITY_SHA256,
            "temporary Codex takeover authority binding is invalid")
    require(gate.get("implementationScopeManifest") == TEMPORARY_CODEX_SCOPE
            and gate.get("implementationScopeManifestSha256") == TEMPORARY_CODEX_SCOPE_SHA256
            and takeover.get("sourceScopeManifestSha256") == TEMPORARY_CODEX_SCOPE_SHA256,
            "temporary Codex takeover source-scope binding is invalid")
    # These frozen bytes bind this exact user exception, not arbitrary files
    # supplied by a caller or a historical quota-restored record.
    for relative, expected in (
        (TEMPORARY_CODEX_AUTHORITY, TEMPORARY_CODEX_AUTHORITY_SHA256),
        (TEMPORARY_CODEX_SCOPE, TEMPORARY_CODEX_SCOPE_SHA256),
    ):
        target = root / relative
        require(target.is_file() and not target.is_symlink(), "temporary Codex takeover binding file is missing")
        require(hashlib.sha256(target.read_bytes()).hexdigest() == expected,
                "temporary Codex takeover binding bytes drifted")
    scope = json.loads((root / TEMPORARY_CODEX_SCOPE).read_text(encoding="utf-8"))
    require(scope.get("gateId") == gate.get("id") == "GC-B6B-PREMUX-PRIVATE-FAILURE-DIAGNOSTIC",
            "temporary Codex takeover gate identity disagrees")
    require(gate.get("allowedFiles") == [row["file"] for row in scope["productFiles"]],
            "temporary Codex takeover allowed files disagree")


def validate_product_contract_gate(gate: dict[str, Any], root: Path = ROOT) -> None:
    require(gate.get("contractRoot") == "docs/active/project/contracts/gc-b6ae", "unexpected product contract root")
    expected = gate.get("contractManifestSha256")
    require(isinstance(expected, str) and re.fullmatch(r"[0-9a-f]{64}", expected) is not None,
            "product contract manifest identity is missing")
    directory = root / gate["contractRoot"]
    manifest = directory / "PAYLOAD_MANIFEST.sha256"
    require(manifest.is_file() and not manifest.is_symlink(), "product contract manifest is missing")
    require(hashlib.sha256(manifest.read_bytes()).hexdigest() == expected, "product contract manifest identity drift")
    from verify_gc_b6ae_contracts import verify

    verify(directory)


def validate(data: dict[str, Any], root: Path = ROOT) -> None:
    require(data.get("schemaVersion") == "navia-v3-execution-control/v1", "invalid schemaVersion")

    for key in ("prd", "stageGate", "workflow", "continuousPlan", "stagePacket", "currentAuthorization", "currentCheckpoint"):
        value = data.get("authority", {}).get(key)
        require(isinstance(value, str) and value, f"missing authority.{key}")
        require((root / value).is_file(), f"missing authority file: {value}")

    coordinate = data.get("coordinate", {})
    for key in ("version", "program", "stage", "workpack", "checkpoint", "state"):
        require(isinstance(coordinate.get(key), str) and coordinate[key], f"missing coordinate.{key}")

    gate = data.get("nextClaudeCodeGate", {})
    allowed_gate_statuses = {
        "blocked_until_explicit_authorization",
        "authorized_awaiting_claudecode",
        "offline_corrective_awaiting_claudecode",
        "preauthorization_offline_corrective_awaiting_claudecode",
        "awaiting_independent_review",
        "offline_design_required",
        "offline_implementation_awaiting_claudecode",
    }
    require(gate.get("status") in allowed_gate_statuses, "unexpected next gate status")
    external_gate = gate.get("kind") == "visible_private_external_acceptance"
    require(
        gate.get("requiresExplicitUserAuthorization") is external_gate,
        "gate authorization policy disagrees with its kind",
    )
    require((root / gate.get("entrypoint", "")).is_file(), "next gate entrypoint is missing")
    for entrypoint in gate.get("forbiddenEntrypoints", []):
        require((root / entrypoint).is_file(), f"forbidden entrypoint is missing: {entrypoint}")

    require(coordinate.get("state") == gate.get("status"), "coordinate and gate status disagree")
    authorization = data.get("currentAuthorization")
    if gate.get("status") == "offline_implementation_awaiting_claudecode":
        require(gate.get("kind") == "offline_product_implementation", "product implementation gate has the wrong kind")
        validate_implementation_owner(data, gate, root)
        require(gate.get("implementationAllowed") is True, "product implementation permission is missing")
        require(gate.get("localSyntheticTestsAllowed") is True, "local synthetic test scope is missing")
        for field in ("visibleActionAllowed", "semanticReviewAllowed"):
            require(gate.get(field) is False, f"product implementation gate must forbid {field}")
        require(isinstance(authorization, dict) and authorization.get("consumed") is True,
                "product implementation cannot expose an unconsumed child")
        require(isinstance(authorization.get("runId"), str) and authorization["runId"],
                "product implementation lacks its spent run identity")
        validate_product_contract_gate(gate, root)
    if gate.get("status") == "offline_design_required":
        require(gate.get("kind") == "offline_product_design", "design gate has the wrong kind")
        require(gate.get("owner") == "Codex", "design authority must be Codex")
        for field in ("visibleActionAllowed", "implementationAllowed", "semanticReviewAllowed"):
            require(gate.get(field) is False, f"design gate must forbid {field}")
        require(isinstance(authorization, dict), "design gate must retain the spent authorization")
        require(authorization.get("consumed") is True, "design gate cannot expose an unconsumed child")
        require(isinstance(authorization.get("runId"), str) and authorization["runId"], "design gate lacks its spent run id")
    if gate.get("status") == "authorized_awaiting_claudecode":
        require(isinstance(authorization, dict), "authorized gate is missing its authorization receipt")
        require(isinstance(authorization.get("authorizationId"), str) and authorization["authorizationId"], "authorization id is missing")
        require(authorization.get("consumed") is False, "authorization is already consumed")
        require(authorization.get("runId") is None, "unconsumed authorization already carries a run id")
        require(re.fullmatch(r"[0-9a-f]{64}", str(authorization.get("privateReceiptSha256", ""))) is not None, "private authorization digest is invalid")
        require(re.fullmatch(r"[0-9a-f]{64}", str(authorization.get("cookiePathReferenceSha256", ""))) is not None, "Cookie path reference is invalid")
    if gate.get("status") == "offline_corrective_awaiting_claudecode":
        require(gate.get("kind") == "offline_harness_corrective", "offline corrective has the wrong kind")
        require(isinstance(authorization, dict), "offline corrective must retain the spent authorization receipt")
        require(authorization.get("consumed") is True, "offline corrective must not expose an unconsumed authorization")
        require(isinstance(authorization.get("runId"), str) and authorization["runId"], "spent authorization lacks its run id")
    if gate.get("status") == "preauthorization_offline_corrective_awaiting_claudecode":
        require(gate.get("kind") == "offline_harness_corrective", "preauthorization corrective has the wrong kind")
        require(isinstance(authorization, dict), "preauthorization corrective must retain its authorization receipt")
        require(authorization.get("consumed") is False, "preauthorization corrective must retain an unconsumed authorization")
        require(authorization.get("runId") is None, "preauthorization corrective authorization is already bound to a run")
    if gate.get("status") == "awaiting_independent_review":
        require(gate.get("kind") == "independent_review", "independent review gate has the wrong kind")
        require(isinstance(authorization, dict), "independent review gate must retain the spent authorization receipt")
        require(authorization.get("consumed") is True, "independent review gate requires a consumed candidate authorization")
        require(isinstance(authorization.get("runId"), str) and authorization["runId"], "independent review gate lacks its run id")

    roadmap = data.get("roadmap")
    require(isinstance(roadmap, list) and roadmap, "roadmap must be non-empty")
    ids = [row.get("id") for row in roadmap]
    require(len(ids) == len(set(ids)), "roadmap ids must be unique")
    require(sum(row.get("status") == "current" for row in roadmap) == 1, "roadmap must have one current item")
    known = set(ids)
    for row in roadmap:
        for dependency in row.get("blockedBy", []):
            require(dependency in known or dependency == "human-H01-H10", f"unknown dependency: {dependency}")

    stops = set(data.get("continuousExecution", {}).get("mandatoryStops", []))
    required_stops = {
        "stage_boundary",
        "fatal_or_major",
        "public_contract_or_security_boundary_change",
        "new_external_or_private_action",
        "human_signoff",
        "independent_review",
        "working_tree_or_authority_drift",
    }
    require(required_stops <= stops, "continuous execution is missing mandatory stops")

    fields = set(data.get("statusReportRequiredFields", []))
    require({"coordinate", "roadmapPosition", "remainingWork", "evidence"} <= fields, "status report is incomplete")

def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("control", nargs="?", type=Path, default=CONTROL)
    args = parser.parse_args()
    try:
        data = json.loads(args.control.read_text(encoding="utf-8"))
        validate(data)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        raise SystemExit(str(error)) from error
    coordinate = data["coordinate"]
    print(f"V3 execution control OK: {len(data['roadmap'])} roadmap items, current={coordinate['stage']}/{coordinate['workpack']}")


if __name__ == "__main__":
    main()
