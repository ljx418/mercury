#!/usr/bin/env python3
"""Validate the active V3 execution coordinate and documentation links."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
from pathlib import Path, PurePosixPath
from datetime import datetime, timezone
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
CONTROL = ROOT / "docs/active/project/design/v3-execution-control.json"
TEMPORARY_CODEX_AUTHORITY = "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/27-codex-temporary-takeover.md"
TEMPORARY_CODEX_AUTHORITY_SHA256 = "2ddcf29f61db838952fd4d7d9bb487225f0d4b8da264361582227ce130743c80"
TEMPORARY_CODEX_SCOPE = "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/55-premux-diagnostic-before.json"
TEMPORARY_CODEX_SCOPE_SHA256 = "83669d51f7a07f7bc729999b14373f2f40829a1d37190104e721580e4813170b"
STAGE_C_CORRECTION_SCOPE = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "242-snapshot-predicate-correction-2026-12-02.json"
)
STAGE_C_PREVIEW_OPERATION_SCOPE = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "242-bounded-preview-operation-correction-2026-12-02.json"
)
STAGE_C_HPREVIEW_FINALIZATION_SCOPE = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "242-hpreview-finalization-correction-2026-12-03.json"
)
STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "244-v52-permission-diagnostic-scope-2026-12-04.json"
)
STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_FILES = [
    "scripts/stage_b_b5_3/run_one_bvid.mjs",
    "scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs",
    "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
    "scripts/stage_b_b5_3/test/b6t_stage_a_observation.node-test.mjs",
    "scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs",
    "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
    "scripts/verify_v3_execution_control.py",
    "scripts/test_verify_v3_execution_control.py",
    "scripts/verify_v3_stage_packet.py",
    "scripts/tests/test_verify_v3_stage_packet.py",
    "docs/active/project/design/v3-execution-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256",
    "docs/active/project/design/gc-stage-c-visual-workspace/243-v52-permission-observation-diagnostic-workcard-2026-12-04.md",
    STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE,
    "docs/active/project/design/gc-stage-c-visual-workspace/245-v52-permission-diagnostic-independent-review-2026-12-04.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/246-v52-permission-diagnostic-final-delta-review-2026-12-04.json",
]
STAGE_C_PREVIEW_BINDING_CORRECTION_SCOPE = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "242-v48-governance-binding-correction-scope.json"
)
STAGE_C_PREVIEW_BINDING_CORRECTION_FILES = [
    "scripts/verify_v3_execution_control.py",
    "scripts/test_verify_v3_execution_control.py",
    "scripts/verify_v3_stage_packet.py",
    "scripts/tests/test_verify_v3_stage_packet.py",
    "docs/active/project/design/v3-execution-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256",
    STAGE_C_PREVIEW_BINDING_CORRECTION_SCOPE,
    "docs/active/project/design/gc-stage-c-visual-workspace/242-v48-governance-binding-correction-independent-review.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v49-reviewed.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v49-independent-review.json",
    "docs/active/project/design/v3-next-goal.md",
]
STAGE_C_HPREVIEW_FINALIZATION_FILES = [
    "docs/active/project/design/gc-stage-c-visual-workspace/242-tool-identity-safe-diagnostic-workcard-2026-12-04.md",
    "docs/active/project/design/v3-execution-control.json",
    "docs/active/project/design/v3-next-goal.md",
    STAGE_C_HPREVIEW_FINALIZATION_SCOPE,
    "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r4.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r5.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r6.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r7.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v46-reviewed.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v46-independent-review.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v47-reviewed.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v47-independent-review.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256",
    "scripts/verify_v3_execution_control.py",
    "scripts/test_verify_v3_execution_control.py",
    "scripts/test_verify_v3_execution_control_current_fixture.py",
    "scripts/test_verify_stage_c_web_scope.py",
    "scripts/verify_v3_stage_packet.py",
    "scripts/tests/test_verify_v3_stage_packet.py",
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
    "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
    "scripts/stage_b_b5_3/lib/candidate_flow.mjs",
    "scripts/stage_b_b5_3/lib/human_preview.mjs",
    "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
    "scripts/stage_b_b5_3/run_one_bvid.mjs",
    "scripts/stage_b_b5_3/test/human_preview.node-test.mjs",
    "scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs",
    "scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs",
]
STAGE_C_CORRECTION_FILES = [
    "scripts/stage_b_b5_3/lib/execution_closure.mjs",
    "scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs",
    "scripts/stage_b_b5_3/lib/source_observation.mjs",
    "scripts/stage_b_b5_3/test/source_observation.node-test.mjs",
    "scripts/stage_b_b5_3/test/b6b_semantic_binding_diagnostic.node-test.mjs",
    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py",
    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_refusal_predicates.json",
    "services/local-runtime/navia_runtime/modules/media_companion/source_producer_diagnostics.py",
    "services/local-runtime/tests/test_v3_b6b_source_producer_closure.py",
    "scripts/verify_v3_execution_control.py",
    "scripts/test_verify_v3_execution_control.py",
    "scripts/verify_v3_stage_packet.py",
    "scripts/tests/test_verify_v3_stage_packet.py",
    "docs/active/project/design/v3-execution-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256",
    STAGE_C_CORRECTION_SCOPE,
]
STAGE_C_CORRECTION_SOURCE_PINS = {
    "scripts/stage_b_b5_3/lib/execution_closure.mjs": "ad95688c54402054c8c16163b7163489427feca924565f3cbad53c2fe6e66063",
    "scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs": "80271536f61b5b930af2013a135e96b178343f3b9e670d34d2d9dca8d637e894",
    "scripts/stage_b_b5_3/lib/source_observation.mjs": "075aae1b92c90233d19d79896015e4ec76889e84d61c9870cc10c5f223366a8c",
    "scripts/stage_b_b5_3/test/source_observation.node-test.mjs": "e7718d17a559ab2a7025bbe947264b002fa00febffb33f39e5344db8fb668298",
    "scripts/stage_b_b5_3/test/b6b_semantic_binding_diagnostic.node-test.mjs": "40d76aa52f1e03047892f3263fde1fc745507a2b70c17cf6b75bf8105d3e5413",
    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py": "2b830f8a2338235c5b2d500ec055e1bf59cb817f1052644d6a01e2ccb9a04b8c",
    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_refusal_predicates.json": "3435609908aa34004506aee6227129f1d0eaa2ae3b1f1631a762ae14b984a92b",
    "services/local-runtime/navia_runtime/modules/media_companion/source_producer_diagnostics.py": "a5418c2fabcaa26b6cc479cef7f40d0a3c0a7ba6cef3d7461a5a0fbd2fb5cce5",
    "services/local-runtime/tests/test_v3_b6b_source_producer_closure.py": "ced43952d095582fd5cffb33152b770cd2aba2065f4a72dba79376497e8f9f22",
}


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


def validate_bounded_contract(gate: dict[str, Any], root: Path) -> dict:
    directory = root / "docs/active/project/contracts/gc-audio-timing-bounded-v3"
    manifest = directory / "PAYLOAD_MANIFEST.sha256"
    require(gate.get("contractRoot") == directory.relative_to(root).as_posix()
            and hashlib.sha256(manifest.read_bytes()).hexdigest() == gate.get("contractManifestSha256"),
            "bounded contract identity drift")
    freeze = json.loads((directory / "freeze.json").read_text())
    require(freeze.get("status") == "approved" and freeze.get("userSelection") == "按方案B继续推进"
            and freeze.get("implementationAllowed") is True and freeze.get("visibleActionAllowed") is False,
            "bounded delivery freeze is not approved")
    for row in freeze["artifacts"] + [freeze["review"]]:
        require(hashlib.sha256((directory / row["file"]).read_bytes()).hexdigest() == row["sha256"],
                "bounded delivery frozen payload drift")
    review = json.loads((directory / freeze["review"]["file"]).read_text())
    require(review.get("independent") is True and review.get("result") == "READY_FOR_FREEZE",
            "bounded delivery independent review missing")
    work = json.loads((root / gate["implementationScopeManifest"]).read_text())
    require(work.get("actualUserSelection") == "按方案B继续推进"
            and work.get("actualProductSourceAdmission") is True, "bounded delivery scope not admitted")
    return work


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def validate_stage_c_web_scope(data: dict, gate: dict, root: Path) -> None:
    require(data.get("coordinate", {}).get("stage") == "Stage C",
            "web source-return implementation must remain in Stage C")
    integration = gate.get("implementationProfile") == "stage_c_media_preview_integration_v1"
    relative = "docs/active/project/design/gc-stage-c-visual-workspace/" + (
        "242-full-media-offline-scope.json" if integration else "242-web-source-return-offline-scope.json"
    )
    scope_file = root / relative
    require(gate.get("implementationScopeManifest") == relative
            and scope_file.is_file() and not scope_file.is_symlink(),
            "web source-return scope is missing")
    require(hashlib.sha256(scope_file.read_bytes()).hexdigest()
            == gate.get("implementationScopeManifestSha256"), "web source-return scope drift")
    scope = json.loads(scope_file.read_text(encoding="utf-8"))
    for key, expected in (("schemaVersion", "navia-stage-c-offline-scope/v1"),
                          ("stage", "Stage C"),
                          ("purpose", "full_primary_core_secondary_integration" if integration
                           else "ordinary_webpage_reading_and_source_return"),
                          ("owner", "ClaudeCode"), ("liveAllowed", False),
                          ("contractChangeAllowed", False), ("providerRequestsMaximum", 0),
                          ("graphRequestsMaximum", 0), ("cookieReadsMaximum", 0),
                          ("mediaTasksMaximum", 0)):
        require(type(scope.get(key)) is type(expected) and scope[key] == expected,
                f"web source-return scope {key} invalid")
    # A dispatch hold restricts scheduling; it never transfers source ownership.
    require(type(gate.get("claudeDispatchAllowed")) is bool and gate.get("fullGatesAllowed") is False,
            "web source-return dispatch/full-gate permissions invalid")
    workcard = "docs/active/project/design/gc-stage-c-visual-workspace/" + (
        "242-full-media-integration-implementation.md" if integration
        else "242-complete-preview-continuation-2026-11-30.md"
    )
    require(scope.get("workcard") == workcard
            and (root / scope["workcard"]).is_file(), "web source-return workcard missing")


def validate_stage_c_correction_scope(scope: dict, root: Path) -> None:
    require(scope.get("schemaVersion") == "navia-stage-c-offline-correction/v1"
            and scope.get("id") == "242-snapshot-predicate-correction-2026-12-02"
            and scope.get("stage") == "Stage C" and scope.get("owner") == "Codex",
            "scoped correction identity invalid")
    require(scope.get("allowedFiles") == STAGE_C_CORRECTION_FILES,
            "scoped correction file allowlist drift")
    require(scope.get("phase") in {"admitted", "implementation"},
            "scoped correction phase invalid")
    pins = scope.get("sourcePinsBefore")
    require(isinstance(pins, dict) and set(pins) == set(STAGE_C_CORRECTION_SOURCE_PINS),
            "scoped correction source pins invalid")
    for relative, expected in STAGE_C_CORRECTION_SOURCE_PINS.items():
        require(pins.get(relative) == expected, "scoped correction baseline pin changed")
        require(re.fullmatch(r"[0-9a-f]{64}", str(pins.get(relative, ""))) is not None,
                "scoped correction baseline digest malformed")
        if scope["phase"] == "admitted":
            target = root / relative
            require(target.is_file() and not target.is_symlink()
                    and hashlib.sha256(target.read_bytes()).hexdigest() == expected,
                    f"scoped correction baseline drift: {relative}")
    permissions = scope.get("permissions", {})
    required_permissions = {
        "implementationAllowed": True,
        "productSourceChangesAllowed": True,
        "testFixtureChangesAllowed": True,
        "governanceChangesAllowed": "only to encode and test this exact scoped-correction gate and bind the Stage Packet",
        "contractChangeAllowed": False,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "localSyntheticTestsAllowed": True,
        "providerRequestsMaximum": 0,
        "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0,
        "browserMaximum": 0,
        "userMediaTasksMaximum": 0,
        "downloadsMaximum": 0,
        "installationAllowed": False,
        "retryBudget": 0,
        "reserveBudget": 0,
    }
    require(permissions == required_permissions, "scoped correction permissions invalid")
    require(scope.get("s5Asset", {}).get("status")
            == "locally_present_catalog_hash_verified_not_yet_qualification_pass",
            "scoped correction S5 claim invalid")
    require(scope.get("qualificationConstraints", {}).get("l3ExecutionAllowed") is False
            and scope["qualificationConstraints"].get("syntheticChromiumOneShotAlreadyConsumed") is True,
            "scoped correction qualification constraints invalid")
    require(scope.get("riskPolicy", {}).get("failedTestsMayNotBeRelabeledPass") is True,
            "scoped correction risk policy invalid")


def validate_stage_c_preview_operation_scope(scope: dict, root: Path) -> None:
    require(scope.get("schemaVersion") == "navia-stage-c-preview-operation-correction/v1"
            and scope.get("id") == "242-bounded-preview-operation-correction-2026-12-02"
            and scope.get("stage") == "Stage C" and scope.get("owner") == "Codex"
            and scope.get("phase") == "implementation",
            "preview operation correction identity invalid")
    expected_files = [
        "docs/active/project/design/v3-execution-control.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v34-reviewed.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v34-independent-review.json",
        "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-c3b-bounded-operation-2026-12-02/preview-terminal.json",
        "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-c3b-bounded-operation-2026-12-02/PAYLOAD_MANIFEST.sha256",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-grant-pruning-offline-proof-2026-12-02.json",
        STAGE_C_PREVIEW_OPERATION_SCOPE,
        "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json",
        "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256",
        "scripts/verify_v3_execution_control.py",
        "scripts/test_verify_v3_execution_control.py",
        "scripts/verify_v3_stage_packet.py",
        "scripts/tests/test_verify_v3_stage_packet.py",
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
        "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
    ]
    require(scope.get("allowedFiles") == expected_files,
            "preview operation correction file allowlist drift")
    permissions = {
        "implementationAllowed": True,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True,
        "governanceChangesAllowed": "only to encode and test this exact offline preview-operation correction and bind the existing Stage Packet",
        "contractChangeAllowed": False,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "localSyntheticTestsAllowed": True,
        "providerRequestsMaximum": 0,
        "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0,
        "browserMaximum": 0,
        "userMediaTasksMaximum": 0,
        "downloadsMaximum": 0,
        "installationAllowed": False,
        "retryBudget": 0,
        "reserveBudget": 0,
    }
    require(scope.get("permissions") == permissions,
            "preview operation correction permissions invalid")
    immutable = {key: True for key in (
        "publicContracts", "sourceFreeze", "historicalEvidence", "spentAuthorizations",
        "disposedRootsAndData", "providerRegistryAndBudgets", "humanQualityClaims",
    )}
    require(scope.get("immutableBoundaries") == immutable,
            "preview operation correction immutable boundaries invalid")
    risk_policy = {
        "failedOrUnrunQualificationRemainsUnchanged": True,
        "s5InferenceRemainsUnqualified": True,
        "planOrTestPassDoesNotGrantVisibleAction": True,
        "onlyFinalCurrentControlMayEnableTheSelectedFreshOperation": True,
    }
    require(scope.get("riskPolicy") == risk_policy,
            "preview operation correction risk policy invalid")


def validate_stage_c_hpreview_finalization_scope(scope: dict, root: Path) -> None:
    require(scope.get("schemaVersion") == "navia-stage-c-hpreview-finalization-correction/v1"
            and scope.get("id") == "242-hpreview-finalization-correction-2026-12-03"
            and scope.get("stage") == "Stage C" and scope.get("owner") == "Codex"
            and scope.get("phase") == "implementation",
            "H-PREVIEW finalization scope identity invalid")
    require(scope.get("allowedFiles") == STAGE_C_HPREVIEW_FINALIZATION_FILES,
            "H-PREVIEW finalization file allowlist drift")
    pins = scope.get("baselinePins")
    expected_pins = {
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs": "fa1afee468da7be5031ef9f097bc69763a3f5cdaa5d2e2745851537ae699bbd1",
        "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs": "b8d052a72319af8c4a2a0c945728db52db2b588dcb64fcf82bc508a1b2f115b2",
        "scripts/stage_b_b5_3/lib/candidate_flow.mjs": "4e2c63ed5e04d8aec48d95d8407ad0a4deaefca53c1258bcd8366bc411637058",
        "scripts/stage_b_b5_3/lib/human_preview.mjs": "011b69e1441e49093891792b375ae94b0864aa6dc1ad0f98d0948531308d1939",
        "scripts/stage_b_b5_3/run_one_bvid.mjs": "20aafcb85784997e0f7d37badc3fcc81ee67685e5fcd15d6b09b1ac0a4893c08",
        "scripts/stage_b_b5_3/test/human_preview.node-test.mjs": "a242d8344f01a0a2235d4446f840476a261f5ef8a33b17cce44e1d6d16b38bb5",
        "scripts/stage_b_b5_3/test/b6o_runtime_contract_closure.node-test.mjs": "ed360104b2ee4de8dc2e59122977c9b58dac0219f0d62cc039f09abf25386274",
        "scripts/stage_b_b5_3/lib/preview_closeout.mjs": "a89e8734b4a2ef9bc460d70ecccbd71deaf4f9f737c559627d9b987f71ed90fc",
        "scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs": "a2946b67ee0dd756bb26c387bfdbc095c670256aff8ce71a88ff03111753a3d1",
        "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs": "b8d052a72319af8c4a2a0c945728db52db2b588dcb64fcf82bc508a1b2f115b2",
    }
    require(pins == expected_pins, "H-PREVIEW finalization baseline pins invalid")
    require(scope.get("safeToolIdentityDiagnostic") == {
        "fields": ["node", "python", "platform", "playwright", "extensionDependencyTreeSha256",
                   "extensionDependencyCount", "runtimeDependencyTreeSha256", "runtimeDependencyCount"],
        "outcomes": ["match", "mismatch", "unavailable"],
        "rawValuesAllowed": False,
        "pathsAllowed": False,
        "environmentAllowed": False,
        "identityGateChangesAllowed": False,
        "firstNegativeOutcomeLatched": True,
    }, "H-PREVIEW safe tool identity diagnostic policy invalid")
    permissions = {
        "implementationAllowed": True,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True,
        "governanceChangesAllowed": "only to encode and test this exact offline H-PREVIEW finalization scope and bind its Stage Packet",
        "contractChangeAllowed": False,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "localSyntheticTestsAllowed": True,
        "providerRequestsMaximum": 0,
        "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0,
        "browserMaximum": 0,
        "userMediaTasksMaximum": 0,
        "downloadsMaximum": 0,
        "installationAllowed": False,
        "retryBudget": 0,
        "reserveBudget": 0,
    }
    require(scope.get("permissions") == permissions,
            "H-PREVIEW finalization permissions invalid")
    immutable = {key: True for key in (
        "publicContracts", "sourceFreezeR2", "historicalEvidence", "spentAuthorizations",
        "disposedRootsAndData", "providerRegistryAndBudgets", "humanQualityClaims",
    )}
    require(scope.get("immutableBoundaries") == immutable,
            "H-PREVIEW finalization immutable boundaries invalid")
    require(scope.get("operationCeiling") == {
        "order5": {"bvid": "BV1HTbi6LERi", "mode": "full", "graphMaximum": 1,
                   "sharedSynthesisAndGraphRequestsMaximum": 8},
        "order6": {"bvid": "BV1qM9fB8Eb2", "mode": "core", "graphMaximum": 0,
                   "synthesisRequestsMaximum": 8},
        "totalRequestsMaximum": 16, "retryBudget": 0, "reserveSources": 0,
        "substitutions": 0, "queueOrConcurrency": False,
    }, "H-PREVIEW finalization operation ceiling invalid")
    require(scope.get("browserAsset") == {
        "source": "existing_playwright_cache_chromium-1228",
        "executableSha256": "2d18db9d8608b052b6a552ee00ec1e830f93692e928b65ecc67d693bd33fe801",
        "executableBytes": 278568152, "playwrightVersion": "1.60.0",
        "installationOrDownloadAllowed": False,
    }, "H-PREVIEW browser asset identity invalid")
    require(scope.get("resourcePolicy") == {
        "minimumPrelaunchAvailableBytes": 8589934592,
        "minimumAvailableBytesDuringOperation": 8589934592,
        "recheckAtActivationAndEveryMilliseconds": 5000,
        "rootMustBeOnMeasuredFilesystem": True,
    }, "H-PREVIEW resource policy invalid")
    require(scope.get("riskPolicy") == {
        "failedOrUnrunQualificationRemainsUnchanged": True,
        "s5InferenceRemainsUnqualified": True,
        "planOrTestPassDoesNotGrantVisibleAction": True,
        "onlyFinalCurrentControlMayEnableTheSelectedFreshOperation": True,
        "humanPreviewIsNotStagePass": True,
    }, "H-PREVIEW finalization risk policy invalid")


def valid_preview_source_pin_count(count: Any, standing: bool = False) -> bool:
    return type(count) is int and 9 <= count <= (32 if standing else 23)


def parse_standing_json(raw, label):
    def reject_duplicates(pairs):
        result = {}
        for key, value in pairs:
            require(key not in result, f"duplicate standing {label} field")
            result[key] = value
        return result

    def reject_constant(value):
        raise ValueError(f"non-JSON constant in standing {label}: {value}")

    value = json.loads(raw, object_pairs_hook=reject_duplicates, parse_constant=reject_constant)
    require(isinstance(value, dict), f"standing {label} shape invalid")
    return value


def validate_preview_standing_authority(binding, spend, operation, read_bound_file, now, *, effect="dualPreview",
                                        operator_binding=None) -> None:
    require(isinstance(binding, dict) and set(binding) == {"envelope", "approval"}
            and isinstance(spend, dict) and set(spend) == {"envelope", "approval", "slot", "effectSlot"}
            and spend["envelope"] == binding["envelope"] and spend["approval"] == binding["approval"],
            "standing authority or spend binding invalid")

    def read(role):
        ref = binding[role]
        require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}, f"standing {role} reference invalid")
        raw = read_bound_file(ref["path"], ref["sha256"], f"standing {role}")
        require(len(raw) <= 8192, f"standing {role} exceeds bound")
        return parse_standing_json(raw, role)

    envelope, approval = read("envelope"), read("approval")
    keys = {"decisionId", "purpose", "notBeforeUtc", "expiresAtUtc", "maximumStarts", "allowedEffects"}
    if operator_binding is not None:
        keys = keys | {"operatorRole", "operatorRoleMigration"}
    require(set(envelope) == keys | {"schemaVersion", "approvalSha256"}
            and set(approval) == keys | {"schemaVersion", "decision"}
            and envelope["schemaVersion"] == "navia-preview-authority-envelope/v1"
            and approval["schemaVersion"] == "navia-preview-standing-user-decision/v1"
            and approval["decision"] == "approved" and envelope["purpose"] == "stage-c-hpreview"
            and isinstance(envelope["decisionId"], str) and re.fullmatch(r"decision_[a-f0-9]{32}", envelope["decisionId"])
            and envelope["approvalSha256"] == binding["approval"]["sha256"]
            and all(json.dumps(envelope[k], sort_keys=True) == json.dumps(approval[k], sort_keys=True) for k in keys),
            "standing user decision does not authorize the exact envelope")
    limits = envelope["maximumStarts"]
    require(isinstance(limits, dict) and set(limits) == {"total", "localQualification", "dualPreview"}
            and all(type(n) is int and 0 <= n <= 100 for n in limits.values())
            and 1 <= limits["total"] <= limits["localQualification"] + limits["dualPreview"]
            and max(limits["localQualification"], limits["dualPreview"]) <= limits["total"]
            and type(spend["slot"]) is int and 1 <= spend["slot"] <= limits["total"]
            and type(spend["effectSlot"]) is int and 1 <= spend["effectSlot"] <= limits[effect],
            "standing authority budget invalid")
    expected = {
        "localQualification": {"browser": 1, "cookie": 0, "provider": 0, "publicMetadata": 0, "sources": [], "retries": 0},
        "dualPreview": {"browser": 1, "cookie": 1, "provider": 16, "publicMetadata": 2, "retries": 0, "sources": [
            {"order": 5, "bvid": "BV1HTbi6LERi", "mode": "full", "requests": 8, "graph": 1},
            {"order": 6, "bvid": "BV1qM9fB8Eb2", "mode": "core", "requests": 8, "graph": 0},
        ]},
    }
    require(json.dumps(envelope["allowedEffects"], sort_keys=True) == json.dumps(expected, sort_keys=True)
            and json.dumps(approval["allowedEffects"], sort_keys=True) == json.dumps(expected, sort_keys=True),
            "standing authority effect scope invalid")
    if operator_binding is not None:
        migration = operator_binding["operatorRoleMigration"]
        require(envelope["operatorRole"] == approval["operatorRole"] == operator_binding["operatorRole"]
                and envelope["operatorRoleMigration"] == approval["operatorRoleMigration"] == migration
                and migration == V108_OPERATOR_MIGRATION
                and validate_v108_operator_migration_record(migration, read_bound_file),
                "standing authority operator role is not bound to a valid migration record")

    def parse_utc(value):
        require(isinstance(value, str) and re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z", value),
                "standing authority timestamp invalid")
        return datetime.fromisoformat(value.replace("Z", "+00:00"))

    start, end = map(parse_utc, (envelope["notBeforeUtc"], envelope["expiresAtUtc"]))
    op_limits = operation["limits"]
    require(effect == "localQualification" or all(type(op_limits.get(key)) is int and op_limits[key] == amount for key, amount in (
        ("cookieReadsMaximum", 1), ("publicMetadataRequestsMaximum", 2),
        ("totalSynthesisAndGraphRequests", 16), ("retryBudget", 0))),
        "standing machine plan effect scope invalid")
    latest, session, cleanup, disposal = map(parse_utc, (
        op_limits["latestAdmissibleStartAtUtc"], op_limits["sessionStopAtUtc"],
        op_limits["parentCleanupDeadlineUtc"], operation["deleteByUtc"]))
    require(start <= now < latest < session < cleanup < disposal <= end
            and (session - now).total_seconds() <= 1800,
            "standing authority window closed")


def validate_standing_local_gate(data, gate, root):
    require(data["coordinate"]["state"] == gate["status"] == "standing_local_qualification"
            and data["coordinate"]["stage"] == "Stage C" and gate_owner_is_bound(data, gate, root)
            and gate["kind"] == "standing_local_qualification" and gate.get("contractPolicy") == "none"
            and all(gate.get(key) is False for key in (
                "implementationAllowed", "visibleActionAllowed", "claudeDispatchAllowed", "semanticReviewAllowed",
                "fullGatesAllowed", "productSourceChangesAllowed", "installationAllowed"))
            and type(gate["browserMaximum"]) is int and gate["browserMaximum"] == 1
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "runtimeMaximum",
                "userMediaTasksMaximum", "publicMetadataRequestsMaximum", "downloadsMaximum", "importsMaximum",
                "audioOutputMaximum", "tabCaptureMaximum", "syntheticHeadlessBrowserMaximum",
                "retryBudget", "reserveBudget")), "standing local qualification permissions invalid")

    ref = gate["standingLocalQualificationAdmission"]
    post_v79 = isinstance(ref, dict) and "postV79Admission" in ref
    ordinal = standing_local_successor_ordinal(ref) if post_v79 else None
    ref_keys = {"plan", "review", "previousPlan"} | ({"postV79Admission"} if post_v79 else set())
    if ordinal in STATIC_DUAL_ORDINALS:
        ref_keys.add(static_admission_key(ordinal))
    require(isinstance(ref, dict) and set(ref) == ref_keys, "standing local qualification admission invalid")

    def read_bound_file(relative, digest, label):
        contents = read_repository_source_bytes(root, relative)
        require(hashlib.sha256(contents).hexdigest() == digest, f"{label} source drift")
        return contents

    def read(ref, label):
        require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}, f"{label} reference invalid")
        return parse_standing_json(read_bound_file(ref["path"], ref["sha256"], label), label)

    plan = read(ref["plan"], "standing local plan")
    review = read(ref["review"], "standing local review")
    second = plan.get("slot") == 3 and plan.get("effectSlot") == 2
    if post_v79:
        require(ordinal is not None, "mounted standing local predecessor invalid")
        previous, _ = MOUNTED_STANDING_PREDECESSORS[ordinal]
        successor = read_v79_successor(data, ref["postV79Admission"], read_bound_file, ordinal=ordinal)
        validate_v79_local_binding(successor, plan, previous=previous)
        if ordinal >= 38:
            label = f"post-V{ordinal + 63}"
            reviewed = read(successor[2]["buildReview"], f"{label} reviewed build")["sourcePins"]
            validate_v101_local_review_pins(plan, reviewed, observed=ordinal >= 39,
                                           secondary=ordinal >= 40, qualification=ordinal >= 41)
        if ordinal in STATIC_DUAL_ORDINALS:
            require(plan["authority"] == data["previewStandingAuthority"],
                    "post-V105 local plan differs from the successor authority")
            candidate_gate = read_static_admission(ref[static_admission_key(ordinal)], read, ordinal=ordinal)
            require(candidate_gate.get("postV79Admission") == ref["postV79Admission"]
                    and candidate_gate.get("browserQualification") == {key: ref[key] for key in ("plan", "review")},
                    "post-V105 static candidate does not bind this local qualification")
            validate_prepared_preview_static_binding(candidate_gate, data, root)
    elif second:
        previous = data["v78DualPreviewCloseout"]
        require(ref["previousPlan"] == previous["plan"] and data.get("v79MappingMaterial") == V79_MAPPING_MATERIAL,
                "second local qualification must bind V78 and the new mapping evidence")
        prior_plan, controller = read_v78_standing_basis(previous, read)
        require(plan["previousCloseoutSha256"] == previous["controllerReceipt"]["sha256"]
                and plan["runId"] != prior_plan["runId"] and plan["authorizationId"] != prior_plan["authorizationId"]
                and plan["rootBasename"] != prior_plan["rootBinding"]["basename"]
                and plan["browserIdentity"] == prior_plan["browserIdentity"]
                and "scripts/stage_b_b5_3/lib/preview_v78_successor.mjs" in plan["sourcePins"],
                "second local qualification is not fresh and exact")
        started = plan["runId"][len("gc-b6b-"):]
        start = datetime.strptime(started, "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
        require(post_v74_utc(controller["finishedAtUtc"]) < start <= utc_now(),
                "second local qualification identity predates the V78 closeout")
        material = read(V79_MAPPING_MATERIAL, "V79 mapping material")
        for relative, digest in material["sourcePins"].items():
            read_bound_file(relative, digest, "V79 tested mapping source")
    else:
        require(plan.get("slot") == 1 and plan.get("effectSlot") == 1, "first local qualification slot invalid")
        validate_v76_local_basis(data, ref, plan, read, read_bound_file)
    validate_standing_local_plan_review(plan, review, ref["plan"]["sha256"])
    for rel, pin in plan["sourcePins"].items():
        require(read_repository_source_digest(root, rel) == pin, "standing local qualification source pin drift")
    require(all(rel in plan["sourcePins"] for rel in [
        "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs", "scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs",
        "scripts/stage_b_b5_3/lib/preview_local_standing_admission.mjs",
        "scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs",
        "scripts/stage_b_b5_3/lib/post_v74_qualification.mjs", "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
        "scripts/stage_b_b5_3/lib/browser_launch.mjs", "scripts/stage_b_b5_3/lib/extension_fixture.mjs",
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
        "scripts/stage_b_b5_3/run_one_bvid.mjs",
        "scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py",
    ]), "standing local qualification source pin missing")
    spend = {**plan["authority"], "slot": plan["slot"], "effectSlot": plan["effectSlot"]}
    operation = {"deleteByUtc": plan["deleteByUtc"], "limits": {
        "latestAdmissibleStartAtUtc": plan["latestStartUtc"], "sessionStopAtUtc": plan["sessionStopUtc"],
        "parentCleanupDeadlineUtc": plan["cleanupByUtc"],
    }}
    validate_preview_standing_authority(data["previewStandingAuthority"], spend, operation,
                                        read_bound_file, utc_now(), effect="localQualification",
                                        operator_binding=(v108_operator_binding(data) if ordinal == 45 else None))


def validate_v76_local_basis(data, ref, plan, read, read_bound_file):
    previous = data["v76DualPreviewCloseout"]
    basis = read({"path": "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v76-standing-predecessor.json",
                  "sha256": "894fb705bf620f4c2f77e1257da4ed82a0801efc9e0bdd2eec3ec37ab8a66894"}, "immutable V76 basis")
    require(ref["previousPlan"] == basis["plan"] and previous["previewTerminal"] == basis["terminal"]
            and previous["controllerReceipt"] == basis["controller"] and previous["runnerStopObservation"] == basis["stop"]
            and previous["runId"] == basis["runId"] and previous["sharedStartNumber"] == basis["sharedStart"],
            "standing local predecessor is not the registered V76")
    prior_plan = read(basis["plan"], "previous plan")["previewOperation"]
    require(prior_plan["standingAttempt"]["ordinal"] == basis["ordinal"], "V76 real ordinal differs")
    for ref_key, payload_key, name in [("terminalManifest", "terminal", "preview-terminal.json"),
                                       ("stopManifest", "stop", "runner-stop-observation.json")]:
        manifest = basis[ref_key]
        require(read_bound_file(manifest["path"], manifest["sha256"], ref_key)
                == f"{basis[payload_key]['sha256']}  {name}\n".encode(), "V76 manifest binding differs")
    terminal = read(previous["previewTerminal"], "previous terminal")
    controller = read(previous["controllerReceipt"], "previous controller")
    stop = read(previous["runnerStopObservation"], "previous stop")
    require(previous["operationSlotSpent"] is True and previous["retryAllowed"] is False
            and prior_plan["runId"] == previous["runId"] == terminal["runId"] == stop["runId"] == controller["runId"]
            and previous["planSha256"] == ref["previousPlan"]["sha256"] == terminal["planSha256"]
            == controller["planSha256"] == stop["planSha256"]
            and stop["terminalSha256"] == previous["previewTerminal"]["sha256"]
            and terminal["operationSucceeded"] is False and terminal["ownedRootRemoved"] is True
            and terminal["ownedBrowserScratchRemoved"] is True and controller["operatorExitObserved"] is True
            and terminal["graphOutcome"]["failureCode"] == "CONCEPT_GRAPH_INVALID"
            and controller["rootAbsent"] is True and controller["exitCode"] == 1
            and stop["reason"] == "browser_proc_entry_missing"
            and (plan is None or (plan["previousCloseoutSha256"] == previous["controllerReceipt"]["sha256"]
                 and prior_plan["runId"] != plan["runId"] and plan["rootBasename"] != prior_plan["rootBinding"]["basename"])),
            "standing local qualification requires exact closed V76")
    return prior_plan


def validate_standing_local_plan_review(plan, review, plan_sha256):
    plan_keys = {"schemaVersion", "authority", "previousCloseoutSha256", "runId", "authorizationId",
                 "slot", "effectSlot", "rootBasename", "latestStartUtc", "sessionStopUtc", "cleanupByUtc",
                 "deleteByUtc", "sourcePins", "browserIdentity", "mountBinding", "extensionManifestSha256",
                 "backgroundJsSha256", "limits"}
    require(set(plan) == plan_keys and plan["schemaVersion"] == "navia-hpreview-standing-local-plan/v1"
            and isinstance(plan["runId"], str) and re.fullmatch(r"gc-b6b-\d{8}T\d{6}Z", plan["runId"])
            and plan["authorizationId"] == plan["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and isinstance(plan["rootBasename"], str) and re.fullmatch(r"nhp-[a-f0-9]{16}", plan["rootBasename"])
            and plan["browserIdentity"].get("transportClass") == "linux_playwright"
            and plan["browserIdentity"].get("headless") is False
            and all(isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value) for value in (
                plan["browserIdentity"].get("executableSha256"), plan["extensionManifestSha256"], plan["backgroundJsSha256"]))
            and set(plan["mountBinding"]) == {"schemaVersion", "directoryIdentity"}
            and plan["mountBinding"]["schemaVersion"] == "navia-hpreview-post-v74-build-mount/v1"
            and set(plan["mountBinding"]["directoryIdentity"]) == {"dev", "ino", "uid"}
            and all(type(n) is int and n > 0 for n in plan["mountBinding"]["directoryIdentity"].values())
            and set(review) == {"schemaVersion", "planSha256", "result", "independent", "reviewerAgentId", "liveActions"}
            and review["schemaVersion"] == "navia-hpreview-standing-local-review/v1"
            and review["planSha256"] == plan_sha256 and review["independent"] is True
            and review["result"] == "IMPLEMENTATION_REVIEW_PASS" and review["liveActions"] is False
            and isinstance(review["reviewerAgentId"], str) and review["reviewerAgentId"],
            "standing local plan or independent review invalid")
    expected_limits = {"browserStarts": 1, "realSiteVisits": 0, "cookieReads": 0, "providerRequests": 0,
                       "runtimeStarts": 0, "mediaTasks": 0, "retries": 0}
    require(json.dumps(plan["limits"], sort_keys=True) == json.dumps(expected_limits, sort_keys=True),
            "standing local qualification effect scope invalid")
    require(isinstance(plan["sourcePins"], dict) and plan["sourcePins"]
            and all(isinstance(value, str) and re.fullmatch(r"[a-f0-9]{64}", value) for value in plan["sourcePins"].values()),
            "standing local qualification source pin invalid")


V76_STANDING_BASIS_PATH = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v76-standing-predecessor.json"
V76_STANDING_BASIS_SHA256 = "894fb705bf620f4c2f77e1257da4ed82a0801efc9e0bdd2eec3ec37ab8a66894"
V76_STANDING_PROFILE = "route_a_v76_standing_successor_v1"
V79_MAPPING_MATERIAL = {
    "path": "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v79-mapping-material.json",
    "sha256": "e6e966d978c8ce63d51e1c926f93b7c45d65e69336abc5139ea6508165f6dba1",
}
V79_RUN = "gc-b6b-20261208T092838Z"
V79_AUTHORIZATION = "authorization-hpreview-c3b-20261208T092838Z"
_PREVIEW_DESIGN = "docs/active/project/design/gc-stage-c-visual-workspace"
_PREVIEW_EVIDENCE = "docs/active/project/evidence/v3_media_companion/v3-completion"
V79_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v79-reviewed.json",
             "sha256": "e3d9deae4380a2ab4240cf28be28db33fa8e0358128f62a4afadd9ab54e17c4e"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V79_RUN}/preview-terminal.json",
                 "sha256": "ccaf3a3417a8876ada49ba73b7329b0868d5ff596b29b1b79f264a587c830235"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V79_RUN}/controller-exit.json",
                   "sha256": "cfbfcb3dfe6a1a555c9bfe66ccac1745bc0272f16f93186482fd5637b9d91fa0"},
}
V79_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v79-offline-scope.json",
             "sha256": "dc65f28d2c44aa2573eea8eaa7902e2690655bafd7b969ca2bec4233a8f4c933"}
V80_RUN = "gc-b6b-20261208T141234Z"
V80_AUTHORIZATION = "authorization-hpreview-c3b-20261208T141234Z"
V80_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v80-reviewed.json",
             "sha256": "f0a9a5f3a9c957949bc0289fd9bf54e38287d653018c5a33eb67fa5e8e9e380a"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v80-independent-review.json",
               "sha256": "7024d04566c6515606365f844aa0d46421ef2eff556f0b86131b39ff2b3a12fa"},
    "localQualification": {
        "path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261208T134634Z/qualification.json",
        "sha256": "6fee1757b78ef87297c928e216279f5e96a0c1ab0aa17e73b1591a5d9327f7ec"},
    "preflight": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V80_RUN}/preflight-failure.json",
                  "sha256": "e1667a886d2f0d71095c8e94a625ea09541e0f2dab525fd1de62ab8267f14c3d"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V80_RUN}/controller-exit.json",
                   "sha256": "56b9249f9ef8843f25bea99107a977499ddaf935aa9b4e1e5626d1682e3c6e97"},
}
V80_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v80-admission-scope-proposal.json",
             "sha256": "5892992f89e0d9ab34592e87ef7510c82d910d947dd91835faacaa00c61a4131"}
V81_RUN = "gc-b6b-20261209T002729Z"
V81_AUTHORIZATION = "authorization-hpreview-c3b-20261209T002729Z"
V81_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v81-reviewed.json",
             "sha256": "0000ee10e90f27187bbb267865bde3f8822b3e8df30df90fd3efc59ce00831dc"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v81-independent-review.json",
               "sha256": "0d0e0a99bda8ef6055a1d9a83c2d9e0f0c80fbfa7db13e55ce0b0d530a3a969b"},
    "localQualification": {
        "path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T001929Z/qualification.json",
        "sha256": "ed6651df7c16e9c51942d707e65ee678f1aa6ba7f67b02a45d1a0aa83f515310"},
    "preflight": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V81_RUN}/preflight-failure.json",
                  "sha256": "f4884a29aaaf2fe672f957d6d48cca0d5329bf75dc5775573d929589706864de"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V81_RUN}/controller-exit.json",
                   "sha256": "af706af941321033ade53a3fc6cd54284b58b5efd6911497bcee312673a3c52b"},
}
V81_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v81-admission-scope-proposal.json",
             "sha256": "ce30bf5355cc1300e9e88b2da610ae51acf1105577a28b1d32ec2b6d4b9444db"}
V82_RUN = "gc-b6b-20261209T050346Z"
V82_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v82-reviewed.json",
             "sha256": "c8b316794911046ca5b3c5c1178fd537e6a69cfc930161f3851495256c3f4f4e"},
    "localQualification": {
        "path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T050345Z/qualification.json",
        "sha256": "0496bd437a856c87482a7d8ef0c5e4755b5a443c7de0d1c5872cdd4ee61ede1c"},
    "controller": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v82-local-only-closeout.json",
                   "sha256": "3d27b085236a8f884408c22e35d310d8abdb8cdead70fcd20f6a390ec7645690"},
}
V82_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v82-admission-scope-proposal.json",
             "sha256": "df986364ae702863cac22dee32afe0f70060fd1937fa057d6b694445146bf7b2"}
V82_STANDING_DIRECTION = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-standing-user-direction-2026-12-09.json",
    "sha256": "00a81eed4d704cb688cdcf7773aee5636f72720b003d5cadb29aac7df89aad43",
}
V83_RUN = "gc-b6b-20261209T053631Z"
V83_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v83-reviewed.json",
             "sha256": "0b0ca03c9568e760e82da0ea657aaa91576b1473c9018b3b418239accaf02d3e"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v83-independent-review.json",
               "sha256": "8cc973d39f300d3a891d08f2a571259060bf0841c166c8a0a3759ceb2a47471f"},
    "localQualification": {
        "path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T052131Z/qualification.json",
        "sha256": "6ace99cd71dfc247b62b6961969cb154dd4caf3b3cf414c4656bf66870de4c0a"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V83_RUN}/controller-exit.json",
                   "sha256": "89a16a1bbc4c4e2ce665fa29314e900749f0e53204d949fe957760de06ab0107"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V83_RUN}/preview-terminal.json",
                 "sha256": "d68aedd89e0b5017f0e7525f9827600f2f021796c7425a9a2c6917b84fd76ba8"},
    "stop": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V83_RUN}/runner-stop-observation.json",
             "sha256": "d20e0d6cbe2eb5911af2d6c9848fb70891fe29dc310127f3e39c16a0fdb69f9d"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V83_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "4ce89a652f15f13505c7a09c3d6a7f7dab5ace649405060f8c9f21609ba53656"},
    "stopManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V83_RUN}/RUNNER_STOP_OBSERVATION.sha256",
                     "sha256": "c2f9e02b545b0bf89e76d0bb7b470b232f0cf7d5d5200e081e2353976b82ebc6"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v83-execution-closeout.json",
                 "sha256": "758b70ad9e83f57d4621e7d21cb9bd35d598a3c0a1ca27c7825fbfd23a48c9f6"},
}
V83_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v83-admission-scope-proposal.json",
             "sha256": "2f003f2a3d406db9a8a0bed943b3cf42ac1f61054eb8c23e69397ffdc1171795"}
V84_RUN = "gc-b6b-20261209T055558Z"
V84_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v84-reviewed.json",
             "sha256": "4b5b5169b7e6a066f161ed2c9147d7a8545450eb69e2294ef9172b30d213fd61"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v84-independent-review.json",
               "sha256": "65839bdd221e893eda10cf0a8871ac911114965cc12c8a7e2873ab9041fc4e63"},
    "localQualification": {
        "path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T054058Z/qualification.json",
        "sha256": "a572528d6ace59e1ca0629b6f384878e7c78eb63f6630b01f7cd40dd1d4883ee"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V84_RUN}/controller-exit.json",
                   "sha256": "cad8b56615b1a4eaf52e4d8f0a1b8fde698ff9d7df8f61585740ee7596b52cb0"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V84_RUN}/preview-terminal.json",
                 "sha256": "cb2f632e8b014a32a2df16d5a066ed2dbae5dad8e425ecde9be53a7b145fb2bb"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V84_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "84ec122edd91e935394d17fca72dcecda0e0ac0045b9669b817a796487aba64d"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v84-execution-closeout.json",
                 "sha256": "3b7bc2e181d1ca45ed549c8269a6ed8d09c2dffb2f242d95336c9c369024dd74"},
}
V84_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v84-admission-scope-proposal.json",
             "sha256": "ae6b78076c39e67c54ac3d594dbdfd3171d16871ad2121e91baeac42af8fdc73"}
V85_RUN = "gc-b6b-20261209T062321Z"
V85_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v85-reviewed.json",
             "sha256": "b5267472c3e92cd34c60533ee0dbdedfdfc3f1bdef4f3da89ce9fe2b184794db"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v85-independent-review.json",
               "sha256": "0f4e5cb6f05dfeed509fe6942e4bcd0feef52ecb7bfb02324b2e0fb8ce28a8ed"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V85_RUN}/controller-exit.json",
                   "sha256": "6bd68f74b55be77c249559ab5a25cf4b0ed1dd5362dfa31118a5198bbb6f39ac"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V85_RUN}/preview-terminal.json",
                 "sha256": "e242b85944fd56971aaad188b05798ad33e019b3d76329154a3e493d2ce32c96"},
    "stop": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V85_RUN}/runner-stop-observation.json",
             "sha256": "6bc6ac8bdbb390bb9378fb6335393948eff08452bdc493e7f03bc27ae8149948"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V85_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "48769edd02b0509de7f3cffa355aca80fdca78179a5225d46b7d057ad532aeba"},
    "stopManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V85_RUN}/RUNNER_STOP_OBSERVATION.sha256",
                     "sha256": "d6f8faec924929a9e162bcca59f01a68b55352d2e1d87a93062580c1f6cedc90"},
    "supplementalDisposal": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v85-supplemental-disposal.json",
                             "sha256": "11898c2e1731599bb3cb86c6618359fbfa7797465670cd50bc59d3b54ae27e4c"},
    "localQualification": {
        "path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T060821Z/qualification.json",
        "sha256": "2e047bfdc4f64b8f86e7442b96091367ce5687a989f568c0f2ae017ee7e3eac8"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v85-execution-closeout.json",
                 "sha256": "4e48e7ecb360aef775ae746ac06f09018a7af8205aa6a224407a6dda0834914c"},
}
V85_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v85-admission-scope-proposal.json",
             "sha256": "2f2e9fb1fef0ec394e0f6ab67f57dd67aabba722f7fe7e3439b7a46deef014f9"}
V86_RUN = "gc-b6b-20261209T064207Z"
V86_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v86-reviewed.json",
             "sha256": "f6ff9c2eff5b427b5ac423abd709c42b760d4b565843610263abec502213e68d"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v86-independent-review.json",
               "sha256": "6c7d2a3d6a3fdb9d6e570b07ea0f7c8ccdab4490298d72e365c917cd9f18efe6"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V86_RUN}/controller-exit.json",
                   "sha256": "2cb119584c75839e8a0fe121dcca9d9153429309fe70f63dab0c6af6bc2b170c"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V86_RUN}/preview-terminal.json",
                 "sha256": "a43fa30a0065068cc9da592ad32d86d934e389f23f89d29493024374acf97714"},
    "stop": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V86_RUN}/runner-stop-observation.json",
             "sha256": "359535f9db8063e9b40efd3865c47cd9dd1ae4dd31a102ec14ab9d6fe5442505"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V86_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "5c1b4a61f75b06ea4ef3c5c235866cf0b7934196ae6785e772047317bb96a40c"},
    "stopManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V86_RUN}/RUNNER_STOP_OBSERVATION.sha256",
                     "sha256": "170817188ad2dbdbfcbbafecac8191a507a00ca995f0018a80094127c8edff84"},
    "localQualification": {
        "path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T062707Z/qualification.json",
        "sha256": "dbdcc2e32747677a96c844f035c0ab3f6db72a369a7032627cae0dab14b019ce"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v86-execution-closeout.json",
                 "sha256": "4e5308c66d4f62c7ecf919547eccc3475b3edcd3910bd80711b36488073abac5"},
}
V86_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v86-admission-scope-proposal.json",
             "sha256": "0250b26848216320ac62b22982d4b229a59181ccb24b411934af5cb914a1f73d"}
V87_RUN = "gc-b6b-20261209T064239Z"
_V87_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V87_RUN}"
V87_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v87r1-standing-local-plan.json",
             "sha256": "93678d07ebfac066725ea9c443bd112204d3d82c467288b4f9d310be282eb719"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v87r1-standing-local-review.json",
               "sha256": "5bcdb0980d348682e397e68755553275b0a58ab59e320bb3fc6dfc400bc844a8"},
    "controller": {"path": f"{_V87_EVIDENCE}/browser-observer.json",
                   "sha256": "93296b686e242786c8139ebad44c51e05ff5ff794a1a2247a659517fe9ca4434"},
    "terminal": {"path": f"{_V87_EVIDENCE}/qualification-no-go.json",
                 "sha256": "f592699be035937af5482f203b92d05df97ddb0239887941d8a356deac3ddacb"},
    "observerManifest": {"path": f"{_V87_EVIDENCE}/BROWSER_OBSERVER.sha256",
                         "sha256": "56f483eb8c7712ab64790638d7d4c4bfa100098a3299e23b7ccf5cba93823693"},
    "intent": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v87r1-execution-intent.json",
               "sha256": "502564e12130ea30f0e29fafcaa2d45dcb469457d93207f2dbbb78cfd79cfe7e"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v87r1-local-observer-closeout.json",
                 "sha256": "fad0f9bde95b13ed42adecf8ab69d53c09ac7309d0c732ea1493e940d63b7a80"},
    "previousDualPlan": V86_PREVIOUS["plan"],
}
V87_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v87-admission-scope-proposal.json",
             "sha256": "3173f594cde926bbf447487fd44db9795512b4f5610b4f54ca378ebdcce59b0e"}
V88_RUN = "gc-b6b-20261209T065332Z"
_V88_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V88_RUN}"
V88_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v88-standing-local-plan.json",
             "sha256": "c21fc83233d22ce4bac776ca66ab6ab2806ddce43a954096913d1821610a6f35"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v88-standing-local-review.json",
               "sha256": "d86c692225601b550741f152e5b80a35aea0d0250bde28c2cbbeb67b3fbacc5a"},
    "controller": {"path": f"{_V88_EVIDENCE}/browser-observer.json",
                   "sha256": "6678661ab722e2ec854f187bd4da1873b8569b754317ca3a2049037c6e6a325a"},
    "terminal": {"path": f"{_V88_EVIDENCE}/qualification-no-go.json",
                 "sha256": "88228f994d47b1da23ac28e92018cd00b848973b2d1750f644a9a436686ed410"},
    "observerManifest": {"path": f"{_V88_EVIDENCE}/BROWSER_OBSERVER.sha256",
                         "sha256": "91b468edbf57cc218a716944013b3fa05f56f098e289c64638abf93bde115471"},
    "intent": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v88-execution-intent.json",
               "sha256": "b0ad3e0cb144bd2c0a49c6d32612c65d124800429f1704a42f09356c33bf9948"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v88-local-observer-closeout.json",
                 "sha256": "58b2bc04ef01cc494a636c0a5b656a913b9babfb18776f1391480f7fb586777a"},
    "previousDualPlan": V86_PREVIOUS["plan"],
}
V88_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v88-admission-scope-proposal.json",
             "sha256": "def12b829e68c2d5fa9e154d41e8050df311507dc0fdcff54d8a207a580eb0d2"}
V89_RUN = "gc-b6b-20261209T071755Z"
_V89_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T070255Z"
V89_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v89-reviewed.json",
             "sha256": "b008f8b56812ceaa6832b4baf6b79e4482960ef96851960ab742042bb5b24cca"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v89-independent-review.json",
               "sha256": "030c215acaba9c798d06bae2878f8e82d0aedf01951cfc6210bb0ef174d834a8"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V89_RUN}/controller-exit.json",
                   "sha256": "54d118e499ca2a6521bd5f58c91ae25304b115d07b41c493ef9a97d175ef15de"},
    "preflight": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V89_RUN}/preflight-failure.json",
                  "sha256": "098789d584022b3647e600202539a7c1e82234fa17cee25497e1f73284ac4e6c"},
    "preflightManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V89_RUN}/PREFLIGHT_FAILURE.sha256",
                          "sha256": "e1eeb3b040d51376d5e24fe258be317925d81c4c429cdc1ac4658c32aa967ea9"},
    "localQualification": {"path": f"{_V89_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "d7bc9ca424badd15f9a75ff8680826455e0a4fda5da24d39e176cad775a3e2b1"},
    "browserObserver": {"path": f"{_V89_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "573315e5c301fb75ab2e3a94593bfad4780730c524668e4404d4f217c649f6a8"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v89-execution-closeout.json",
                 "sha256": "2944a2ba45aa725d122c635fee20a1e0491ebf8efe222ac2ceb025ad9f3c647d"},
}
V89_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v89-admission-scope-proposal.json",
             "sha256": "7cbbbd965975c837ad3c62002452b95235e9e6f47304ee8cba141d3050bd286b"}
V90_RUN = "gc-b6b-20261209T073502Z"
_V90_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T072002Z"
V90_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v90-reviewed.json",
             "sha256": "886ddd7811a9f247d7053e587a44e045409c7e04373faad93a53b2d2f7d6e66a"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v90-independent-review.json",
               "sha256": "39f592320ce87d23eda4078ccadab46929f0a5cbfb64619c62f05193a74f6687"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V90_RUN}/controller-exit.json",
                   "sha256": "84080f6d52aee6cbc79aa532a39a5e608f5fec68c6a0e19325de1828c7c36bfe"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V90_RUN}/preview-terminal.json",
                 "sha256": "207d7da61511ce53c765e099ef8c087e9dbff808cfd9822be97ab50b901fb9ad"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V90_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "2eeb18464625e865a4856a54082ef2ef9d52b4be9cde0c0894af021d66532964"},
    "stop": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V90_RUN}/runner-stop-observation.json",
             "sha256": "4a4a5a16f6cacb40b64f144c408e335ddcab70b14366968ebe45b732a560ceba"},
    "stopManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V90_RUN}/RUNNER_STOP_OBSERVATION.sha256",
                     "sha256": "f8f9d58839b544578c737e94f849873d913cc1a67e612f72767c3a3c1520a69b"},
    "cancellationObservation": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V90_RUN}/cancellation-observation.json",
                                "sha256": "43113b47513712ea319c464c88eb97edfe007b029b8f54930d67ef7b636951af"},
    "cancellationManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V90_RUN}/CANCELLATION_OBSERVATION.sha256",
                             "sha256": "fe03eed53e6f9ab3071632e3aa735fd9a579202c1266ffb1b65e190521d501bc"},
    "localQualification": {"path": f"{_V90_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "4587459b8449d6dcd19be218764f387229fb9f7e6222135401eb03d1188d2c4b"},
    "browserObserver": {"path": f"{_V90_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "8ba614d520eb58fe16f757a0293282c67ca845c62bce8ba9eaacea0b6b386364"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v90-execution-closeout.json",
                 "sha256": "3e1af1f1af3a3d116795b1f59c2f606b80f2a48fef89cbd555f575a19945cc73"},
}
V90_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v90-admission-scope-proposal.json",
             "sha256": "182d423ce624d32ec7345a32f6c6bf49920a1ea8e32dc9ff2a32a02c429f89bd"}
V91_RUN = "gc-b6b-20261209T075625Z"
_V91_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T074125Z"
V91_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v91-reviewed.json",
             "sha256": "c2fa92bcc9f53a409fb86ec6ef9878d6e32af6aae24f8f0d91a9f6458eb61aa6"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v91-independent-review.json",
               "sha256": "c53827c7002b5c865a26946a73df9eb1a32b306d35cf05861c83ad96fddfb244"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V91_RUN}/controller-exit.json",
                   "sha256": "af40361f83caf2d536d3e6804b3a4b7de7c85eda35df38cfb21bbbe886003907"},
    "preflight": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V91_RUN}/preflight-failure.json",
                  "sha256": "ea623ef8a0bfd37653f518b536a56b69e7a317df4379caf4c7f3ce22464e520f"},
    "preflightManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V91_RUN}/PREFLIGHT_FAILURE.sha256",
                          "sha256": "48bf0084fcb316e00be5397fb6bb2f9cacc5fe95a2538b326c9a2a317aabee28"},
    "localQualification": {"path": f"{_V91_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "51ae5bf51cce5131cf2433cc59e3db96a89d4dc2a56b097195cd025167fd82a4"},
    "browserObserver": {"path": f"{_V91_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "661da10cb25a4e31004a8e6dd357dd0541a13ab629dfff7aed3ea3c9e92c539a"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v91-execution-closeout.json",
                 "sha256": "41f8efa03d1af31efda35f92a95d14c65c0a05d8eb8786381d9f0ad33cdb7cb5"},
}
V91_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v91-admission-scope-proposal.json",
             "sha256": "ccfe4fde56e4ee212e8dfb3793c89a934b0b0c8abb0b0259eda6013dac7369d0"}
V92_RUN = "gc-b6b-20261209T081902Z"
_V92_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T080402Z"
V92_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v92-reviewed.json",
             "sha256": "7d0eae32afc12e6e04b0df6b2ef06635897da4c84f9eec8f9b88de5fbce10183"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v92-independent-review.json",
               "sha256": "20b88bcdbb239f6cbfbe40add2c8ac0e359c60996d402a37f4a5c58d4f5b9662"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V92_RUN}/controller-exit.json",
                   "sha256": "ec02c92f8934720ba023e47138221c3f0dc0d4aa9bda2e101275a9129a5a5180"},
    "localQualification": {"path": f"{_V92_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "8b114665904466f3bc36bac2bd9edd0047b9308d710c260361956fb7aaac283b"},
    "browserObserver": {"path": f"{_V92_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "8db00b12c8e47f42455c86ea016b5eb221185182611c9ef08510aea59bf5e5d1"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v92-execution-closeout.json",
                 "sha256": "9db7909b41c66ad86003c07e3da2b6b573d7ac8c1c9c8678f7a5f7eb4505e96c"},
}
V92_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v92-admission-scope-proposal.json",
             "sha256": "1c38399bc146cd86b9933bdd38836a9fa5d4b615a9a553b50285ed24b1ac317e"}
V93_RUN = "gc-b6b-20261209T083403Z"
_V93_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-{V93_RUN}"
_V93_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T081903Z"
V93_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v93-reviewed.json",
             "sha256": "e561f2ed58eaa7f9622a75cb343537f041a418273ef59251d99dbb88a0e2640a"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v93-independent-review.json",
               "sha256": "bb7f14abfa2e21e8949fbfc5f5b0d0c9e4869483b89c79b16bdaa08db63bc8d3"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V93_RUN}/controller-exit.json",
                   "sha256": "4d9d70c661785431e031e66dfc79ecf3596c49c53ab677a2dae8acd8e9f93b5e"},
    "terminal": {"path": f"{_V93_EVIDENCE}/preview-terminal.json",
                 "sha256": "ebcb0b9f4015e214d36b50238e768fd221bd91d2f9804da8681dc136171f1ab3"},
    "terminalManifest": {"path": f"{_V93_EVIDENCE}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "6110bb0916de5af614fb273c69a7db3bf43ad6f65e085240d2f7eff206e7b464"},
    "graphRefusal": {"path": f"{_V93_EVIDENCE}/graph-refusal.json",
                     "sha256": "9c653a5e2d550e15f9c27f16489e6e781ac7be78a9ea088f349ae3fd465b8d94"},
    "graphManifest": {"path": f"{_V93_EVIDENCE}/GRAPH_REFUSAL.sha256",
                      "sha256": "d192c5ba46372c310004d5fd3ab9eb04e7e8d588a9bb0fa6333987123785537d"},
    "stop": {"path": f"{_V93_EVIDENCE}/runner-stop-observation.json",
             "sha256": "47289298981ea15c4e58d24c5cf6c6be0ba4e5cac917035ab7d1a38f31a0f6f4"},
    "stopManifest": {"path": f"{_V93_EVIDENCE}/RUNNER_STOP_OBSERVATION.sha256",
                     "sha256": "8f8b036902c1d020424386ca39aaad5d61d540a4a733f0a60b49fa8703e10bf6"},
    "localQualification": {"path": f"{_V93_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "d9811bf779e76edc18b89a920cbc4e591cff4d24ab9d5a782486546f40e6a9a1"},
    "browserObserver": {"path": f"{_V93_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "f3d971df91c825e98a58accbf7f3b77ec64c9ab4670b575d3b3c7b58fa20cfb1"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v93-execution-closeout.json",
                 "sha256": "0da273221f568664fcd51a818c8a67d5ec524907331e7f6b0a819b382d497104"},
}
V93_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v93-admission-scope-proposal.json",
             "sha256": "9cd1c1a52ba345297fee367d8151ca37acd33786abb66b1e60de6977d95872c9"}
V94_RUN = "gc-b6b-20261209T085827Z"
_V94_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-{V94_RUN}"
_V94_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T084327Z"
V94_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v94-reviewed.json",
             "sha256": "cbe1c461ca95dc6546e85a422740be2f7a597d3bc3ab1eb3a0c3b6b4459c6c69"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v94-independent-review.json",
               "sha256": "a471de5b5319e41b985103d5b0c3ca1b148556c05d774fece6bd3182fcc82a7b"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V94_RUN}/controller-exit.json",
                   "sha256": "56f107511cf47784a8b54afb4bf2ce708e2e060f2c22aa646fd5b7b23e9a6359"},
    "terminal": {"path": f"{_V94_EVIDENCE}/preview-terminal.json",
                 "sha256": "319c12dd98ccce3b0ca01421b0f0ecdab042fbd6744b646d2ed2ffc6cfaaed0e"},
    "terminalManifest": {"path": f"{_V94_EVIDENCE}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "b326bd5036d797b0028e703227527014b8f844c03c8d8afad78e63c7e9c62af7"},
    "graphRefusal": {"path": f"{_V94_EVIDENCE}/graph-refusal.json",
                     "sha256": "de4861813b3ece8a012ec5ce2afd884d9e7636601c105af0f0feaace3c4d47fc"},
    "graphManifest": {"path": f"{_V94_EVIDENCE}/GRAPH_REFUSAL.sha256",
                      "sha256": "c7c43c2abbcdfeb2bdbfbbc51a5f94a1ddab2d4970fafbb6b87fb7c4f4eb3634"},
    "localQualification": {"path": f"{_V94_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "28b50f8d7cfd645f7e3213d0ab35477ead721db0d40868650a08a54623c129a7"},
    "browserObserver": {"path": f"{_V94_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "b61ba4156ad2e890bd57079ebcdb3088bd83766be9e3c81d72f31a2dc382d88f"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v94-execution-closeout.json",
                 "sha256": "9f221c7c8e88513b973deb8a462cd1ffb3a8adab7f744a96c5643b0faf6e48bb"},
}
V94_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v94-admission-scope-proposal.json",
             "sha256": "a0fdea3376e0668c526e07ab693467d3d18a916ef394ffff49681cc5e6af4d33"}
V95_RUN = "gc-b6b-20261209T093212Z"
_V95_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-{V95_RUN}"
_V95_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T091712Z"
V95_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v95-reviewed.json",
             "sha256": "d4cb662c1134c7d0e0bacf7a4102bc6f3badd8645df5dca228c25ba6306ea0dc"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v95-independent-review.json",
               "sha256": "8c593c7160eabf6a1ff04a04d6c4ad54a4fd66555a646b194e701d06d2be275e"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V95_RUN}/controller-exit.json",
                   "sha256": "b7b5ba59981547a5a03fbc826eaf175abb012b50499cdd1c1637a1cca902a302"},
    "terminal": {"path": f"{_V95_EVIDENCE}/preview-terminal.json",
                 "sha256": "bd31dda119c42672542bc32db468f78f846374d6957e2aa062359cca5de78c50"},
    "terminalManifest": {"path": f"{_V95_EVIDENCE}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "039f945960aa69747e369a01cb485508a83e7011aea936cd968b31ee10e022b9"},
    "localQualification": {"path": f"{_V95_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "4b204b4931365e88d4d0da9d64a7770a7c06eb9f8e1f6ce21f22007675eb274b"},
    "browserObserver": {"path": f"{_V95_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "3fda6896ee4af51faf04bed5b1b6b1003406f1b020486eb46b690089d04ab866"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v95-execution-closeout.json",
                 "sha256": "78d0fccb2eb71f11a54abc179db22aff50a3b653861ae5acc64d9cfae1059a86"},
}
V95_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v95-admission-scope-proposal.json",
             "sha256": "4542ceb854dd2fdc7cdb6f41d7aa5eb37a9e84efb4b5c7c31c56468475bfd305"}
V96_PROVIDER_RECOVERY = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v96-provider-recovery-user-report.json",
                         "sha256": "05a9bf4b955e6a908ec48565256991099aa6046d023591dcef1637d9ac791a66"}
V96_RUN = "gc-b6b-20261209T114642Z"
_V96_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-{V96_RUN}"
_V96_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T113042Z"
V96_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v96-reviewed.json",
             "sha256": "5a1e1c3174779b22e751f1ad044d41358164b73e6f233c497473b16c15cedb6b"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v96-independent-review.json",
               "sha256": "ad64323c7f98e7d6558ef3dc9f50a69868c5795fa2fda3958f5d98c73293d6a0"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V96_RUN}/controller-exit.json",
                   "sha256": "e317959a1c54376b7550fab099ec830c83ef8a0395547c6ab83825e2b9ffb71d"},
    "terminal": {"path": f"{_V96_EVIDENCE}/preview-terminal.json",
                 "sha256": "e9313c87c8a75f531d668f55efdc681f0b88c0de2f3e0086e8fbfa59c7089a9d"},
    "terminalManifest": {"path": f"{_V96_EVIDENCE}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "c073820bc3e75e392449984c7d1f4a97af8bf72b1e2cfab59fa1bb853a766426"},
    "graphRefusal": {"path": f"{_V96_EVIDENCE}/graph-refusal.json",
                     "sha256": "8d9bda24beed0e1f0e1a24e8134382bfb42c41060aef45a7bcada10a82d80886"},
    "graphManifest": {"path": f"{_V96_EVIDENCE}/GRAPH_REFUSAL.sha256",
                      "sha256": "5be4a8b5fe2584631c0e66e76b2cd9176e8e474e1bccf661698f13454e4e6e60"},
    "localQualification": {"path": f"{_V96_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "b9fa0214e094fd15d9abae4fc5baa31fc13a651cff8a32eca17bee20e755a283"},
    "browserObserver": {"path": f"{_V96_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "32982586eea7be8266a91df4f7516c1ccc6d03dad92fc2f4e2c93b4d77c1ac96"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v96-execution-closeout.json",
                 "sha256": "84ba93247ae3a7a088c842597e059f7ce348796c0ea44c55b59dd74983ea66e4"},
}
V96_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v96-admission-scope-proposal.json",
             "sha256": "d0871e35d9bf4de2110263579c06d06d7e952f994bc4f2972fcc2c502c4462dc"}
V96_NODE_ROWS_OFFLINE_CLOSEOUT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v96-node-rows-offline-closeout.json",
                                  "sha256": "1d56033e2978af5fb6909f201a7f1746a3824bfad32bd08c6a013e51badb3fd8"}
_V96_RUNTIME_CONTRACT = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v8"
_V96_RUNTIME_SOURCE_PINS = {
    f"{_V96_RUNTIME_CONTRACT}/{name}" for name in ("freeze.json", "PAYLOAD_MANIFEST.sha256")
} | {
    f"services/local-runtime/navia_runtime/modules/media_companion/comprehension/{name}"
    for name in ("concept_graph.py", "concept_graph_contracts.py")
}
_V95_CONTRACT_ROOTS = tuple(f"docs/active/project/contracts/gc-c3-concept-graph-scoped-v{version}/"
                            for version in (6, 7))
V97_RUN = "gc-b6b-20261209T130616Z"
_V97_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-{V97_RUN}"
_V97_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261209T125416Z"
V97_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v97-reviewed.json",
             "sha256": "a2776b306abc38521344d5f469b1921539bf873048aadb035fb970c261d01f93"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v97-independent-review.json",
               "sha256": "80e4f352b83f89a6f9fef2db87f7663fd5dbdf8001c71715a2633ca105b28629"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V97_RUN}/controller-exit.json",
                   "sha256": "26ae99da05be28ae1a638893a4c92183f6aa06174e4163e9bdaed332bc3569e5"},
    "terminal": {"path": f"{_V97_EVIDENCE}/preview-terminal.json",
                 "sha256": "816778018d36d5adf1b11623fc1143a4f9b8ed7e1d268ee636cc0c56e6f063e7"},
    "terminalManifest": {"path": f"{_V97_EVIDENCE}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "89e7412084c584d2b2e816486441dd598ab5ec7a4663c7d7b3f7467d23c802d7"},
    "graphRefusal": {"path": f"{_V97_EVIDENCE}/graph-refusal.json",
                     "sha256": "43b9ac063adf2462887f939409673d91290c0506719f2b638eb2d966a975caa1"},
    "graphManifest": {"path": f"{_V97_EVIDENCE}/GRAPH_REFUSAL.sha256",
                      "sha256": "d399ccdb0a8f5d1ecb62e6350aef744761281f76a55d6eac0ad770112e062904"},
    "localQualification": {"path": f"{_V97_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "e97321cd22a35aa83586d18f0d10336e45672386401b7d57d3360ab6c124e298"},
    "browserObserver": {"path": f"{_V97_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "9748ed7b4134a462b08e33ae22c8afb2a77df2b34b34aa5f08370ecd99213e16"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v97-execution-closeout.json",
                 "sha256": "3008ec6371f6890a2b3b66094b53053fda4eff03b1d77373bd9a079562a2128c"},
}
V97_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-after-v97-admission-scope-proposal.json",
             "sha256": "9c65989f79c8425e0e0ca7a3ab69495a6f54fcd528d0423b9f47d6474ab59037"}
V98_LAYOUT_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v98-layout-proof-scope.md",
                    "sha256": "8e417214c47812538c8c9e4beaa5cd8faf7f5b5cad53bdd7b0b1f7297779cda3"}
V98_LAYOUT_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v98-layout-proof-approval.json",
                       "sha256": "ece28f3345061891dcc024827a0d9cabaa548f8fe0218d7684b694fb3bec5fe8"}
V98_LAYOUT_CLOSEOUT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v98-execution-closeout.json",
                       "sha256": "de988d45392e8450d6a0f8994fc2103f61c3e67c4f3c14ef698d31ce2435677a"}
V98_RUN = "gc-b6b-20261210T055113Z"
_V98_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-{V98_RUN}"
_V98_LOCAL_EVIDENCE = f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-gc-b6b-20261210T053913Z"
V98_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v98-reviewed.json",
             "sha256": "1d1224dfb2e3a75f1165c193d3758ffe4e81097ad8bfa145c2ab578571aea7f3"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v98-independent-review.json",
               "sha256": "2c14aa72fe5b8494fb815727a01e3155a4177737be5948be3069e34e426a0d10"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V98_RUN}/controller-exit.json",
                   "sha256": "1ded7976f2dc6a6fc6f7c6772d8170827baa91597bd314f3edcae7906e2eec83"},
    "terminal": {"path": f"{_V98_EVIDENCE}/preview-terminal.json",
                 "sha256": "b654a80310c48a59d9b2a453df48f4afddde1c8dad3086181ab30a913147c36d"},
    "terminalManifest": {"path": f"{_V98_EVIDENCE}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "34a046b7f26ed490f05e6d010dffc1cdfc06375ba219d97dcd99a91ae886de04"},
    "localQualification": {"path": f"{_V98_LOCAL_EVIDENCE}/qualification.json",
                           "sha256": "f8a511f56c2c157854e992f85e99a784dd6b2e366b6b7974eb6e5126b21e84b9"},
    "browserObserver": {"path": f"{_V98_LOCAL_EVIDENCE}/browser-observer.json",
                        "sha256": "6e674564b667005385ecee188fa9a359d042e8b5e5ed9219d3ae55926ae236e8"},
    "closeout": V98_LAYOUT_CLOSEOUT,
}
V98_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v98-layout-offline-closeout.json",
             "sha256": "f420b4fb5a8398e84b43c2504908ced355cffeb3f428a413e146049239635548"}
V98_BEHAVIOR_PINS = {"scripts/stage_b_b5_3/lib/human_preview.mjs", "scripts/stage_b_b5_3/test/human_preview.node-test.mjs"}
V99_PREVIOUS = {
    "plan": {"path":"docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v99-reviewed.json","sha256":"f6a33104964eeef1290fa6bd14b7f7c4a48534e813ee7c0e0a7bd8cb5cd91aba"},
    "review": {"path":"docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v99-independent-review.json","sha256":"dec88509fdf88dda42ef74e33ccb15ad72ec43461e148bd65e8a30196b94f512"},
    "controller": {"path":"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261210T063227Z/controller-exit.json","sha256":"4c50b39d4bc7696c37fb3a77ade36e27674201676f419409f264aace4f5c8447"},
    "terminalManifest": {"path":"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261210T063227Z/PAYLOAD_MANIFEST.sha256","sha256":"c289ddac40999acc9ee83455ca1a4338bcf51cb06d4291a06b5c84be7146a955"},
    "graphRefusal": {"path":"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261210T063227Z/graph-refusal.json","sha256":"7edb627beff6b2b2fd44b596376c14cc070eb52942be43d820b816848c28a896"},
    "graphManifest": {"path":"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261210T063227Z/GRAPH_REFUSAL.sha256","sha256":"2d89f34b8ad0d4d62bc51e0a39a6534b75f65d0422d9200143f9c10cd6f72c83"},
    "terminal": {"path":"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261210T063227Z/preview-terminal.json","sha256":"e86da1bddbef76987e74ee3819e5169b00454b8be03c79dcd73414c5293acd9a"},
    "localQualification": {"path":"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261210T062627Z/qualification.json","sha256":"6b76b6a7e59698e411726705763ccb6d16ed74a45893d954abb353807da4355a"},
    "closeout": {"path":"docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v99-execution-closeout.json","sha256":"3e6a2e02c8a1bead953235ccf6eb683c4b9c7ba5caeb53d9eda813788756fb99"},
    "browserObserver": {"path":"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261210T062627Z/browser-observer.json","sha256":"d1e3368f8c4f477c2601906ca7a51b7ba612a237a54c2788c93c40742a86bca0"},
}
V99_B_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v99-strict-and-dual-decision.md"
V99_B_APPROVAL = {"path": "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v99-conditional-approval.json",
                  "sha256": "aee3655701d60c43549ffec3ee0aa7fa16b7cc75babf94e20a358bab539ee8e6"}
V99_STRICT_SOURCE = "services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py"
V100_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v100-execution-pin-and-admission.md"
V100_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v100-conditional-approval.json",
                 "sha256": "3bf4a193a1d63723bef69bb7af7b321ebeeb631038f6349e248e75c80863a0a5"}
V100_RUN = "gc-b6b-20261210T085210Z"
V101_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v101-first-failure.md"
V101_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v101-offline-approval.json",
                 "sha256": "159f0c162db23f6bf16517dc7f0d44e95a9805aadf12a286dca93b84ed13165b"}
V101_ADMISSION_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-after-v101-admission-request.md"
V102_CAUSAL_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v102-source-change.md"
V102_OBSERVED_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-after-v102-observed-candidate.md"
V102_OBSERVED_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v102-observed-approval.json",
                           "sha256": "de33ac7be75111e5e847e4802641193e074000a3d576984fee3f024cf4247e56"}
V102_CAUSAL_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v102-causal-approval.json",
                        "sha256": "cb4bb6ca47473542d00442391b67a639e55ca534ca01ca19d1a5e1a1b1a92132"}
V101_ADMISSION_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v101-conditional-approval.json",
                           "sha256": "a2389710cdc891155b0223a8e281d80042b31925d54ca313d9993f883901891f"}
V100_LOCAL_RUN = "gc-b6b-20261210T084450Z"
V100_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v100-reviewed.json",
             "sha256": "d01cf8b8d26320ba26d01147bcaa994b5b87d128ec1f558d3887d9a216d1973b"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v100-independent-review.json",
               "sha256": "93fd2d2bc50e02040192afbe6c95e8d56b79823e935f8ec58ce15539811a3232"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V100_RUN}/controller-exit.json",
                   "sha256": "23c241678356da35a7411dcc5e8adc320008396423a0d9a70e973be5aa33ba53"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V100_LOCAL_RUN}/qualification.json",
                           "sha256": "bd1aae30c9205e3aa1d052ac840cc0765e67418358d114721cda20d0c8696ec0"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V100_LOCAL_RUN}/browser-observer.json",
                        "sha256": "27032d003d47473bc29e2cf1c89a9d9cb9f25c11ca2d43e47b5702ab557d3845"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v100-execution-closeout.json",
                 "sha256": "f40590e816384118bca14af9c805b1be35c8bd45dceb89fb6dd3a9ffbd8b3135"},
}
V100_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v101-execution-pin-proof.json"
V100_REVIEW_ONLY_TEST = "services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py"
V101_RUN = "gc-b6b-20261210T093139Z"
V101_LOCAL_RUN = "gc-b6b-20261210T092519Z"
V101_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v101-reviewed.json",
             "sha256": "993bbc3c66ed17356cb1216d885753b7c6702307748f25a8bc65a592da86f2db"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v101-independent-review.json",
               "sha256": "1b797632eec5b7fd7767a5579e784e1df0eef68efa079aa6b60827cb2fd6aff5"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V101_RUN}/controller-exit.json",
                   "sha256": "3d2267c52fb28b984a70ce9eb2b559f755ec30199d6bd07a3caaa3cd21c088ea"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V101_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "2aec2893c9c18fd7179be0d67cf95f284fa98b74556e3618d039c0780b2a0f1f"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V101_RUN}/preview-terminal.json",
                 "sha256": "ea565f3b489624eec1b4fccb5ede38d6618e3fc0d6e31de273fdd61673e48772"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v101-execution-closeout.json",
                 "sha256": "09b178e86441ddcb8ed53416c91c77cb95896009c224d275fb7be9888f87cfe7"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V101_LOCAL_RUN}/qualification.json",
                           "sha256": "47ec7c690748c199aee72de90d3c73e6274f9d2f92e8b0f8320aee2bfe3643bb"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V101_LOCAL_RUN}/browser-observer.json",
                        "sha256": "4846c92cc707c6fdd5b413ca68ea4ba36c11a5ea98cf30006f5e3b897babd72e"},
}
V101_OFFLINE_RESULT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v101-offline-result.json",
                       "sha256": "fc151352fa1a7f6ee674e3775b6c9cf711c568a5f3e829ce86f039159b31768f"}
V101_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v102-execution-pin-proof.json"
V102_RUN = "gc-b6b-20261210T105215Z"
V102_LOCAL_RUN = "gc-b6b-20261210T104555Z"
V102_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v102-reviewed.json",
             "sha256": "ae8332c07b1fd1680290e3f3e03a2eb319ee81b8d2aab4473589ab8bbb86f321"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v102-independent-review.json",
               "sha256": "5531f70957786e5fb69c251fab90756c1048386d696a9fd075bfd8e91e778fc5"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V102_RUN}/controller-exit.json",
                   "sha256": "b50adfad929ae5a3e66273f75f6e010a497cef5d557b700855e33ab67ebb77bb"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V102_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "b7e4fcf5f68582dbddb61e09d29163c5b536cec552fb56c4f35fdb300ac83b8e"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V102_RUN}/preview-terminal.json",
                 "sha256": "61225462aedff209ccb2073455edd5b04caa975ed7a591ab9a1658be9c86a69d"},
    "cancellationObservation": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V102_RUN}/cancellation-observation.json",
                                "sha256": "60e93bec30bd723880c1736829ae725b921f32a91d879968e10e4e397f963233"},
    "cancellationManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V102_RUN}/CANCELLATION_OBSERVATION.sha256",
                             "sha256": "80a392f4908eda829b8ea311bbbf4fff3945c1b9eb8f35a1e2f1438977c20d3e"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v102-execution-closeout.json",
                 "sha256": "950d5ac3f631ef4d432225ad883c8e15b80333bf981195e2219c039fce6f7eee"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V102_LOCAL_RUN}/qualification.json",
                           "sha256": "375cd51b369f4f319201631a9614b80655c0938a9211a1cb6c586218667dfe5f"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V102_LOCAL_RUN}/browser-observer.json",
                        "sha256": "a6aae2288a9ffec049ebbdb2f96efe55d9a80fa40ae7dbded177cd18d6087549"},
}
V102_CAUSAL_RESULT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v102-causal-result.json",
                     "sha256": "c831fcee9b4a8f2e023f18c9c648e1fcc848181deb2574a0f0f1ccaa6323966d"}
V102_BUILD_REVIEW = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v102-build-review.json",
                     "sha256": "f14605d8134dd02027282a315225474a8832a65e5bfac90419fe5272d28786c9"}
V102_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v103-execution-pin-proof.json"
V103_RUN = "gc-b6b-20261211T035404Z"
V103_LOCAL_RUN = "gc-b6b-20261211T034744Z"
V103_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v103-reviewed.json",
             "sha256": "b4fb80eeb05d019639467e72ae45c07c96104c8d4d06f4486e0756e2589bf109"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v103-independent-review.json",
               "sha256": "36559130f039d8c92accd6174cae35f0da8728e198544d7c9f2b38ba3efa17f5"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V103_RUN}/controller-exit.json",
                   "sha256": "17c98eaf651b26ec6916564c505cc5429851bb070c80abbca0a4ae578bba0c58"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V103_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "0ed775be3bb35134af138f3e2a8f9ca48b34735b7f9342483d99dc375ac77a41"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V103_RUN}/preview-terminal.json",
                 "sha256": "2bfd1ec84bf0d161a9c5e6a813a7a0f15e093c47c466b3ef60ce83452db5433f"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v103-execution-closeout.json",
                 "sha256": "3a6a06dadfd7bd991dae2effada7ecec33f0a9ed6251a8d2cb645e9ff8522c9e"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V103_LOCAL_RUN}/qualification.json",
                           "sha256": "92201111d59dfc13294b7d918b82417cdc3b5bbaf37201104b84bfa12cf775ad"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V103_LOCAL_RUN}/browser-observer.json",
                        "sha256": "632f9e717147fdcd10a38c9db5fcfb3854de39b20218832d5af2aba0d9852942"},
}
V103_BUILD_REVIEW = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v103-build-review.json",
                     "sha256": "8ebbe82a9846422296043b7d1d978223cc6c98c7d398837ca2db24e09c2d15d4"}
V103_SECONDARY_OFFLINE_RESULT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v103-secondary-offline-result.json",
                                 "sha256": "77c7505ce478f1b670b026dd3ac756a1fdc4d21da49deb600f09ae4c9b29e022"}
V103_ADMISSION_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-after-v103-admission-request.md"
V103_ADMISSION_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v103-admission-approval.json",
                           "sha256": "88b8894ed82c67f33d6ebda6d7d6ff252cedf3f1dfcc1405bd3401c4183fb8f2"}
V103_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v104-execution-pin-proof.json"
V104_RUN = "gc-b6b-20261211T045932Z"
V104_LOCAL_RUN = "gc-b6b-20261211T045312Z"
V104_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v104-reviewed.json",
             "sha256": "e2b8f22409981ef1aec27b081ebaf828bca536f0b3b472d6fd8acebe48f38259"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v104-independent-review.json",
               "sha256": "f4296934de2b16331c7d9827b63fece3d1dd69a035b4c8e6eeae823e7a35f951"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V104_RUN}/controller-exit.json",
                   "sha256": "e6aba1688cbccb9e148b503a95feca01a10183a0e30da61199438e30fb8faaa5"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V104_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "3aa9bbb9f0f039291b03abe7adaff6f5d7b585d27bc25c95b108126c9e13db52"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V104_RUN}/preview-terminal.json",
                 "sha256": "d4a2728f7a75df0835a4720bbf576f23ce89ecf63adc0e6f01ed0d60a68cfdde"},
    "closeout": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v104-execution-closeout.json",
                 "sha256": "702294e930fbe4392f6deded6582390842771b34c3c6119d5826ed5c0c9b43c9"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V104_LOCAL_RUN}/qualification.json",
                           "sha256": "5bb5b3aa6b357240c77c1c7059f9bc70d2a1fe1dd93b9e9775621ba0b9b234de"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V104_LOCAL_RUN}/browser-observer.json",
                        "sha256": "9dca341c296b6c674b38ac502c48ff3d016ab1e9c8eb0518f43ceeb589db2310"},
}
V104_BUILD_REVIEW = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v104-build-review-r2.json",
                     "sha256": "6a9fc253b92ce2804a999b99e331b2874c9e591798f93e55d1b1cf4bc1836332"}
V104_EXECUTED_INTENT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v104-execution-intent-r2.json",
                        "sha256": "3037195de30171929a09e61fd45ec34c231a5a7b96dd7a3dd4bc5b4da44839be"}
V104_QUALIFICATION_OFFLINE_RESULT = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v104-qualification-offline-result.json",
    "sha256": "d644b66f55e3999bd3b67895e9669f33fa9e2cec3f553d2d04892a6a6f28277f",
}
V104_ADMISSION_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-after-v104-admission-request.md"
V104_ADMISSION_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v104-admission-approval.json",
                          "sha256": "f73f4958618423c7a3de9191f15dbea3f5c6ab4a1b189d7da9f873af7578ea2a"}
V104_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v105-execution-pin-proof.json"
V105_REQUEST_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-after-v105-admission-request.md"
V105_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v105-admission-approval.json",
              "sha256": "4e665e89c0db1bfcf764baf1481e2a620037c64e9232522acff4a38023503b38"}
V105_CLOSEOUT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v105-local-only-closeout.json",
                "sha256": "998e5025210f47c01e8b2af5eb1e0fb70566544c5ea24fa1e7a5c745a18c2744"}
V105_BUILD_REVIEW = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v105-build-review.json",
                    "sha256": "9261a4c88c9478d548eac11870760bd2c248c4a8d66ebb6ede64f5da0afc548c"}
V105_SPENT_ADMISSION_SHA256 = "64337de970607550ced3a73ae70f548d53526cf601e658b8cb53e6e6ca45e446"
V105_SNAPSHOT_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v106-execution-pin-proof.json"
V105_STATIC_PROJECTION_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v106-dual-static-projection.json"
V104_CONTROL_KEYS = ("v104PreviewCloseout", "postV104QualificationOfflineResult", "postV104AdmissionApproval",
                     "v99StrictQualification", "v104SnapshotPinProof")
V105_CONTROL_KEYS = (*V104_CONTROL_KEYS, "v105LocalOnlyCloseout", "postV105AdmissionApproval", "v105SnapshotPinProof")
V104_QUALIFICATION_EXECUTION_PINS = (
    "scripts/stage_b_b5_3/lib/secondary_qualification.mjs",
    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py",
)
V103_SECONDARY_EXECUTION_PINS = ("scripts/stage_b_b5_3/lib/human_preview.mjs",
                                "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
                                "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs")
V102_OBSERVED_EXECUTION_PINS = ("scripts/stage_b_b5_3/lib/stage_a_causal_trace.mjs",
                               "scripts/stage_b_b5_3/run_one_bvid.mjs")
V101_DIAGNOSTIC_PINS = ("scripts/stage_b_b5_3/lib/human_preview.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs",
                        "scripts/stage_b_b5_3/test/human_preview.node-test.mjs")
STRICT_REVIEWED_OWNERS = (V99_STRICT_SOURCE, "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs",
                          "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
                          "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs")
V99_B_SYNTHETIC_GATE = "post_v99_strict_synthetic"
V107_SYNTHETIC_GATE = "v107_strict_synthetic"
V107_ENDPOINT_APPROVAL = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v106-endpoint-approval.json",
                          "sha256": "ca5c293ffff70d856f4663fbf2703de8bb0fae9ccac8818237f9190bb8dcc692"}
V106_CLOSEOUT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v106-execution-closeout.json",
                 "sha256": "ba68d5846c20720ffaf873c4c89afbdcfbb731ebc1ed2f51c293a8cea0579f4a"}
V106_ENDPOINT_APPROVAL = V107_ENDPOINT_APPROVAL
V106_SCOPE = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v106-admission-approval.json",
              "sha256": "2fc8fb4c614b03737e84feda6beeae7d4658aca1409d6009643c24a39634c5e8"}
V106_RUN = "gc-b6b-20261211T070852Z"
V106_LOCAL_RUN = "gc-b6b-20261211T065932Z"
V106_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v106-reviewed.json",
             "sha256": "1d4cbbb2c153e4ec5888d564e39058f7854c0d4ec81f3c1b8069d3e32648dd95"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v106-independent-review.json",
               "sha256": "fb100052b3f658ab21ae4190b49b7ae2597450007c47119167ce1c3ffe1bab51"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V106_RUN}/controller-exit.json",
                   "sha256": "39b2149f84e4bf6d7aa5689d9bdb7d313ec15be64a94ac51c650d0abdf8a5f8e"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V106_RUN}/preview-terminal.json",
                 "sha256": "3949e4fe6d2837bb8e809fb81328e0ace10f5e0b0866dd1ff2c2aac30c02a476"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V106_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "6beb7dc34e51675b29ec4d15398710d1845406226ba7a58d04232754bd88770b"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V106_LOCAL_RUN}/qualification.json",
                           "sha256": "e5d80c97c603de92c040dc574e3c540a5e97b1c2f0e822dbf399a2b5fc8821c2"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V106_LOCAL_RUN}/browser-observer.json",
                        "sha256": "0ce7f2f104782180fdc81a67205d0af9decf9d5c039d627664c25e7255e664e6"},
    "closeout": V106_CLOSEOUT,
}
V106_BUILD_REVIEW = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v106-build-review.json",
                     "sha256": "a291973c91365af0b88ae9c72ec92cad5272578cda9b39251ab1a83817f00e31"}
V106_EXECUTED_INTENT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v106-execution-intent.json",
                       "sha256": "9065f021d606fa174754e5e566ed046a94f4de5d4d65c39a58c824a79ac78ba1"}
V106_SNAPSHOT_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v107-execution-pin-proof.json"
V106_STATIC_PROJECTION_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v107-dual-static-projection.json"
V106_STATIC_ADMISSION_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v107-dual-static-admission.json"
V106_CONTROL_KEYS = ("v106PreviewCloseout", "postV106AdmissionApproval", "v99StrictQualification",
                     "v107StrictQualification", "v106SnapshotPinProof")
V107_COMBINED_SCOPE = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v107-combined-admission-request.md",
    "sha256": "30720dd3404443f112d027ccbf7974d2935187286ecb720e8d3650805db46871",
}
V107_COMBINED_APPROVAL_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-post-v107-combined-approval.json"
V107_COMBINED_APPROVAL = {"path": V107_COMBINED_APPROVAL_PATH,
                         "sha256": "0843544c751d77a789729d96f107edd96c031efc6b2b4b3781a11490c7634b1b"}
V107_CLOSEOUT = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-v107-execution-closeout.json",
    "sha256": "270bc478a26b8030ca459a503659a28a59fc50779518d8e7f89809a1201caafc",
}
V107_STRICT_QUALIFICATION = {
    "path": f"{_PREVIEW_EVIDENCE}/hpreview-v107-strict-synthetic-20261211T074157Z/qualification.json",
    "sha256": "5a5c6bb2ff4c903d416a6805e44af4ad9aa544b118b461839ba41889a7baa911",
}
V107_HARNESS_FILES = (
    "scripts/stage_b_b5_3/run_one_bvid.mjs",
    "scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs",
    "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
    "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs",
    "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
)
V107_TEST_FILES = (
    "scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs",
    "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
)
V107_VALIDATOR_FILES = ("scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py")
V107_OFFLINE_CONTROL_KEYS = ("postV107AdmissionApproval", "v107PreviewCloseout", "v107StrictQualification")
V107_OFFLINE_PROJECTION_FIELDS = (
    "correctionScope", "correctionScopeSha256", "userDecisionPath", "userDecisionSha256",
    "consumedOperation", "spentOperationPlanSha256", "allowedHarnessFiles", "allowedTestFiles",
    "allowedProductFiles", "allowedGovernanceFiles", "harnessSourceChangesAllowed",
    "productSourceChangesAllowed", "testFixtureChangesAllowed", "localSyntheticTestsAllowed",
    "semanticReviewAllowed", "privateToolImplementationAllowed", "installationAllowed",
    "claudeDispatchAllowed", "automaticTakeoverAllowed",
)
V107_OFFLINE_ACTIVE_FIELDS = (
    "previewStandingAuthority", "standingLocalQualificationAdmission", "previewOperationBinding",
    "strictGraphRouting", "diagnosticAdmission", "v107SyntheticAdmission", "operationPlanPath",
    "operationRunId", "operationAuthorizationId", "operationReviewPath", "postV79Admission",
    "standingAttempt", "browserQualification", "browserObserver", "postV107StaticAdmission", "graphDelegation",
)
V107_LEGACY_PREVIEW_BINDING = {
    "operationProfile": "risk_v1",
    "operationPlanPath": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v52-reviewed.json",
    "operationPlanSha256": "b2c14da39c699ffe0d23d330f332126633348509503c9388d48d9428e2bc800",
    "operationReviewPath": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v52-independent-review.json",
    "operationReviewSha256": "afa5e482324354ee8057fd37c305b5cfff15d21c396ed945be5b3475731ae48e",
    "operationRunId": "gc-b6b-20261204T083500Z",
    "operationAuthorizationId": "authorization-hpreview-c3b-20261204T083500Z",
}
V108_OFFLINE_GATE_ID = "STAGE-C-HPREVIEW-POST-V108-SOURCE-PROOF"
V108_OFFLINE_SCOPE = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-source-proof-workcard.md",
    "sha256": "977b10448cc80b56de2044fa8c0223921a4e9effbe6a084f85723a913087977b",
}
V108_OFFLINE_REGISTRATION = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-source-proof-registration.json",
    "sha256": "9f86121a592fcc4020bab225274ecf13788a51247f7e9dcc36d2d2af5f5311ff",
}
V108_ORDER6_TRANSPORT_SCOPE = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-transport-workcard.md",
    "sha256": "ee05bc5115b781e5446b592d8645e413eb6719aa55fc07b880ec5aa5ec940195",
}
V108_ORDER6_TRANSPORT_REGISTRATION = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-transport-registration.json",
    "sha256": "ade7e1965696f92e00026b9c7bed5bb881b8d7bed3878911b29a19351bbe2365",
}
ORDER6_LOCAL_GATE_ID = "STAGE-C-HPREVIEW-POST-V108-ORDER6-LOCAL-QUALIFICATION"
ORDER6_LOCAL_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-local-qualification"
ORDER6_LOCAL_PLAN_PATH = f"{ORDER6_LOCAL_PREFIX}-plan.json"
ORDER6_LOCAL_REVIEW_PATH = f"{ORDER6_LOCAL_PREFIX}-review.json"
ORDER6_LOCAL_REGISTRATION = {
    "path": f"{ORDER6_LOCAL_PREFIX}-registration.json",
    "sha256": "9054708b89f8599504319e9902c78789f0e42216e99be7a237ac0c2e7380a581",
}
ORDER6_LOCAL_SUPERVISOR = "scripts/stage_b_b5_3/order6_local_qualification.py"
ORDER6_LOCAL_REF_KEYS = ("order6LocalQualification", "order6LocalQualificationReview")
ORDER6_READONLY_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-READONLY-FIXTURE-QUALIFICATION"
ORDER6_READONLY_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-readonly-fixture"
ORDER6_READONLY_REGISTRATION = {
    "path": f"{ORDER6_READONLY_PREFIX}-registration.json",
    "sha256": "2486fbd605f796db7d0a75cc2b9814709ba650c9fc35b52a715b43f725c171cd",
}
ORDER6_READONLY_REF_KEYS = ("order6ReadonlyFixtureQualification", "order6ReadonlyFixtureQualificationReview")
ORDER6_RUNTIME_READY_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-RUNTIME-READY-QUALIFICATION"
ORDER6_RUNTIME_READY_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-runtime-ready-qualification"
ORDER6_RUNTIME_READY_REGISTRATION = {
    "path": f"{ORDER6_RUNTIME_READY_PREFIX}-registration.json",
    "sha256": "1a40162e887ba2e92ffc640cd8a2d6600f3176bb3d7b1b3574eea65483aef040",
}
ORDER6_RUNTIME_READY_REF_KEYS = ("order6RuntimeReadyQualification", "order6RuntimeReadyQualificationReview")
ORDER6_QUALIFICATION_REFS = {
    ORDER6_LOCAL_GATE_ID: ORDER6_LOCAL_REF_KEYS,
    ORDER6_READONLY_GATE_ID: ORDER6_READONLY_REF_KEYS,
    ORDER6_RUNTIME_READY_GATE_ID: ORDER6_RUNTIME_READY_REF_KEYS,
}
ORDER6_LOCAL_PREDECESSOR_KEY = "postV108Order6LocalQualificationCloseout"
ORDER6_LOCAL_PREDECESSOR = {
    "status": "consumed_local_qualification_refused",
    "runId": "hpreview-o6-local-20261212T121051Z",
    "plan": {"path": ORDER6_LOCAL_PLAN_PATH,
             "sha256": "d7088f80b32be7ace958a9792e6fd9066b52a832dce9868da54397362027aed9"},
    "review": {"path": ORDER6_LOCAL_REVIEW_PATH,
               "sha256": "733bd5b71782fe0920dae6d6c450ea02bd4223ba832f27d3b0c4fdf40ecb321e"},
    "debit": {"path": f"{ORDER6_LOCAL_PREFIX}-debit.json",
              "sha256": "934d976ce0c281130593e9b950de3985590f717899adc9edbb0d5df4bd43b2ec"},
    "result": {"path": f"{ORDER6_LOCAL_PREFIX}-result.json",
               "sha256": "f802b5b9661387452972c330dc6fc64fc640a301a155381eb24883edf91ee0f5"},
    "qualificationPassed": False,
    "ownedRootRemoved": False,
    "retryAllowed": False,
    "activatesAnyOperation": False,
}
ORDER6_READONLY_CLOSEOUT_KEY = "order6ReadonlyFixtureQualificationCloseout"
ORDER6_READONLY_CLOSEOUT = {
    "status": "consumed_local_qualification_refused_runtime",
    "runId": "hpreview-o6-readonly-fixture-20261212T130051Z",
    "plan": {"path": f"{ORDER6_READONLY_PREFIX}-plan.json",
             "sha256": "4011aa8d474b230310ab7fe2ce0f75cf7ad8b45873700a913bcbb8cbeaaebdf8"},
    "review": {"path": f"{ORDER6_READONLY_PREFIX}-review.json",
               "sha256": "ca61d716f6a06d3475d5fa10cbe1d03cb09cb3bc2c5d7f4a92aa922980e62c1b"},
    "debit": {"path": f"{ORDER6_READONLY_PREFIX}-debit.json",
              "sha256": "fca534d53ad770d410bdc03f969146fef86e7d8e2c95a1f12afbe23f775a07ee"},
    "result": {"path": f"{ORDER6_READONLY_PREFIX}-result.json",
               "sha256": "9b00dfb1b42377668306796b5be19c7d500de9ed258aedc58261d60b7ddc783e"},
    "qualificationPassed": False,
    "ownedRootRemoved": True,
    "retryAllowed": False,
    "activatesAnyOperation": False,
}
ORDER6_RUNTIME_STARTUP_CLOSEOUT_KEY = "order6RuntimeStartupOfflineCloseout"
ORDER6_RUNTIME_STARTUP_CLOSEOUT = {
    "status": "offline_verified_new_chromium_qualification_missing",
    "registration": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-runtime-startup-registration.json",
                     "sha256": "c94a6c312db30a16e248a5ec9b520cc40fe3536349945e5086563772991b51db"},
    "result": {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-runtime-startup-result.json",
               "sha256": "6bb63d6a0de8fc0ce38d12ce7ae6c2a6bce139201851c54984a3f5e4e428e7b7"},
    "activatesAnyOperation": False,
}
ORDER6_QUALIFICATION_RECORDS = {
    ORDER6_LOCAL_GATE_ID: (ORDER6_LOCAL_PREFIX, ORDER6_LOCAL_REGISTRATION, ORDER6_LOCAL_PREDECESSOR_KEY),
    ORDER6_READONLY_GATE_ID: (ORDER6_READONLY_PREFIX, ORDER6_READONLY_REGISTRATION, ORDER6_READONLY_CLOSEOUT_KEY),
    ORDER6_RUNTIME_READY_GATE_ID: (
        ORDER6_RUNTIME_READY_PREFIX, ORDER6_RUNTIME_READY_REGISTRATION, "order6RuntimeReadyQualificationCloseout"),
}
ORDER6_RUNTIME_READY_HISTORY_KEYS = (
    ORDER6_LOCAL_PREDECESSOR_KEY, ORDER6_READONLY_CLOSEOUT_KEY, ORDER6_RUNTIME_STARTUP_CLOSEOUT_KEY,
)
V108_OFFLINE_PROFILES = (
    ("postV108OfflineRegistration", V108_OFFLINE_GATE_ID, V108_OFFLINE_SCOPE, V108_OFFLINE_REGISTRATION),
    ("postV108Order6TransportRegistration", "STAGE-C-HPREVIEW-POST-V108-ORDER6-TRANSPORT",
     V108_ORDER6_TRANSPORT_SCOPE, V108_ORDER6_TRANSPORT_REGISTRATION),
    ("postV108Order6FormalBindingRegistration", "STAGE-C-HPREVIEW-POST-V108-ORDER6-FORMAL-BINDING",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-formal-binding-workcard.md",
      "sha256": "5029d610b25a9297e7989a058dbbb0af2f21551f87f4bef22d3fe64b8059bc76"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-formal-binding-registration.json",
      "sha256": "ae1623613dc5398c7c0ce320de764b0a30d4a47b91ae66cbd9f453c2995fb8da"}),
    ("postV108Order6SelectionHandoffRegistration", "STAGE-C-HPREVIEW-POST-V108-ORDER6-SELECTION-HANDOFF",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-selection-handoff-workcard.md",
      "sha256": "810da395267d12e130cb310131398dd6fc482f70a54d2e448634010a4c7cf2a3"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-selection-handoff-registration.json",
      "sha256": "8765ecd38620d992c8545f8e56d0a88cefafe2d208e92a4d720befa9108459ab"}),
    ("postV108Order6DiagnosticOfflineRegistration", "STAGE-C-HPREVIEW-POST-V108-ORDER6-DIAGNOSTIC-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-diagnostic-admission-proposal.md",
      "sha256": "dd83d3daf00dcbde67758885255c17b2d6c9bdaf97e9633f114838cb81ca1499"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-diagnostic-admission-registration.json",
      "sha256": "b93dbbcfdc3e5620df731ab0469864c444ef65dfeef315999464510ae29d0ff6"}),
    ("postV108Order6ControllerOfflineRegistration", "STAGE-C-HPREVIEW-POST-V108-ORDER6-CONTROLLER-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-controller-workcard.md",
      "sha256": "de2f9416cf92e0e9b79239a16ed6113e4085c301c96c8a8f8532aef902362741"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-controller-registration.json",
      "sha256": "4086002af0e64aa956df36fd153dc44688974ae5cac0a380deca15da09419892"}),
    ("postV108Order6LocalQualificationOfflineRegistration", "STAGE-C-HPREVIEW-POST-V108-ORDER6-LOCAL-QUALIFICATION-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-order6-local-qualification-workcard.md",
      "sha256": "242ce1ac5539d0f001bf3ac97beea9aeba2f295d1091b70770ab0554652d7c3f"},
     ORDER6_LOCAL_REGISTRATION),
    ("order6ReadonlyFixtureOfflineRegistration", "STAGE-C-HPREVIEW-ORDER6-READONLY-FIXTURE-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-readonly-fixture-correction.md",
      "sha256": "ac868cdce4bb7d12918232de1ee58a2905ec5ac418a7b724d536582e6892e8f9"},
     ORDER6_READONLY_REGISTRATION),
    ("order6RuntimeStartupOfflineRegistration", "STAGE-C-HPREVIEW-ORDER6-RUNTIME-STARTUP-OFFLINE",
     {"path": "docs/active/project/design/v3-next-goal.md",
      "sha256": "6d5e763e0215cfccbc1477e5434311ba28f6e50eb064c7bc11a6ad7fc10beaa2"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-runtime-startup-registration.json",
      "sha256": "c94a6c312db30a16e248a5ec9b520cc40fe3536349945e5086563772991b51db"}),
    ("order6RuntimeReadyQualificationOfflineRegistration", "STAGE-C-HPREVIEW-ORDER6-RUNTIME-READY-QUALIFICATION-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-runtime-ready-qualification-proposal.md",
      "sha256": "bf47a1df0017f9a5e0437c95633d666f4ae5ae1f9d40114b4a5ef291fb1d4e1c"},
     ORDER6_RUNTIME_READY_REGISTRATION),
    ("order6RealTransportOfflineRegistration", "STAGE-C-HPREVIEW-ORDER6-REAL-TRANSPORT-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-real-transport-next-admission.md",
      "sha256": "476fc286ba3da8ccd58d16b6ea15b00f945d88b2ac49de0904a245f91421dac8"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-real-transport-offline-registration.json",
      "sha256": "0816a61a9e785d6241443f20651cc1b1036e8a0169bb102b6c56f31fcec87235"}),
    ("order6SharedEgressOfflineRegistration", "STAGE-C-HPREVIEW-ORDER6-SHARED-EGRESS-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-shared-egress-workcard.md",
      "sha256": "ed15f1019437e5f55b88b52182d1c276221d7835abe18b230e47113ead2782f4"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-shared-egress-registration.json",
      "sha256": "6ef391e3a5e215800cacae5ff4d8408ac31b478f8aa05fa921f8f370fe2b43ee"}),
    ("order6SharedEgressLiveOfflineRegistration", "STAGE-C-HPREVIEW-ORDER6-SHARED-EGRESS-LIVE-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-shared-egress-live-workcard.md",
      "sha256": "4ff42532b0e08058f2dfcf05abb51d08d2002f29aee63b09e6202cdaf45c32d3"},
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-shared-egress-live-registration.json",
      "sha256": "60a145f7798736e7ef1cb610b03bc833fd2a4b5c969f2c5cd451a21b8420c578"}),
    ("order6PublicIdentityLiveOfflineRegistration", "STAGE-C-HPREVIEW-ORDER6-PUBLIC-IDENTITY-LIVE-OFFLINE",
     {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-public-identity-correction.md",
      "sha256": "187ea4f874324fc7d46fe4e24e4e6c240e84ed3cf65d93184b5b783de27764fc"},
     {"path": "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-order6-public-identity-live-registration.json",
      "sha256": "ed7c2ab8682296960cc6ab72455a0f5c2c0836b03bd8e05c0fd4adceed4e3e55"}),
)
ORDER6_REAL_STATUS = "bounded_real_diagnostic"
ORDER6_REAL_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-SHARED-EGRESS-LIVE"
ORDER6_REAL_REF_KEYS = ("order6SharedEgressLive", "order6SharedEgressLiveReview")
ORDER6_REAL_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-shared-egress-live"
ORDER6_REAL_OFFLINE_KEY, _, ORDER6_REAL_SCOPE, ORDER6_REAL_REGISTRATION = V108_OFFLINE_PROFILES[-2]
ORDER6_IDENTITY_OFFLINE_KEY, _, ORDER6_IDENTITY_SCOPE, ORDER6_IDENTITY_REGISTRATION = V108_OFFLINE_PROFILES[-1]
ORDER6_PROJECTION_PROFILE = (
    "order6PublicViewProjectionOfflineRegistration",
    "STAGE-C-HPREVIEW-ORDER6-PUBLIC-VIEW-PROJECTION-OFFLINE",
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-public-view-projection-workcard.md",
     "sha256": "7df7c479dedec400f9160f0621c79bf007b79d567905d6a9ca51e8a924b3364a"},
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-public-view-projection-registration.json",
     "sha256": "6dccc4b4088e3ed4f0704f354668d5afa32e3024dea70b10893b1dc73f5bfc4f"},
)
ORDER6_CLAIM_PROFILE = (
    "order6RuntimeClaimOfflineRegistration",
    "STAGE-C-HPREVIEW-ORDER6-RUNTIME-CLAIM-OFFLINE",
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-runtime-claim-workcard.md",
     "sha256": "6b3a504f1e0dca9bc60d2b596f93f3b90173e2b684c53a183bede0a458fe9bb5"},
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-runtime-claim-registration.json",
     "sha256": "cf96bfb84a245e7f7c8660804cf51e3a9fe5730d23734341ea6b57636c59aab7"},
)
ORDER6_SUPPLEMENT_AUTHORIZATION_KEY = "order6SupplementAuthorization"
ORDER6_SUPPLEMENT_PROFILE = (
    "order6Supplement01OfflineRegistration",
    "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-01-OFFLINE",
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-workcard.md",
     "sha256": "e757175120f7a898afbbdf54960fbf5cf038e07e910e20e6fef05a81b8243d94"},
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-01-offline-registration.json",
     "sha256": "a9dc49a7215b934c09b1418b891dfb569f4dc89c33981d2e3a505bba90bcab60"},
)
ORDER6_SUPPLEMENT_WORKSPACE_PROFILE = (
    "order6Supplement02OfflineRegistration",
    "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-02-OFFLINE",
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-02-workspace-workcard.md",
     "sha256": "a4ac81a56ceed9cc9e89244ad9d10b710cd78a3d34c717e237c76a6dd11d3731"},
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-02-offline-registration.json",
     "sha256": "c92776a935286938f043f866066eed1924013cd6573974caea5b06600af18d67"},
)
ORDER6_SUPPLEMENT_TREE_PROFILE = (
    "order6Supplement03OfflineRegistration",
    "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-03-OFFLINE",
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-03-browser-tree-workcard.md",
     "sha256": "9b703cb2d1462afa13487244b256e78f6b9551e7eec5878e1a649ac490c727cd"},
    {"path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-03-offline-registration.json",
     "sha256": "68c82420a762868ad7d2ba6c14d185d649834d536e0e17eb39ece0ea498e98ff"},
)
V108_OFFLINE_PROFILES += (ORDER6_PROJECTION_PROFILE, ORDER6_CLAIM_PROFILE, ORDER6_SUPPLEMENT_PROFILE,
                          ORDER6_SUPPLEMENT_WORKSPACE_PROFILE, ORDER6_SUPPLEMENT_TREE_PROFILE)
ORDER6_REAL_CLOSEOUT_KEY = "order6SharedEgressLiveCloseout"
ORDER6_IDENTITY_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-PUBLIC-IDENTITY-LIVE"
ORDER6_IDENTITY_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-public-identity-live"
ORDER6_IDENTITY_REF_KEYS = ("order6PublicIdentityLive", "order6PublicIdentityLiveReview")
ORDER6_IDENTITY_CLOSEOUT_KEY = "order6PublicIdentityLiveCloseout"
ORDER6_IDENTITY_CLOSEOUT_GATE_ID = f"{ORDER6_IDENTITY_GATE_ID}-CLOSEOUT"
ORDER6_IDENTITY_CLOSEOUT = {
    "status": "consumed_real_diagnostic_json_refused",
    "runId": "hpreview-o6-public-identity-live-20261213T045734Z",
    "plan": {"path": f"{ORDER6_IDENTITY_PREFIX}-plan.json",
               "sha256": "6f511ab4134f83ab8e68dbcb082ff9fe1b6e1df61913d34cf3948b088a291f09"},
    "review": {"path": f"{ORDER6_IDENTITY_PREFIX}-review.json",
               "sha256": "f381531296d0d60a9923c96d813d66af7a0bb4b7af423e4c7b30f08c4ad648fb"},
    "debit": {"path": f"{ORDER6_IDENTITY_PREFIX}-debit.json",
               "sha256": "604947a50968a59d1713e5a31f5943bf4ae39812e06141af9656a5340064c6d0"},
    "result": {"path": f"{ORDER6_IDENTITY_PREFIX}-result.json",
               "sha256": "19008652c202b4c245e849aefa0537d5016bd552a89efee1775298f97b74d3f1"},
    "ownedRootRemoved": True,
    "realTransportReached": False,
    "retryAllowed": False,
    "activatesAnyOperation": False,
}
ORDER6_PROJECTION_LIVE_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-PUBLIC-VIEW-PROJECTION-LIVE"
ORDER6_PROJECTION_CLOSEOUT_GATE_ID = f"{ORDER6_PROJECTION_LIVE_GATE_ID}-CLOSEOUT"
ORDER6_PROJECTION_CLOSEOUT_KEY = "order6PublicViewProjectionLiveCloseout"
ORDER6_PROJECTION_LIVE_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-public-view-projection-live"
ORDER6_PROJECTION_LIVE_REGISTRATION = {
    "path": f"{ORDER6_PROJECTION_LIVE_PREFIX}-registration.json",
    "sha256": "1f06655c411ebba260ea4f0598c98de74adfe4bfe554cf640bf851c221bf2ed9",
}
ORDER6_SUPPLEMENT_LIVE_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-01-LIVE"
ORDER6_SUPPLEMENT_CLOSEOUT_GATE_ID = f"{ORDER6_SUPPLEMENT_LIVE_GATE_ID}-CLOSEOUT"
ORDER6_SUPPLEMENT_CLOSEOUT_KEY = "order6Supplement01LiveCloseout"
ORDER6_SUPPLEMENT_LIVE_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-01-live"
ORDER6_SUPPLEMENT_LIVE_REGISTRATION = {
    "path": f"{ORDER6_SUPPLEMENT_LIVE_PREFIX}-registration.json",
    "sha256": "abae109241d49825695d8c598b0fdf2dbc5cce2ce8704c5b6982b4cbdb197e9e",
}
ORDER6_WORKSPACE_LIVE_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-02-LIVE"
ORDER6_WORKSPACE_CLOSEOUT_GATE_ID = f"{ORDER6_WORKSPACE_LIVE_GATE_ID}-CLOSEOUT"
ORDER6_WORKSPACE_CLOSEOUT_KEY = "order6Supplement02LiveCloseout"
ORDER6_WORKSPACE_LIVE_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-02-live"
ORDER6_WORKSPACE_LIVE_REGISTRATION = {
    "path": f"{ORDER6_WORKSPACE_LIVE_PREFIX}-registration.json",
    "sha256": "ac62cf7216e336267ab09b252c343581f41537af88c22daddb5e8143014ee1a6",
}
ORDER6_TREE_LIVE_GATE_ID = "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-03-LIVE"
ORDER6_TREE_CLOSEOUT_GATE_ID = f"{ORDER6_TREE_LIVE_GATE_ID}-CLOSEOUT"
ORDER6_TREE_CLOSEOUT_KEY = "order6Supplement03LiveCloseout"
ORDER6_TREE_LIVE_PREFIX = f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-03-live"
ORDER6_TREE_LIVE_REGISTRATION = {
    "path": f"{ORDER6_TREE_LIVE_PREFIX}-registration.json",
    "sha256": "2fb53cabbbb41bee8b4235da9f55a0fc5f4d95a15cb95110db0c2275506bb64f",
}
ORDER6_REAL_PROFILES = {
    ORDER6_REAL_GATE_ID: (ORDER6_REAL_PREFIX, ORDER6_REAL_REF_KEYS, ORDER6_REAL_SCOPE,
                          ORDER6_REAL_REGISTRATION, ORDER6_REAL_CLOSEOUT_KEY),
    ORDER6_IDENTITY_GATE_ID: (ORDER6_IDENTITY_PREFIX, ORDER6_IDENTITY_REF_KEYS, ORDER6_IDENTITY_SCOPE,
                              ORDER6_IDENTITY_REGISTRATION, ORDER6_IDENTITY_CLOSEOUT_KEY),
    ORDER6_PROJECTION_LIVE_GATE_ID: (
        ORDER6_PROJECTION_LIVE_PREFIX, ("order6PublicViewProjectionLive", "order6PublicViewProjectionLiveReview"),
        ORDER6_PROJECTION_PROFILE[2], ORDER6_PROJECTION_LIVE_REGISTRATION, ORDER6_PROJECTION_CLOSEOUT_KEY),
    ORDER6_SUPPLEMENT_LIVE_GATE_ID: (
        ORDER6_SUPPLEMENT_LIVE_PREFIX, ("order6Supplement01Live", "order6Supplement01LiveReview"),
        ORDER6_SUPPLEMENT_PROFILE[2], ORDER6_SUPPLEMENT_LIVE_REGISTRATION, ORDER6_SUPPLEMENT_CLOSEOUT_KEY),
    ORDER6_WORKSPACE_LIVE_GATE_ID: (
        ORDER6_WORKSPACE_LIVE_PREFIX, ("order6Supplement02Live", "order6Supplement02LiveReview"),
        ORDER6_SUPPLEMENT_WORKSPACE_PROFILE[2], ORDER6_WORKSPACE_LIVE_REGISTRATION, ORDER6_WORKSPACE_CLOSEOUT_KEY),
    ORDER6_TREE_LIVE_GATE_ID: (
        ORDER6_TREE_LIVE_PREFIX, ("order6Supplement03Live", "order6Supplement03LiveReview"),
        ORDER6_SUPPLEMENT_TREE_PROFILE[2], ORDER6_TREE_LIVE_REGISTRATION, ORDER6_TREE_CLOSEOUT_KEY),
}
ORDER6_REAL_ALL_REFS = frozenset(key for _, refs, *_ in ORDER6_REAL_PROFILES.values() for key in refs)
ORDER6_REAL_HISTORY_KEYS = (*ORDER6_RUNTIME_READY_HISTORY_KEYS, "order6RuntimeReadyQualificationCloseout",
                            "order6SharedEgressOfflineCloseout", "v108PreviewCloseout")
ORDER6_REAL_NONZERO_EFFECTS = frozenset({
    "browserMaximum", "runtimeMaximum", "cookieReadsMaximum", "publicMetadataRequestsMaximum",
    "userMediaTasksMaximum", "downloadsMaximum",
})
ORDER6_REAL_DISABLED_FLAGS = (
    "implementationAllowed", "visibleActionAllowed", "semanticReviewAllowed", "fullGatesAllowed",
    "productSourceChangesAllowed", "harnessSourceChangesAllowed", "testFixtureChangesAllowed",
    "localSyntheticTestsAllowed", "privateToolImplementationAllowed", "installationAllowed",
    "claudeDispatchAllowed", "automaticTakeoverAllowed", "requiresExplicitUserAuthorization",
    "requiresNewUserAuthorization",
)
V108_OFFLINE_ACTIVE_FIELDS = (*V107_OFFLINE_ACTIVE_FIELDS, "v99SyntheticAdmission", "operationProfile",
                             "operationPlanSha256", "operationReviewSha256", "standingStartOrdinal")
V107_RUN = "gc-b6b-20261211T075930Z"
V107_LOCAL_RUN = "gc-b6b-20261211T075010Z"
V107_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v107-reviewed.json",
             "sha256": "30973eba2105ee2b806cd18f1efb7d50321d5c18cfc4befabbbd83fba10e682e"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v107-independent-review.json",
               "sha256": "dcda13eb93803454770d02426a87c620770cad828095cc61b92f5a7441759300"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V107_RUN}/controller-exit.json",
                   "sha256": "5a8c0901d3108d6796a992c1c076d77a0822ef8c2a1b8536c688509996978a3f"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V107_RUN}/preview-terminal.json",
                 "sha256": "deb7a0ec49aaa79d516b8437da2e585a120b1e6a3f8004c55856041beb3f1066"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V107_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "cef562696b5f6c38cd2b33165f0e8c0109d7ad2a6177e738fda92a75d89f57d4"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V107_LOCAL_RUN}/qualification.json",
                           "sha256": "a43e8ca959c6ab25f306aadd81eedf7d1661798621d6a66f7ddb6ee30c1e266e"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V107_LOCAL_RUN}/browser-observer.json",
                        "sha256": "399d3ec58ba224734585967d97c69540825b3227b677379e2fca12d78673d5cf"},
    "closeout": V107_CLOSEOUT,
}
V107_BUILD_REVIEW = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v107-build-review.json",
                     "sha256": "cfc535832e4cf668245ec8157bf611120c84813da971cacb324836c695d95d58"}
V107_EXECUTED_INTENT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v107-execution-intent.json",
                       "sha256": "a0a9b93fcfc8ca4694fa93b81fe11c4e0a68984a5890e2c76b51baa2a4f9bf9f"}
V107_SNAPSHOT_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v108-execution-pin-proof.json"
V107_STATIC_PROJECTION_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v108-dual-static-projection.json"
V107_STATIC_ADMISSION_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v108-dual-static-admission.json"
V108_CLOSEOUT = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-v108-execution-closeout.json",
    "sha256": "2733c78981a702378b4482457ebc0384be3a3c005e19d62cee40fd903a24f4f5",
}
V108_RUN = "gc-b6b-20261211T114235Z"
V108_LOCAL_RUN = "gc-b6b-20261211T113315Z"
V108_PREVIOUS = {
    "plan": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v108-reviewed.json",
             "sha256": "4b6d6b63167ea72ab868b3d0ad68badb7ccceae4a19f58398cb9e1726cca095f"},
    "review": {"path": f"{_PREVIEW_DESIGN}/242-bounded-B-prelaunch-v108-independent-review.json",
               "sha256": "53bcba90f24cd4fef741925fbf06efbdbf7d5363060e1b29ccc4bf8756a84f39"},
    "controller": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-controller-{V108_RUN}/controller-exit.json",
                   "sha256": "521c878d2950005b724f3ea3d0023b65babfc268c4820ca7f1c5fd66bc041064"},
    "terminal": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V108_RUN}/preview-terminal.json",
                 "sha256": "8ea59f403af5a23cfca263d7a60a740548eb7d3af3c5f62f2db8cf415e52067d"},
    "terminalManifest": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-{V108_RUN}/PAYLOAD_MANIFEST.sha256",
                         "sha256": "372636314a2acfeeedcc86c0c27de054464768d6d2cd29f0b2575f8142749242"},
    "localQualification": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V108_LOCAL_RUN}/qualification.json",
                           "sha256": "053f36ed204ab62e1c944d3836b7d5c9f685012b6ac1052a84749fc404c977ed"},
    "browserObserver": {"path": f"{_PREVIEW_EVIDENCE}/hpreview-standing-local-{V108_LOCAL_RUN}/browser-observer.json",
                        "sha256": "d73036e0346be4d913d6b7a2bf5ae6281d07af31496ee13f5927be0c0be36e06"},
    "closeout": V108_CLOSEOUT,
}
V108_BUILD_REVIEW = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v108-build-review.json",
                     "sha256": "38096fe8f732b519ae8ba31a6ed24e138c45820074ff50a6186bb6f7e0c68887"}
V108_EXECUTED_INTENT = {"path": f"{_PREVIEW_DESIGN}/242-hpreview-v108-execution-intent.json",
                       "sha256": "421f20d72bde87dea1606a0d0e15138965702d36feb9bf78ea7106f915f89fd6"}
V108_SOURCE_FREEZE = {"path": f"{_PREVIEW_DESIGN}/242-preview-package-source-freeze-2026-12-11-r108.json",
                      "sha256": "e112fdb84c6424efc44ffb90cf674d743d606e015920f54b0e467810610a72b6"}
V108_COMBINED_SCOPE = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-combined-admission-request.md",
    "sha256": "038b4fa3a89d052f912dd68ac57e0d0b1493bafb13069df42424ed2e21ca12bc",
}
V108_COMBINED_APPROVAL = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-combined-approval.json",
    "sha256": "303398a59db70da1b37b33d0bdd39048436037b71a5c5155d71fb59dab415f30",
}
V108_OPERATOR_MIGRATION = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-operator-role-migration.json",
    "sha256": "6995f55b74ea8b4f78bc665fe428d8a9f353a09ba7517254332614440d807f7a",
}
V108_OPERATOR_MIGRATION_REVIEW = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-operator-role-migration-scope-review.json",
    "sha256": "ebe3b8972d494ef5e47a9930d03321481d07284d5f63300cb22a3aa9101ef8d1",
}
V108_SUCCESSOR_REGISTRATION = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v108-successor-offline-registration.json",
    "sha256": "f97a8ed7797f675db338e9fbbbaa43b5f62a73e849ef733c56c0c11de2067578",
}
V108_SUCCESSOR_GATE_ID = "STAGE-C-HPREVIEW-POST-V108-SUCCESSOR"
V108_SUCCESSOR_OFFLINE_KEY = "postV108DualPreviewSuccessorOfflineRegistration"
V108_SUCCESSOR_PROFILE = (
    V108_SUCCESSOR_OFFLINE_KEY, V108_SUCCESSOR_GATE_ID, V108_COMBINED_SCOPE, V108_SUCCESSOR_REGISTRATION,
)
V109_OFFLINE_PROFILES = (V108_SUCCESSOR_PROFILE,)
V108_HARNESS_FILES = (
    "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs",
    "scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs",
    "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
)
V108_TEST_FILES = (
    "scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs",
    "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
    "scripts/test_verify_v3_execution_control.py",
    "scripts/tests/test_verify_v3_stage_packet.py",
)
V108_VALIDATOR_FILES = ("scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py")
V108_OPERATOR_ROLE = "Navia-ClaudeCode主控"
V108_MIGRATION_INVARIANTS = (
    "externalActionsAllowed == false",
    "stagePass == false",
    "formalStagePassClaimed == false",
    "frozenRecordsUnchanged == true",
    "requiresIndependentReview == true",
    "approvedBy == \"user\"",
    "migrationKind == \"explicit_role_migration\"",
)
V108_FROZEN_USER_AUTHORIZATIONS = (
    "docs/active/project/design/v3-standing-acceptance-authorization-2026-12-13.json",
    "docs/active/project/design/v3-order6-five-additional-diagnostics-2026-12-13.json",
    "docs/active/project/design/v3-order6-ten-further-diagnostics-2026-12-13.json",
)
V108_GOVERNANCE_FILES = (
    "scripts/verify_v3_execution_control.py",
    "scripts/verify_v3_stage_packet.py",
    "docs/active/project/design/v3-execution-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json",
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v108-successor-offline-registration.json",
)
V108_CONTROL_KEYS = ("v108PreviewCloseout", "postV108AdmissionApproval", "postV108OperatorRoleMigration",
                     "postV108OperatorRoleMigrationReview", "v108StrictQualification", "v108SnapshotPinProof")
# Two source files were changed by the already closed order-6 supplement line and
# are pinned byte-for-byte by that line's plan record. This package inherits them
# as-is: it neither rewrites them nor claims them as its own reviewed changes.
V108_INHERITED_SOURCE_PLAN = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-03-live-plan.json",
    "sha256": "e3c04605a6e2d3530b614b966b2634101d515471ec2f9cd754c36dbb21969cd3",
}
V108_INHERITED_SOURCE_PATHS = (
    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py",
    "scripts/stage_b_b5_3/lib/extension_fixture.mjs",
)
V108_STRICT_QUALIFICATION = {
    "path": f"{_PREVIEW_EVIDENCE}/hpreview-v107-strict-synthetic-20261211T074157Z/qualification.json",
    "sha256": "5a5c6bb2ff4c903d416a6805e44af4ad9aa544b118b461839ba41889a7baa911",
}
V108_SNAPSHOT_PIN_PROOF_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v109-execution-pin-proof.json"
V108_STATIC_PROJECTION_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v109-dual-static-projection.json"
V108_STATIC_ADMISSION_PATH = f"{_PREVIEW_DESIGN}/242-hpreview-v109-dual-static-admission.json"
STATIC_DUAL_ORDINALS = (42, 43, 44, 45)
V107_PROMPT_PINS = {
    V99_STRICT_SOURCE: "58d50ba810e704c54230f8fccf879aa80d47a20f075cd3f758f24eeffec59b4a",
    V100_REVIEW_ONLY_TEST: "a7df49f07adaaa2c25a0d6f0b0fd3240376ec51771286d30b6bb21df8d773fce",
}
V107_FIXTURE_SHA256 = "f29c90422b25ed165447b86a56176c81c480bb526f0aef8b960f0715dbcf269d"
V99_B_EFFECT_KEYS = (
    "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
    "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum",
    "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget", "runtimeMaximum",
    "publicMetadataRequestsMaximum",
)
V97_STRICT_QUALIFICATION = {
    "path": f"{_PREVIEW_EVIDENCE}/hpreview-post-v97-deepseek-synthetic-20261209T142819Z/qualification.json",
    "sha256": "9d6cd68fedd4ca1aa596106dcf896da5dc93f84af9857bbfd4bda8c21bde8020",
}
_V97_STRICT_RECIPIENT = {
    "providerId": "hpreview-deepseek-graph", "modelId": "deepseek-flash",
    "endpointClass": "deepseek_strict_tool", "endpointOrigin": "https://api.deepseek.com",
    "structureMode": "deepseek_beta_strict_tool_v1",
}
_V97_STRICT_RECIPIENT["providerConfigSha256"] = hashlib.sha256(json.dumps({
    "adapterKind": "", "baseUrl": _V97_STRICT_RECIPIENT["endpointOrigin"],
    **{key: value for key, value in _V97_STRICT_RECIPIENT.items() if key != "endpointOrigin"},
}, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
LOCAL_NO_GO_VERSIONS = ("v87", "v88")
MOUNTED_STANDING_PREDECESSORS = {16: (V79_PREVIOUS, V79_SCOPE), 17: (V80_PREVIOUS, V80_SCOPE),
                                18: (V81_PREVIOUS, V81_SCOPE), 19: (V82_PREVIOUS, V82_SCOPE),
                                20: (V83_PREVIOUS, V83_SCOPE), 21: (V84_PREVIOUS, V84_SCOPE),
                                22: (V85_PREVIOUS, V85_SCOPE), 23: (V86_PREVIOUS, V86_SCOPE),
                                24: (V87_PREVIOUS, V87_SCOPE), 25: (V88_PREVIOUS, V88_SCOPE),
                                26: (V89_PREVIOUS, V89_SCOPE), 27: (V90_PREVIOUS, V90_SCOPE),
                                28: (V91_PREVIOUS, V91_SCOPE), 29: (V92_PREVIOUS, V92_SCOPE),
                                30: (V93_PREVIOUS, V93_SCOPE), 31: (V94_PREVIOUS, V94_SCOPE),
                                32: (V95_PREVIOUS, V95_SCOPE), 33: (V96_PREVIOUS, V96_SCOPE),
                                34: (V97_PREVIOUS, V97_SCOPE), 35: (V98_PREVIOUS, V98_SCOPE),
                                36: (V99_PREVIOUS, V99_B_APPROVAL), 37: (V100_PREVIOUS, V100_APPROVAL),
                                38: (V101_PREVIOUS, V101_ADMISSION_APPROVAL),
                                39: (V102_PREVIOUS, V102_OBSERVED_APPROVAL),
                                40: (V103_PREVIOUS, V103_ADMISSION_APPROVAL),
                                41: (V104_PREVIOUS, V104_ADMISSION_APPROVAL),
                                42: (V104_PREVIOUS, V105_SCOPE),
                                43: (V106_PREVIOUS, V106_SCOPE),
                                44: (V107_PREVIOUS, V107_COMBINED_APPROVAL)}
MOUNTED_STANDING_PREDECESSORS[45] = (V108_PREVIOUS, V108_COMBINED_APPROVAL)


def standing_local_successor_ordinal(admission):
    previous_plan = admission.get("previousPlan")
    if previous_plan == V104_PREVIOUS["plan"]:
        return 42 if "postV105StaticAdmission" in admission else 41
    return next((ordinal for ordinal, (previous, _) in MOUNTED_STANDING_PREDECESSORS.items()
                 if previous_plan == previous["plan"]), None)
V78_SUCCESSOR_OWNER = "scripts/stage_b_b5_3/lib/preview_v78_successor.mjs"
V79_SUCCESSOR_OWNER = "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs"
V79_LOCAL_PINS = {V78_SUCCESSOR_OWNER, V79_SUCCESSOR_OWNER} | {
    f"scripts/stage_b_b5_3/{path}" for path in (
        "qualify_post_v74_chromium.mjs", "lib/preview_authority_envelope.mjs",
        "lib/preview_local_standing_admission.mjs", "lib/preview_attribution_draft.mjs",
        "lib/post_v74_qualification.mjs", "lib/preview_operation_custody.mjs", "lib/browser_launch.mjs",
        "lib/extension_fixture.mjs", "bounded_human_preview_operation.mjs", "run_one_bvid.mjs",
    )
} | {"scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py"}


def v79_digest(value):
    return isinstance(value, str) and re.fullmatch(r"[0-9a-f]{64}", value) is not None


def read_v79_record(ref, label, read_bound_file):
    require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}
            and isinstance(ref["path"], str) and v79_digest(ref["sha256"]), f"{label} reference invalid")
    return parse_standing_json(read_bound_file(ref["path"], ref["sha256"], label), label)


def v79_utc(value):
    return post_v74_preview_deadline(value) if isinstance(value, str) and len(value) == 20 else post_v74_utc(value)


def v79_run_time(run):
    require(isinstance(run, str) and re.fullmatch(r"gc-b6b-[0-9]{8}T[0-9]{6}Z", run),
            "post-V79 target run ID invalid")
    return datetime.strptime(run[7:], "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)


def v79_owned_root_basename(run):
    return "nhp-" + hashlib.sha256(f"navia-post-v79-owned-root/v1\0{run}".encode("utf-8")).hexdigest()[:16]


def read_v80_closed_basis(data, read):
    return read_consumed_preflight_basis(data, read, "v80", V80_PREVIOUS, V80_RUN, V80_AUTHORIZATION,
                                         16, ["preflight.unhandled"])[:3]


def read_v81_closed_basis(data, read):
    prior, old_local, finished, local = read_consumed_preflight_basis(
        data, read, "v81", V81_PREVIOUS, V81_RUN, V81_AUTHORIZATION, 17,
        ["preflight.factsReceiverTimeout", "preflight.factsSenderSendFailed"])
    require(v79_utc(local["startedAtUtc"]) < v79_utc(local["finishedAtUtc"])
            and all(local.get(key) is True for key in (
                "ownedRootRemoved", "namespaceExited", "browserClosed", "scratchRemoved"))
            and local["envelopeSha256"] == prior["authoritySpend"]["envelope"]["sha256"]
            and local["previousCloseoutSha256"] == old_local["previousCloseoutSha256"]
            and finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V81 predecessor local custody or cutoff invalid")
    return prior, old_local, finished


def read_consumed_preflight_basis(data, read, version, previous, run_id, authorization_id,
                                  prior_ordinal, failed_checks):
    label = version.upper()
    closeout = data.get(f"{version}DualPreviewCloseout", {})
    require(isinstance(closeout, dict) and closeout.get("status") == "closed_consumed_preflight_no_go"
            and closeout.get("runId") == run_id and closeout.get("authorizationId") == authorization_id
            and all(closeout.get(key) == previous[role] for key, role in (
                ("plan", "plan"), ("review", "review"), ("localQualification", "localQualification"),
                ("preflightFailure", "preflight"), ("controllerReceipt", "controller")))
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order5Started", "order6Started", "requestTotalsKnown", "desktopReportPublished",
                "retryUnchangedAllowed", "stagePass"))
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 0,
            f"post-{label} predecessor closeout invalid")
    rows = {key: read(pin, f"{label} {key}") for key, pin in previous.items()}
    prior = rows["plan"]["previewOperation"]
    old_local = read(prior["browserQualification"]["plan"], f"{label} prior local plan")
    preflight, controller, local = (rows[key] for key in ("preflight", "controller", "localQualification"))
    finished = v79_utc(controller["finishedAtUtc"])
    require(prior["runId"] == run_id and prior["authorizationId"] == authorization_id
            and prior["standingAttempt"]["ordinal"] == prior_ordinal
            and prior["authoritySpend"]["slot"] == 2 and prior["authoritySpend"]["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"]["receipt"] == previous["localQualification"]
            and local["planSha256"] == prior["browserQualification"]["plan"]["sha256"]
            and local["runId"] == old_local["runId"] and local["exitCode"] == 0
            and v79_utc(local["finishedAtUtc"]) < finished
            and all(row["runId"] == run_id and row["planSha256"] == previous["plan"]["sha256"]
                    for row in (preflight, controller))
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["rootAbsent"] is True and controller["productTerminal"] is False
            and controller["stagePass"] is False and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and json.dumps(preflight["cleanup"], sort_keys=True) ==
                json.dumps({"scratchRemoved": True, "rootRemoved": True}, sort_keys=True)
            and json.dumps(preflight["diagnostic"], sort_keys=True) == json.dumps({
                "receiptStatus": "failed_checks", "phase": "prerequisites", "failedCheckIds": failed_checks,
                "childExitObserved": True, "exitCode": 1, "exitSignal": None,
                "scopeHandshake": {"parent": "sent", "child": "accepted", "scopeCheck": "passed"},
            }, sort_keys=True), f"post-{label} predecessor receipt or custody invalid")
    return prior, old_local, finished, local


def read_v82_closed_basis(data, read, read_bound_file):
    require(data.get("v82LocalOnlyPreviewCloseout") == V82_PREVIOUS["controller"],
            "post-V82 predecessor closeout reference invalid")
    closeout = read(V82_PREVIOUS["controller"], "V82 local-only closeout")
    proof = closeout["localQualification"]
    require(closeout.get("schemaVersion") == "navia-hpreview-local-only-refusal/v1"
            and closeout.get("status") == "closed_local_qualified_dual_not_admitted"
            and closeout.get("runId") == V82_RUN
            and closeout.get("authorizationId") == V82_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and closeout.get("draftPlan") == V82_PREVIOUS["plan"]
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == V82_PREVIOUS["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualTotalSlotAbsent", "dualEffectSlotAbsent", "rootAbsent",
                "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "dualDebit", "runnerDispatched", "order5Started", "order6Started", "desktopReportPublished",
                "retryUnchangedAllowed", "stagePass"))
            and all(type(closeout.get(key)) is int and closeout[key] == expected
                    for key, expected in (("providerCallsRecorded", 0), ("cookieContentReads", 0),
                                          ("localBrowserStarts", 1))),
            "post-V82 predecessor is not an exact local-only closeout")
    plan = read(V82_PREVIOUS["plan"], "V82 refused draft")
    prior = plan["previewOperation"]
    authority = {"approval": closeout["decision"], "envelope": closeout["envelope"]}
    require(prior.get("runId") == closeout["runId"] and prior.get("authorizationId") == closeout["authorizationId"]
            and prior.get("standingAttempt") == {"ordinal": 18, "previous": V81_PREVIOUS,
                                                  "changeEvidence": closeout["intent"]}
            and prior.get("postV79Admission") == closeout["intent"]
            and prior.get("browserQualification") == proof and prior.get("consumed") is False
            and prior.get("visibleActivated") is False
            and prior.get("authoritySpend") == {**authority, "slot": 2, "effectSlot": 1}
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY,
            "post-V82 predecessor draft binding invalid")
    local, review, receipt = (read(proof[key], f"V82 local {key}") for key in ("plan", "review", "receipt"))
    validate_standing_local_plan_review(local, review, proof["plan"]["sha256"])
    intent = read(closeout["intent"], "V82 prior intent")
    source = prior["sourceBuildBinding"]
    finished = v79_utc(closeout["finishedAtUtc"])
    require(intent.get("schemaVersion") == "navia-hpreview-v81-successor-intent/v1"
            and intent.get("previous") == V81_PREVIOUS
            and intent["local"] == {key: local.get(key) for key in intent["local"]}
            and local["slot"] == local["effectSlot"] == 1
            and local["previousCloseoutSha256"] == V81_PREVIOUS["controller"]["sha256"]
            and local["browserIdentity"] == prior["browserIdentity"] and local["mountBinding"] == source["buildMount"]
            and all(local[key] == source[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and v79_utc(receipt["startedAtUtc"]) < v79_utc(receipt["finishedAtUtc"]) < finished,
            "post-V82 predecessor local proof binding invalid")
    # Validate the actual local outcome, not the never-admitted dual schedule or its historical source pins.
    validate_standing_qualification_closeout({"previewStandingAuthority": authority}, plan, local, proof, receipt,
                                             read_bound_file, label="post-V82")
    return prior, local, finished


def read_v83_closed_basis(data, read, read_bound_file):
    previous = V83_PREVIOUS
    require(data.get("v83PreviewCloseout") == previous["closeout"],
            "post-V83 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V83 closeout")
    proof = closeout["localQualification"]
    authorization = V83_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == "closed_consumed_browser_observation_no_go"
            and closeout.get("runId") == V83_RUN and closeout.get("authorizationId") == authorization
            and all(closeout.get(key) == previous[key] for key in (
                "plan", "review", "controller", "terminal", "stop", "terminalManifest", "stopManifest"))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "order5Started", "rootAbsent", "hostMountAbsent",
                "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"))
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 3,
            "post-V83 predecessor closeout invalid")
    for key, filename in (("terminal", "preview-terminal.json"), ("stop", "runner-stop-observation.json")):
        manifest = previous[f"{key}Manifest"]
        require(read_bound_file(manifest["path"], manifest["sha256"], f"V83 {key} manifest")
                == f"{previous[key]['sha256']}  {filename}\n".encode(), f"post-V83 {key} manifest binding invalid")

    plan, review, terminal, stop, controller = (read(previous[key], f"V83 {key}") for key in (
        "plan", "review", "terminal", "stop", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == V83_RUN and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == 19 and prior["standingAttempt"]["previous"] == V82_PREVIOUS
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof
            and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            "post-V83 predecessor plan or review binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    require(all(row["runId"] == V83_RUN and row["planSha256"] == previous["plan"]["sha256"]
                for row in (terminal, stop, controller))
            and terminal["authorizationId"] == authorization and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == "HPREVIEW_OPERATION_BROWSER_OBSERVATION_UNAVAILABLE"
            and terminal["operationSucceeded"] is False and terminal["stagePass"] is False
            and terminal["ownedRootRemoved"] is True and terminal["ownedBrowserScratchRemoved"] is True
            and terminal["requestTotalsKnown"] is False and terminal["actionLedger"]["sourceAttempt"] == 1
            and terminal["actionLedger"]["providerCall"] == closeout["providerCallsRecorded"]
            and all(terminal["sources"][1][key] is None for key in ("attemptCount", "requestCount"))
            and stop["reason"] == "browser_observation_unavailable" and stop["runnerOwnershipVerified"] is True
            and stop["terminalObserved"] is True and stop["terminalSha256"] == previous["terminal"]["sha256"]
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["rootAbsent"] is True and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V83 predecessor terminal or custody invalid")

    local, local_review, receipt = (read(proof[key], f"V83 local {key}") for key in ("plan", "review", "receipt"))
    validate_standing_local_plan_review(local, local_review, proof["plan"]["sha256"])
    source = prior["sourceBuildBinding"]
    require(local["slot"] == local["effectSlot"] == 1
            and local["previousCloseoutSha256"] == V82_PREVIOUS["controller"]["sha256"]
            and local["browserIdentity"] == prior["browserIdentity"] and local["mountBinding"] == source["buildMount"]
            and all(local[key] == source[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and v79_utc(receipt["startedAtUtc"]) < v79_utc(receipt["finishedAtUtc"]) < finished,
            "post-V83 predecessor local proof binding invalid")
    authority = {key: spend[key] for key in ("approval", "envelope")}
    validate_standing_qualification_closeout({"previewStandingAuthority": authority}, plan, local, proof, receipt,
                                             read_bound_file, label="post-V83")
    return prior, local, finished


def read_v84_closed_basis(data, read, read_bound_file):
    previous = V84_PREVIOUS
    require(data.get("v84PreviewCloseout") == previous["closeout"],
            "post-V84 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V84 closeout")
    proof = closeout["localQualification"]
    authorization = V84_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == "closed_consumed_preview_seek_no_go"
            and closeout.get("runId") == V84_RUN and closeout.get("authorizationId") == authorization
            and all(closeout.get(key) == previous[key] for key in (
                "plan", "review", "controller", "terminal", "terminalManifest"))
            and not {"stop", "stopManifest"} & closeout.keys()
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "order5Started", "rootAbsent", "hostMountAbsent",
                "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"))
            and closeout.get("primaryFailure") == "B6_PREVIEW_SEEK_BLOCKED"
            and closeout.get("underlyingSeekFailure") == "unknown"
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 2,
            "post-V84 predecessor closeout invalid")
    manifest = previous["terminalManifest"]
    require(read_bound_file(manifest["path"], manifest["sha256"], "V84 terminal manifest")
            == f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode(),
            "post-V84 terminal manifest binding invalid")

    plan, review, terminal, controller = (read(previous[key], f"V84 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == V84_RUN and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == 20 and prior["standingAttempt"]["previous"] == V83_PREVIOUS
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof
            and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            "post-V84 predecessor plan or review binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    require(all(row["runId"] == V84_RUN and row["planSha256"] == previous["plan"]["sha256"]
                for row in (terminal, controller))
            and terminal["authorizationId"] == authorization and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == "B6_CANDIDATE_SEQUENCER_FAILED" and terminal["preflightPassed"] is True
            and terminal["sources"][0]["failureCode"] == closeout["primaryFailure"]
            and all(terminal["previewPredicate"].get(key) is True for key in (
                "primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured"))
            and terminal["operationSucceeded"] is False and terminal["stagePass"] is False
            and terminal["ownedRootRemoved"] is True and terminal["ownedBrowserScratchRemoved"] is True
            and terminal["requestTotalsKnown"] is False and terminal["actionLedger"]["sourceAttempt"] == 1
            and terminal["actionLedger"]["providerCall"] == closeout["providerCallsRecorded"]
            and all(terminal["sources"][1][key] is None for key in ("attemptCount", "requestCount"))
            and all(terminal["resourceFacts"][key] is False for key in ("sigtermSent", "sigkillSent"))
            and terminal["resourceFacts"]["terminalObserved"] is True
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["reason"] == "operator_exit_nonzero" and controller["custodyDisposal"] == "no_bridge_disposal"
            and controller["rootAbsent"] is True and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V84 predecessor terminal or custody invalid")
    local, local_review, receipt = (read(proof[key], f"V84 local {key}") for key in ("plan", "review", "receipt"))
    validate_standing_local_plan_review(local, local_review, proof["plan"]["sha256"])
    source = prior["sourceBuildBinding"]
    require(local["slot"] == local["effectSlot"] == 1
            and local["previousCloseoutSha256"] == V83_PREVIOUS["controller"]["sha256"]
            and local["browserIdentity"] == prior["browserIdentity"] and local["mountBinding"] == source["buildMount"]
            and all(local[key] == source[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and v79_utc(receipt["startedAtUtc"]) < v79_utc(receipt["finishedAtUtc"]) < finished,
            "post-V84 predecessor local proof binding invalid")
    authority = {key: spend[key] for key in ("approval", "envelope")}
    validate_standing_qualification_closeout({"previewStandingAuthority": authority}, plan, local, proof, receipt,
                                             read_bound_file, label="post-V84")
    return prior, local, finished


def read_v85_closed_basis(data, read, read_bound_file):
    previous = V85_PREVIOUS
    require(data.get("v85PreviewCloseout") == previous["closeout"],
            "post-V85 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V85 closeout")
    proof = closeout["localQualification"]
    authorization = V85_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == "closed_consumed_browser_proc_missing_no_go"
            and closeout.get("runId") == V85_RUN and closeout.get("authorizationId") == authorization
            and all(closeout.get(key) == previous[key] for key in (
                "plan", "review", "controller", "terminal", "stop", "terminalManifest", "stopManifest",
                "supplementalDisposal"))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "order5Started", "rootAbsent", "hostMountAbsent",
                "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "requestTotalsKnown", "automaticRootRemoval", "desktopReportPublished",
                "retryUnchangedAllowed", "stagePass"))
            and closeout.get("primaryFailure") == "B6_RUNNER_UNEXPECTED_FAILURE"
            and closeout.get("observedStop") == "browser_proc_entry_missing"
            and closeout.get("underlyingBrowserExit") == "unknown"
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 3,
            "post-V85 predecessor closeout invalid")
    for key, filename in (("terminal", "preview-terminal.json"), ("stop", "runner-stop-observation.json")):
        manifest = previous[f"{key}Manifest"]
        require(read_bound_file(manifest["path"], manifest["sha256"], f"V85 {key} manifest")
                == f"{previous[key]['sha256']}  {filename}\n".encode(), f"post-V85 {key} manifest binding invalid")

    plan, review, terminal, stop, controller = (read(previous[key], f"V85 {key}") for key in (
        "plan", "review", "terminal", "stop", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == V85_RUN and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == 21 and prior["standingAttempt"]["previous"] == V84_PREVIOUS
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof
            and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            "post-V85 predecessor plan or review binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    resources = terminal["resourceFacts"]
    require(all(row["runId"] == V85_RUN and row["planSha256"] == previous["plan"]["sha256"]
                for row in (terminal, stop, controller))
            and terminal["authorizationId"] == authorization and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == "HPREVIEW_OPERATION_CLEANUP_FAILED"
            and terminal["sources"][0]["failureCode"] == closeout["primaryFailure"]
            and terminal["operationSucceeded"] is False and terminal["previewReadyObserved"] is False
            and terminal["stagePass"] is False
            and terminal["ownedRootRemoved"] is False and terminal["ownedBrowserScratchRemoved"] is True
            and terminal["requestTotalsKnown"] is False and terminal["actionLedger"]["sourceAttempt"] == 1
            and terminal["actionLedger"]["providerCall"] == closeout["providerCallsRecorded"]
            and all(terminal["sources"][1][key] is None for key in ("attemptCount", "requestCount"))
            and stop["reason"] == closeout["observedStop"] and stop["terminalSha256"] == previous["terminal"]["sha256"]
            and all(stop[key] is True and resources[key] is True for key in (
                "runnerOwnershipVerified", "terminalObserved", "sigtermSent"))
            and stop["sigkillSent"] is False and resources["sigkillSent"] is False
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["reason"] == "operator_exit_nonzero" and controller["custodyDisposal"] == "no_bridge_disposal"
            and controller["rootAbsent"] is False and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V85 predecessor terminal or custody invalid")

    disposal = read(previous["supplementalDisposal"], "V85 supplemental disposal")
    disposed_at = v79_utc(disposal.get("finishedAtUtc"))
    require(disposal.get("schemaVersion") == "navia-hpreview-disposal-facts/v1"
            and disposal.get("runId") == V85_RUN and disposal.get("controller") == previous["controller"]
            and disposal.get("terminal") == previous["terminal"] and disposal.get("stagePass") is False
            and all(disposal.get(key) is True for key in (
                "controllerExitObserved", "exactOwnedRootIdentityVerified", "exactStagedBuildIdentityVerified",
                "ownedMatchingProcessesAbsent", "runtimePortVacant", "hostMountAbsent", "hostBuildUnchanged",
                "rootRemoved", "stagedBuildRemoved", "withinOriginalDisposalCutoff"))
            and finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            "post-V85 supplemental disposal or original cutoff invalid")

    local, local_review, receipt = (read(proof[key], f"V85 local {key}") for key in ("plan", "review", "receipt"))
    validate_standing_local_plan_review(local, local_review, proof["plan"]["sha256"])
    source = prior["sourceBuildBinding"]
    require(local["slot"] == local["effectSlot"] == 1
            and local["previousCloseoutSha256"] == V84_PREVIOUS["controller"]["sha256"]
            and local["browserIdentity"] == prior["browserIdentity"] and local["mountBinding"] == source["buildMount"]
            and all(local[key] == source[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and v79_utc(receipt["startedAtUtc"]) < v79_utc(receipt["finishedAtUtc"]) < finished,
            "post-V85 predecessor local proof binding invalid")
    authority = {key: spend[key] for key in ("approval", "envelope")}
    validate_standing_qualification_closeout({"previewStandingAuthority": authority}, plan, local, proof, receipt,
                                             read_bound_file, label="post-V85")
    return prior, local, disposed_at


def read_v86_closed_basis(data, read, read_bound_file):
    previous = V86_PREVIOUS
    require(data.get("v86PreviewCloseout") == previous["closeout"],
            "post-V86 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V86 closeout")
    proof = closeout.get("localQualification")
    authorization = V86_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == "closed_consumed_browser_identity_no_go"
            and closeout.get("runId") == V86_RUN and closeout.get("authorizationId") == authorization
            and all(closeout.get(key) == previous[key] for key in (
                "plan", "review", "controller", "terminal", "stop", "terminalManifest", "stopManifest"))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "order5Started", "automaticRootRemoval", "rootAbsent",
                "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"))
            and closeout.get("primaryFailure") == "HPREVIEW_OPERATION_BROWSER_IDENTITY_INVALID"
            and closeout.get("observedStop") == "browser_identity_invalid"
            and closeout.get("underlyingBrowserIdentityRefusal") == "unknown"
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 0,
            "post-V86 predecessor closeout invalid")
    for key, filename in (("terminal", "preview-terminal.json"), ("stop", "runner-stop-observation.json")):
        manifest = previous[f"{key}Manifest"]
        require(read_bound_file(manifest["path"], manifest["sha256"], f"V86 {key} manifest")
                == f"{previous[key]['sha256']}  {filename}\n".encode(), f"post-V86 {key} manifest binding invalid")

    plan, review, terminal, stop, controller = (read(previous[key], f"V86 {key}") for key in (
        "plan", "review", "terminal", "stop", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == V86_RUN and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == 22 and prior["standingAttempt"]["previous"] == V85_PREVIOUS
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof
            and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            "post-V86 predecessor plan or review binding invalid")
    resources, ledger = terminal["resourceFacts"], terminal["actionLedger"]
    finished = v79_utc(controller["finishedAtUtc"])
    require(all(row["runId"] == V86_RUN and row["planSha256"] == previous["plan"]["sha256"]
                for row in (terminal, stop, controller))
            and terminal["authorizationId"] == authorization and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == closeout["primaryFailure"]
            and all(terminal[key] is False for key in (
                "operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown", "browserIdentityVerified"))
            and all(terminal[key] is True for key in (
                "preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved", "actionLedgerIntegrityKnown"))
            and ledger["sourceAttempt"] == ledger["chromeLaunch"] == 1
            and all(type(ledger[key]) is int and ledger[key] == 0 for key in (
                "runtimeStart", "runtimeSynthesize", "providerCall", "cookieInjection", "mediaTask"))
            and all(row[key] is None for row in terminal["sources"] for key in ("attemptCount", "requestCount"))
            and terminal["mediaTaskTerminal"] is None and terminal["graphOutboundRequests"] is None
            and stop["reason"] == closeout["observedStop"] and stop["terminalSha256"] == previous["terminal"]["sha256"]
            and all(stop[key] is True and resources[key] is True for key in (
                "runnerOwnershipVerified", "terminalObserved", "sigtermSent"))
            and stop["sigkillSent"] is False and resources["sigkillSent"] is False
            and resources["browserIdentityVerified"] is False
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["reason"] == "operator_exit_nonzero" and controller["custodyDisposal"] == "no_bridge_disposal"
            and controller["rootAbsent"] is True and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V86 predecessor terminal or custody invalid")
    cleanup = closeout["stagedBuildCleanup"]
    disposed_at = v79_utc(cleanup.get("finishedAtUtc"))
    require(cleanup.get("stagedBuildRemoved") is True and cleanup.get("withinOriginalDisposalCutoff") is True
            and finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            "post-V86 staged build disposal or original cutoff invalid")

    local, local_review, receipt = (read(proof[key], f"V86 local {key}") for key in ("plan", "review", "receipt"))
    validate_standing_local_plan_review(local, local_review, proof["plan"]["sha256"])
    source = prior["sourceBuildBinding"]
    require(local["slot"] == local["effectSlot"] == 1
            and local["previousCloseoutSha256"] == V85_PREVIOUS["controller"]["sha256"]
            and local["browserIdentity"] == prior["browserIdentity"] and local["mountBinding"] == source["buildMount"]
            and all(local[key] == source[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and v79_utc(receipt["startedAtUtc"]) < v79_utc(receipt["finishedAtUtc"]) < finished,
            "post-V86 predecessor local proof binding invalid")
    authority = {key: spend[key] for key in ("approval", "envelope")}
    validate_standing_qualification_closeout({"previewStandingAuthority": authority}, plan, local, proof, receipt,
                                             read_bound_file, label="post-V86")
    return prior, local, disposed_at


def read_v87_closed_basis(data, read, read_bound_file):
    return read_local_observer_no_go(
        data, read, read_bound_file, version="V87", run_id=V87_RUN, previous=V87_PREVIOUS,
        failure_code="multiple_main_candidates", ancestor_version="V86", ancestor=V86_PREVIOUS,
        ancestor_scope=V86_SCOPE, read_ancestor=read_v86_closed_basis)


def read_v88_closed_basis(data, read, read_bound_file):
    return read_local_observer_no_go(
        data, read, read_bound_file, version="V88", run_id=V88_RUN, previous=V88_PREVIOUS,
        failure_code="descendant_launch_args_changed", ancestor_version="V87", ancestor=V87_PREVIOUS,
        ancestor_scope=V87_SCOPE, read_ancestor=read_v87_closed_basis)


def read_local_observer_no_go(data, read, read_bound_file, *, version, run_id, previous, failure_code,
                              ancestor_version, ancestor, ancestor_scope, read_ancestor):
    require(data.get(f"{version.lower()}PreviewCloseout") == previous["closeout"],
            f"post-{version} predecessor closeout reference invalid")
    closeout = read(previous["closeout"], f"{version} local observer closeout")
    authorization = run_id.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    ancestor_key = f"previous{ancestor_version}"
    require(closeout.get("schemaVersion") == "navia-hpreview-local-observer-closeout/v1"
            and closeout.get("status") == "closed_consumed_local_observer_no_go"
            and closeout.get("runId") == run_id and closeout.get("authorizationId") == authorization
            and closeout.get(ancestor_key) == ancestor["closeout"]
            and all(closeout.get(key) == previous[role] for key, role in (
                ("localPlan", "plan"), ("localReview", "review"), ("localReceipt", "terminal"),
                ("localObservation", "controller"), ("localObservationManifest", "observerManifest"), ("intent", "intent")))
            and all(closeout.get(key) is True for key in (
                "localDebit", "rootAbsent", "ownedProcessesAbsent", "hostMountAbsent", "hostBuildUnchanged",
                "stagedBuildRemoved", "withinOriginalDisposalCutoff"))
            and all(closeout.get(key) is False for key in ("dualDebit", "operationReady", "stagePass"))
            and all(type(closeout.get(key)) is int and closeout[key] == 0 for key in (
                "runtimeStarts", "cookieReads", "providerCalls", "mediaTasks"))
            and closeout.get("observationCode") == failure_code,
            f"post-{version} predecessor closeout invalid")
    manifest = previous["observerManifest"]
    require(read_bound_file(manifest["path"], manifest["sha256"], f"{version} observer manifest")
            == f"{previous['controller']['sha256']}  browser-observer.json\n".encode(),
            f"post-{version} observer manifest binding invalid")
    prior, _, ancestor_disposed_at = read_ancestor(
        {f"{ancestor_version.lower()}PreviewCloseout": closeout[ancestor_key]}, read, read_bound_file)
    local, review, observation, receipt, intent = (read(previous[key], f"{version} {key}") for key in (
        "plan", "review", "controller", "terminal", "intent"))
    validate_standing_local_plan_review(local, review, previous["plan"]["sha256"])
    historical_build_review = read(intent["buildReview"], f"{version} historical build review")
    authority = closeout["authority"]
    require(intent.get("schemaVersion") == f"navia-hpreview-{ancestor_version.lower()}-successor-intent/v1"
            and intent.get("previous") == ancestor
            and ancestor.get("previousDualPlan", ancestor["plan"]) == previous["previousDualPlan"]
            and intent["dual"]["runId"] == closeout["stagedDualRunId"]
            and historical_build_review.get("scope") == ancestor_scope
            and historical_build_review.get("result") == "OFFLINE_BUILD_READY"
            and historical_build_review.get("independent") is True and historical_build_review.get("liveActions") is False
            and local["runId"] == run_id and local["authorizationId"] == authorization and local["authority"] == authority,
            f"post-{version} predecessor plan, intent or build review invalid")
    validate_v79_local_binding((prior, ancestor_disposed_at, intent, historical_build_review["build"]),
                              local, previous=ancestor)
    require(observation == {
        "schemaVersion": "navia-hpreview-local-browser-observer/v1",
        "runId": run_id, "planSha256": previous["plan"]["sha256"],
        "phase": "startup", "outcome": "refused", "failureCode": closeout["observationCode"],
        "rootAbsent": True, "exitObserved": True,
    } and observation["rootAbsent"] is True and observation["exitObserved"] is True,
        f"post-{version} predecessor observer invalid")
    started = v79_utc(receipt["startedAtUtc"])
    disposed_at = v79_utc(closeout["finishedAtUtc"])
    require(receipt.get("schemaVersion") == "navia-hpreview-standing-local-no-go/v1"
            and receipt["runId"] == run_id and receipt["planSha256"] == previous["plan"]["sha256"]
            and receipt["envelopeSha256"] == authority["envelope"]["sha256"]
            and receipt["previousCloseoutSha256"] == local["previousCloseoutSha256"]
            and receipt["browserExecutableSha256"] == local["browserIdentity"]["executableSha256"]
            and all(receipt[key] == local[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and type(receipt.get("exitCode")) is int and receipt["exitCode"] == 1
            and type(receipt.get("launchAttempts")) is int and receipt["launchAttempts"] == 1
            and receipt["namespaceExited"] is False
            and all(receipt[key] is True for key in (
                "exitObserved", "browserClosed", "scratchRemoved", "ownedRootRemoved", "hostBuildUnchanged",
                "muted", "localPageVerified", "exactWorkerVerified"))
            and ancestor_disposed_at < started < v79_utc(receipt["finishedAtUtc"])
            <= v79_utc(local["cleanupByUtc"])
            and v79_utc(receipt["finishedAtUtc"]) < disposed_at < v79_utc(local["deleteByUtc"]),
            f"post-{version} predecessor no-go receipt or disposal invalid")
    validate_preview_standing_authority(authority, {**authority, "slot": local["slot"], "effectSlot": local["effectSlot"]},
                                        {"deleteByUtc": local["deleteByUtc"], "limits": {
                                            "latestAdmissibleStartAtUtc": local["latestStartUtc"],
                                            "sessionStopAtUtc": local["sessionStopUtc"],
                                            "parentCleanupDeadlineUtc": local["cleanupByUtc"],
                                        }}, read_bound_file, started, effect="localQualification")
    return prior, local, disposed_at


def read_v89_closed_basis(data, read, read_bound_file):
    return read_closed_facts_deadline_basis(data, read, read_bound_file, label="V89", run_id=V89_RUN,
                                            previous=V89_PREVIOUS, ancestor=V88_PREVIOUS, prior_ordinal=25)


def read_v91_closed_basis(data, read, read_bound_file):
    return read_closed_facts_deadline_basis(data, read, read_bound_file, label="V91", run_id=V91_RUN,
                                            previous=V91_PREVIOUS, ancestor=V90_PREVIOUS, prior_ordinal=27)


def read_closed_facts_deadline_basis(data, read, read_bound_file, *, label, run_id, previous, ancestor, prior_ordinal):
    require(data.get(f"{label.lower()}PreviewCloseout") == previous["closeout"],
            f"post-{label} predecessor closeout reference invalid")
    closeout = read(previous["closeout"], f"{label} closeout")
    proof = closeout.get("localQualification")
    authorization = run_id.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    checks = ["preflight.factsReceiverTimeout", "preflight.factsSenderDeadline"]
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == "closed_consumed_preflight_no_go"
            and closeout.get("runId") == run_id and closeout.get("authorizationId") == authorization
            and all(closeout.get(key) == previous[role] for key, role in (
                ("plan", "plan"), ("review", "review"), ("preflightFailure", "preflight"),
                ("preflightManifest", "preflightManifest"), ("controllerReceipt", "controller"),
                ("browserObserver", "browserObserver")))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "scopeHandshakeAccepted", "rootAbsent", "hostMountAbsent",
                "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order5Started", "order6Started", "requestTotalsKnown", "desktopReportPublished",
                "retryUnchangedAllowed", "stagePass"))
            and closeout.get("primaryFailure") == "B6_CANDIDATE_PREFLIGHT_FAILED"
            and closeout.get("failedChecks") == checks and closeout.get("underlyingFactsLatencyCause") == "unknown"
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 0,
            f"post-{label} predecessor closeout invalid")
    manifest = previous["preflightManifest"]
    require(read_bound_file(manifest["path"], manifest["sha256"], f"{label} preflight manifest")
            == f"{previous['preflight']['sha256']}  preflight-failure.json\n".encode(),
            f"post-{label} preflight manifest binding invalid")
    plan, review, preflight, controller = (read(previous[key], f"{label} {key}") for key in (
        "plan", "review", "preflight", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == run_id and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == prior_ordinal and prior["standingAttempt"]["previous"] == ancestor
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            f"post-{label} predecessor plan or review binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    require(all(row["runId"] == run_id and row["planSha256"] == previous["plan"]["sha256"]
                for row in (preflight, controller))
            and set(preflight) == {"schemaVersion", "runId", "planSha256", "diagnostic", "cleanup"}
            and preflight["schemaVersion"] == "navia-hpreview-preflight-failure/v2"
            and json.dumps(preflight["diagnostic"], sort_keys=True) == json.dumps({
                "receiptStatus": "failed_checks", "phase": "prerequisites", "failedCheckIds": checks,
                "childExitObserved": True, "exitCode": 1, "exitSignal": None,
                "scopeHandshake": {"parent": "sent", "child": "accepted", "scopeCheck": "passed"},
            }, sort_keys=True)
            and json.dumps(preflight["cleanup"], sort_keys=True)
            == json.dumps({"scratchRemoved": True, "rootRemoved": True}, sort_keys=True)
            and controller["lastPhase"] == "preflight_child_owned"
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["reason"] == "operator_exit_nonzero" and controller["custodyDisposal"] == "no_bridge_disposal"
            and controller["rootAbsent"] is True and controller["productTerminal"] is False
            and controller["stagePass"] is False and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            f"post-{label} predecessor preflight or custody invalid")
    cleanup = closeout["stagedBuildCleanup"]
    disposed_at = v79_utc(cleanup.get("finishedAtUtc"))
    require(cleanup.get("stagedBuildRemoved") is True and cleanup.get("withinOriginalDisposalCutoff") is True
            and finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            f"post-{label} staged build disposal or original cutoff invalid")

    local = read_closed_dual_local_proof(plan, proof, finished, previous, ancestor, read, read_bound_file, label=label)
    return prior, local, disposed_at


def read_closed_dual_local_proof(plan, proof, finished, previous, ancestor, read, read_bound_file, *,
                                label, predecessor_override=None, observer_on_operation=False):
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    local, local_review, receipt = (read(proof[key], f"{label} local {key}") for key in ("plan", "review", "receipt"))
    validate_standing_local_plan_review(local, local_review, proof["plan"]["sha256"])
    source = prior["sourceBuildBinding"]
    authority = {key: spend[key] for key in ("approval", "envelope")}
    require(local["slot"] == local["effectSlot"] == 1 and local["authority"] == authority
            and local["previousCloseoutSha256"] == (predecessor_override or ancestor["controller"])["sha256"]
            and local["browserIdentity"] == prior["browserIdentity"] and local["mountBinding"] == source["buildMount"]
            and all(local[key] == source[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and v79_utc(receipt["startedAtUtc"]) < v79_utc(receipt["finishedAtUtc"]) < finished,
            f"post-{label} predecessor local proof binding invalid")
    validate_standing_qualification_closeout({"previewStandingAuthority": authority}, plan, local, proof, receipt,
                                             read_bound_file, label=f"post-{label}")
    if observer_on_operation:
        validate_browser_observer(prior.get("browserObserver"), local, proof, read, read_bound_file,
                                  label=f"{label} predecessor", expected_ref=previous["browserObserver"])
    else:
        validate_frozen_browser_observer(source, local, proof, read, read_bound_file, label=f"{label} predecessor",
                                         expected_ref=previous["browserObserver"])
    return local


def read_v90_closed_basis(data, read, read_bound_file):
    previous = V90_PREVIOUS
    require(data.get("v90PreviewCloseout") == previous["closeout"],
            "post-V90 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V90 closeout")
    proof = closeout.get("localQualification")
    authorization = V90_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == "closed_consumed_source_changed_cancellation_no_go"
            and closeout.get("runId") == V90_RUN and closeout.get("authorizationId") == authorization
            and all(closeout.get(key) == previous[key] for key in (
                "plan", "review", "controller", "terminal", "terminalManifest", "stop", "stopManifest",
                "cancellationObservation", "cancellationManifest", "browserObserver"))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "order5Started", "scopeHandshakeAndPreflightPassed",
                "sourceAttributionQualified", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"))
            and closeout.get("primaryFailure") == "B6_STAGE_A_MEDIA_TASK_BLOCKED"
            and closeout.get("mediaTaskTerminal") == "cancelled"
            and closeout.get("cancellationInitiator") == "source-changed"
            and closeout.get("cancellationTriggerField") == "unknown"
            and closeout.get("observedStop") == "browser_proc_entry_missing"
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 0,
            "post-V90 predecessor closeout invalid")
    for key, manifest_key, filename in (
        ("terminal", "terminalManifest", "preview-terminal.json"),
        ("stop", "stopManifest", "runner-stop-observation.json"),
        ("cancellationObservation", "cancellationManifest", "cancellation-observation.json"),
    ):
        manifest = previous[manifest_key]
        require(read_bound_file(manifest["path"], manifest["sha256"], f"V90 {key} manifest")
                == f"{previous[key]['sha256']}  {filename}\n".encode(), f"post-V90 {key} manifest binding invalid")
    plan, review, terminal, stop, cancellation, controller = (read(previous[key], f"V90 {key}") for key in (
        "plan", "review", "terminal", "stop", "cancellationObservation", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == V90_RUN and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == 26 and prior["standingAttempt"]["previous"] == V89_PREVIOUS
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            "post-V90 predecessor plan or review binding invalid")
    require(json.dumps(cancellation, sort_keys=True) == json.dumps({
        "schemaVersion": "navia-hpreview-cancellation-observation/v2",
        "runId": V90_RUN, "planSha256": previous["plan"]["sha256"],
        "terminalSha256": previous["terminal"]["sha256"],
        "observationWindow": "after-outline-binding-through-first-cancelled-poll",
        "observedRequests": [{"route": "projection", "actor": "worker", "http2xxObserved": True}],
        "initiator": "source-changed",
    }, sort_keys=True), "post-V90 predecessor cancellation observation invalid")
    resources, ledger = terminal["resourceFacts"], terminal["actionLedger"]
    primary, secondary = terminal["sources"]
    attribution = terminal["primarySourceAttribution"]
    finished = v79_utc(controller["finishedAtUtc"])
    require(all(row["runId"] == V90_RUN and row["planSha256"] == previous["plan"]["sha256"]
                for row in (terminal, stop, controller))
            and terminal["authorizationId"] == authorization and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == "HPREVIEW_OPERATION_BROWSER_PROC_ENTRY_MISSING"
            and primary["order"] == 5 and primary["disposition"] == "blocked"
            and primary["failureCode"] == closeout["primaryFailure"] and primary["requestCount"] is None
            and secondary["order"] == 6 and secondary["qualified"] is False and secondary["artifactBound"] is False
            and all(secondary[key] is None for key in ("attemptCount", "requestCount"))
            and attribution["qualified"] is True and attribution["observationAvailability"] == "valid"
            and terminal["previewPredicate"]["primarySourceQualified"] is True
            and terminal["mediaTaskTerminal"] == {"state": "cancelled", "reason": "cancelled"}
            and all(terminal[key] is True for key in (
                "preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved",
                "browserIdentityVerified", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in (
                "operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and ledger["sourceAttempt"] == ledger["mediaTask"] == 1
            and all(type(ledger[key]) is int and ledger[key] == 0 for key in ("providerCall", "runtimeSynthesize"))
            and stop["schemaVersion"] == "navia-hpreview-runner-stop-observation/v1"
            and stop["reason"] == closeout["observedStop"] and stop["terminalSha256"] == previous["terminal"]["sha256"]
            and all(stop[key] is True and resources[key] is True for key in (
                "runnerOwnershipVerified", "terminalObserved", "sigtermSent"))
            and stop["sigkillSent"] is False and resources["sigkillSent"] is False
            and resources["browserIdentityVerified"] is True
            and controller["lastPhase"] == "runner_child_owned" and controller["operatorExitObserved"] is True
            and controller["exitCode"] == 1 and controller["reason"] == "operator_exit_nonzero"
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V90 predecessor terminal, stop or custody invalid")
    cleanup = closeout["stagedBuildCleanup"]
    disposed_at = v79_utc(cleanup.get("finishedAtUtc"))
    require(cleanup.get("stagedBuildRemoved") is True and cleanup.get("withinOriginalDisposalCutoff") is True
            and finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            "post-V90 staged build disposal or original cutoff invalid")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V89_PREVIOUS, read, read_bound_file, label="V90")
    return prior, local, disposed_at


def read_v92_closed_basis(data, read, read_bound_file):
    previous = V92_PREVIOUS
    require(data.get("v92PreviewCloseout") == previous["closeout"],
            "post-V92 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V92 closeout")
    proof = closeout.get("localQualification")
    authorization = V92_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    geometry = closeout.get("pathGeometryObservation")
    require(closeout.get("schemaVersion") == "navia-hpreview-controller-before-claim-closeout/v1"
            and closeout.get("status") == "closed_local_consumed_dual_no_debit"
            and closeout.get("runId") == V92_RUN and closeout.get("authorizationId") == authorization
            and all(closeout.get(key) == previous[role] for key, role in (
                ("plan", "plan"), ("review", "review"), ("controllerReceipt", "controller")))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "dualDebit", "preflightStarted", "order5Started", "order6Started",
                "desktopReportPublished", "retryUnchangedAllowed", "stagePass"))
            and not any(key in closeout for key in ("preflightFailure", "preflightManifest", "terminal", "terminalManifest"))
            and json.dumps(geometry, sort_keys=True) == json.dumps({
                "transport": "owned_pty", "differentCasingMountedGuardRefused": True,
                "canonicalMountedGuardPassed": True, "exactOperatorFailureCode": "unknown",
            }, sort_keys=True),
            "post-V92 predecessor closeout invalid")
    plan, review, controller = (read(previous[key], f"V92 {key}") for key in ("plan", "review", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == V92_RUN and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == 28 and prior["standingAttempt"]["previous"] == V91_PREVIOUS
            and prior["standingAttempt"]["changeEvidence"] == prior["postV79Admission"]
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            "post-V92 predecessor plan or review binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    require(controller.get("schemaVersion") == "navia-hpreview-supervisor-exit/v2"
            and controller["runId"] == V92_RUN and controller["planSha256"] == previous["plan"]["sha256"]
            and "lastPhase" in controller and controller["lastPhase"] is None
            and controller["operatorExitObserved"] is True and type(controller["exitCode"]) is int
            and controller["exitCode"] == 1 and controller["reason"] == "operator_exit_nonzero"
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V92 predecessor controller or custody invalid")
    disposed_at = v79_utc(closeout["disposedAtUtc"])
    require(finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            "post-V92 staged build disposal or original cutoff invalid")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V91_PREVIOUS, read, read_bound_file, label="V92")
    return prior, local, disposed_at


def read_v93_closed_basis(data, read, read_bound_file):
    return read_closed_graph_wire_basis(data, read, read_bound_file, label="V93", run_id=V93_RUN,
                                        previous=V93_PREVIOUS, ancestor=V92_PREVIOUS, prior_ordinal=29)


def read_v94_closed_basis(data, read, read_bound_file):
    return read_closed_graph_wire_basis(data, read, read_bound_file, label="V94", run_id=V94_RUN,
                                        previous=V94_PREVIOUS, ancestor=V93_PREVIOUS, prior_ordinal=30)


def read_v96_closed_basis(data, read, read_bound_file):
    return read_closed_graph_wire_basis(data, read, read_bound_file, label="V96", run_id=V96_RUN,
                                        previous=V96_PREVIOUS, ancestor=V95_PREVIOUS, prior_ordinal=32)


def read_v97_closed_basis(data, read, read_bound_file):
    return read_closed_graph_wire_basis(data, read, read_bound_file, label="V97", run_id=V97_RUN,
                                        previous=V97_PREVIOUS, ancestor=V96_PREVIOUS, prior_ordinal=33)


def read_v98_closed_basis(data, read, read_bound_file):
    previous = V98_PREVIOUS
    require(data.get("v98PreviewCloseout") == previous["closeout"], "post-V98 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V98 closeout")
    proof = closeout.get("localQualification")
    require(closeout.get("schemaVersion") == "navia-hpreview-v98-execution-closeout/v1"
            and closeout.get("status") == "closed_consumed_layout_reopen_no_go" and closeout.get("runId") == V98_RUN
            and all(closeout.get(key) == previous[role] for key, role in (
                ("plan", "plan"), ("review", "review"), ("controller", "controller"),
                ("publicTerminal", "terminal"), ("terminalManifest", "terminalManifest")))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "operationSlotSpent", "runtimeGraphPublished", "layoutDragged", "ownedRootRemoved",
                "ownedBrowserScratchRemoved", "stagingRemoved", "strictCredentialRemoved", "hostMountAbsent", "hostBuildUnchanged"))
            and all(closeout.get(key) is False for key in (
                "layoutReopened", "layoutReopenFailureCauseKnown", "completeRequestAccountingKnown",
                "order6Started", "desktopDelivery", "retryAllowed", "stagePass"))
            and type(closeout.get("actionLedgerProviderCalls")) is int and closeout["actionLedgerProviderCalls"] == 3,
            "post-V98 predecessor is not the exact spent layout-reopen no-go")
    manifest = previous["terminalManifest"]
    require(read_bound_file(manifest["path"], manifest["sha256"], "V98 terminal manifest")
            == f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode(),
            "post-V98 predecessor terminal manifest invalid")
    plan, review, terminal, controller = (read(previous[key], f"V98 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior = plan["previewOperation"]
    spend, predicate, ledger = prior["authoritySpend"], terminal["previewPredicate"], terminal["actionLedger"]
    require(prior["runId"] == V98_RUN and prior["authorizationId"] == terminal["authorizationId"]
            == V98_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and prior["standingAttempt"] == {"ordinal": 34, "previous": V97_PREVIOUS,
                                              "changeEvidence": prior["postV79Admission"]}
            and spend["slot"] == 2 and spend["effectSlot"] == 1 and prior["browserQualification"] == proof
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and review["reviewedPlanSha256"] == previous["plan"]["sha256"]
            and all(row["runId"] == V98_RUN and row["planSha256"] == previous["plan"]["sha256"]
                    for row in (terminal, controller))
            and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["schemaVersion"] == "navia-hpreview-bounded-terminal/v6"
            and all(terminal.get(key) is True for key in (
                "preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved", "actionLedgerIntegrityKnown"))
            and all(terminal.get(key) is False for key in ("operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and terminal["graphOutboundRequests"] is None
            and terminal["graphOutcome"] == {"terminal": "published", "failureCode": None, "cleanupState": "complete"}
            and predicate["graphCompletions"] == 1 and predicate["layoutDragged"] is True
            and predicate["layoutReopened"] is False and predicate["secondaryCoreEverReady"] is False
            and ledger["sourceAttempt"] == 1 and ledger["providerCall"] == closeout["actionLedgerProviderCalls"]
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["lastPhase"] == "runner_child_owned" and controller["reason"] == "operator_exit_nonzero"
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1 and controller["rootAbsent"] is True
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"],
            "post-V98 predecessor plan, terminal or controller binding invalid")
    validate_v97_strict_graph_routing(prior, prior, review)
    controller_finished = v79_utc(controller["finishedAtUtc"])
    disposed_at = v79_utc(closeout["stagingRemovedAtUtc"])
    require(v79_utc(terminal["finishedAtUtc"]) <= controller_finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            "post-V98 predecessor disposal or original cutoff invalid")
    local = read_closed_dual_local_proof(plan, proof, controller_finished, previous, V97_PREVIOUS,
                                        read, read_bound_file, label="V98")
    return prior, local, disposed_at


def read_closed_graph_wire_basis(data, read, read_bound_file, *, label, run_id, previous, ancestor, prior_ordinal):
    require(data.get(f"{label.lower()}PreviewCloseout") == previous["closeout"],
            f"post-{label} predecessor closeout reference invalid")
    closeout = read(previous["closeout"], f"{label} closeout")
    proof = closeout.get("localQualification")
    authorization = run_id.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    had_stop = "stop" in previous
    node_rows_predecessor = label == "V96"
    has_wire_details = not had_stop and label != "V97"
    stage_key, class_key = ("graphValidationStage", "graphFailureClass") if had_stop else ("validationStage", "failureClass")
    if had_stop:
        require(closeout.get("graphSchemaSubcause") == closeout.get("stopVsGraphChronology") == "unknown"
                and closeout.get("runnerStopReason") == "browser_proc_entry_missing",
                f"post-{label} predecessor closeout invalid")
    else:
        assertion = ["assertions", "item"]
        wire_violations = (
            [{"keyword": "required", "location": assertion + ["nodes", "item"]}] * 3
            + [{"keyword": "additionalProperties", "location": assertion}]
            + [{"keyword": "required", "location": assertion}] * 3
            + [{"keyword": "additionalProperties", "location": assertion}]
        )
        if node_rows_predecessor:
            node = assertion + ["nodes", "item"]
            wire_violations = [{"keyword": "additionalProperties", "location": node}] + [
                {"keyword": "required", "location": node}
            ] * 4
        require(closeout.get("runnerStopObservationAbsent") is True
                and closeout.get("runnerSigtermSent") is False and closeout.get("runnerSigkillSent") is False
                and (closeout.get("wireViolations") == wire_violations
                     and closeout.get("exactMissingFieldsOrExtraKeys") == "unknown" if has_wire_details else
                     closeout.get("wireViolationDetail") == "not_proved_by_v1_public_receipt"
                     and "wireViolations" not in closeout and "exactMissingFieldsOrExtraKeys" not in closeout)
                and not any(key in closeout for key in ("stop", "stopManifest", "runnerStopReason")),
                f"post-{label} predecessor closeout invalid")
    pinned_roles = ("plan", "review", "terminal", "terminalManifest", "graphRefusal", "graphManifest", "browserObserver")
    if had_stop:
        pinned_roles += ("stop", "stopManifest")
    expected_status = {
        "V93": "closed_consumed_graph_wire_no_go",
        "V94": "closed_consumed_graph_wire_structure_no_go",
        "V96": "closed_consumed_refrozen_prompt_graph_wire_no_go",
        "V97": "closed_consumed_node_rows_wire_no_go",
    }[label]
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == expected_status
            and closeout.get("runId") == run_id and closeout.get("authorizationId") == authorization
            and closeout.get("controllerReceipt") == previous["controller"]
            and all(closeout.get(key) == previous[key] for key in pinned_roles)
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "order5Started", "preflightPassed", "primarySourceQualified",
                "primaryArtifactBound", "primaryDisplayCaptured", "rootAbsent", "hostMountAbsent",
                "hostBuildUnchanged", "stagedBuildRemoved"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"))
            and closeout.get("graphFailureCode") == "CONCEPT_GRAPH_INVALID"
            and closeout.get(stage_key) == "wire_validation" and closeout.get(class_key) == "candidate_schema"
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 3,
            f"post-{label} predecessor closeout invalid")
    manifests = (
        ("terminal", "terminalManifest", "preview-terminal.json"),
        ("graphRefusal", "graphManifest", "graph-refusal.json"),
    )
    if had_stop:
        manifests += (("stop", "stopManifest", "runner-stop-observation.json"),)
    for key, manifest_key, filename in manifests:
        manifest = previous[manifest_key]
        require(read_bound_file(manifest["path"], manifest["sha256"], f"{label} {key} manifest")
                == f"{previous[key]['sha256']}  {filename}\n".encode(), f"post-{label} {key} manifest binding invalid")
    plan, review, terminal, graph, controller = (read(previous[key], f"{label} {key}") for key in (
        "plan", "review", "terminal", "graphRefusal", "controller"))
    prior = plan["previewOperation"]
    spend = prior["authoritySpend"]
    require(prior["runId"] == run_id and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == prior_ordinal and prior["standingAttempt"]["previous"] == ancestor
            and prior["standingAttempt"]["changeEvidence"] == prior["postV79Admission"]
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof and review.get("reviewedPlanSha256") == previous["plan"]["sha256"],
            f"post-{label} predecessor plan or review binding invalid")
    if node_rows_predecessor:
        source = prior["sourceBuildBinding"]
        require(closeout.get("sourceFreeze") == {"path": source["sourceReview"], "sha256": source["sourceReviewSha256"]}
                and all(closeout.get(key) is True for key in (
                    "trueProviderSynthesisCompleted", "promptRefreezeBound", "localQualificationRootAbsent", "runtimePortIdle"))
                and all(type(terminal["actionLedger"][key]) is int and terminal["actionLedger"][key] == 1
                        for key in ("runtimeSynthesize", "displayOperation")),
                "post-V96 predecessor synthesis, display or freeze binding invalid")
    if label == "V97":
        source = prior["sourceBuildBinding"]
        require(closeout.get("sourceFreeze") == {"path": source["sourceReview"], "sha256": source["sourceReviewSha256"]}
                and closeout.get("localQualificationRootAbsent") is True and closeout.get("runtimePortIdle") is True
                and all(type(terminal["actionLedger"][key]) is int and terminal["actionLedger"][key] == 1
                        for key in ("runtimeSynthesize", "displayOperation")),
                "post-V97 predecessor synthesis, display or freeze binding invalid")
    diagnostic = graph["diagnostic"]
    diagnostic_keys = {"bindingSha256", "validationStage", "failureClass"}
    if has_wire_details:
        diagnostic_keys.add("wireViolations")
    require(set(graph) == {"schemaVersion", "runId", "planSha256", "diagnostic", "cleanup"}
            and graph["schemaVersion"] == ("navia-hpreview-graph-refusal/v2" if has_wire_details
                                           else "navia-hpreview-graph-refusal/v1")
            and set(diagnostic) == diagnostic_keys
            and v79_digest(diagnostic["bindingSha256"])
            and diagnostic["validationStage"] == closeout[stage_key] and diagnostic["failureClass"] == closeout[class_key]
            and (not has_wire_details or diagnostic["wireViolations"] == closeout["wireViolations"])
            and json.dumps(graph["cleanup"], sort_keys=True)
            == json.dumps({"scratchRemoved": True, "rootRemoved": True}, sort_keys=True),
            f"post-{label} predecessor graph refusal invalid")
    resources, ledger = terminal["resourceFacts"], terminal["actionLedger"]
    rows = (terminal, graph, controller)
    if had_stop:
        stop = read(previous["stop"], f"{label} stop")
        require(stop["schemaVersion"] == "navia-hpreview-runner-stop-observation/v1"
                and stop["reason"] == closeout["runnerStopReason"]
                and stop["terminalSha256"] == previous["terminal"]["sha256"]
                and all(stop[key] is True for key in ("runnerOwnershipVerified", "terminalObserved", "sigtermSent"))
                and stop["sigkillSent"] is False, f"post-{label} predecessor terminal, stop or custody invalid")
        rows += (stop,)
    primary, secondary = terminal["sources"]
    predicate = terminal["previewPredicate"]
    finished = v79_utc(controller["finishedAtUtc"])
    require(all(row["runId"] == run_id and row["planSha256"] == previous["plan"]["sha256"] for row in rows)
            and terminal["authorizationId"] == authorization and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == ("HPREVIEW_OPERATION_BROWSER_PROC_ENTRY_MISSING" if had_stop
                                             else "B6_CANDIDATE_SEQUENCER_FAILED")
            and primary["order"] == 5 and primary["disposition"] == "failed"
            and primary["failureCode"] == "B6_RUNNER_UNEXPECTED_FAILURE"
            and secondary["order"] == 6 and secondary["qualified"] is False and secondary["artifactBound"] is False
            and all(secondary[key] is None for key in ("attemptCount", "requestCount"))
            and terminal["primarySourceAttribution"]["qualified"] is True
            and terminal["primarySourceAttribution"]["observationAvailability"] == "valid"
            and all(predicate[key] is True for key in (
                "primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "graphCleanupKnown"))
            and all(predicate[key] is False for key in (
                "primaryFullEverReady", "secondaryCoreEverReady", "pairEverReady", "completeMediaFeedbackEverReady",
                "layoutDragged", "layoutReopened"))
            and type(predicate["graphCompletions"]) is int and predicate["graphCompletions"] == 0
            and terminal["graphOutcome"] == {"terminal": "failed", "failureCode": "CONCEPT_GRAPH_INVALID",
                                              "cleanupState": "complete"}
            and terminal["graphOutboundRequests"] is None and terminal["mediaTaskTerminal"] is None
            and all(terminal[key] is True for key in (
                "preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved",
                "browserIdentityVerified", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in (
                "operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and ledger["sourceAttempt"] == 1 and ledger["providerCall"] == closeout["providerCallsRecorded"]
            and all(resources[key] is True for key in ("runnerOwnershipVerified", "terminalObserved"))
            and resources["sigtermSent"] is had_stop and resources["sigkillSent"] is False
            and (had_stop or resources["deadlineExceeded"] is False and resources["reserveBreached"] is False)
            and resources["browserIdentityVerified"] is True
            and controller["lastPhase"] == "runner_child_owned" and controller["operatorExitObserved"] is True
            and controller["exitCode"] == 1 and controller["reason"] == "operator_exit_nonzero"
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            f"post-{label} predecessor terminal, stop or custody invalid")
    cleanup = closeout["stagedBuildCleanup"]
    disposed_at = v79_utc(cleanup.get("finishedAtUtc"))
    require(cleanup.get("stagedBuildRemoved") is True and cleanup.get("withinOriginalDisposalCutoff") is True
            and finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            f"post-{label} staged build disposal or original cutoff invalid")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, ancestor, read, read_bound_file, label=label)
    return prior, local, disposed_at


def read_v95_closed_basis(data, read, read_bound_file):
    previous = V95_PREVIOUS
    require(data.get("v95PreviewCloseout") == previous["closeout"],
            "post-V95 predecessor closeout reference invalid")
    closeout = read(previous["closeout"], "V95 closeout")
    proof = closeout.get("localQualification")
    authorization = V95_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
    refusal = {"upstreamHttpStatus": 429, "errorFamily": "http_error"}
    require(closeout.get("schemaVersion") == "navia-hpreview-closed-run/v1"
            and closeout.get("status") == "closed_consumed_upstream_429_before_graph"
            and closeout.get("runId") == V95_RUN and closeout.get("authorizationId") == authorization
            and closeout.get("controllerReceipt") == previous["controller"]
            and all(closeout.get(key) == previous[key] for key in (
                "plan", "review", "terminal", "terminalManifest", "browserObserver"))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and all(closeout.get(key) is True for key in (
                "localDebit", "dualDebit", "order5Started", "preflightPassed", "primarySourceQualified",
                "rootAbsent", "localQualificationRootAbsent", "hostMountAbsent", "hostBuildUnchanged",
                "stagedBuildRemoved", "runtimePortIdle"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "primaryArtifactBound", "primaryDisplayCaptured", "graphAdmitted",
                "promptLiveBehaviorVerified", "runnerSigtermSent", "runnerSigkillSent", "requestTotalsKnown",
                "desktopReportPublished", "retryUnchangedAllowed", "stagePass"))
            and not any(key in closeout for key in ("graphRefusal", "graphManifest", "stop", "stopManifest"))
            and closeout.get("primaryFailureCode") == "V3510B_PROVIDER_UNAVAILABLE"
            and json.dumps(closeout.get("primarySynthesisRefusal"), sort_keys=True) == json.dumps(refusal, sort_keys=True)
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 1,
            "post-V95 predecessor closeout invalid")
    manifest = previous["terminalManifest"]
    require(read_bound_file(manifest["path"], manifest["sha256"], "V95 terminal manifest")
            == f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode(),
            "post-V95 terminal manifest binding invalid")
    plan, review, terminal, controller = (read(previous[key], f"V95 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior = plan["previewOperation"]
    spend, source = prior["authoritySpend"], prior["sourceBuildBinding"]
    require(prior["runId"] == V95_RUN and prior["authorizationId"] == authorization
            and prior["standingAttempt"]["ordinal"] == 31 and prior["standingAttempt"]["previous"] == V94_PREVIOUS
            and prior["standingAttempt"]["changeEvidence"] == prior["postV79Admission"]
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof and review.get("reviewedPlanSha256") == previous["plan"]["sha256"]
            and closeout.get("sourceFreeze") == {"path": source["sourceReview"], "sha256": source["sourceReviewSha256"]},
            "post-V95 predecessor plan or review binding invalid")
    resources, ledger = terminal["resourceFacts"], terminal["actionLedger"]
    primary, secondary = terminal["sources"]
    predicate = terminal["previewPredicate"]
    finished = v79_utc(controller["finishedAtUtc"])
    require(all(row["runId"] == V95_RUN and row["planSha256"] == previous["plan"]["sha256"]
                for row in (terminal, controller))
            and terminal["schemaVersion"] == "navia-hpreview-bounded-terminal/v6"
            and terminal["authorizationId"] == authorization and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == "B6_CANDIDATE_SEQUENCER_FAILED"
            and primary["order"] == 5 and primary["disposition"] == "failed"
            and primary["failureCode"] == closeout["primaryFailureCode"]
            and type(primary["requestCount"]) is int and primary["requestCount"] == 1
            and type(primary["attemptCount"]) is int and primary["attemptCount"] == 1
            and secondary["order"] == 6 and secondary["qualified"] is False and secondary["artifactBound"] is False
            and all(secondary[key] is None for key in ("attemptCount", "requestCount"))
            and terminal["primarySourceAttribution"]["qualified"] is True
            and terminal["primarySourceAttribution"]["observationAvailability"] == "valid"
            and json.dumps(terminal.get("primarySynthesisRefusal"), sort_keys=True) == json.dumps(refusal, sort_keys=True)
            and predicate["primarySourceQualified"] is True
            and all(predicate[key] is False for key in (
                "primaryArtifactBound", "primaryDisplayCaptured", "primaryFullEverReady", "secondaryCoreEverReady",
                "pairEverReady", "completeMediaFeedbackEverReady", "layoutDragged", "layoutReopened", "graphCleanupKnown"))
            and predicate["graphCompletions"] is None
            and terminal["graphOutcome"] == {"terminal": None, "failureCode": None, "cleanupState": "unknown"}
            and terminal["graphOutboundRequests"] is None and terminal["mediaTaskTerminal"] is None
            and all(terminal[key] is True for key in (
                "preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved",
                "browserIdentityVerified", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in (
                "operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and all(type(ledger[key]) is int and ledger[key] == 1 for key in (
                "sourceAttempt", "runtimeSynthesize", "providerCall"))
            and all(resources[key] is True for key in ("observed", "runnerOwnershipVerified", "terminalObserved",
                                                      "browserIdentityVerified"))
            and all(resources[key] is False for key in ("sigtermSent", "sigkillSent", "deadlineExceeded", "reserveBreached"))
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["lastPhase"] == "runner_child_owned" and controller["operatorExitObserved"] is True
            and type(controller["exitCode"]) is int and controller["exitCode"] == 1
            and controller["reason"] == "operator_exit_nonzero" and controller["custodyDisposal"] == "no_bridge_disposal"
            and controller["rootAbsent"] is True and controller["productTerminal"] is False and controller["stagePass"] is False
            and closeout["finishedAtUtc"] == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished < v79_utc(prior["limits"]["latestAdmissibleStartAtUtc"]),
            "post-V95 predecessor 429 terminal or custody invalid")
    disposed_at = v79_utc(closeout["stagedBuildAbsentVerifiedAtUtc"])
    require(finished < disposed_at < v79_utc(prior["deleteByUtc"]),
            "post-V95 staged build disposal or original cutoff invalid")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V94_PREVIOUS, read, read_bound_file, label="V95")
    return prior, local, disposed_at


def read_v99_closed_basis(data, read, read_bound_file):
    previous = V99_PREVIOUS
    require(data.get("v99PreviewCloseout") == previous["closeout"], "post-V99 closeout reference invalid")
    closeout = read(previous["closeout"], "V99 closeout")
    proof = closeout["localQualification"]
    require(closeout.get("schemaVersion") == "navia-hpreview-v99-execution-closeout/v1"
            and closeout["status"] == "closed_consumed_graph_finish_incomplete_no_go"
            and all(closeout[key] == previous[role] for key, role in (
                ("plan", "plan"), ("review", "review"), ("controller", "controller"),
                ("publicTerminal", "terminal"), ("terminalManifest", "terminalManifest"),
                ("graphRefusal", "graphRefusal"), ("graphManifest", "graphManifest")))
            and set(proof) == {"plan", "review", "receipt"} and proof["receipt"] == previous["localQualification"]
            and all(closeout[key] is True for key in ("operationSlotSpent", "primarySourceQualified",
                "primaryArtifactBound", "primaryDisplayCaptured", "ownedRootRemoved", "ownedBrowserScratchRemoved"))
            and all(closeout[key] is False for key in ("retryAllowed", "layoutExercised", "order6Started",
                "desktopDelivery", "requestTotalsKnown", "graphPublished", "stagePass"))
            and closeout["graphFailure"] == "finish_incomplete" and closeout["validationStage"] == "response_unpack"
            and closeout["actionLedgerProviderCalls"] == 5, "post-V99 predecessor is not the consumed graph no-go")
    for manifest, ref, name in (("terminalManifest", "terminal", "preview-terminal.json"),
                                ("graphManifest", "graphRefusal", "graph-refusal.json")):
        require(read_bound_file(previous[manifest]["path"], previous[manifest]["sha256"], f"V99 {manifest}")
                == f"{previous[ref]['sha256']}  {name}\n".encode(), "post-V99 public manifest mismatch")
    plan, review, terminal, controller, graph = (read(previous[key], f"V99 {key}") for key in (
        "plan", "review", "terminal", "controller", "graphRefusal"))
    prior = plan["previewOperation"]
    spend, ledger = prior["authoritySpend"], terminal["actionLedger"]
    run = closeout["runId"]
    require(prior["runId"] == run and prior["authorizationId"] == terminal["authorizationId"]
            and prior["standingAttempt"] == {"ordinal": 35, "previous": V98_PREVIOUS,
                                              "changeEvidence": prior["postV79Admission"]}
            and prior["browserQualification"] == proof and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and review["reviewedPlanSha256"] == previous["plan"]["sha256"]
            and all(row["runId"] == run and row["planSha256"] == previous["plan"]["sha256"]
                    for row in (terminal, controller, graph))
            and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["schemaVersion"] == "navia-hpreview-bounded-terminal/v6"
            and all(terminal[key] is True for key in (
                "preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in (
                "operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and terminal["graphOutboundRequests"] is None
            and terminal["graphOutcome"] == {"terminal": "failed", "failureCode": "CONCEPT_GRAPH_INVALID",
                                              "cleanupState": "complete"}
            and ledger["sourceAttempt"] == 1 and ledger["providerCall"] == closeout["actionLedgerProviderCalls"]
            and terminal["sources"][1]["order"] == 6 and terminal["sources"][1]["attemptCount"] is None
            and not any(terminal["previewPredicate"][field] for field in (
                "primaryFullEverReady", "secondaryCoreEverReady", "layoutDragged", "layoutReopened"))
            and graph["schemaVersion"] == "navia-hpreview-graph-refusal/v1"
            and graph["cleanup"] == {"scratchRemoved": True, "rootRemoved": True}
            and set(graph["diagnostic"]) == {"bindingSha256", "validationStage", "failureClass"}
            and v79_digest(graph["diagnostic"]["bindingSha256"])
            and graph["diagnostic"]["validationStage"] == closeout["validationStage"]
            and graph["diagnostic"]["failureClass"] == closeout["graphFailure"]
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["lastPhase"] == "runner_child_owned" and controller["reason"] == "operator_exit_nonzero"
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1 and controller["rootAbsent"] is True
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"], "post-V99 terminal identity or result invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    disposal = closeout["disposal"]
    disposed = v79_utc(disposal["removedAtUtc"])
    require(all(disposal[key] is True for key in ("stagingRemoved", "strictCredentialRemoved", "hostBuildUnchanged",
                "hostMountAbsent", "withinOriginalDeletionDeadline"))
            and v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V99 disposal unproved")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V98_PREVIOUS, read, read_bound_file, label="V99")
    return prior, local, disposed


def read_v100_closed_basis(data, read, read_bound_file):
    previous = V100_PREVIOUS
    require(data.get("v100PreviewCloseout") == previous["closeout"], "post-V100 closeout reference invalid")
    closeout = read(previous["closeout"], "V100 closeout")
    proof = closeout.get("localQualification")
    actual = closeout["actual"]
    require(closeout.get("schemaVersion") == "navia-hpreview-v100-execution-closeout/v1"
            and closeout.get("runId") == V100_RUN and closeout.get("status") == "closed_consumed_prepared_hook_no_go"
            and all(closeout.get(key) == previous[key] for key in ("plan", "review", "controller"))
            and isinstance(proof, dict) and set(proof) == {"plan", "review", "receipt"}
            and proof["receipt"] == previous["localQualification"]
            and closeout["operationSlotSpent"] is True
            and closeout["retryAllowed"] is False and closeout["stagePass"] is False
            and closeout["failureCode"] == "B6_CANDIDATE_PREPARE_FAILED"
            and actual["candidatePrepared"] is True
            and all(actual[key] is False for key in ("preparedHookPassed", "preflightStarted", "runnerStarted",
                "order5Started", "order6Started", "requestTotalsKnown", "desktopDelivery", "publicProductTerminal"))
            and type(actual["providerCallsRecorded"]) is int and actual["providerCallsRecorded"] == 0,
            "post-V100 predecessor is not the exact spent prepared-hook refusal")
    plan, review, controller = (read(previous[key], f"V100 {key}") for key in ("plan", "review", "controller"))
    prior = plan["previewOperation"]
    require(prior["runId"] == V100_RUN
            and prior["authorizationId"] == V100_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and prior["standingAttempt"] == {"ordinal": 36, "previous": V99_PREVIOUS,
                                              "changeEvidence": prior["postV79Admission"]}
            and prior["authoritySpend"]["slot"] == 2 and prior["authoritySpend"]["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and prior["browserQualification"] == proof
            and data.get("v99StrictQualification") == closeout["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"]
            and review["reviewedPlanSha256"] == previous["plan"]["sha256"]
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["runId"] == V100_RUN and controller["planSha256"] == previous["plan"]["sha256"]
            and controller["lastPhase"] == "owned_root_created"
            and controller["reason"] == "operator_nonzero_before_recorded_preflight_child"
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"],
            "post-V100 predecessor plan, strict receipt or controller binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    disposal = closeout["disposal"]
    disposed = v79_utc(disposal["verifiedAtUtc"])
    require(all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostMountAbsent", "hostBuildUnchanged", "withinOriginalCutoff"))
            and finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V100 predecessor disposal unproved")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V99_PREVIOUS, read, read_bound_file, label="V100")
    return prior, local, disposed


def read_v101_closed_basis(data, read, read_bound_file):
    previous = V101_PREVIOUS
    require(data.get("v101PreviewCloseout") == previous["closeout"], "post-V101 closeout reference invalid")
    closeout = read(previous["closeout"], "V101 closeout")
    proof, actual = closeout["localQualification"], closeout["actual"]
    require(closeout["schemaVersion"] == "navia-hpreview-v101-execution-closeout/v1"
            and closeout["runId"] == V101_RUN and closeout["status"] == "closed_consumed_order5_unexpected_no_go"
            and all(closeout[key] == previous[key] for key in ("plan", "review", "controller", "terminalManifest"))
            and closeout["previewTerminal"] == previous["terminal"]
            and set(proof) == {"plan", "review", "receipt"} and proof["receipt"] == previous["localQualification"]
            and closeout["operationSlotSpent"] is True and closeout["localSlotSpent"] is True
            and closeout["retryAllowed"] is False and closeout["stagePass"] is False
            and closeout["failureCode"] == "B6_CANDIDATE_SEQUENCER_FAILED"
            and closeout["order5FailureCode"] == "B6_RUNNER_UNEXPECTED_FAILURE" and closeout["rootCause"] == "unknown"
            and all(actual[key] is True for key in ("candidatePrepared", "preparedHookPassed", "preflightPassed",
                "runnerStarted", "order5Started", "order5SourceQualified", "order5ArtifactBound",
                "order5DisplayCaptured", "publicProductTerminalRecordPresent"))
            and all(actual[key] is False for key in ("order5FullReady", "order6Started", "requestTotalsKnown",
                "desktopDelivery", "controllerClaimsProductTerminal"))
            and actual["graphOutboundRequests"] is None and actual["graphTerminal"] is None
            and type(actual["providerCallsRecorded"]) is int and actual["providerCallsRecorded"] == 3,
            "post-V101 predecessor is not the consumed order-5 no-go")
    manifest = previous["terminalManifest"]
    require(read_bound_file(manifest["path"], manifest["sha256"], "V101 terminal manifest")
            == f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode(), "post-V101 public manifest mismatch")
    plan, review, terminal, controller = (read(previous[key], f"V101 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior = plan["previewOperation"]
    spend, ledger, predicate = prior["authoritySpend"], terminal["actionLedger"], terminal["previewPredicate"]
    primary, secondary = terminal["sources"]
    require(prior["runId"] == V101_RUN and prior["authorizationId"] == terminal["authorizationId"]
            == V101_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and prior["standingAttempt"] == {"ordinal": 37, "previous": V100_PREVIOUS,
                                              "changeEvidence": prior["postV79Admission"]}
            and prior["browserQualification"] == proof and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and data.get("v99StrictQualification") == closeout["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"]
            and review["reviewedPlanSha256"] == previous["plan"]["sha256"] and review["strictGraphRoutingReviewed"] is True
            and all(row["runId"] == V101_RUN and row["planSha256"] == previous["plan"]["sha256"]
                    for row in (terminal, controller))
            and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["schemaVersion"] == "navia-hpreview-bounded-terminal/v6"
            and terminal["failureCode"] == closeout["failureCode"]
            and primary["order"] == 5 and primary["disposition"] == "failed"
            and primary["failureCode"] == closeout["order5FailureCode"] and primary["attemptCount"] == 1
            and primary["requestCount"] == ledger["providerCall"] == actual["providerCallsRecorded"]
            and ledger["sourceAttempt"] == 1 and ledger["sourceCompletion"] == 0
            and secondary["order"] == 6 and secondary["attemptCount"] is None and secondary["requestCount"] is None
            and all(terminal[key] is True for key in ("preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved",
                                                     "browserIdentityVerified", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in ("operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and all(predicate[key] is True for key in ("primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured"))
            and all(predicate[key] is False for key in ("primaryFullEverReady", "secondaryCoreEverReady", "pairEverReady",
                "completeMediaFeedbackEverReady", "layoutDragged", "layoutReopened", "graphCleanupKnown"))
            and predicate["graphCompletions"] is None and terminal["graphOutboundRequests"] is None
            and terminal["graphOutcome"] == {"terminal": None, "failureCode": None, "cleanupState": "unknown"}
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["lastPhase"] == "runner_child_owned" and controller["reason"] == "operator_exit_nonzero"
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"],
            "post-V101 predecessor plan, terminal or controller binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    disposal = closeout["disposal"]
    disposed = v79_utc(disposal["verifiedAtUtc"])
    require(all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostMountAbsent", "hostBuildUnchanged", "ownedBrowserScratchRemoved", "withinOriginalCutoff"))
            and v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V101 predecessor disposal unproved")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V100_PREVIOUS, read, read_bound_file, label="V101")
    receipt = read(proof["receipt"], "V101 local receipt chronology")
    require(local["runId"] == V101_LOCAL_RUN
            and v79_utc(receipt["finishedAtUtc"]) < v79_run_time(V101_RUN) < v79_utc(terminal["finishedAtUtc"]),
            "post-V101 predecessor local or terminal chronology invalid")
    return prior, local, disposed


def read_v102_closed_basis(data, read, read_bound_file):
    previous = V102_PREVIOUS
    require(data.get("v102PreviewCloseout") == previous["closeout"], "post-V102 closeout reference invalid")
    closeout = read(previous["closeout"], "V102 closeout")
    proof, actual = closeout["localQualification"], closeout["actual"]
    request = {"route": "projection", "actor": "worker", "http2xxObserved": False}
    require(closeout["schemaVersion"] == "navia-hpreview-v102-execution-closeout/v1"
            and closeout["status"] == "closed_consumed_order5_source_changed_no_go" and closeout["runId"] == V102_RUN
            and all(closeout[key] == previous[key] for key in ("plan", "review", "controller", "terminalManifest",
                "cancellationObservation", "cancellationManifest"))
            and closeout["previewTerminal"] == previous["terminal"]
            and set(proof) == {"plan", "review", "receipt"} and proof["receipt"] == previous["localQualification"]
            and closeout["operationSlotSpent"] is True and closeout["localSlotSpent"] is True
            and closeout["retryAllowed"] is False and closeout["stagePass"] is False
            and closeout["order5FailureCode"] == "B6_STAGE_A_MEDIA_TASK_BLOCKED"
            and closeout["cancellation"] == {"initiator": "source-changed", "sourceChange": "different-video",
                                            "observedRequest": request, "trigger": "unknown"}
            and closeout["cancellation"]["observedRequest"]["http2xxObserved"] is False
            and all(actual[key] is True for key in ("candidatePrepared", "preparedHookPassed", "preflightPassed",
                "runnerStarted", "order5Started", "order5SourceQualified", "publicProductTerminalRecordPresent"))
            and all(actual[key] is False for key in ("order5ArtifactBound", "order5DisplayCaptured", "order5FullReady",
                "order6Started", "requestTotalsKnown", "desktopDelivery", "controllerClaimsProductTerminal"))
            and type(actual["providerCallsRecorded"]) is int and actual["providerCallsRecorded"] == 0,
            "post-V102 predecessor is not the consumed source-change no-go")
    for role, ref, name in (("terminalManifest", "terminal", "preview-terminal.json"),
                            ("cancellationManifest", "cancellationObservation", "cancellation-observation.json")):
        manifest = previous[role]
        require(read_bound_file(manifest["path"], manifest["sha256"], f"V102 {role}")
                == f"{previous[ref]['sha256']}  {name}\n".encode(), "post-V102 public manifest mismatch")
    plan, review, terminal, controller, cancellation = (read(previous[key], f"V102 {key}") for key in (
        "plan", "review", "terminal", "controller", "cancellationObservation"))
    prior = plan["previewOperation"]
    spend, ledger, predicate = prior["authoritySpend"], terminal["actionLedger"], terminal["previewPredicate"]
    primary, secondary = terminal["sources"]
    require(prior["runId"] == V102_RUN and prior["authorizationId"] == terminal["authorizationId"]
            == V102_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and prior["standingAttempt"] == {"ordinal": 38, "previous": V101_PREVIOUS,
                                             "changeEvidence": prior["postV79Admission"]}
            and prior["browserQualification"] == proof and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and data.get("v99StrictQualification") == closeout["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"]
            and review["reviewedPlanSha256"] == previous["plan"]["sha256"] and review["strictGraphRoutingReviewed"] is True
            and all(row["runId"] == V102_RUN and row["planSha256"] == previous["plan"]["sha256"]
                    for row in (terminal, controller, cancellation))
            and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["schemaVersion"] == "navia-hpreview-bounded-terminal/v6"
            and terminal["failureCode"] is None
            and terminal["mediaTaskTerminal"] == {"state": "cancelled", "reason": "cancelled"}
            and primary["order"] == 5 and primary["disposition"] == "blocked"
            and primary["failureCode"] == closeout["order5FailureCode"]
            and type(primary["attemptCount"]) is int and primary["attemptCount"] == 0 and primary["requestCount"] is None
            and all(type(ledger[key]) is int and ledger[key] == count for key, count in (
                ("sourceAttempt", 1), ("mediaTask", 1), ("sourceCompletion", 0), ("runtimeSynthesize", 0), ("providerCall", 0)))
            and secondary["order"] == 6 and secondary["attemptCount"] is None and secondary["requestCount"] is None
            and all(terminal[key] is True for key in ("preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved",
                                                     "browserIdentityVerified", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in ("operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and predicate["primarySourceQualified"] is True
            and all(predicate[key] is False for key in ("primaryArtifactBound", "primaryDisplayCaptured",
                "primaryFullEverReady", "secondaryCoreEverReady", "pairEverReady", "completeMediaFeedbackEverReady",
                "layoutDragged", "layoutReopened", "graphCleanupKnown"))
            and predicate["graphCompletions"] is None and terminal["graphOutboundRequests"] is None
            and terminal["graphOutcome"] == {"terminal": None, "failureCode": None, "cleanupState": "unknown"}
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["lastPhase"] == "runner_child_owned" and controller["reason"] == "operator_exit_nonzero"
            and controller["operatorExitObserved"] is True
            and type(controller["exitCode"]) is int and controller["exitCode"] == 1
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"],
            "post-V102 predecessor plan, terminal or controller binding invalid")
    require(cancellation == {
        "schemaVersion": "navia-hpreview-cancellation-observation/v3", "runId": V102_RUN,
        "planSha256": previous["plan"]["sha256"], "terminalSha256": previous["terminal"]["sha256"],
        "observationWindow": "after-outline-binding-through-first-cancelled-poll",
        "observedRequests": [request], "initiator": "source-changed", "sourceChange": "different-video",
    } and cancellation["observedRequests"][0]["http2xxObserved"] is False,
        "post-V102 cancellation observation is not bound to the separate public terminal")
    finished = v79_utc(controller["finishedAtUtc"])
    disposal = closeout["disposal"]
    disposed = v79_utc(disposal["verifiedAtUtc"])
    require(all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostMountAbsent", "hostBuildUnchanged", "ownedBrowserScratchRemoved", "withinOriginalCutoff"))
            and v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V102 predecessor disposal unproved")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V101_PREVIOUS, read, read_bound_file, label="V102")
    receipt = read(proof["receipt"], "V102 local receipt chronology")
    require(local["runId"] == V102_LOCAL_RUN
            and v79_utc(receipt["finishedAtUtc"]) < v79_run_time(V102_RUN) < v79_utc(terminal["finishedAtUtc"]),
            "post-V102 predecessor local or terminal chronology invalid")
    return prior, local, disposed


def read_v103_closed_basis(data, read, read_bound_file):
    previous = V103_PREVIOUS
    require(data.get("v103PreviewCloseout") == previous["closeout"], "post-V103 closeout reference invalid")
    closeout = read(previous["closeout"], "V103 closeout")
    proof, actual = closeout["localQualification"], closeout["actual"]
    graph = {"terminal": "published", "failureCode": None, "cleanupState": "complete"}
    require(closeout["schemaVersion"] == "navia-hpreview-v103-execution-closeout/v1"
            and closeout["status"] == "closed_consumed_primary_full_secondary_not_ready"
            and closeout["runId"] == V103_RUN
            and all(closeout[key] == previous[key] for key in ("plan", "review", "controller", "terminalManifest"))
            and closeout["previewTerminal"] == previous["terminal"]
            and set(proof) == {"plan", "review", "receipt"} and proof["receipt"] == previous["localQualification"]
            and closeout["operationSlotSpent"] is True and closeout["localSlotSpent"] is True
            and closeout["retryAllowed"] is False and closeout["stagePass"] is False
            and all(actual[key] is True for key in ("preflightPassed", "primaryFullEverReady", "secondaryAttemptObserved",
                "layoutDragged", "layoutReopened", "publicProductTerminalRecordPresent"))
            and all(actual[key] is False for key in ("secondaryCoreEverReady", "desktopDelivery", "requestTotalsKnown",
                "controllerClaimsProductTerminal"))
            and actual["graphOutcome"] == graph and actual["secondaryFirstFailure"] == "unknown"
            and actual["publicFailureCode"] == "B6_CANDIDATE_SEQUENCER_FAILED"
            and actual["primaryMachineRowFailureCode"] == "B6_RUNNER_UNEXPECTED_FAILURE"
            and type(actual["ledgerProviderCalls"]) is int and actual["ledgerProviderCalls"] == 3,
            "post-V103 predecessor is not the consumed primary-full secondary-not-ready result")
    manifest = previous["terminalManifest"]
    require(read_bound_file(manifest["path"], manifest["sha256"], "V103 terminal manifest")
            == f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode(),
            "post-V103 public manifest mismatch")
    plan, review, terminal, controller = (read(previous[key], f"V103 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior = plan["previewOperation"]
    spend, ledger, predicate = prior["authoritySpend"], terminal["actionLedger"], terminal["previewPredicate"]
    primary, secondary = terminal["sources"]
    require(prior["runId"] == V103_RUN and prior["authorizationId"] == terminal["authorizationId"]
            == V103_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and prior["standingAttempt"] == {"ordinal": 39, "previous": V102_PREVIOUS,
                                             "changeEvidence": prior["postV79Admission"]}
            and prior["browserQualification"] == proof and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and data.get("v99StrictQualification") == closeout["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"]
            and review["reviewedPlanSha256"] == previous["plan"]["sha256"] and review["strictGraphRoutingReviewed"] is True
            and all(row["runId"] == V103_RUN and row["planSha256"] == previous["plan"]["sha256"]
                    for row in (terminal, controller))
            and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["schemaVersion"] == "navia-hpreview-bounded-terminal/v6"
            and terminal["failureCode"] == actual["publicFailureCode"] and terminal["mediaTaskTerminal"] is None
            and primary["order"] == 5 and primary["failureCode"] == actual["primaryMachineRowFailureCode"]
            and secondary["order"] == 6 and secondary["qualified"] is False and secondary["artifactBound"] is False
            and secondary["attemptCount"] is None and secondary["requestCount"] is None
            and all(type(ledger[key]) is int and ledger[key] == count for key, count in (
                ("sourceAttempt", 2), ("mediaTask", 2), ("runtimeSynthesize", 1), ("providerCall", 3)))
            and all(terminal[key] is True for key in ("preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved",
                                                     "browserIdentityVerified", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in ("operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and all(predicate[key] is True for key in ("primarySourceQualified", "primaryArtifactBound",
                "primaryDisplayCaptured", "primaryFullEverReady", "layoutDragged", "layoutReopened", "graphCleanupKnown"))
            and all(predicate[key] is False for key in ("secondaryCoreEverReady", "pairEverReady", "completeMediaFeedbackEverReady"))
            and type(predicate["graphCompletions"]) is int and predicate["graphCompletions"] == 1
            and type(terminal["graphOutboundRequests"]) is int and terminal["graphOutboundRequests"] == 1
            and terminal["graphOutcome"] == graph
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["lastPhase"] == "runner_child_owned" and controller["reason"] == "operator_exit_nonzero"
            and controller["operatorExitObserved"] is True
            and type(controller["exitCode"]) is int and controller["exitCode"] == 1
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"],
            "post-V103 predecessor plan, terminal or controller binding invalid")
    finished = v79_utc(controller["finishedAtUtc"])
    disposal = closeout["disposal"]
    disposed = v79_utc(disposal["verifiedAtUtc"])
    require(all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostMountAbsent", "hostBuildUnchanged", "ownedBrowserScratchRemoved", "withinOriginalCutoff"))
            and v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V103 predecessor disposal unproved")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V102_PREVIOUS, read, read_bound_file, label="V103")
    receipt = read(proof["receipt"], "V103 local receipt chronology")
    require(local["runId"] == V103_LOCAL_RUN
            and v79_utc(receipt["finishedAtUtc"]) < v79_run_time(V103_RUN) < v79_utc(terminal["finishedAtUtc"]),
            "post-V103 predecessor local or terminal chronology invalid")
    return prior, local, disposed


def read_v104_closed_basis(data, read, read_bound_file):
    previous = V104_PREVIOUS
    require(data.get("v104PreviewCloseout") == previous["closeout"], "post-V104 closeout reference invalid")
    closeout = read(previous["closeout"], "V104 closeout")
    proof, actual, disposal = (closeout[key] for key in ("localQualification", "actual", "disposal"))
    refusal = {"stage": "source_qualification", "category": "source_unavailable", "qualificationEvidence": "valid"}
    # These refs belong to the pinned closeout, not the successor identity.
    refusal_ref, refusal_manifest = (closeout[key] for key in ("order6Refusal", "order6RefusalManifest"))
    require(closeout["schemaVersion"] == "navia-hpreview-v104-execution-closeout/v1"
            and closeout["status"] == "closed_no_complete_human_preview" and closeout["runId"] == V104_RUN
            and all(closeout[key] == previous[key] for key in (
                "plan", "review", "controller", "terminalManifest"))
            and closeout["previewTerminal"] == previous["terminal"]
            and set(proof) == {"plan", "review", "receipt"} and proof["receipt"] == previous["localQualification"]
            and all(closeout[key] is True for key in ("localSlotSpent", "operationSlotSpent"))
            and all(closeout[key] is False for key in ("retryAllowed", "stagePass"))
            and all(actual[key] is True for key in ("preflightPassed", "primaryFullEverReady", "secondaryAttemptObserved"))
            and all(actual[key] is False for key in ("secondaryCoreEverReady", "desktopDelivery",
                                                     "desktopManifestVerified", "requestTotalsKnown"))
            and actual["secondaryFirstRefusal"] == refusal
            and all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostBuildUnchanged", "ownedBrowserScratchRemoved", "withinOriginalCutoff")),
            "post-V104 predecessor closeout or disposal invalid")
    for manifest, artifact in ((previous["terminalManifest"], previous["terminal"]),
                               (refusal_manifest, refusal_ref)):
        require(read_bound_file(manifest["path"], manifest["sha256"], "V104 public manifest")
                == f"{artifact['sha256']}  {PurePosixPath(artifact['path']).name}\n".encode(),
                "post-V104 public manifest mismatch")
    plan, review, terminal, controller = (read(previous[key], f"V104 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior, predicate = plan["previewOperation"], terminal["previewPredicate"]
    spend, source = prior["authoritySpend"], prior["sourceBuildBinding"]
    primary, secondary = terminal["sources"]
    require(prior["runId"] == terminal["runId"] == controller["runId"] == V104_RUN
            and prior["authorizationId"] == terminal["authorizationId"]
            == V104_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and prior["postV79Admission"] == V104_EXECUTED_INTENT
            and prior["standingAttempt"] == review["reviewedStandingAttempt"] == {
                "ordinal": 40, "previous": V103_PREVIOUS, "changeEvidence": prior["postV79Admission"]}
            and prior["browserQualification"] == proof and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and data.get("v99StrictQualification") == closeout["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"]
            and review["reviewedPlanSha256"] == terminal["planSha256"] == controller["planSha256"]
            == previous["plan"]["sha256"] and review["strictGraphRoutingReviewed"] is True
            and closeout["sourceFreeze"] == {"path": source["sourceReview"], "sha256": source["sourceReviewSha256"]}
            and terminal["schemaVersion"] == "navia-hpreview-bounded-terminal/v6"
            and terminal["reviewSha256"] == previous["review"]["sha256"]
            and terminal["failureCode"] == actual["publicFailureCode"] == "B6_CANDIDATE_SEQUENCER_FAILED"
            and primary["order"] == 5 and secondary["order"] == 6
            and secondary["qualified"] is False and secondary["artifactBound"] is False
            and secondary["attemptCount"] is None and secondary["requestCount"] is None
            and terminal["actionLedger"]["sourceAttempt"] == terminal["actionLedger"]["mediaTask"] == 2
            and terminal["actionLedger"]["providerCall"] == actual["ledgerProviderCalls"] == 3
            and all(terminal[key] is True for key in ("preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved",
                                                     "browserIdentityVerified", "actionLedgerIntegrityKnown"))
            and all(terminal[key] is False for key in ("operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"))
            and predicate["primaryFullEverReady"] is True and predicate["secondaryCoreEverReady"] is False
            and controller["schemaVersion"] == "navia-hpreview-supervisor-exit/v2"
            and controller["lastPhase"] == "runner_child_owned" and controller["reason"] == "operator_exit_nonzero"
            and controller["operatorExitObserved"] is True and controller["exitCode"] == actual["controllerExitCode"] == 1
            and controller["custodyDisposal"] == "no_bridge_disposal" and controller["rootAbsent"] is True
            and controller["productTerminal"] is False and controller["stagePass"] is False
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"],
            "post-V104 predecessor plan, terminal or controller binding invalid")
    require(read(refusal_ref, "V104 public order-6 refusal") == {
        "schemaVersion": "navia-hpreview-order6-refusal/v1", "runId": V104_RUN,
        "planSha256": previous["plan"]["sha256"], "terminalSha256": previous["terminal"]["sha256"],
        "order": 6, "refusal": refusal,
    }, "post-V104 order-6 refusal does not bind the consumed terminal")
    historical_intent = read(V104_EXECUTED_INTENT, "V104 historical intent")
    require(historical_intent["schemaVersion"] == "navia-hpreview-v103-successor-intent/v1"
            and historical_intent["previous"] == V103_PREVIOUS and historical_intent["buildReview"] == V104_BUILD_REVIEW,
            "post-V104 historical intent or effective build review invalid")
    finished, disposed = v79_utc(controller["finishedAtUtc"]), v79_utc(disposal["verifiedAtUtc"])
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V103_PREVIOUS, read, read_bound_file, label="V104")
    receipt = read(proof["receipt"], "V104 local receipt chronology")
    # Public records prove closure; production checks the retained dual debit at its original write time.
    require(local["runId"] == V104_LOCAL_RUN
            and v79_utc(receipt["finishedAtUtc"]) < v79_run_time(V104_RUN)
            < v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V104 predecessor local, terminal or disposal chronology invalid")
    return prior, local, disposed


def read_v106_closed_basis(data, read, read_bound_file):
    previous = V106_PREVIOUS
    require(data.get("v106PreviewCloseout") == V106_CLOSEOUT, "post-V106 closeout reference invalid")
    closed = read(V106_CLOSEOUT, "V106 closeout")
    plan, review, terminal, controller = (read(previous[key], f"V106 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior, proof = plan["previewOperation"], closed["localQualification"]
    spend, source = prior["authoritySpend"], prior["sourceBuildBinding"]
    actual, disposal = closed["actual"], closed["disposal"]
    debit = v79_utc(closed["originalDebitUtc"])
    finished, disposed = v79_utc(closed["finishedAtUtc"]), v79_utc(disposal["verifiedAtUtc"])
    require(closed["schemaVersion"] == "navia-hpreview-v106-execution-closeout/v1"
            and closed["status"] == "closed_no_complete_human_preview"
            and closed["runId"] == prior["runId"] == terminal["runId"] == controller["runId"] == V106_RUN
            and prior["authorizationId"] == terminal["authorizationId"]
            == V106_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and all(closed[key] == previous[key] for key in ("plan", "review", "controller", "terminalManifest"))
            and closed["previewTerminal"] == previous["terminal"]
            and review["reviewedPlanSha256"] == terminal["planSha256"] == controller["planSha256"]
            == previous["plan"]["sha256"]
            and prior["standingAttempt"] == review["reviewedStandingAttempt"] == {
                "ordinal": 42, "previous": V104_PREVIOUS, "changeEvidence": V106_EXECUTED_INTENT}
            and prior["postV79Admission"] == V106_EXECUTED_INTENT
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and data.get("v99StrictQualification") == closed["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"]
            and prior["browserQualification"] == proof and proof["receipt"] == previous["localQualification"]
            and closed["sourceFreeze"] == {"path": source["sourceReview"], "sha256": source["sourceReviewSha256"]}
            and all(closed[key] is True for key in ("localSlotSpent", "operationSlotSpent"))
            and all(closed[key] is False for key in ("retryAllowed", "stagePass"))
            and closed["order6Refusal"] is closed["order6RefusalManifest"] is None
            and all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostBuildUnchanged", "ownedBrowserScratchRemoved", "withinOriginalCutoff"))
            and terminal["preflightPassed"] is actual["preflightPassed"] is True
            and terminal["actionLedger"]["sourceAttempt"] == terminal["actionLedger"]["mediaTask"] == 1
            and terminal["actionLedger"]["providerCall"] == actual["ledgerProviderCalls"] == 3
            and terminal["requestTotalsKnown"] is actual["requestTotalsKnown"] is False
            and actual["graphOutboundRequests"] is None
            and all(actual[key] is False for key in ("primaryFullEverReady", "secondaryAttemptObserved",
                "secondaryCoreEverReady", "desktopDelivery", "desktopManifestVerified", "graphPublished"))
            and terminal["operationSucceeded"] is False and terminal["ownedRootRemoved"] is True
            and terminal["failureCode"] == actual["publicFailureCode"] == "B6_CANDIDATE_SEQUENCER_FAILED"
            and all(terminal["previewPredicate"][key] is True for key in (
                "primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured"))
            and terminal["previewPredicate"]["graphCompletions"] == 0
            and controller["operatorExitObserved"] is True and controller["exitCode"] == actual["controllerExitCode"] == 1
            and controller["rootAbsent"] is True and controller["finishedAtUtc"] == closed["finishedAtUtc"],
            "post-V106 predecessor identity, negative result or disposal invalid")
    for manifest, artifact in ((previous["terminalManifest"], previous["terminal"]),
                               (closed["graphRefusalManifest"], closed["graphRefusal"])):
        require(read_bound_file(manifest["path"], manifest["sha256"], "V106 public manifest")
                == f"{artifact['sha256']}  {PurePosixPath(artifact['path']).name}\n".encode(),
                "post-V106 public manifest mismatch")
    refusal = read(closed["graphRefusal"], "V106 graph refusal")
    require(refusal["schemaVersion"] == "navia-hpreview-graph-refusal/v1"
            and refusal["runId"] == V106_RUN and refusal["planSha256"] == previous["plan"]["sha256"]
            and refusal["diagnostic"]["validationStage"] == actual["graphValidationStage"] == "scope_expansion"
            and refusal["diagnostic"]["failureClass"] == actual["graphFailureClass"] == "edge_endpoint"
            and refusal["cleanup"] == {"scratchRemoved": True, "rootRemoved": True},
            "post-V106 graph refusal does not bind the consumed plan")
    intent = read(V106_EXECUTED_INTENT, "V106 historical intent")
    require(intent["previous"] == V104_PREVIOUS and intent["localOnlyCloseout"] == V105_CLOSEOUT
            and intent["buildReview"] == V106_BUILD_REVIEW, "V106 historical intent lineage invalid")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V104_PREVIOUS, read, read_bound_file,
        label="V106", predecessor_override=V105_CLOSEOUT, observer_on_operation=True)
    receipt = read(proof["receipt"], "V106 local receipt chronology")
    require(local["runId"] == V106_LOCAL_RUN
            and v79_utc(receipt["finishedAtUtc"]) < v79_run_time(V106_RUN) <= debit
            < v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V106 predecessor local, debit or disposal chronology invalid")
    validate_preview_standing_authority({key: spend[key] for key in ("approval", "envelope")},
                                        spend, prior, read_bound_file, debit)
    return prior, local, disposed


def read_v107_closed_basis(data, read, read_bound_file):
    previous = V107_PREVIOUS
    require(data.get("v107PreviewCloseout") == V107_CLOSEOUT, "post-V107 closeout reference invalid")
    closed = read(V107_CLOSEOUT, "V107 closeout")
    plan, review, terminal, controller = (read(previous[key], f"V107 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior, proof = plan["previewOperation"], closed["localQualification"]
    spend, source = prior["authoritySpend"], prior["sourceBuildBinding"]
    actual, disposal = closed["actual"], closed["disposal"]
    debit, finished, disposed = map(v79_utc, (
        closed["originalDebitUtc"], closed["finishedAtUtc"], disposal["verifiedAtUtc"]))
    require(closed["schemaVersion"] == "navia-hpreview-v107-execution-closeout/v1"
            and closed["status"] == "closed_no_complete_human_preview"
            and closed["runId"] == prior["runId"] == terminal["runId"] == controller["runId"] == V107_RUN
            and prior["authorizationId"] == terminal["authorizationId"]
            == V107_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and all(closed[key] == previous[key] for key in ("plan", "review", "controller", "terminalManifest"))
            and closed["previewTerminal"] == previous["terminal"]
            and review["reviewedPlanSha256"] == terminal["planSha256"] == controller["planSha256"]
            == previous["plan"]["sha256"] and terminal["reviewSha256"] == previous["review"]["sha256"]
            and prior["standingAttempt"] == review["reviewedStandingAttempt"] == {
                "ordinal": 43, "previous": V106_PREVIOUS, "changeEvidence": V107_EXECUTED_INTENT}
            and prior["postV79Admission"] == V107_EXECUTED_INTENT
            and prior["browserQualification"] == proof and proof["receipt"] == previous["localQualification"]
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and closed["sourceFreeze"] == {"path": source["sourceReview"], "sha256": source["sourceReviewSha256"]}
            and data.get("v107StrictQualification") == closed["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"] == V107_STRICT_QUALIFICATION
            and review["strictGraphRoutingReviewed"] is True
            and closed["localSlotSpent"] is closed["operationSlotSpent"] is True
            and closed["retryAllowed"] is closed["stagePass"] is False
            and terminal["failureCode"] == actual["publicFailureCode"] == "HPREVIEW_OPERATION_CLEANUP_FAILED"
            and terminal["operationSucceeded"] is terminal["ownedRootRemoved"] is False
            and terminal["actionLedger"]["mediaTask"] == actual["mediaTaskStarts"] == 0
            and terminal["actionLedger"]["providerCall"] == actual["ledgerProviderCalls"] == 0
            and all(actual[key] is False for key in ("runnerTerminalObserved", "requestTotalsKnown",
                "primaryFullEverReady", "secondaryAttemptObserved", "secondaryCoreEverReady", "desktopDelivery"))
            and controller["rootAbsent"] is controller["productTerminal"] is False
            and controller["operatorExitObserved"] is True
            and controller["exitCode"] == actual["controllerExitCode"] == 1
            and controller["finishedAtUtc"] == closed["finishedAtUtc"]
            and disposal["operatorTerminalRootRemoved"] is False
            and type(disposal["postExitRunProcessMatches"]) is int and disposal["postExitRunProcessMatches"] == 0
            and all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostBuildUnchanged", "ownedBrowserScratchRemoved", "postExitOwnedRootRemoved",
                "operatorExitObserved", "withinOriginalCutoff")),
            "post-V107 spent result or separate post-exit disposal invalid")
    manifest, artifact = previous["terminalManifest"], previous["terminal"]
    require(read_bound_file(manifest["path"], manifest["sha256"], "V107 terminal manifest")
            == f"{artifact['sha256']}  preview-terminal.json\n".encode(),
            "post-V107 terminal manifest mismatch")
    intent = read(V107_EXECUTED_INTENT, "V107 historical intent")
    require(intent["previous"] == V106_PREVIOUS and intent["buildReview"] == V107_BUILD_REVIEW,
            "post-V107 historical intent lineage invalid")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V106_PREVIOUS, read, read_bound_file,
        label="V107", predecessor_override=V106_CLOSEOUT, observer_on_operation=True)
    receipt = read(proof["receipt"], "V107 local receipt chronology")
    require(local["runId"] == V107_LOCAL_RUN
            and v79_utc(receipt["finishedAtUtc"]) < v79_run_time(V107_RUN) <= debit
            < v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V107 predecessor local, debit or post-exit disposal chronology invalid")
    validate_preview_standing_authority({key: spend[key] for key in ("approval", "envelope")},
                                        spend, prior, read_bound_file, debit)
    return prior, local, disposed


def read_v108_closed_basis(data, read, read_bound_file):
    previous = V108_PREVIOUS
    require(data.get("v108PreviewCloseout") == V108_CLOSEOUT, "post-V108 closeout reference invalid")
    closed = read(V108_CLOSEOUT, "V108 closeout")
    plan, review, terminal, controller = (read(previous[key], f"V108 {key}") for key in (
        "plan", "review", "terminal", "controller"))
    prior, proof = plan["previewOperation"], closed["localQualification"]
    spend, source = prior["authoritySpend"], prior["sourceBuildBinding"]
    actual, disposal = closed["actual"], closed["disposal"]
    debit, finished, disposed = map(v79_utc, (
        closed["originalDebitUtc"], closed["finishedAtUtc"], disposal["verifiedAtUtc"]))
    require(closed["schemaVersion"] == "navia-hpreview-v108-execution-closeout/v1"
            and closed["status"] == "closed_no_complete_human_preview"
            and closed["runId"] == prior["runId"] == terminal["runId"] == controller["runId"] == V108_RUN
            and prior["authorizationId"] == terminal["authorizationId"]
            == V108_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
            and all(closed[key] == previous[key] for key in ("plan", "review", "controller", "terminalManifest"))
            and closed["previewTerminal"] == previous["terminal"]
            and review["reviewedPlanSha256"] == terminal["planSha256"] == controller["planSha256"]
            == previous["plan"]["sha256"] and terminal["reviewSha256"] == previous["review"]["sha256"]
            and prior["standingAttempt"] == review["reviewedStandingAttempt"] == {
                "ordinal": 44, "previous": V107_PREVIOUS, "changeEvidence": V108_EXECUTED_INTENT}
            and prior["postV79Admission"] == V108_EXECUTED_INTENT
            and prior["browserQualification"] == proof and proof["receipt"] == previous["localQualification"]
            and spend["slot"] == 2 and spend["effectSlot"] == 1
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and closed["sourceFreeze"] == {"path": source["sourceReview"], "sha256": source["sourceReviewSha256"]}
            and data.get("v108StrictQualification") == closed["strictSyntheticQualification"]
            == prior["strictGraphRouting"]["qualification"] == V108_STRICT_QUALIFICATION
            and review["strictGraphRoutingReviewed"] is True
            and closed["localSlotSpent"] is closed["operationSlotSpent"] is True
            and closed["retryAllowed"] is closed["stagePass"] is False,
            "post-V108 spent result or disposal reference invalid")
    require(terminal["failureCode"] == actual["publicFailureCode"] == "B6_CANDIDATE_SEQUENCER_FAILED"
            and terminal["operationSucceeded"] is False
            and terminal["ownedRootRemoved"] is True
            and terminal["preflightPassed"] is True
            and terminal["stagePass"] is False
            and terminal["actionLedger"]["mediaTask"] == actual["mediaTaskStarts"] == 2
            and terminal["actionLedger"]["providerCall"] == actual["ledgerProviderCalls"] == 3
            and actual["preflightPassed"] is True
            and actual["primaryFullEverReady"] is True
            and actual["secondaryAttemptObserved"] is True
            and actual["secondaryCoreEverReady"] is False
            and actual["desktopDelivery"] is False
            and actual["desktopManifestVerified"] is False
            and actual["requestTotalsKnown"] is False
            and actual["runnerOwnershipVerified"] is True
            and actual["runnerTerminalObserved"] is True
            and actual["graphPublished"] is True
            and actual["graphOutboundRequests"] == 1
            and actual["graphValidationStage"] is None
            and actual["graphFailureClass"] is None
            and controller["rootAbsent"] is True
            and controller["productTerminal"] is False
            and controller["operatorExitObserved"] is True
            and controller["exitCode"] == actual["controllerExitCode"] == 1
            and controller["finishedAtUtc"] == closed["finishedAtUtc"]
            and "postExitRunProcessMatches" not in disposal
            and disposal["postExitOwnedRootRemoved"] is False
            and all(disposal[key] is True for key in ("rootAbsent", "stagingAbsent", "stagedCredentialAbsent",
                "hostBuildUnchanged", "ownedBrowserScratchRemoved", "operatorTerminalRootRemoved",
                "operatorExitObserved", "withinOriginalCutoff")),
            "post-V108 spent result or separate post-exit disposal invalid")
    manifest, artifact = previous["terminalManifest"], previous["terminal"]
    require(read_bound_file(manifest["path"], manifest["sha256"], "V108 terminal manifest")
            == f"{artifact['sha256']}  preview-terminal.json\n".encode(),
            "post-V108 terminal manifest mismatch")
    intent = read(V108_EXECUTED_INTENT, "V108 historical intent")
    require(intent["previous"] == V107_PREVIOUS and intent["buildReview"] == V108_BUILD_REVIEW,
            "post-V108 historical intent lineage invalid")
    local = read_closed_dual_local_proof(plan, proof, finished, previous, V107_CLOSEOUT, read, read_bound_file,
        label="V108", predecessor_override=V107_CLOSEOUT, observer_on_operation=True)
    receipt = read(proof["receipt"], "V108 local receipt chronology")
    require(local["runId"] == V108_LOCAL_RUN
            and v79_utc(receipt["finishedAtUtc"]) < v79_run_time(V108_RUN) <= debit
            < v79_utc(terminal["finishedAtUtc"]) <= finished < disposed < v79_utc(prior["deleteByUtc"]),
            "post-V108 predecessor local, debit or post-exit disposal chronology invalid")
    validate_preview_standing_authority({key: spend[key] for key in ("approval", "envelope")},
                                        spend, prior, read_bound_file, debit)
    return prior, local, disposed


def read_v79_successor(data, admission, read_bound_file, *, ordinal=16):
    def read(ref, label):
        return read_v79_record(ref, label, read_bound_file)

    require(type(ordinal) is int and ordinal in MOUNTED_STANDING_PREDECESSORS,
            "mounted standing successor ordinal invalid")
    if ordinal == 45:
        version = "v108"
        prior, old_local, finished = read_v108_closed_basis(data, read, read_bound_file)
    elif ordinal == 44:
        version = "v107"
        prior, old_local, finished = read_v107_closed_basis(data, read, read_bound_file)
    elif ordinal == 43:
        version = "v106"
        prior, old_local, finished = read_v106_closed_basis(data, read, read_bound_file)
    elif ordinal in (41, 42):
        version = "v104" if ordinal == 41 else "v105"
        prior, old_local, finished = read_v104_closed_basis(data, read, read_bound_file)
        if ordinal == 42:
            spent_local = read_v105_local_only_closeout(data, read)
            require(finished < v79_utc(spent_local["atUtc"]), "post-V105 closeout predates V104 disposal")
            finished = v79_utc(spent_local["atUtc"])
    elif ordinal == 40:
        version = "v103"
        prior, old_local, finished = read_v103_closed_basis(data, read, read_bound_file)
    elif ordinal == 39:
        version = "v102"
        prior, old_local, finished = read_v102_closed_basis(data, read, read_bound_file)
    elif ordinal == 38:
        version = "v101"
        prior, old_local, finished = read_v101_closed_basis(data, read, read_bound_file)
    elif ordinal == 37:
        version = "v100"
        prior, old_local, finished = read_v100_closed_basis(data, read, read_bound_file)
    elif ordinal == 36:
        version = "v99"
        prior, old_local, finished = read_v99_closed_basis(data, read, read_bound_file)
    elif ordinal == 35:
        version = "v98"
        prior, old_local, finished = read_v98_closed_basis(data, read, read_bound_file)
    elif ordinal == 34:
        version = "v97"
        prior, old_local, finished = read_v97_closed_basis(data, read, read_bound_file)
    elif ordinal == 33:
        version = "v96"
        prior, old_local, finished = read_v96_closed_basis(data, read, read_bound_file)
    elif ordinal == 32:
        version = "v95"
        prior, old_local, finished = read_v95_closed_basis(data, read, read_bound_file)
    elif ordinal == 31:
        version = "v94"
        prior, old_local, finished = read_v94_closed_basis(data, read, read_bound_file)
    elif ordinal == 30:
        version = "v93"
        prior, old_local, finished = read_v93_closed_basis(data, read, read_bound_file)
    elif ordinal == 29:
        version = "v92"
        prior, old_local, finished = read_v92_closed_basis(data, read, read_bound_file)
    elif ordinal == 28:
        version = "v91"
        prior, old_local, finished = read_v91_closed_basis(data, read, read_bound_file)
    elif ordinal == 27:
        version = "v90"
        prior, old_local, finished = read_v90_closed_basis(data, read, read_bound_file)
    elif ordinal == 26:
        version = "v89"
        prior, old_local, finished = read_v89_closed_basis(data, read, read_bound_file)
    elif ordinal == 25:
        version = "v88"
        prior, old_local, finished = read_v88_closed_basis(data, read, read_bound_file)
    elif ordinal == 24:
        version = "v87"
        prior, old_local, finished = read_v87_closed_basis(data, read, read_bound_file)
    elif ordinal == 23:
        version = "v86"
        prior, old_local, finished = read_v86_closed_basis(data, read, read_bound_file)
    elif ordinal == 22:
        version = "v85"
        prior, old_local, finished = read_v85_closed_basis(data, read, read_bound_file)
    elif ordinal == 21:
        version = "v84"
        prior, old_local, finished = read_v84_closed_basis(data, read, read_bound_file)
    elif ordinal == 20:
        version = "v83"
        prior, old_local, finished = read_v83_closed_basis(data, read, read_bound_file)
    elif ordinal == 19:
        version = "v82"
        prior, old_local, finished = read_v82_closed_basis(data, read, read_bound_file)
    else:
        version, reader = {16: ("v79", read_v79_closed_basis), 17: ("v80", read_v80_closed_basis),
                           18: ("v81", read_v81_closed_basis)}[ordinal]
        prior, old_local, finished = reader(data, read)
    old_spend = old_local["authority"] if version in LOCAL_NO_GO_VERSIONS else prior["authoritySpend"]
    previous, scope_ref = MOUNTED_STANDING_PREDECESSORS[ordinal]
    return read_mounted_standing_successor(data, admission, read_bound_file, read, prior, old_local,
                                           finished, old_spend, previous, scope_ref, version)


def read_v79_closed_basis(data, read):
    closeout = data.get("v79DualPreviewCloseout", {})
    ledger = {"totalSlot": 4, "dualEffectSlot": 2, "localConsumed": 2, "dualConsumed": 2}
    require(isinstance(closeout, dict) and closeout.get("status") == "closed_consumed_preview_seek_no_go"
            and closeout.get("runId") == V79_RUN and closeout.get("authorizationId") == V79_AUTHORIZATION
            and all(closeout.get(key) == V79_PREVIOUS[role] for key, role in (
                ("plan", "plan"), ("previewTerminal", "terminal"), ("controllerReceipt", "controller")))
            and json.dumps(closeout.get("ledger"), sort_keys=True) == json.dumps(ledger, sort_keys=True)
            and closeout.get("primaryFailure") == "B6_PREVIEW_SEEK_BLOCKED"
            and closeout.get("underlyingSeekFailure") == "unknown"
            and type(closeout.get("providerCallsRecorded")) is int and closeout["providerCallsRecorded"] == 3
            and all(closeout.get(key) is True for key in (
                "mappingAndSourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "rootAbsent", "hostMountAbsent"))
            and all(closeout.get(key) is False for key in (
                "order6Started", "desktopReportPublished", "retryUnchangedAllowed", "stagePass", "requestTotalsKnown")),
            "post-V79 predecessor closeout invalid")
    plan, terminal, controller = (read(V79_PREVIOUS[key], f"V79 {key}") for key in ("plan", "terminal", "controller"))
    prior = plan["previewOperation"]
    old_spend = prior["authoritySpend"]
    old_local = read(prior["browserQualification"]["plan"], "V79 prior local plan")
    finished = v79_utc(controller["finishedAtUtc"])
    require(prior["runId"] == V79_RUN and prior["authorizationId"] == V79_AUTHORIZATION
            and prior["standingAttempt"]["ordinal"] == 15 and old_spend["slot"] == 4 and old_spend["effectSlot"] == 2
            and all(row["runId"] == V79_RUN and row["planSha256"] == V79_PREVIOUS["plan"]["sha256"]
                    for row in (terminal, controller))
            and terminal["authorizationId"] == V79_AUTHORIZATION and terminal["operationSucceeded"] is False
            and terminal["ownedRootRemoved"] is True and terminal["ownedBrowserScratchRemoved"] is True
            and terminal["sources"][0]["failureCode"] == "B6_PREVIEW_SEEK_BLOCKED"
            and terminal["actionLedger"]["sourceAttempt"] == 1
            and all(terminal["sources"][1][key] is None for key in ("attemptCount", "requestCount"))
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1 and controller["rootAbsent"] is True
            and closeout.get("finishedAtUtc") == controller["finishedAtUtc"]
            and v79_utc(terminal["finishedAtUtc"]) <= finished
            and prior["launcherBinding"]["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY,
            "post-V79 predecessor identity or custody invalid")
    return prior, old_local, finished


def read_mounted_standing_successor(data, admission, read_bound_file, read, prior, old_local,
                                    finished, old_spend, previous, scope_ref, version):
    require(data.get("v79MappingMaterial") == V79_MAPPING_MATERIAL, "post-V79 mapping evidence invalid")
    material = read(V79_MAPPING_MATERIAL, "V79 mapping material")
    for relative, digest in material["sourcePins"].items():
        read_bound_file(relative, digest, "V79 tested mapping source")

    spec = read(admission, "post-V79 admission")
    authority = data.get("previewStandingAuthority")
    require(isinstance(authority, dict) and set(authority) == {"envelope", "approval"},
            "post-V79 authority binding invalid")
    envelope = read(authority["envelope"], "post-V79 envelope")
    approval = read(authority["approval"], "post-V79 approval")
    old_decision_id = (f"decision_{prior['postV79Admission']['sha256'][:32]}" if version in ("v102", "v103", "v104", "v105", "v106", "v107", "v108")
                       else read(old_spend["envelope"], "V79 prior envelope")["decisionId"])
    lineage = {"localOnlyCloseout"} if version == "v105" else set()
    require(set(spec) == {"schemaVersion", "previous", "buildReview", "local", "dual"} | lineage
            and spec["schemaVersion"] == f"navia-hpreview-{version}-successor-intent/v1" and spec["previous"] == previous
            and (version != "v105" or spec["localOnlyCloseout"] == V105_CLOSEOUT)
            and envelope.get("decisionId") == f"decision_{admission['sha256'][:32]}"
            and envelope["decisionId"] != old_decision_id
            and approval.get("decision") == "approved" and approval.get("decisionId") == envelope["decisionId"]
            and json.dumps(envelope.get("maximumStarts"), sort_keys=True)
            == json.dumps({"total": 2, "localQualification": 1, "dualPreview": 1}, sort_keys=True)
            and all(authority[key]["sha256"] != old_spend[key]["sha256"] for key in authority)
            and finished < v79_utc(envelope.get("notBeforeUtc")),
            "post-V79 fresh intent or authority invalid")
    if version == "v105":
        closed = read_v105_local_only_closeout(data, read)
        spent_local = read(closed["localQualification"]["plan"], "V105 spent local plan")
        require(envelope["decisionId"] != f"decision_{V105_SPENT_ADMISSION_SHA256[:32]}"
                and all(authority[key]["sha256"] != spent_local["authority"][key]["sha256"] for key in authority)
                and all(spec[kind]["runId"] not in (closed["qualifiedLocalRunId"], closed["dualDraftRunId"])
                        for kind in ("local", "dual")),
                "post-V105 cannot reuse the spent V105 authority or draft run identities")
    if version in ("v82", "v83", "v84", "v85", "v86", "v89", "v90", "v91", "v92", "v93", "v94", "v95", "v96") + LOCAL_NO_GO_VERSIONS:
        label = version.upper()
        require(data.get("hpreviewStandingUserDirection") == V82_STANDING_DIRECTION,
                f"post-{label} standing user direction reference invalid")
        direction = read(V82_STANDING_DIRECTION, "V82 standing user direction")
        require(direction.get("schemaVersion") == "navia-hpreview-user-standing-direction/v1"
                and direction.get("predecessorCloseout") == V82_PREVIOUS["controller"]
                and direction.get("activatesAnyOperation") is False,
                f"post-{label} standing user direction does not bind the V82 closeout")
        require(v79_utc(direction.get("startsAtUtc")) <= v79_utc(envelope.get("notBeforeUtc"))
                < v79_utc(envelope.get("expiresAtUtc")) <= v79_utc(direction.get("expiresAtUtc")),
                f"post-{label} envelope is outside the standing user direction window")
    for target in (spec["local"], spec["dual"]):
        require(isinstance(target, dict) and set(target) == {
            "runId", "authorizationId", "rootBasename", "latestStartUtc", "sessionStopUtc", "cleanupByUtc", "deleteByUtc"},
            "post-V79 target shape invalid")
        start = v79_run_time(target["runId"])
        latest, session, cleanup, dispose = (v79_utc(target[key]) for key in (
            "latestStartUtc", "sessionStopUtc", "cleanupByUtc", "deleteByUtc"))
        require(target["authorizationId"] == target["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1)
                and target["rootBasename"] == v79_owned_root_basename(target["runId"])
                and target["rootBasename"] not in (prior["rootBinding"]["basename"], old_local["rootBasename"])
                and finished < start <= latest and v79_utc(envelope["notBeforeUtc"]) < latest
                and latest < session < cleanup < dispose <= v79_utc(envelope.get("expiresAtUtc")),
                "post-V79 target is not fresh or in bounds")
    require(v79_run_time(spec["local"]["runId"]) < v79_run_time(spec["dual"]["runId"])
            and (version == "v79" or v79_run_time(prior["runId"]) < v79_run_time(spec["local"]["runId"]))
            and spec["local"]["rootBasename"] != spec["dual"]["rootBasename"], "post-V79 targets overlap or are out of order")
    if version in LOCAL_NO_GO_VERSIONS:
        require(v79_run_time(old_local["runId"]) < v79_run_time(spec["local"]["runId"]),
                f"post-{version.upper()} local identity must follow the consumed local identity")
    if version in ("v81", "v82", "v83", "v84", "v85", "v86", "v89", "v90", "v91", "v92", "v93", "v94", "v95", "v96", "v97", "v98", "v99", "v100", "v101", "v102", "v103", "v104", "v105", "v106", "v107", "v108") + LOCAL_NO_GO_VERSIONS:
        require(v79_utc(spec["local"]["cleanupByUtc"]) < v79_run_time(spec["dual"]["runId"]),
                f"post-{version.upper()} dual identity must follow local cleanup deadline")
    for key in ("latestStartUtc", "sessionStopUtc", "cleanupByUtc", "deleteByUtc"):
        require(re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", spec["dual"][key]) is not None,
                "post-V79 dual target requires whole-second UTC deadlines")

    review = read(spec["buildReview"], "post-V79 build review")
    scope = read(scope_ref, "mounted standing offline scope")
    if version in ("v81", "v82", "v83", "v84", "v85", "v86", "v89", "v90", "v91", "v92", "v93", "v94", "v95", "v96") + LOCAL_NO_GO_VERSIONS:
        predecessor_run = old_local["runId"] if version in LOCAL_NO_GO_VERSIONS else prior["runId"]
        require(scope.get("schemaVersion") == f"navia-hpreview-after-{version}-offline-scope/v1"
                and scope.get("status") == "offline_proposal_not_live_authority"
                and scope.get("predecessorRunId") == predecessor_run and scope.get("predecessor") == previous
                and scope.get("doNotExecute") is True
                and json.dumps(scope.get("externalBudgets"), sort_keys=True) == json.dumps(dict.fromkeys(
                    ("network", "browser", "cookie", "provider", "userMedia", "realStarts"), 0), sort_keys=True),
                f"post-{version.upper()} offline scope is not the exact zero-effect proposal")
    if version == "v95":
        require(scope.get("approval") == V96_PROVIDER_RECOVERY, "post-V95 recovery report reference invalid")
        recovery = read(V96_PROVIDER_RECOVERY, "V96 provider recovery report")
        require(json.dumps(recovery, sort_keys=True) == json.dumps({
            "schemaVersion": "navia-hpreview-provider-recovery-report/v1",
            "status": "user_reported_recovery_not_measured", "previousCloseout": previous["closeout"],
            "request": "resume_verification_with_same_provider", "sameLockedProvider": True,
            "changesContract": False, "activatesLiveOperation": False,
        }, sort_keys=True), "post-V95 provider recovery report is not an exact nonactivating user report")
    if version == "v96":
        require(scope.get("approval") == V96_NODE_ROWS_OFFLINE_CLOSEOUT,
                "post-V96 offline node-row approval reference invalid")
        read_v96_offline_runtime_pins(read, read_bound_file)
    if version in ("v97", "v98", "v99", "v100", "v101", "v102", "v103", "v104", "v105", "v106", "v107", "v108"):
        if version in ("v99", "v100", "v101"):
            require(scope.get("predecessorCloseout") == previous["closeout"]
                    and scope.get("activatesAnyOperation") is False
                    and scope.get("offlineExternalActionsAllowed") is False,
                    "post-V99 scope is not the approved offline proposal")
            scope_paths = read_v98_offline_review_paths(read(V98_SCOPE, "post-V99 layout basis"), read)
            if version == "v100":
                require(scope.get("schemaVersion") == "navia-hpreview-post-v100-conditional-approval/v1"
                        and scope.get("finalIndependentReviewRequired") is True
                        and scope.get("strictSyntheticQualification") == data.get("v99StrictQualification")
                        and scope.get("conditionalEffects") == envelope.get("allowedEffects"),
                        "post-V100 scope, strict qualification or authorized effects invalid")
                scope_paths |= read(V99_B_APPROVAL, "post-V100 prior review scope")["baselineSourcePins"].keys()
            if version == "v101":
                require(data.get("postV101ConditionalApproval") == scope_ref == V101_ADMISSION_APPROVAL
                        and data.get("postV101OfflineResult") == scope.get("reviewedOfflineResult") == V101_OFFLINE_RESULT
                        and scope.get("schemaVersion") == "navia-hpreview-post-v101-conditional-approval/v1"
                        and scope.get("finalIndependentReviewRequired") is True
                        and scope.get("strictSyntheticQualification") == data.get("v99StrictQualification")
                        and scope.get("conditionalEffects") == envelope.get("allowedEffects"),
                        "post-V101 scope, offline result, strict qualification or authorized effects invalid")
                offline = read(V101_OFFLINE_RESULT, "post-V101 offline result")
                require(offline.get("predecessor") == previous["closeout"] and offline.get("approval") == V101_APPROVAL
                        and offline.get("nextAdmissionRequest") == scope.get("scope")
                        and offline.get("status") == "reviewed_offline_ready"
                        and offline["review"]["independent"] is True and offline["review"]["result"] == "OFFLINE_READY"
                        and offline.get("realOperationActivated") is False and offline.get("stagePass") is False,
                        "post-V101 offline result does not bind the reviewed correction and admission request")
                for approval_ref in (V99_B_APPROVAL, V100_APPROVAL):
                    scope_paths |= read(approval_ref, "post-V101 prior review scope")["baselineSourcePins"].keys()
            scope_paths |= scope["baselineSourcePins"].keys()
        elif version == "v102":
            require(data.get("postV102ObservedApproval") == scope_ref == V102_OBSERVED_APPROVAL
                    and data.get("postV102CausalResult") == scope.get("causalResult") == V102_CAUSAL_RESULT
                    and scope.get("schemaVersion") == "navia-hpreview-post-v102-observed-scope/v1"
                    and scope.get("predecessorCloseout") == previous["closeout"]
                    and scope.get("allowedProductFiles") == []
                    and scope.get("activatesAnyOperation") is False and scope.get("finalIndependentReviewRequired") is True
                    and type(scope.get("externalActionsMaximum")) is int and scope["externalActionsMaximum"] == 0,
                    "post-V102 review scope is not the exact zero-effect approval")
            causal = read(V102_CAUSAL_RESULT, "post-V102 causal result")
            require(causal.get("schemaVersion") == "navia-hpreview-post-v102-causal-result/v1"
                    and causal.get("predecessor") == previous["closeout"] and causal.get("approval") == V102_CAUSAL_APPROVAL
                    and causal["review"]["independent"] is True and causal["review"]["result"] == "READY_TEST_ONLY"
                    and causal.get("historicalTrigger") == "unknown"
                    and type(causal.get("externalActions")) is int and causal["externalActions"] == 0
                    and all(causal.get(key) is False for key in ("productionBehaviorChanged", "realOperationActivated", "stagePass")),
                    "post-V102 causal result does not bind the reviewed offline observation")
            historical_review = read(V102_BUILD_REVIEW, "V102 historical build review")
            scope_paths = historical_review["sourcePins"].keys() | scope["baselineSourcePins"].keys()
            # The prior policy supplies amounts only; the new native decision authorizes the envelope.
            conditional = read(V101_ADMISSION_APPROVAL, "V101 effect policy")["conditionalEffects"]
            require(json.dumps(envelope.get("allowedEffects"), sort_keys=True) == json.dumps(conditional, sort_keys=True),
                    "post-V102 fresh envelope changes the established effect policy")
        elif version == "v107":
            require(read_v107_combined_approval(data, read, read_bound_file) == scope_ref,
                    "post-V107 successor must bind the registered combined approval")
            historical_pins = read(V107_BUILD_REVIEW, "V107 historical build review")["sourcePins"]
            changed = set(V107_HARNESS_FILES) | set(V107_TEST_FILES) | set(V107_VALIDATOR_FILES)
            scope_paths = historical_pins.keys() | changed
            conditional = read(old_spend["envelope"], "V107 historical effect policy")["allowedEffects"]
            require(json.dumps(envelope["allowedEffects"], sort_keys=True) == json.dumps(conditional, sort_keys=True),
                    "post-V107 fresh envelope changes the established effect policy")
        elif version == "v108":
            require(read_v108_combined_approval(data, read, read_bound_file) == scope_ref,
                    "post-V108 successor must bind the registered combined approval")
            read_v108_operator_role_migration(data, read, read_bound_file)
            historical_pins = read(V108_BUILD_REVIEW, "V108 historical build review")["sourcePins"]
            changed = set(V108_HARNESS_FILES) | set(V108_TEST_FILES) | set(V108_VALIDATOR_FILES)
            scope_paths = historical_pins.keys() | changed
            conditional = read(old_spend["envelope"], "V108 historical effect policy")["allowedEffects"]
            require(json.dumps(envelope["allowedEffects"], sort_keys=True) == json.dumps(conditional, sort_keys=True),
                    "post-V108 fresh envelope changes the established effect policy")
        elif version == "v106":
            endpoint = read(V106_ENDPOINT_APPROVAL, "post-V106 endpoint approval")
            require(data.get("postV106AdmissionApproval") == scope_ref == V106_SCOPE
                    and scope["schemaVersion"] == "navia-hpreview-post-v106-admission-approval/v1"
                    and scope["predecessorCloseout"] == endpoint["predecessorCloseout"] == V106_CLOSEOUT
                    and scope["endpointApproval"] == V106_ENDPOINT_APPROVAL
                    and scope["scope"] == endpoint["scope"]
                    and scope["activatesAnyOperation"] is endpoint["activatesAnyOperation"] is False
                    and scope["finalIndependentReviewRequired"] is endpoint["finalIndependentReviewRequired"] is True
                    and type(scope["externalActionsMaximum"]) is int and scope["externalActionsMaximum"] == 0
                    and endpoint["allowedProductFiles"] == [V99_STRICT_SOURCE]
                    and endpoint["change"] == "strict_system_prompt_only",
                    "post-V106 source approval invalid")
            read_bound_file(scope["scope"]["path"], scope["scope"]["sha256"], "post-V106 merged scope")
            historical_review = read(V106_BUILD_REVIEW, "V106 historical build review")
            historical_pins = historical_review["sourcePins"]
            changed = scope["baselineSourcePins"] | endpoint["baselineSourcePins"]
            require(all(historical_pins.get(path) == digest for path, digest in changed.items()),
                    "post-V106 approvals do not bind the historical reviewed source")
            scope_paths = historical_pins.keys() | changed.keys()
            conditional = read(old_spend["envelope"], "V106 historical effect policy")["allowedEffects"]
            require(json.dumps(envelope["allowedEffects"], sort_keys=True) == json.dumps(conditional, sort_keys=True),
                    "post-V106 fresh envelope changes the established effect policy")
        elif version == "v105":
            offline = read_v105_admission_basis(data, scope, read, read_bound_file)
            historical_review = read(V105_BUILD_REVIEW, "V105 historical build review")
            scope_paths = historical_review["sourcePins"].keys() | scope["baselineSourcePins"].keys()
            conditional = read(old_spend["envelope"], "V104 historical effect policy")["allowedEffects"]
            require(json.dumps(envelope["allowedEffects"], sort_keys=True) == json.dumps(conditional, sort_keys=True),
                    "post-V105 fresh envelope changes the established effect policy")
        elif version in ("v103", "v104"):
            basis_reader, historical_ref = (read_v104_admission_basis, V104_BUILD_REVIEW) if version == "v104" else (
                read_v103_admission_basis, V103_BUILD_REVIEW)
            offline = basis_reader(data, scope, read, read_bound_file)
            historical_review = read(historical_ref, f"{version.upper()} historical build review")
            scope_paths = (historical_review["sourcePins"].keys() | offline["acceptedSources"].keys()
                           | scope["baselineSourcePins"].keys())
            conditional = (read(old_spend["envelope"], "V104 historical effect policy")["allowedEffects"]
                           if version == "v104" else read(V101_ADMISSION_APPROVAL, "V101 effect policy")["conditionalEffects"])
            require(json.dumps(envelope.get("allowedEffects"), sort_keys=True) == json.dumps(conditional, sort_keys=True),
                    f"post-{version.upper()} fresh envelope changes the established effect policy")
        else:
            scope_paths = (read_v97_offline_review_paths(scope, read) if version == "v97"
                           else read_v98_offline_review_paths(scope, read))
        # Validate the fresh approval for both planned starts without spending either slot.
        for slot, (kind, effect) in enumerate((("local", "localQualification"), ("dual", "dualPreview")), 1):
            target = spec[kind]
            validate_preview_standing_authority(
                authority, {**authority, "slot": slot, "effectSlot": 1},
                {"deleteByUtc": target["deleteByUtc"], "limits": {
                    **prior["limits"],
                    "latestAdmissibleStartAtUtc": target["latestStartUtc"],
                    "sessionStopAtUtc": target["sessionStopUtc"],
                    "parentCleanupDeadlineUtc": target["cleanupByUtc"],
                }},
                read_bound_file, max(v79_run_time(target["runId"]), v79_utc(envelope["notBeforeUtc"])), effect=effect,
                operator_binding=(v108_operator_binding(data) if version == "v108" else None))
    else:
        scope_pins = scope["lanes"]["productContinuity"]["baselinePins"] if version == "v79" else scope["proposedBaselinePins"]
        scope_paths = scope_pins.keys()
    require(set(review) == {"schemaVersion", "scope", "independent", "reviewerAgentId", "result", "liveActions", "sourcePins", "build"}
            and review["schemaVersion"] == f"navia-hpreview-{version}-build-review/v1" and review["scope"] == scope_ref
            and review["independent"] is True and isinstance(review["reviewerAgentId"], str) and review["reviewerAgentId"]
            and review["result"] == "OFFLINE_BUILD_READY" and review["liveActions"] is False
            and isinstance(review["sourcePins"], dict)
            and review["sourcePins"].keys() == scope_paths,
            "post-V79 build review invalid")
    if version == "v98":
        require(all(review["sourcePins"].get(path) == digest for path, digest in scope["sourcePins"].items()),
                "post-V98 build review differs from the independently reviewed layout correction")
    if version == "v101":
        require(all(review["sourcePins"][path] == offline["acceptedSourcePins"][path] for path in V101_DIAGNOSTIC_PINS),
                "post-V101 build review differs from the independently reviewed diagnostic correction")
    if version == "v102":
        require(all(path in scope["baselineSourcePins"] or review["sourcePins"][path] == digest
                    for path, digest in historical_review["sourcePins"].items()),
                "post-V102 build review changes source outside the observed approval")
    if version in ("v103", "v104", "v105"):
        carried_pins = historical_review["sourcePins"]
        if version != "v105":
            carried_pins = carried_pins | offline["acceptedSources"]
        require(all(path in scope["baselineSourcePins"] or review["sourcePins"][path] == digest
                    for path, digest in carried_pins.items()),
                f"post-{version.upper()} build review changes source outside the successor approval")
    if version in ("v106", "v107"):
        require(all(path in changed or review["sourcePins"][path] == digest
                    for path, digest in historical_pins.items())
                and all(review["sourcePins"].get(path) == digest for path, digest in V107_PROMPT_PINS.items()),
                "post-V106 build review must bind the changed prompt and preserve unapproved source")
    if version == "v108":
        inherited_pins = read_v79_record(V108_INHERITED_SOURCE_PLAN,
                                         "post-V108 inherited source plan", read_bound_file)["sourcePins"]
        # The exemption is bounded to the declared order-6 paths: every one of
        # them that the historical review pins must carry a different digest
        # there. Paths outside the exemption may legitimately differ between
        # the two closed records, so they are not part of this comparison.
        require(all(path in inherited_pins for path in V108_INHERITED_SOURCE_PATHS)
                and {path for path in V108_INHERITED_SOURCE_PATHS
                     if path in historical_pins and inherited_pins[path] != historical_pins[path]}
                == set(V108_INHERITED_SOURCE_PATHS) & set(historical_pins),
                "post-V108 inherited source exemption drifted from the closed order-6 baseline")
        require(all(path in changed
                    or review["sourcePins"][path] == (inherited_pins[path]
                                                      if path in V108_INHERITED_SOURCE_PATHS else digest)
                    for path, digest in historical_pins.items())
                and all(review["sourcePins"].get(path) == digest for path, digest in V107_PROMPT_PINS.items()),
                "post-V108 build review must bind the changed harness bytes and preserve unapproved source")
    for relative, digest in review["sourcePins"].items():
        require(v79_digest(digest), "post-V79 build review source pin invalid")
        read_bound_file(relative, digest, "post-V79 reviewed build")
    if version in ("v99", "v100", "v101", "v102", "v103", "v104", "v105"):
        validate_v99_strict_qualification(data, read, review["sourcePins"][V99_STRICT_SOURCE],
                                          min(v79_utc(envelope["notBeforeUtc"]), v79_run_time(spec["local"]["runId"]))
                                          if version != "v99" else v79_utc(envelope["notBeforeUtc"]))
    if version == "v106":
        before = min(v79_utc(envelope["notBeforeUtc"]), v79_run_time(spec["local"]["runId"]))
        require(data.get("v99StrictQualification") == endpoint["priorQualification"],
                "post-V106 inherited endpoint qualification changed")
        validate_v99_strict_qualification(data, read, endpoint["baselineSourcePins"][V99_STRICT_SOURCE], finished)
        validate_v107_strict_qualification(data, read, review["sourcePins"][V99_STRICT_SOURCE], before,
                                          after=finished)
    if version == "v107":
        endpoint = read(V106_ENDPOINT_APPROVAL, "V107 historical endpoint approval")
        require(data.get("v99StrictQualification") == endpoint["priorQualification"],
                "post-V107 inherited endpoint qualification changed")
        validate_v99_strict_qualification(data, read, endpoint["baselineSourcePins"][V99_STRICT_SOURCE], finished)
        predecessor = read(V106_CLOSEOUT, "V106 qualification predecessor")
        validate_v107_strict_qualification(data, read, review["sourcePins"][V99_STRICT_SOURCE],
            v79_run_time(V107_LOCAL_RUN), after=v79_utc(predecessor["disposal"]["verifiedAtUtc"]))
    if version == "v108":
        endpoint = read(V106_ENDPOINT_APPROVAL, "V108 historical endpoint approval")
        require(data.get("v99StrictQualification") == endpoint["priorQualification"],
                "post-V108 inherited endpoint qualification changed")
        validate_v99_strict_qualification(data, read, endpoint["baselineSourcePins"][V99_STRICT_SOURCE], finished)
        # The V108 strict receipt is the frozen V107 synthetic receipt reused byte
        # for byte. Reuse is not a new qualification: the receipt keeps its own
        # closed V107 window, so it is bounded by the V106 disposal and the V107
        # local run and never by the new run.
        predecessor = read(V106_CLOSEOUT, "V106 qualification predecessor")
        require(data.get("v108StrictQualification") == data.get("v107StrictQualification"),
                "post-V108 strict qualification must reuse the frozen V107 receipt")
        validate_v108_strict_qualification(data, read, review["sourcePins"][V99_STRICT_SOURCE],
            min(v79_run_time(V107_LOCAL_RUN), v79_run_time(spec["local"]["runId"])),
            after=v79_utc(predecessor["disposal"]["verifiedAtUtc"]))

    build = review["build"]
    old_build = prior["sourceBuildBinding"]
    build_keys = {"extensionFileCount", "extensionManifestSha256", "backgroundJsSha256", "buildMount"}
    # The ordinal-45 successor records the independent rebuild it reproduced
    # from the current sources inside its build facts. The earlier generations
    # had no second build record to bind, so their key set stays unchanged.
    if version == "v108":
        build_keys.add("rebuildReproduction")
    require(isinstance(build, dict)
            and set(build) == build_keys
            and type(build["extensionFileCount"]) is int and 0 < build["extensionFileCount"] < 2**53
            and all(v79_digest(build[key]) for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and (version != "v79" or build["extensionManifestSha256"] != old_build["extensionManifestSha256"]),
            "post-V79 replacement build identity invalid")
    if version == "v108":
        reproduction = build["rebuildReproduction"]
        require(isinstance(reproduction, dict)
                and set(reproduction) == {"command", "rebuiltFileCount", "rebuiltManifestSha256",
                    "rebuiltBackgroundJsSha256", "reproduced"}
                and isinstance(reproduction["command"], str) and bool(reproduction["command"])
                and reproduction["rebuiltFileCount"] == build["extensionFileCount"]
                and reproduction["rebuiltManifestSha256"] == build["extensionManifestSha256"]
                and reproduction["rebuiltBackgroundJsSha256"] == build["backgroundJsSha256"]
                and reproduction["reproduced"] is True,
                "post-V108 successor build reproduction invalid")
    if version in ("v102", "v103", "v104", "v105", "v106", "v107", "v108"):
        require(all(build[key] == old_build[key] for key in (
            "extensionFileCount", "extensionManifestSha256", "backgroundJsSha256")),
            f"post-{version.upper()} successor must preserve the predecessor compiled extension")
    mount = build["buildMount"]
    require(isinstance(mount, dict) and set(mount) == {"schemaVersion", "directoryIdentity"}
            and mount["schemaVersion"] == "navia-hpreview-post-v74-build-mount/v1"
            and isinstance(mount["directoryIdentity"], dict) and set(mount["directoryIdentity"]) == {"uid", "dev", "ino"}
            and all(type(n) is int and 0 < n < 2**53 for n in mount["directoryIdentity"].values())
            and mount != old_build["buildMount"]
            and (version not in LOCAL_NO_GO_VERSIONS or mount != old_local["mountBinding"]),
            "post-V79 replacement build mount invalid")
    if version in ("v100", "v101", "v102", "v103", "v104", "v105", "v106", "v107", "v108"):
        pin_proof = read_v100_snapshot_pin_proof(data, read, build, review["sourcePins"], version=version)
        if version in ("v104", "v105"):
            offline_proof = read(offline["qualificationPinProof"], "post-V104 reviewed offline pin proof")
            require(all(pin_proof[key] == offline_proof[key] for key in (
                "reviewOnlyTestSha256", "extensionFileCount", "extensionManifestSha256",
                "backgroundJsSha256", "contractFileCount")),
                "post-V104 wired snapshot changed the reviewed test, compiled build or contract closure")
    return prior, finished, spec, build


def read_v100_snapshot_pin_proof(data, read, build, reviewed_pins, *, version="v100"):
    label = f"post-{version.upper()}"
    path, schema, approval = {
        "v100": (V100_PIN_PROOF_PATH, "navia-hpreview-v101-execution-pin-proof/v1", V100_APPROVAL),
        "v101": (V101_PIN_PROOF_PATH, "navia-hpreview-v102-execution-pin-proof/v1", V101_ADMISSION_APPROVAL),
        "v102": (V102_PIN_PROOF_PATH, "navia-hpreview-v103-execution-pin-proof/v1", V102_OBSERVED_APPROVAL),
        "v103": (V103_PIN_PROOF_PATH, "navia-hpreview-v104-execution-pin-proof/v1", V103_ADMISSION_APPROVAL),
        "v104": (V104_PIN_PROOF_PATH, "navia-hpreview-v105-execution-pin-proof/v1", V104_ADMISSION_APPROVAL),
        "v105": (V105_SNAPSHOT_PIN_PROOF_PATH, "navia-hpreview-v106-execution-pin-proof/v1", V105_SCOPE),
        "v106": (V106_SNAPSHOT_PIN_PROOF_PATH, "navia-hpreview-v107-execution-pin-proof/v1", V106_SCOPE),
        "v107": (V107_SNAPSHOT_PIN_PROOF_PATH, "navia-hpreview-v108-execution-pin-proof/v1", V107_COMBINED_APPROVAL),
        "v108": (V108_SNAPSHOT_PIN_PROOF_PATH, "navia-hpreview-v109-execution-pin-proof/v1", V108_COMBINED_APPROVAL),
    }[version]
    ref = data.get(f"{version}SnapshotPinProof")
    require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}
            and ref["path"] == path and v79_digest(ref["sha256"]),
            f"{label} execution pin proof reference invalid")
    proof = read(ref, f"{label} execution pin proof")
    flags = ("positiveAccepted", "negativeRejected", "strictRuntimeLoadVerified", "temporarySnapshotRemoved")
    counts = ("sourcePinCount", "extensionFileCount", "contractFileCount")
    build_keys = ("extensionManifestSha256", "backgroundJsSha256", "extensionFileCount")
    # The ordinal-45 successor names the build review its own build was
    # reproduced from. The earlier generations had no second build record to
    # bind, so their proofs keep the historical key set unchanged.
    extra_keys = ("buildReview",) if version == "v108" else ()
    require(set(proof) == {"schemaVersion", "approvalSha256", "executionPinsSha256", "reviewOnlyTestSha256",
                "closureUnresolved", "liveActions", *flags, *counts, *build_keys, *extra_keys}
            and proof["schemaVersion"] == schema
            and proof["approvalSha256"] == approval["sha256"]
            and v79_digest(proof["executionPinsSha256"])
            and v79_digest(proof["reviewOnlyTestSha256"])
            and proof["reviewOnlyTestSha256"] == reviewed_pins.get(V100_REVIEW_ONLY_TEST)
            and all(type(proof[key]) is int and 0 < proof[key] < 2**53 for key in counts)
            and all(proof[key] == build[key] for key in build_keys)
            and type(proof["closureUnresolved"]) is int and proof["closureUnresolved"] == 0
            and all(proof[key] is True for key in flags) and proof["liveActions"] is False,
            f"{label} execution pin proof does not match the reviewed compiled build and closure")
    if version == "v108":
        require(set(proof["buildReview"]) == {"path", "sha256"}
                and isinstance(proof["buildReview"]["path"], str) and bool(proof["buildReview"]["path"])
                and v79_digest(proof["buildReview"]["sha256"]),
                f"{label} execution pin proof build review reference invalid")
    if version in ("v106", "v107", "v108"):
        closeout, label_version = {"v106": (V106_CLOSEOUT, "V106"),
                                   "v107": (V107_CLOSEOUT, "V107"),
                                   "v108": (V108_CLOSEOUT, "V108")}[version]
        historical = read(read(closeout, f"{label_version} closeout")["proof"], f"{label_version} historical pin proof")
        require(proof["sourcePinCount"] == historical["sourcePinCount"] == 64
                and all(proof[key] == historical[key] for key in ("extensionFileCount", "contractFileCount")),
                f"{label} execution pin proof changes the historical closure topology")
    return proof


def validate_v100_execution_pin_freeze(freeze, source, proof, *, label="post-V100"):
    pins = freeze.get("sourcePins")
    closure = freeze.get("executionClosureVerification")
    expected_closure = {"sourcePins": proof["sourcePinCount"], "extensionFiles": proof["extensionFileCount"],
                        "contractFiles": proof["contractFileCount"], "unresolved": 0}
    require(isinstance(pins, dict) and V100_REVIEW_ONLY_TEST not in pins
            and len(pins) == source.get("sourcePinCount") == proof["sourcePinCount"]
            and all(v79_digest(digest) for digest in pins.values())
            and hashlib.sha256(json.dumps(pins, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
                               .encode("utf-8")).hexdigest() == proof["executionPinsSha256"]
            and isinstance(closure, dict) and closure == expected_closure
            and all(type(value) is int for value in closure.values()),
            f"{label} executable freeze differs from the proven candidate closure")


def is_preview_test_path(path):
    relative = PurePosixPath(path)
    return (any(part in {"test", "tests", "__tests__", "__mocks__", "fixtures", "_fixtures"}
                for part in relative.parts[:-1])
            or relative.name.startswith(("test_", "conftest."))
            or re.search(r"(?:^|[.-])(?:test|spec)\.", relative.name) is not None)


def validate_v105_execution_pins(data, freeze, local, reviewed, read, read_bound_file):
    closed = read_v105_local_only_closeout(data, read)
    historical = read(closed["dualFreezeDraft"], "V105 historical dual freeze")["sourcePins"]
    approval = read(V105_SCOPE, "post-V105 recovery approval")
    pins = freeze.get("sourcePins")
    required = {path: digest for path, digest in historical.items() if not is_preview_test_path(path)}
    require(isinstance(pins, dict) and len(pins) == len(historical) == 64
            and not any(is_preview_test_path(path) for path in pins)
            and required.keys() <= pins.keys()
            and all(pins[path] == (reviewed[path] if path in approval["baselineSourcePins"] else digest)
                    for path, digest in required.items())
            and all(pins[path] == local["sourcePins"].get(path)
                    for path in pins.keys() - required.keys())
            and all(pins.get(path) == reviewed[path] for path in V104_QUALIFICATION_EXECUTION_PINS),
            "post-V105 executable freeze must retain reviewed production bytes and omit all tests")
    for path, digest in pins.items():
        read_bound_file(path, digest, "post-V105 executable source pin")


def read_v96_offline_runtime_pins(read, read_bound_file):
    offline = read(V96_NODE_ROWS_OFFLINE_CLOSEOUT, "post-V96 offline node-row closeout")
    actual, preserved, pins = offline["actual"], offline["preserved"], offline["reviewedSourcePins"]
    require(offline.get("schemaVersion") == "navia-hpreview-offline-implementation-closeout/v1"
            and offline.get("status") == "offline_ready_no_live_admission"
            and offline.get("sourceReview") == "READY_FOR_OFFLINE_STATIC_SIGNOFF"
            and offline.get("defaultRuntimeContract") == _V95_CONTRACT_ROOTS[0].rstrip("/")
            and offline.get("optInRuntimeContract") == _V96_RUNTIME_CONTRACT
            and all(type(actual.get(key)) is int and actual[key] == 0 for key in ("realProviderCalls", "visibleWindows"))
            and all(actual.get(key) is False for key in ("hostedEnforcementProved", "stagePass", "realOperationActivated"))
            and all(type(preserved.get(key)) is int and preserved[key] == limit for key, limit in (
                ("singleGraphCompletionMaximum", 1), ("sharedPrimaryFamilyMaximum", 8),
                ("automaticRetries", 0), ("sourceSubstitutions", 0)))
            and all(preserved.get(key) is True for key in (
                "publicProductSchemas", "qualityAcceptance", "providerModelCredentialSelection"))
            and _V96_RUNTIME_SOURCE_PINS <= pins.keys(),
            "post-V96 node-row approval is not an exact nonactivating offline closeout")
    for role, name in (("contractFreeze", "freeze.json"), ("contractManifest", "PAYLOAD_MANIFEST.sha256")):
        path = f"{_V96_RUNTIME_CONTRACT}/{name}"
        require(offline.get(role) == {"path": path, "sha256": pins[path]},
                "post-V96 offline v8 contract reference invalid")
    for path in sorted(_V96_RUNTIME_SOURCE_PINS):
        read_bound_file(path, pins[path], "post-V96 reviewed v8 Runtime material")
    return {path: pins[path] for path in _V96_RUNTIME_SOURCE_PINS}


def read_v97_offline_review_paths(scope, read):
    paths = scope.get("sourceReviewPaths")
    require(set(scope) == {"schemaVersion", "status", "doNotExecute", "predecessorCloseout",
                           "qualification", "sourceReviewPaths"}
            and scope["schemaVersion"] == "navia-hpreview-after-v97-offline-scope/v1"
            and scope["status"] == "offline_proposal_not_live_authority" and scope["doNotExecute"] is True
            and scope["predecessorCloseout"] == V97_PREVIOUS["closeout"]
            and scope["qualification"] == V97_STRICT_QUALIFICATION
            and isinstance(paths, list) and paths
            and all(isinstance(path, str) and path for path in paths) and len(set(paths)) == len(paths),
            "post-V97 offline scope is not the exact nonactivating proposal")
    receipt = read(V97_STRICT_QUALIFICATION, "post-V97 synthetic strict qualification")
    require(all(receipt.get(key) is True for key in (
        "syntheticOnly", "attemptAdmitted", "toolAccepted", "projectedSchemaAccepted",
        "localSchemaAndEvidenceAccepted", "transportClosed", "qualified"))
        and all(receipt.get(key) is False for key in ("rawResponsePersisted", "productionStateChanged"))
        and all(type(receipt.get(key)) is int and receipt[key] == expected for key, expected in (
            ("httpDispatches", 1), ("adapterHttpAttempts", 1), ("upstreamHttpStatus", 200)))
        and receipt.get("result") == "qualified",
        "post-V97 synthetic strict qualification is not closed and qualified")
    return set(paths)


def read_v98_offline_review_paths(scope, read):
    require(scope.get("schemaVersion") == "navia-hpreview-post-v98-layout-offline-closeout/v1"
            and scope.get("status") == "offline_behavior_ready_fresh_admission_pending"
            and scope.get("predecessor") == V98_PREVIOUS["closeout"] and scope.get("approval") == V98_LAYOUT_APPROVAL
            and scope.get("retryV98Allowed") is False
            and isinstance(scope.get("sourcePins"), dict) and scope["sourcePins"].keys() == V98_BEHAVIOR_PINS
            and all(v79_digest(digest) for digest in scope["sourcePins"].values()),
            "post-V98 exact offline layout correction binding invalid")
    approval = read(V98_LAYOUT_APPROVAL, "post-V98 offline approval")
    review, tests, actual = scope["independentReview"], scope["tests"], scope["actual"]
    require(approval["activatesAnyOperation"] is False and approval["externalActionsAllowed"] is False
            and review["independent"] is True and review["result"] == "READY"
            and isinstance(review["agentId"], str) and bool(review["agentId"])
            and review["lateMoveTimeoutAndAbortVerified"] is True
            and type(tests["combinedNodePassed"]) is int and tests["combinedNodePassed"] > 0
            and all(type(tests.get(key)) is int and tests[key] == 0 for key in (
                "combinedNodeFailed", "exitCode", "executionControlExitCode", "stagePacketExitCode", "diffCheckExitCode"))
            and all(type(actual.get(key)) is int and actual[key] == 0 for key in (
                "browserStarts", "realProviderCalls", "cookieReads", "realMediaTasks"))
            and actual["liveAdmissionActivated"] is False and actual["stagePass"] is False,
            "post-V98 offline layout review, tests or effect boundary invalid")
    return read_v97_offline_review_paths(read(V97_SCOPE, "post-V98 strict route basis"), read) | V98_BEHAVIOR_PINS


def validate_v79_local_binding(successor, local, *, previous=V79_PREVIOUS):
    prior, _, spec, build = successor
    predecessor = (V108_CLOSEOUT if previous == V108_PREVIOUS
                   else V107_CLOSEOUT if previous == V107_PREVIOUS else V106_CLOSEOUT if previous == V106_PREVIOUS
                   else spec.get("localOnlyCloseout", previous["controller"]))
    if previous in (V106_PREVIOUS, V107_PREVIOUS):
        previous = V104_PREVIOUS  # The same required local pins apply to both topologies.
    required_pins = V79_LOCAL_PINS
    if previous in (V91_PREVIOUS, V92_PREVIOUS, V93_PREVIOUS, V94_PREVIOUS, V95_PREVIOUS, V96_PREVIOUS, V97_PREVIOUS, V98_PREVIOUS, V99_PREVIOUS, V100_PREVIOUS, V101_PREVIOUS, V102_PREVIOUS, V103_PREVIOUS, V104_PREVIOUS):
        required_pins = required_pins | {"scripts/stage_b_b5_3/lib/candidate_flow.mjs"}
    if previous in (V92_PREVIOUS, V93_PREVIOUS, V94_PREVIOUS, V95_PREVIOUS, V96_PREVIOUS, V97_PREVIOUS, V98_PREVIOUS, V99_PREVIOUS, V100_PREVIOUS, V101_PREVIOUS, V102_PREVIOUS, V103_PREVIOUS, V104_PREVIOUS):
        required_pins = required_pins | {"scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs"}
    if previous in (V93_PREVIOUS, V94_PREVIOUS, V95_PREVIOUS, V96_PREVIOUS, V97_PREVIOUS, V98_PREVIOUS, V99_PREVIOUS, V100_PREVIOUS, V101_PREVIOUS, V102_PREVIOUS, V103_PREVIOUS, V104_PREVIOUS):
        required_pins = required_pins | {"scripts/stage_b_b5_3/lib/preview_closeout.mjs",
                                        "scripts/stage_b_b5_3/run_one_bvid.mjs"}
    if previous in (V94_PREVIOUS, V95_PREVIOUS, V96_PREVIOUS, V97_PREVIOUS, V98_PREVIOUS, V99_PREVIOUS, V100_PREVIOUS, V101_PREVIOUS, V102_PREVIOUS, V103_PREVIOUS, V104_PREVIOUS):
        required_pins = required_pins | {
            "scripts/stage_b_b5_3/lib/execution_closure.mjs",
            "services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph_contracts.py",
        }
    if previous in (V98_PREVIOUS, V99_PREVIOUS, V100_PREVIOUS, V101_PREVIOUS, V102_PREVIOUS, V103_PREVIOUS, V104_PREVIOUS):
        required_pins |= V98_BEHAVIOR_PINS
    if previous in (V99_PREVIOUS, V100_PREVIOUS, V101_PREVIOUS, V102_PREVIOUS, V103_PREVIOUS, V104_PREVIOUS):
        required_pins.add(V99_STRICT_SOURCE)
    require(type(local.get("slot")) is int and local["slot"] == 1
            and type(local.get("effectSlot")) is int and local["effectSlot"] == 1
            and spec["local"] == {key: local.get(key) for key in spec["local"]}
            and local.get("previousCloseoutSha256") == predecessor["sha256"]
            and json.dumps(local.get("browserIdentity"), sort_keys=True) == json.dumps(prior["browserIdentity"], sort_keys=True)
            and json.dumps(local.get("mountBinding"), sort_keys=True) == json.dumps(build["buildMount"], sort_keys=True)
            and all(local.get(key) == build[key] for key in ("extensionManifestSha256", "backgroundJsSha256"))
            and isinstance(local.get("sourcePins"), dict) and required_pins <= local["sourcePins"].keys(),
            "post-V79 local qualification does not bind the reviewed replacement build and target")


def validate_v101_local_review_pins(local, reviewed, *, observed=False, secondary=False, qualification=False):
    paths = (*STRICT_REVIEWED_OWNERS, V100_REVIEW_ONLY_TEST)
    if observed:
        paths += V102_OBSERVED_EXECUTION_PINS
    if secondary:
        paths += V103_SECONDARY_EXECUTION_PINS
    if qualification:
        paths += V104_QUALIFICATION_EXECUTION_PINS
    label = "V104" if qualification else "V103" if secondary else "V102" if observed else "V101"
    require(all(path in reviewed and local["sourcePins"].get(path) == reviewed[path] for path in paths),
            f"post-{label} local qualification does not bind the required reviewed source bytes")


def validate_frozen_browser_observer(source, local, proof, read, read_bound_file, *, label, expected_ref=None):
    freeze = read({"path": source.get("sourceReview"), "sha256": source.get("sourceReviewSha256")},
                  f"{label} source freeze")
    refresh = freeze.get("refreshBasis")
    binding = refresh.get("browserObserver") if isinstance(refresh, dict) else None
    validate_browser_observer(binding, local, proof, read, read_bound_file, label=label, expected_ref=expected_ref)
    return freeze


def validate_browser_observer(binding, local, proof, read, read_bound_file, *, label, expected_ref=None):
    receipt_root = PurePosixPath(proof["receipt"]["path"]).parent
    require(isinstance(binding, dict) and binding.get("path") == str(receipt_root / "browser-observer.json")
            and (expected_ref is None or binding == expected_ref),
            f"{label} source freeze browser observer reference invalid")
    observation = read(binding, f"{label} browser observer")
    manifest = f"{binding['sha256']}  browser-observer.json\n".encode()
    require(read_bound_file(str(receipt_root / "BROWSER_OBSERVER.sha256"), hashlib.sha256(manifest).hexdigest(),
                            f"{label} browser observer manifest") == manifest,
            f"{label} browser observer manifest binding invalid")
    require(observation == {
        "schemaVersion": "navia-hpreview-local-browser-observer/v1", "runId": local["runId"],
        "planSha256": proof["plan"]["sha256"], "phase": "complete", "outcome": "verified",
        "failureCode": None, "rootAbsent": True, "exitObserved": True,
    } and observation["rootAbsent"] is True and observation["exitObserved"] is True,
        f"{label} browser observer is not a verified local closeout")


def validate_v99_strict_qualification(data, read, expected_source, before):
    return _validate_strict_qualification(data, read, expected_source, before,
        key="v99StrictQualification", version="post-v99", approval=V99_B_APPROVAL,
        after=v79_utc("2026-12-10T06:38:01.422Z"))


def validate_v107_strict_qualification(data, read, expected_source, before, *, after):
    reference = _validate_strict_qualification(data, read, expected_source, before,
        key="v107StrictQualification", version="v107", approval=V106_ENDPOINT_APPROVAL, after=after)
    inherited = read(data["v99StrictQualification"], "inherited V99 synthetic qualification")
    receipt = read(reference, "V107 synthetic qualification")
    require(receipt["requestSha256"] != inherited["requestSha256"]
            and receipt["sourceSha256"] != inherited["sourceSha256"],
            "V107 cannot reuse the inherited request or prompt bytes")
    return reference


def validate_v108_strict_qualification(data, read, expected_source, before, *, after):
    """Reuse the frozen V107 synthetic receipt byte for byte under the V109 control key."""
    return _validate_strict_qualification(data, read, expected_source, before,
        key="v108StrictQualification", version="v107", approval=V106_ENDPOINT_APPROVAL, after=after)


def _validate_strict_qualification(data, read, expected_source, before, *, key, version, approval, after):
    reference = data.get(key, {})
    require(isinstance(reference, dict) and set(reference) == {"path", "sha256"}
            and isinstance(reference["path"], str)
            and re.fullmatch(rf"{re.escape(_PREVIEW_EVIDENCE)}/hpreview-{version}-strict-synthetic-\d{{8}}T\d{{6}}Z/qualification\.json",
                             reference["path"]) is not None
            and v79_digest(reference["sha256"]), "post-V99 strict qualification reference invalid")
    receipt = read(reference, "post-V99 strict synthetic qualification")
    require(set(receipt) == {"schemaVersion", "operationId", "endpoint", "model", "requestSha256", "requestBytes",
                "sourceSha256", "approvalSha256", "thinkingDisabled", "syntheticOnly", "httpDispatches",
                "adapterHttpAttempts", "upstreamHttpStatus", "toolAccepted", "projectedSchemaAccepted",
                "localSchemaAndEvidenceAccepted", "transportClosed", "qualified", "rawResponsePersisted",
                "productionStateChanged", "finishedAtUtc", "planSha256", "reviewSha256", "attemptAdmitted",
                "ownedRootRemoved"}
            and receipt["schemaVersion"] == f"navia-hpreview-{version}-strict-qualification/v1"
            and receipt["operationId"] == PurePosixPath(reference["path"]).parent.name
            and receipt["endpoint"] == "https://api.deepseek.com/beta/chat/completions"
            and receipt["model"] == _V97_STRICT_RECIPIENT["modelId"]
            and receipt["approvalSha256"] == approval["sha256"]
            and v79_digest(receipt["sourceSha256"]) and receipt["sourceSha256"] == expected_source
            and v79_digest(receipt["requestSha256"])
            and v79_digest(receipt["planSha256"]) and v79_digest(receipt["reviewSha256"])
            and type(receipt["requestBytes"]) is int and receipt["requestBytes"] > 0
            and all(receipt[key] is True for key in ("thinkingDisabled", "syntheticOnly", "toolAccepted",
                "projectedSchemaAccepted", "localSchemaAndEvidenceAccepted", "transportClosed", "qualified",
                "attemptAdmitted", "ownedRootRemoved"))
            and all(receipt[key] is False for key in ("rawResponsePersisted", "productionStateChanged"))
            and all(type(receipt[key]) is int and receipt[key] == value for key, value in (
                ("httpDispatches", 1), ("adapterHttpAttempts", 1), ("upstreamHttpStatus", 200)))
            and after < v79_utc(receipt["finishedAtUtc"]) < before,
            "post-V99 strict qualification is not fresh, bound and closed")
    directory = PurePosixPath(reference["path"]).parent
    plan = read({"path": str(directory / "synthetic-plan.json"), "sha256": receipt["planSha256"]},
                "post-V99 completed synthetic plan")
    review = read({"path": str(directory / "synthetic-review.json"), "sha256": receipt["reviewSha256"]},
                  "post-V99 completed synthetic review")
    require(plan.get("schemaVersion") == f"navia-hpreview-{version}-strict-synthetic-plan/v1"
            and plan.get("approval") == approval
            and all(plan.get(key) == receipt[key] for key in (
                "operationId", "endpoint", "model", "requestSha256", "requestBytes"))
            and plan.get("sourcePins", {}).get(V99_STRICT_SOURCE) == expected_source
            and review.get("schemaVersion") == f"navia-hpreview-{version}-strict-synthetic-review/v1"
            and review.get("planSha256") == receipt["planSha256"]
            and review.get("result") == "READY_FOR_ONE_SYNTHETIC_POST" and review.get("independent") is True
            and v79_utc(plan["startAtUtc"]) <= v79_utc(receipt["finishedAtUtc"]) < v79_utc(plan["deleteByUtc"]),
            "post-V99 synthetic receipt does not bind its reviewed request")
    if version == "v107":
        start, latest, delete = (v79_utc(plan[field]) for field in ("startAtUtc", "latestStartAtUtc", "deleteByUtc"))
        require(after < start < latest < delete and (delete - start).total_seconds() <= 900
                and plan.get("authorizationId") == f"authorization-hpreview-v107-strict-{approval['sha256'][:32]}"
                and plan.get("attemptStoreIdentity") == ROUTE_A_ATTEMPT_STORE_IDENTITY
                and type(plan.get("evidenceCount")) is int and plan["evidenceCount"] == 96
                and plan.get("fixtureSha256") == V107_FIXTURE_SHA256
                and receipt["requestBytes"] <= 262144
                and set(review) == {"schemaVersion", "planSha256", "reviewerAgentId", "result", "independent"}
                and isinstance(review["reviewerAgentId"], str) and bool(review["reviewerAgentId"]),
                "V107 qualification does not retain the exact synthetic bounds")
    return reference


def validate_v97_strict_graph_routing(operation, gate, review, *, qualification=V97_STRICT_QUALIFICATION):
    route = operation.get("strictGraphRouting")
    policy = operation.get("productConfirmationPolicy", {})
    require(isinstance(route, dict) and set(route) == {"schemaVersion", "recipient", "credentialPathSha256", "qualification"}
            and route["schemaVersion"] == "navia-hpreview-strict-graph-route/v1"
            and route["recipient"] == _V97_STRICT_RECIPIENT
            and v79_digest(route["credentialPathSha256"])
            and route["qualification"] == qualification
            and gate.get("strictGraphRouting") == route and review.get("strictGraphRoutingReviewed") is True
            and operation.get("source") == {"order": 5, "bvid": "BV1HTbi6LERi", "nonCandidate": True}
            and operation.get("previewMode") == "full_primary_core_secondary"
            and policy.get("trustedUserClickRequired") is False
            and v79_digest(policy.get("delegation", {}).get("recipientConfigSha256"))
            and policy["delegation"]["recipientConfigSha256"] != route["recipient"]["providerConfigSha256"],
            "post-V97 strict graph routing or separate synthesis delegation binding invalid")


def validate_v79_dual_binding(data, gate, plan, review, read_bound_file, now):
    return _validate_v79_dual_binding(data, gate, plan, review, read_bound_file, now, static_only=False)


def validate_v79_dual_static_binding(data, gate, plan, review, read_bound_file, now):
    return _validate_v79_dual_binding(data, gate, plan, review, read_bound_file, now, static_only=True)


def _validate_v79_dual_binding(data, gate, plan, review, read_bound_file, now, *, static_only):
    operation = plan["previewOperation"]
    admission = operation.get("postV79Admission")
    ordinal = operation["standingAttempt"]["ordinal"]
    require(type(ordinal) is int and ordinal in MOUNTED_STANDING_PREDECESSORS,
            "mounted standing successor ordinal invalid")
    require(not static_only or ordinal in STATIC_DUAL_ORDINALS, "static dual check requires ordinal 42 through 45")
    if ordinal >= 34:
        qualification = (data.get("v108StrictQualification") if ordinal == 45 else
                         data.get("v107StrictQualification") if ordinal in (43, 44) else
                         data.get("v99StrictQualification") if ordinal >= 36 else V97_STRICT_QUALIFICATION)
        require(isinstance(qualification, dict), "strict graph route qualification absent")
        validate_v97_strict_graph_routing(operation, gate, review,
                                         qualification=qualification)
    previous, _ = MOUNTED_STANDING_PREDECESSORS[ordinal]
    expected = {"ordinal": ordinal, "previous": previous, "changeEvidence": admission}
    require(gate.get("routeAProposalSha256") == V76_STANDING_BASIS_SHA256
            and type(operation["standingAttempt"]["ordinal"]) is int
            and operation["standingAttempt"] == gate.get("standingAttempt") == review.get("reviewedStandingAttempt") == expected
            and gate.get("postV79Admission") == review.get("reviewedPostV79Admission") == admission
            and operation.get("mappingMaterialCorrection") == V79_MAPPING_MATERIAL
            and operation.get("desktopDelivery") == "user_desktop_workspace_evidence_v1"
            and all("browserQualificationDelta" not in row for row in (operation, gate))
            and "reviewedBrowserQualificationDelta" not in review,
            "post-V79 dual plan, gate or review binding invalid")
    successor = read_v79_successor(data, admission, read_bound_file, ordinal=ordinal)
    prior, finished, spec, build = successor
    spend = operation.get("authoritySpend")
    limits = operation["limits"]
    target = {"runId": operation["runId"], "authorizationId": operation["authorizationId"],
              "rootBasename": operation.get("rootBinding", {}).get("basename"), "deleteByUtc": operation["deleteByUtc"],
              "latestStartUtc": limits["latestAdmissibleStartAtUtc"], "sessionStopUtc": limits["sessionStopAtUtc"],
              "cleanupByUtc": limits["parentCleanupDeadlineUtc"]}
    prepared = post_v74_preview_deadline(plan["atUtc"])
    latest, session, cleanup, dispose = (post_v74_preview_deadline(target[key]) for key in (
        "latestStartUtc", "sessionStopUtc", "cleanupByUtc", "deleteByUtc"))
    require(isinstance(spend, dict) and spend.get("slot") == 2 and spend.get("effectSlot") == 1
            and target == spec["dual"] and finished < prepared <= now < latest < session < cleanup < dispose
            and operation.get("launcherBinding", {}).get("attemptStoreIdentity") == prior["launcherBinding"]["attemptStoreIdentity"]
            and json.dumps(operation.get("browserIdentity"), sort_keys=True) == json.dumps(prior["browserIdentity"], sort_keys=True)
            and operation.get("productConfirmationPolicy", {}).get("delegation") == prior["productConfirmationPolicy"]["delegation"]
            and json.dumps(operation.get("order6Admission"), sort_keys=True)
            == json.dumps(prior["order6Admission"], sort_keys=True),
            "post-V79 dual target, effects or identity invalid")
    dual_clock = max(now, v79_run_time(target["runId"])) if static_only else now
    validate_preview_standing_authority(data["previewStandingAuthority"], spend, operation, read_bound_file, dual_clock,
                                        operator_binding=(v108_operator_binding(data) if ordinal == 45 else None))
    source = operation.get("sourceBuildBinding", {})
    require(json.dumps({key: source.get(key) for key in build}, sort_keys=True) == json.dumps(build, sort_keys=True),
            "post-V79 dual build differs from the reviewed replacement")

    def read(ref, label):
        return read_v79_record(ref, label, read_bound_file)

    proof = operation.get("browserQualification")
    proof_keys = {"plan", "review"} if static_only else {"plan", "review", "receipt"}
    require(isinstance(proof, dict) and set(proof) == proof_keys and proof == gate.get("browserQualification"),
            "post-V79 dual qualification reference invalid")
    local, local_review = (read(proof[key], f"post-V79 qualification {key}") for key in ("plan", "review"))
    validate_standing_local_plan_review(local, local_review, proof["plan"]["sha256"])
    validate_v79_local_binding(successor, local, previous=previous)
    for relative, digest in local["sourcePins"].items():
        read_bound_file(relative, digest, "post-V79 local qualification source")
    if ordinal in STATIC_DUAL_ORDINALS:
        require(local["authority"] == data["previewStandingAuthority"],
                "post-V105 local and dual authority differ")
        if static_only:
            require(all("browserObserver" not in row for row in (operation, gate))
                    and now < v79_utc(local["latestStartUtc"]),
                    "post-V105 provisional candidate has runtime proof or missed the local window")
    if not static_only and ordinal not in STATIC_DUAL_ORDINALS:
        validate_v79_dual_receipt(data, plan, local, proof, finished, read, read_bound_file)

    observer_labels = {24: "post-V87", 25: "post-V88", 26: "post-V89", 27: "post-V90",
                       28: "post-V91", 29: "post-V92", 30: "post-V93", 31: "post-V94", 32: "post-V95",
                       33: "post-V96", 34: "post-V97", 35: "post-V98", 36: "post-V99", 37: "post-V100", 38: "post-V101",
                       39: "post-V102", 40: "post-V103", 41: "post-V104"}
    if ordinal in observer_labels:
        label = observer_labels[ordinal]
        freeze = validate_frozen_browser_observer(source, local, proof, read, read_bound_file, label=label)
    if ordinal in STATIC_DUAL_ORDINALS:
        label = f"post-V{ordinal + 63}"
        freeze = read({"path": source.get("sourceReview"), "sha256": source.get("sourceReviewSha256")},
                      "post-V105 source freeze")
        refresh = freeze.get("refreshBasis")
        require(isinstance(refresh, dict) and refresh.get("postV79Admission") == admission
                and "browserObserver" not in refresh,
                "post-V105 static freeze refresh basis invalid")
    if ordinal == 32 or ordinal >= 34:
        old_source = prior["sourceBuildBinding"]
        historical = read({"path": old_source["sourceReview"], "sha256": old_source["sourceReviewSha256"]},
                          f"{label} predecessor source freeze")

        def paired_pins(record):
            return {path: digest for path, digest in record.get("sourcePins", {}).items()
                    if path.startswith(_V95_CONTRACT_ROOTS)}

        pins = paired_pins(historical)
        require(json.dumps(source.get("approvedContracts"), sort_keys=True)
                == json.dumps(old_source["approvedContracts"], sort_keys=True)
                and all(f"{root}{name}" in pins for root in _V95_CONTRACT_ROOTS
                        for name in ("policy.json", "freeze.json", "PAYLOAD_MANIFEST.sha256"))
                and paired_pins(freeze) == pins,
                f"{label} paired v6/v7 contract binding changed")
        if ordinal >= 34:
            require(not any(path.startswith(f"{_V96_RUNTIME_CONTRACT}/") for path in freeze["sourcePins"]),
                    f"{label} requires the default v6 Runtime, not the v8 opt-in")
        for path, digest in pins.items():
            read_bound_file(path, digest, f"{label} unchanged paired contract")
    if ordinal == 35:
        layout = read(V98_SCOPE, "post-V98 reviewed layout correction")["sourcePins"]
        require(all(freeze["sourcePins"].get(path) == local["sourcePins"].get(path) == digest
                    for path, digest in layout.items()),
                "post-V98 dual source freeze or local qualification drifted from the reviewed layout correction")
    if ordinal >= 36:
        reviewed = read(spec["buildReview"], f"{label} reviewed build")["sourcePins"]
        require(all(freeze["sourcePins"].get(path) == local["sourcePins"].get(path) == reviewed[path]
                    for path in STRICT_REVIEWED_OWNERS),
                f"{label} dual freeze and local qualification must bind the reviewed strict and launcher bytes")
    if ordinal >= 38:
        validate_v101_local_review_pins(local, reviewed, observed=ordinal >= 39,
                                       secondary=ordinal >= 40, qualification=ordinal >= 41)
    if ordinal >= 39:
        require(all(freeze["sourcePins"].get(path) == reviewed[path] for path in V102_OBSERVED_EXECUTION_PINS),
                f"{label} execution freeze does not bind the reviewed observation owners")
    if ordinal >= 40:
        require(all(freeze["sourcePins"].get(path) == reviewed[path] for path in V103_SECONDARY_EXECUTION_PINS),
                f"{label} execution freeze does not bind the reviewed secondary diagnostic owners")
    if ordinal == 41:
        require(all(freeze["sourcePins"].get(path) == reviewed[path] for path in V104_QUALIFICATION_EXECUTION_PINS)
                and not any(path.startswith(("services/local-runtime/tests/", "scripts/stage_b_b5_3/test/"))
                            for path in freeze["sourcePins"]),
                "post-V104 execution freeze must bind qualification owners and omit review-only tests")
    if ordinal == 42:
        validate_v105_execution_pins(data, freeze, local, reviewed, read, read_bound_file)
    if ordinal == 43:
        pins, old_pins = freeze["sourcePins"], historical["sourcePins"]
        scope = read(V106_SCOPE, "V107 wiring approval")
        changed = set(scope["allowedHarnessFiles"]) | set(scope["allowedGovernanceFiles"]) | {V99_STRICT_SOURCE}
        old_proof = read(V106_CLOSEOUT, "V106 closeout")["localQualification"]
        old_local = read(old_proof["plan"], "V106 historical local plan")
        require(len(pins) == len(old_pins) == 64 and pins.keys() == old_pins.keys()
                and not any(is_preview_test_path(path) for path in pins)
                and all(pins[path] == (reviewed[path] if path in changed else digest)
                        for path, digest in old_pins.items())
                and all(local["sourcePins"].get(path) == digest for path, digest in pins.items())
                and V105_STATIC_PROJECTION_PATH not in local["sourcePins"]
                and all(local["sourcePins"].get(path) == reviewed.get(path, digest)
                        for path, digest in old_local["sourcePins"].items() if path != V105_STATIC_PROJECTION_PATH),
                "post-V106 executable freeze changes the 64-path topology or unapproved bytes")
    if ordinal == 44:
        pins, old_pins = freeze["sourcePins"], historical["sourcePins"]
        changed = set(V107_HARNESS_FILES) | set(V107_VALIDATOR_FILES)
        old_proof = read(V107_CLOSEOUT, "V107 closeout")["localQualification"]
        old_local = read(old_proof["plan"], "V107 historical local plan")
        require(len(pins) == len(old_pins) == 64 and pins.keys() == old_pins.keys()
                and not any(is_preview_test_path(path) for path in pins)
                and all(pins[path] == (reviewed[path] if path in changed else digest)
                        for path, digest in old_pins.items())
                and all(local["sourcePins"].get(path) == digest for path, digest in pins.items())
                and V106_STATIC_PROJECTION_PATH not in local["sourcePins"]
                and all(local["sourcePins"].get(path) == reviewed.get(path, digest)
                        for path, digest in old_local["sourcePins"].items() if path != V106_STATIC_PROJECTION_PATH),
                "post-V107 executable freeze changes the 64-path topology or unapproved bytes")
    if ordinal == 45:
        pins, old_pins = freeze["sourcePins"], historical["sourcePins"]
        changed = set(V108_HARNESS_FILES) | set(V108_TEST_FILES) | set(V108_VALIDATOR_FILES)
        inherited_pins = read_v79_record(V108_INHERITED_SOURCE_PLAN,
                                         "post-V108 inherited source plan", read_bound_file)["sourcePins"]
        old_proof = read(V108_CLOSEOUT, "V108 closeout")["localQualification"]
        old_local = read(old_proof["plan"], "V108 historical local plan")

        def expected_pin(path, fallback):
            # The frozen post-V108 scope exempts the two inherited order-6
            # sources: their pin is the closed record's own pin, and every
            # other historical pin keeps the value it had before.
            if path in V108_INHERITED_SOURCE_PATHS:
                return inherited_pins[path]
            if path in changed:
                return reviewed[path]
            return fallback

        require(len(pins) == len(old_pins) == 64 and pins.keys() == old_pins.keys()
                and not any(is_preview_test_path(path) for path in pins)
                and all(pins[path] == expected_pin(path, digest)
                        for path, digest in old_pins.items())
                and all(local["sourcePins"].get(path) == digest for path, digest in pins.items())
                and V107_STATIC_PROJECTION_PATH not in local["sourcePins"]
                and all(local["sourcePins"].get(path) == expected_pin(path, digest)
                        for path, digest in old_local["sourcePins"].items() if path != V107_STATIC_PROJECTION_PATH),
                "post-V108 executable freeze changes the 64-path topology or unapproved bytes")
    if ordinal >= 37:
        version = f"v{ordinal + 63}"
        pin_proof = read_v100_snapshot_pin_proof(data, read, build, reviewed, version=version)
        validate_v100_execution_pin_freeze(freeze, source, pin_proof, label=label)
    if ordinal == 33:
        pins = read_v96_offline_runtime_pins(read, read_bound_file)
        require(json.dumps(source.get("approvedContracts"), sort_keys=True)
                == json.dumps(prior["sourceBuildBinding"]["approvedContracts"], sort_keys=True)
                and isinstance(freeze.get("sourcePins"), dict)
                and all(freeze["sourcePins"].get(path) == digest for path, digest in pins.items()),
                "post-V96 v7 effect scope or v8 Runtime source review binding invalid")

    basis_ref = {"path": V76_STANDING_BASIS_PATH, "sha256": V76_STANDING_BASIS_SHA256}
    basis = read(basis_ref, "V76 recipient basis")
    recipient_prior = validate_v76_local_basis(data, {"previousPlan": basis["plan"]}, None, read, read_bound_file)
    recipient = read(recipient_prior["standingAttempt"]["changeEvidence"], "V76 recipient metadata binding")
    require(recipient.get("runId") == basis["runId"]
            and v79_digest(recipient.get("providerMetadataSha256"))
            and recipient.get("recipientConfigSha256")
            == recipient_prior["productConfirmationPolicy"]["delegation"]["recipientConfigSha256"]
            == operation["productConfirmationPolicy"]["delegation"]["recipientConfigSha256"], "post-V79 standing recipient drift")
    if ordinal in STATIC_DUAL_ORDINALS and not static_only:
        validate_v79_dual_receipt(data, plan, local, proof, finished, read, read_bound_file)
        require(operation.get("browserObserver") == gate.get("browserObserver"),
                "post-V105 dual observer projection disagrees")
        validate_browser_observer(operation.get("browserObserver"), local, proof, read, read_bound_file, label=label)
    return local


def validate_v79_dual_receipt(data, plan, local, proof, finished, read, read_bound_file):
    receipt = read(proof["receipt"], "post-V79 qualification receipt")
    require(finished < post_v74_utc(receipt.get("startedAtUtc")), "post-V79 qualification predates the predecessor closeout")
    validate_standing_qualification_closeout(data, plan, local, proof, receipt, read_bound_file, label="post-V79")


def static_admission_key(ordinal):
    return {42: "postV105StaticAdmission", 43: "postV106StaticAdmission", 44: "postV107StaticAdmission",
            45: "postV108StaticAdmission"}[ordinal]


def v105_dual_static_projection(plan, review):
    return dual_static_projection(plan, review, ordinal=42)


def dual_static_projection(plan, review, *, ordinal):
    """Canonical bytes independent of local closeout and its derived hashes."""
    projected_operation = {key: value for key, value in plan["previewOperation"].items()
                           if key not in {"browserQualification", "browserObserver", static_admission_key(ordinal)}}
    projected_plan = {key: value for key, value in plan.items() if key != "atUtc"}
    projected_plan["previewOperation"] = projected_operation
    projected_review = {key: value for key, value in review.items()
                        if key not in {"reviewedPlan", "reviewedPlanSha256"}}
    projected_review["reviewedControlFacts"] = {
        key: value for key, value in review["reviewedControlFacts"].items() if key != "operationPlanSha256"
    }
    canonical = json.dumps({"schemaVersion": f"navia-hpreview-v{ordinal + 64}-dual-static-projection/v1",
                            "plan": projected_plan, "review": projected_review},
                           sort_keys=True, separators=(",", ":"), ensure_ascii=False)
    return (canonical + "\n").encode("utf-8")


def read_v105_static_admission(reference, read):
    return read_static_admission(reference, read, ordinal=42)


def read_static_admission(reference, read, *, ordinal):
    static_key = static_admission_key(ordinal)
    if ordinal in (43, 44):
        path = V106_STATIC_ADMISSION_PATH if ordinal == 43 else V107_STATIC_ADMISSION_PATH
        require(isinstance(reference, dict) and reference.get("path") == path,
                f"post-V{ordinal + 63} provisional admission path invalid")
    if ordinal == 45:
        require(isinstance(reference, dict) and reference.get("path") == V108_STATIC_ADMISSION_PATH,
                "post-V108 provisional admission path invalid")
    candidate = read(reference, "provisional dual admission")
    require(set(candidate) == {"schemaVersion", "gate"}
            and candidate["schemaVersion"] == f"navia-hpreview-v{ordinal + 64}-dual-static-admission/v1"
            and isinstance(candidate["gate"], dict) and static_key not in candidate["gate"],
            "provisional dual admission envelope invalid")
    return candidate["gate"]


def validate_v105_final_static_projection(operation, gate, projection, read_bound_file, *, ordinal=42):
    def read(ref, label):
        return read_v79_record(ref, label, read_bound_file)

    static_key = static_admission_key(ordinal)
    reference = operation.get(static_key)
    require(reference == gate.get(static_key), "provisional admission projection disagrees")
    candidate_gate = read_static_admission(reference, read, ordinal=ordinal)
    if ordinal in (43, 44):
        require(all(PurePosixPath(candidate_gate[f"operation{role}Path"]).name ==
                    f"242-bounded-B-prelaunch-v{ordinal + 64}0-{suffix}.json"
                    for role, suffix in (("Plan", "reviewed"), ("Review", "independent-review"))),
                f"post-V{ordinal + 63} final candidate does not retain the provisional files")
    if ordinal == 45:
        require(all(PurePosixPath(candidate_gate[f"operation{role}Path"]).name ==
                    f"242-bounded-B-prelaunch-v{ordinal + 64}0-{suffix}.json"
                    for role, suffix in (("Plan", "reviewed"), ("Review", "independent-review"))),
                "post-V108 final candidate does not retain the provisional files")
    candidate_plan, candidate_review = (
        read({"path": candidate_gate[f"operation{role}Path"], "sha256": candidate_gate[f"operation{role}Sha256"]},
             f"post-V105 provisional {role.lower()}")
        for role in ("Plan", "Review")
    )
    proof = {key: operation["browserQualification"][key] for key in ("plan", "review")}
    candidate = candidate_plan["previewOperation"]
    require(candidate.get("browserQualification") == candidate_gate.get("browserQualification") == proof
            and all(key not in candidate for key in (static_key, "browserObserver"))
            and "browserObserver" not in candidate_gate
            and dual_static_projection(candidate_plan, candidate_review, ordinal=ordinal) == projection,
            "post-V105 final dual candidate differs from the pre-local admission")


def read_v78_standing_basis(closeout, read):
    refs = (closeout["plan"], closeout["previewTerminal"], closeout["controllerReceipt"], closeout["runnerStopObservation"])
    require([ref["sha256"] for ref in refs] == [
        "ce0c4fd46d19a65f95ef2578f30a0123fc7bd5785ca90e2cfef75a84e062dfa8",
        "b016fd71d5ba150a7b9edc895ad27e4195bf3ad4a3d834154e0ec8423766e48c",
        "111e4bc548b80528849ac4b67e05021015822bde4cfce9f270cfd6e842460eb1",
        "7c00693ad286929ef0294f206ece494814c26975c9ccc88fba211c8e780309b9",
    ] and closeout["status"] == "closed_consumed_product_no_go"
            and closeout["ledger"] == {"totalSlot": 2, "dualEffectSlot": 1, "localConsumed": 1, "dualConsumed": 1}
            and closeout["rootAbsent"] is True and closeout["hostMountAbsent"] is True
            and closeout["order6Started"] is False and closeout["retryUnchangedAllowed"] is False,
            "V78 second dual predecessor invalid")
    plan, terminal, controller, stop = (read(ref, f"V78 {label}") for ref, label in zip(refs, ("plan", "terminal", "controller", "stop")))
    old = plan["previewOperation"]
    require(closeout["runId"] == old["runId"] == terminal["runId"] == controller["runId"] == stop["runId"]
            and closeout["authorizationId"] == old["authorizationId"] == terminal["authorizationId"]
            and all(row["planSha256"] == refs[0]["sha256"] for row in (terminal, controller, stop))
            and old["authoritySpend"]["slot"] == 2 and old["authoritySpend"]["effectSlot"] == 1
            and terminal["operationSucceeded"] is False and terminal["ownedRootRemoved"] is True
            and terminal["ownedBrowserScratchRemoved"] is True and terminal["actionLedger"]["sourceAttempt"] == 1
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1 and controller["rootAbsent"] is True
            and stop["terminalSha256"] == refs[1]["sha256"] and stop["terminalObserved"] is True
            and stop["runnerOwnershipVerified"] is True and stop["reason"] == "browser_proc_entry_missing"
            and post_v74_utc(terminal["finishedAtUtc"]) <= post_v74_utc(controller["finishedAtUtc"])
            and controller["finishedAtUtc"] == closeout["finishedAtUtc"], "V78 second dual custody or identity invalid")
    return old, controller


def validate_v76_standing_successor(data, gate, plan, review, read_bound_file):
    def read(ref, label):
        require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}, f"{label} reference invalid")
        return parse_standing_json(read_bound_file(ref["path"], ref["sha256"], label), label)

    operation = plan["previewOperation"]
    attempt, spend = operation["standingAttempt"], operation["authoritySpend"]
    basis = read({"path": V76_STANDING_BASIS_PATH, "sha256": V76_STANDING_BASIS_SHA256}, "V76 standing basis")
    previous = data["v76DualPreviewCloseout"]
    second = attempt.get("ordinal") == 15
    require(attempt == gate["standingAttempt"] == review["reviewedStandingAttempt"]
            and operation["desktopDelivery"] == "user_desktop_workspace_evidence_v1"
            and previous["runId"] == basis["runId"] != operation["runId"]
            and previous["planSha256"] == basis["plan"]["sha256"]
            and previous["previewTerminal"] == basis["terminal"] and previous["controllerReceipt"] == basis["controller"]
            and previous["runnerStopObservation"] == basis["stop"] and previous["operationSlotSpent"] is True
            and previous["retryAllowed"] is False, "V76 standing successor attempt binding invalid")
    prior = read(basis["plan"], "V76 plan")["previewOperation"]
    if second:
        v78 = data["v78DualPreviewCloseout"]
        v78_refs = {"plan": v78["plan"], "terminal": v78["previewTerminal"], "controller": v78["controllerReceipt"]}
        old, controller = read_v78_standing_basis(v78, read)
        requalified = spend["slot"] == 4
        require(attempt == {"ordinal": 15, "previous": v78_refs, "changeEvidence": V79_MAPPING_MATERIAL}
            and operation.get("mappingMaterialCorrection") == V79_MAPPING_MATERIAL
            and data.get("v79MappingMaterial") == V79_MAPPING_MATERIAL
            and spend["slot"] in (3, 4) and spend["effectSlot"] == 2, "V78 second dual predecessor invalid")
        require(old["runId"] != operation["runId"] and old["authorizationId"] != operation["authorizationId"]
                and old["rootBinding"]["basename"] != operation["rootBinding"]["basename"]
                and old["launcherBinding"]["attemptStoreIdentity"] == operation["launcherBinding"]["attemptStoreIdentity"]
                and old["authoritySpend"] == {**spend, "slot": 2, "effectSlot": 1}
                and (old["browserQualification"] == operation["browserQualification"]) is not requalified
                and post_v74_utc(controller["finishedAtUtc"]) < post_v74_preview_deadline(plan["atUtc"]),
                "V78 second dual custody or identity invalid")
        material = read(V79_MAPPING_MATERIAL, "V79 mapping material")
        for relative, digest in material["sourcePins"].items():
            read_bound_file(relative, digest, "V79 tested mapping source")
    else:
        require(attempt == {"ordinal": 14, "previous": {key: basis[key] for key in ("plan", "terminal", "controller")},
                           "changeEvidence": spend["approval"]} and spend["effectSlot"] == 1,
                "V76 standing successor attempt binding invalid")
    approval = read(prior["standingAttempt"]["changeEvidence"], "V76 recipient metadata binding")
    require(approval["runId"] == basis["runId"]
            and approval["recipientConfigSha256"] == operation["productConfirmationPolicy"]["delegation"]["recipientConfigSha256"],
            "V76 standing recipient drift")

    proof = operation["browserQualification"]
    require(proof == gate["browserQualification"] and set(proof) == {"plan", "review", "receipt"},
            "V76 standing qualification reference invalid")
    local, local_review, receipt = (read(proof[k], f"standing qualification {k}") for k in ("plan", "review", "receipt"))
    validate_standing_local_plan_review(local, local_review, proof["plan"]["sha256"])
    changes = {}
    if second and not requalified:
        delta_ref = operation.get("browserQualificationDelta")
        require(delta_ref == gate.get("browserQualificationDelta") == review.get("reviewedBrowserQualificationDelta"),
                "V78 browser qualification delta not independently bound")
        delta = read(delta_ref, "V78 browser qualification delta")
        allowed = {"scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
                   "scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py"}
        require(delta.get("schemaVersion") == "navia-v78-qualification-source-delta/v1"
                and delta.get("independent") is True and delta.get("result") == "BROWSER_BOUNDARY_UNCHANGED"
                and isinstance(delta.get("reviewerAgentId"), str) and bool(delta["reviewerAgentId"])
                and delta.get("qualificationReceipt") == proof["receipt"] and len(delta.get("files", [])) == len(allowed),
                "V78 browser qualification delta invalid")
        for entry in delta["files"]:
            path = entry["path"]
            require(set(entry) == {"path", "qualifiedSha256", "currentSha256"} and path in allowed and path not in changes
                    and entry["qualifiedSha256"] == local["sourcePins"].get(path)
                    and entry["qualifiedSha256"] != entry["currentSha256"], "V78 unexpected qualification source edit")
            changes[path] = entry["currentSha256"]
    if second and requalified:
        require(all("browserQualificationDelta" not in item for item in (operation, gate))
                and "reviewedBrowserQualificationDelta" not in review
                and local["slot"] == 3 and local["effectSlot"] == 2
                and local["runId"] != old["runId"] and local["authorizationId"] != old["authorizationId"]
                and local["rootBasename"] != old["rootBinding"]["basename"]
                and local["browserIdentity"] == old["browserIdentity"]
                and local["mountBinding"] != old["sourceBuildBinding"]["buildMount"]
                and "scripts/stage_b_b5_3/lib/preview_v78_successor.mjs" in local["sourcePins"],
                "fresh V78 successor qualification must prove slot 3 on the replacement build")
    for relative, digest in local["sourcePins"].items():
        read_bound_file(relative, changes.get(relative, digest), "historical standing qualification source pin")
    source = operation["sourceBuildBinding"]
    require(local["schemaVersion"] == "navia-hpreview-standing-local-plan/v1"
            and local["authority"] == data["previewStandingAuthority"]
            and local["previousCloseoutSha256"] == (v78["controllerReceipt"]["sha256"] if second and requalified else basis["controller"]["sha256"])
            and local["slot"] < spend["slot"] and local["runId"] != operation["runId"]
            and local["authorizationId"] != operation["authorizationId"]
            and local["runId"] != basis["runId"]
            and len({local["rootBasename"], operation["rootBinding"]["basename"], prior["rootBinding"]["basename"]}) == 3
            and local["browserIdentity"] == operation["browserIdentity"]
            and local["mountBinding"] == source["buildMount"]
            and local["extensionManifestSha256"] == source["extensionManifestSha256"] == prior["sourceBuildBinding"]["extensionManifestSha256"]
            and local["backgroundJsSha256"] == source["backgroundJsSha256"] == prior["sourceBuildBinding"]["backgroundJsSha256"]
            and local_review["schemaVersion"] == "navia-hpreview-standing-local-review/v1"
            and local_review["planSha256"] == proof["plan"]["sha256"]
            and local_review["result"] == "IMPLEMENTATION_REVIEW_PASS"
            and local_review["independent"] is True and local_review["liveActions"] is False,
            "V76 standing qualification plan or review does not match the real run")
    validate_standing_qualification_closeout(data, plan, local, proof, receipt, read_bound_file)
    return local


def validate_standing_qualification_closeout(data, plan, local, proof, receipt, read_bound_file, *, label="V76"):
    spend = plan["previewOperation"]["authoritySpend"]
    spend_local = {**local["authority"], "slot": local["slot"], "effectSlot": local["effectSlot"]}
    local_window = {"deleteByUtc": local["deleteByUtc"], "limits": {
        "latestAdmissibleStartAtUtc": local["latestStartUtc"], "sessionStopAtUtc": local["sessionStopUtc"],
        "parentCleanupDeadlineUtc": local["cleanupByUtc"],
    }}
    validate_preview_standing_authority(data["previewStandingAuthority"], spend_local, local_window,
                                        read_bound_file, post_v74_utc(receipt["startedAtUtc"]), effect="localQualification")
    run = local["runId"]
    require(isinstance(run, str) and re.fullmatch(r"gc-b6b-\d{8}T\d{6}Z", run)
            and proof["receipt"]["path"] == (
                f"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-{run}/qualification.json"),
            f"{label} standing qualification receipt path invalid")
    manifest = f"{proof['receipt']['sha256']}  qualification.json\n".encode()
    manifest_path = str(PurePosixPath(proof["receipt"]["path"]).with_name("PAYLOAD_MANIFEST.sha256"))
    require(read_bound_file(manifest_path, hashlib.sha256(manifest).hexdigest(), "standing qualification manifest") == manifest,
            "V76 standing qualification receipt manifest invalid")
    receipt_facts = ("namespaceExited", "exitObserved", "browserClosed", "ownedRootRemoved", "scratchRemoved",
                     "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified")
    require(set(receipt) == set(receipt_facts) | {"schemaVersion", "runId", "planSha256", "envelopeSha256",
            "previousCloseoutSha256", "browserExecutableSha256", "extensionManifestSha256", "backgroundJsSha256",
            "startedAtUtc", "finishedAtUtc", "exitCode", "launchAttempts"}
            and receipt["schemaVersion"] == "navia-hpreview-standing-local-receipt/v1" and receipt["runId"] == run
            and receipt["planSha256"] == proof["plan"]["sha256"]
            and receipt["envelopeSha256"] == spend["envelope"]["sha256"]
            and receipt["previousCloseoutSha256"] == local["previousCloseoutSha256"]
            and receipt["browserExecutableSha256"] == local["browserIdentity"]["executableSha256"]
            and receipt["extensionManifestSha256"] == local["extensionManifestSha256"]
            and receipt["backgroundJsSha256"] == local["backgroundJsSha256"]
            and type(receipt["exitCode"]) is int and receipt["exitCode"] == 0
            and type(receipt["launchAttempts"]) is int and receipt["launchAttempts"] == 1
            and all(receipt.get(key) is True for key in receipt_facts)
            and post_v74_utc(receipt["startedAtUtc"]) <= post_v74_utc(receipt["finishedAtUtc"])
            <= post_v74_preview_deadline(local["cleanupByUtc"])
            and post_v74_utc(receipt["finishedAtUtc"]) <= post_v74_preview_deadline(plan["atUtc"]),
            f"{label} standing qualification receipt is not a proved closeout")


def validate_prepared_preview_static_binding(gate: dict[str, Any], data: dict[str, Any], root: Path) -> dict[str, str]:
    """Check a provisional candidate without admitting an operation."""
    return validate_prepared_preview_binding(gate, data, root, static_only=True)


def validate_prepared_preview_binding(
        gate: dict[str, Any], data: dict[str, Any], root: Path, *, static_only: bool = False) -> dict[str, str]:
    plan_path = gate.get("operationPlanPath")
    review_path = gate.get("operationReviewPath")
    plan_name = PurePosixPath(plan_path) if isinstance(plan_path, str) else PurePosixPath("/")
    review_name = PurePosixPath(review_path) if isinstance(review_path, str) else PurePosixPath("/")
    plan_version = re.fullmatch(r"242-bounded-B-prelaunch-v([0-9]+)-reviewed\.json", plan_name.name)
    review_version = re.fullmatch(r"242-bounded-B-prelaunch-v([0-9]+)-independent-review\.json", review_name.name)
    require(not plan_name.is_absolute() and not review_name.is_absolute()
            and plan_name.parent == PurePosixPath("docs/active/project/design/gc-stage-c-visual-workspace")
            and review_name.parent == plan_name.parent
            and plan_version is not None and review_version is not None
            and plan_version.group(1) == review_version.group(1),
            "prepared preview plan or review path invalid")
    plan_file, review_file = root / plan_path, root / review_path
    require(plan_file.is_file() and not plan_file.is_symlink()
            and review_file.is_file() and not review_file.is_symlink(),
            "prepared preview plan or review is missing")
    plan_bytes, review_bytes = plan_file.read_bytes(), review_file.read_bytes()
    plan_sha = hashlib.sha256(plan_bytes).hexdigest()
    review_sha = hashlib.sha256(review_bytes).hexdigest()
    plan, review = json.loads(plan_bytes), json.loads(review_bytes)
    operation = plan.get("previewOperation", {})
    attempt = operation.get("standingAttempt")
    post_v79 = isinstance(attempt, dict) and attempt.get("ordinal") in tuple(MOUNTED_STANDING_PREDECESSORS)
    static_ordinal = attempt["ordinal"] if post_v79 and attempt["ordinal"] in STATIC_DUAL_ORDINALS else None
    require(not static_only or static_ordinal is not None, "prepared static check requires ordinal 42 through 45")
    if static_ordinal in (43, 44, 45):
        version = static_ordinal + 64
        require(plan_version.group(1) == (f"{version}0" if static_only else str(version)),
                f"post-V{version - 1} requires v{version}0 provisional and v{version} final files")
    if static_only:
        require(all(static_admission_key(static_ordinal) not in row for row in (operation, gate)),
                "provisional admission cannot refer to itself")
    if not post_v79 or attempt["ordinal"] < 34:
        require(all("strictGraphRouting" not in row for row in (operation, gate)) and "strictGraphRoutingReviewed" not in review,
                "strict graph routing requires ordinal 34 through 44")
    if post_v79:
        parse_standing_json(plan_bytes, "post-V79 dual plan")
        parse_standing_json(review_bytes, "post-V79 dual review")
    else:
        require(all("postV79Admission" not in row for row in (operation, gate)) and "reviewedPostV79Admission" not in review,
                "mounted standing admission requires ordinal 16 through 44")

    def read_bound_file(relative: str, expected_sha256: str, label: str) -> bytes:
        rel = PurePosixPath(relative) if isinstance(relative, str) else PurePosixPath("/")
        require(not rel.is_absolute() and bool(rel.parts) and all(part not in {".", ".."} for part in rel.parts),
                f"prepared preview {label} path invalid")
        target = root
        for part in rel.parts:
            target = target / part
            require(not target.is_symlink(), f"prepared preview {label} path contains a symlink")
        require(target.is_file(), f"prepared preview {label} file is missing")
        contents = target.read_bytes()
        require(hashlib.sha256(contents).hexdigest() == expected_sha256,
                f"prepared preview {label} digest drift")
        return contents

    if not post_v79 and ("previewStandingAuthority" in data or "authoritySpend" in operation):
        validate_preview_standing_authority(data.get("previewStandingAuthority"), operation.get("authoritySpend"),
                                            operation, read_bound_file, utc_now())

    binding = {
        "operationProfile": "risk_v1",
        "operationPlanPath": plan_path,
        "operationPlanSha256": plan_sha,
        "operationReviewPath": review_path,
        "operationReviewSha256": review_sha,
        "operationRunId": operation.get("runId"),
        "operationAuthorizationId": operation.get("authorizationId"),
    }
    for key, expected in binding.items():
        require(gate.get(key) == expected, f"prepared preview control binding drift: {key}")
    expected_review_facts = {
        "state": "bounded_preview_admission",
        "implementationAllowed": False,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": False,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": False,
        "providerRequestsMaximum": 0,
        "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0,
        "browserMaximum": 0,
        "syntheticHeadlessBrowserMaximum": 0,
        "userMediaTasksMaximum": 0,
        "downloadsMaximum": 0,
        "importsMaximum": 0,
        "audioOutputMaximum": 0,
        "tabCaptureMaximum": 0,
        "retryBudget": 0,
        "reserveBudget": 0,
        "operationRunId": operation.get("runId"),
        "operationAuthorizationId": operation.get("authorizationId"),
        "operationPlanSha256": plan_sha,
        "reviewDoesNotAuthorizeActivation": True,
        "targetAdmission": {
            "state": "bounded_preview_operation",
            "visibleActionAllowed": True,
            "requiresIndependentReviewResult": "IMPLEMENTATION_REVIEW_PASS",
            "requiresFreshControlHashBinding": True,
        },
    }
    require(review.get("reviewedControlFacts") == expected_review_facts,
            "prepared preview reviewed control facts invalid")
    require(plan.get("schemaVersion") == "navia-prospective-core-preview-prelaunch/v1"
            and plan.get("revision") == "risk-v1"
            and plan.get("status") == "PREPARED_AWAITING_CONTROL_ACTIVATION"
            and operation.get("status") == "READY_FOR_CONTROL_ACTIVATION",
            "prepared preview plan status invalid")
    limits = operation.get("limits", {})
    validate_prepared_preview_time_window(plan, operation, utc_now())
    require(isinstance(operation.get("runId"), str)
            and re.fullmatch(r"gc-b6b-[0-9]{8}T[0-9]{6}Z", operation["runId"]) is not None
            and isinstance(operation.get("authorizationId"), str)
            and re.fullmatch(r"authorization-hpreview-c3b-[0-9]{8}T[0-9]{6}Z", operation["authorizationId"]) is not None
            and preview_operation_identity_in_window(plan, operation)
            and operation.get("source") == {"order": 5, "bvid": "BV1HTbi6LERi", "nonCandidate": True}
            and operation.get("additionalSources") == [{"order": "6", "bvid": "BV1qM9fB8Eb2", "mode": "core"}]
            and operation.get("previewMode") == "full_primary_core_secondary",
            "prepared preview identities or scope invalid")
    expected_limits = {
        "sources": 2, "primaryOrder": 5, "secondaryOrder": 6,
        "primaryGraphCompletions": 1, "primarySynthesisAndGraphRequests": 8,
        "secondaryGraphCompletions": 0, "secondarySynthesisRequests": 8,
        "retryBudget": 0, "reserveSources": 0, "substitutions": 0,
        "queueOrConcurrency": False, "sessionMaximumMilliseconds": 1_800_000,
        "totalSynthesisAndGraphRequests": 16,
    }
    require(all(limits.get(key) == value and type(limits.get(key)) is type(value)
                for key, value in expected_limits.items()),
            "prepared preview operation limits invalid")
    current = data.get("currentAuthorization", {})
    require(current.get("runId") != operation.get("runId")
            and current.get("authorizationId") != operation.get("authorizationId"),
            "prepared preview cannot reuse the current authorization")
    launcher = operation.get("launcherBinding")
    bridge_files = {
        "scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs",
        "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
        "scripts/stage_b_b5_3/production_preflight.mjs",
        "scripts/stage_b_b5_3/run_one_bvid.mjs",
        "scripts/stage_b_b5_3/test/bounded_human_preview_bridge.node-test.mjs",
        "scripts/stage_b_b5_3/lib/owned_session.mjs",
        "scripts/stage_b_b5_3/test/hpreview_single_cookie_read.node-test.mjs",
    }
    if gate.get("status") == "bounded_preview_operation" or launcher is not None:
        entry = "scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs"
        require(isinstance(launcher, dict) and set(launcher) == {
                    "profile", "entrypoint", "entrypointSha256", "attemptStoreIdentity"}
                and launcher["profile"] == "owned_ipc_bridge_v1" and launcher["entrypoint"] == entry,
                "prepared preview launcher binding invalid")
        identity = launcher["attemptStoreIdentity"]
        require(isinstance(identity, dict) and set(identity) == {"dev", "ino", "uid"}
                and all(type(value) is int and 0 <= value <= 2**53 - 1 for value in identity.values())
                and identity["ino"] > 0,
                "prepared preview attempt store identity invalid")
        read_bound_file(entry, launcher["entrypointSha256"], "launcher")
        cookie_binding = operation.get("cookieBinding")
        require(isinstance(cookie_binding, dict)
                and re.fullmatch(r"[a-f0-9]{64}", str(cookie_binding.get("pathSha256", ""))) is not None,
                "prepared preview Cookie path binding invalid")
        cookie_identity = cookie_binding.get("fileIdentity")
        require(isinstance(cookie_identity, dict)
                and set(cookie_identity) == {"dev", "ino", "size", "mtimeNs", "ctimeNs"}
                and all(isinstance(value, str) and re.fullmatch(r"(0|[1-9][0-9]{0,23})", value)
                        for value in cookie_identity.values()), "prepared preview Cookie file identity invalid")
    require(review.get("independent") is True
            and review.get("reviewer", {}).get("role") == "independent_noncontributor"
            and review.get("result") == "IMPLEMENTATION_REVIEW_PASS"
            and review.get("implementationReady") is True
            and review.get("stagePass") is False
            and review.get("reviewedPlan") == plan_path
            and review.get("reviewedPlanSha256") == plan_sha
            and review.get("activation", {}).get("authorized") is False
            and review.get("reviewedControlFacts", {}).get("reviewDoesNotAuthorizeActivation") is True,
            "prepared preview independent review invalid")
    policy = operation.get("productConfirmationPolicy", {})
    renewed = gate.get("routeAProposalSha256") == ROUTE_A_RENEWED_SHA256
    controller_successor = gate.get("routeAProposalSha256") == ROUTE_A_CONTROLLER_SUCCESSOR_SHA256
    mapping_successor = gate.get("routeAProposalSha256") == ROUTE_A_MAPPING_SUCCESSOR_SHA256
    cancellation_successor = gate.get("routeAProposalSha256") == ROUTE_A_CANCELLATION_SUCCESSOR_SHA256
    supervision_successor = gate.get("routeAProposalSha256") == ROUTE_A_SUPERVISION_SUCCESSOR_SHA256
    post_v74_successor = gate.get("routeAProposalSha256") == POST_V74_SUCCESSOR_MATERIAL_SHA256
    v76_standing = gate.get("routeAProposalSha256") == V76_STANDING_BASIS_SHA256
    fresh_preflight = (post_v74_successor or supervision_successor or cancellation_successor or mapping_successor or controller_successor
                       or gate.get("routeAProposalSha256") == ROUTE_A_PREFLIGHT_SUCCESSOR_SHA256)
    fresh_pin_count = 41 if post_v74_successor else 38 if cancellation_successor or supervision_successor else 37 if mapping_successor else 34
    standing = v76_standing or fresh_preflight or renewed or gate.get("routeAProposalSha256") == ROUTE_A_STANDING_SHA256
    standing_path = (V76_STANDING_BASIS_PATH if v76_standing else POST_V74_SUCCESSOR_MATERIAL if post_v74_successor else ROUTE_A_SUPERVISION_SUCCESSOR if supervision_successor
                     else ROUTE_A_CANCELLATION_SUCCESSOR if cancellation_successor
                     else ROUTE_A_MAPPING_SUCCESSOR if mapping_successor else ROUTE_A_CONTROLLER_SUCCESSOR if controller_successor else ROUTE_A_PREFLIGHT_SUCCESSOR if fresh_preflight
                     else ROUTE_A_RENEWED if renewed else ROUTE_A_STANDING)
    standing_digest = gate.get("routeAProposalSha256") if standing else ROUTE_A_STANDING_SHA256
    source_binding = operation.get("sourceBuildBinding", {})
    v66_build = source_binding.get("extensionManifestSha256") == ROUTE_A_V66_EXTENSION_SHA256
    require((standing and isinstance(source_binding.get("buildMount"), dict)) if v66_build or post_v74_successor or v76_standing
            else "buildMount" not in source_binding, "prepared preview build mount invalid")
    if post_v79:
        validate_dual = validate_v79_dual_static_binding if static_only else validate_v79_dual_binding
        v76_qualification_plan = validate_dual(data, gate, plan, review, read_bound_file, utc_now())
    elif v76_standing:
        v76_qualification_plan = validate_v76_standing_successor(data, gate, plan, review, read_bound_file)
    elif fresh_preflight:
        previous_shared = ((17 if source_binding.get("qualificationSharedStart") == 17 else 16)
                           if post_v74_successor else 14 if supervision_successor else 13 if cancellation_successor
                           else 12 if mapping_successor else 11 if controller_successor else 10)
        require((v66_build or post_v74_successor) and type(gate.get("standingRunStartsUsed")) is int
                and gate["standingRunStartsUsed"] == previous_shared
                and operation.get("standingAttempt") == gate.get("standingAttempt") == review.get("reviewedStandingAttempt")
                and operation.get("desktopDelivery") == "user_desktop_workspace_evidence_v1",
                "fresh preflight successor binding invalid")
        if post_v74_successor:
            validate_post_v74_successor_binding(data, plan, read_bound_file)
        elif supervision_successor:
            validate_supervision_successor_binding(data, plan, read_bound_file)
        elif cancellation_successor:
            validate_cancellation_successor_binding(data, plan, read_bound_file)
        else:
            validate_preflight_successor_binding(data, plan, read_bound_file)
    elif standing:
        standing_attempt = operation.get("standingAttempt")
        require(isinstance(standing_attempt, dict)
                and set(standing_attempt) == {"ordinal", "previous", "changeEvidence"}
                and type(standing_attempt.get("ordinal")) is int and 1 <= standing_attempt["ordinal"] <= 100
                    and standing_attempt["ordinal"] not in (8, 9, 10)
                and operation.get("desktopDelivery") == "user_desktop_workspace_evidence_v1"
                and gate.get("standingAttempt") == review.get("reviewedStandingAttempt") == standing_attempt,
                "standing attempt binding invalid")
        authority = json.loads(read_bound_file(standing_path, standing_digest, "standing authorization"))
        if renewed:
            require(v66_build and operation.get("runId") == authority["successorRunId"]
                    and standing_attempt["ordinal"] == 7, "renewed preview successor identity invalid")
        parse_time = lambda value: datetime.fromisoformat(value.replace("Z", "+00:00"))
        approved = parse_time(plan["atUtc"])
        require(parse_time(authority["startUtc"]) <= approved
                and (parse_time(limits["sessionStopAtUtc"]) - approved).total_seconds() <= 1800
                and parse_time(operation["deleteByUtc"]) <= parse_time(authority["endUtc"]),
                "standing authorization time boundary invalid")
        change = standing_attempt["changeEvidence"]
        require(isinstance(change, dict) and set(change) == {"path", "sha256"}, "standing change evidence binding invalid")
        change_facts = json.loads(read_bound_file(change["path"], change["sha256"], "standing change evidence"))
        extra = "sourceDelta" if change_facts.get("basis") == "verified_code_change" else "externalCondition"
        require(re.fullmatch(r"docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-change-v[0-9]+\.json",
                             change["path"]) is not None
                and set(change_facts) == {"schemaVersion", "basisRunId", "priorRefusal", "basis", "verification", extra}
                and change_facts.get("schemaVersion") == "navia-hpreview-material-change/v1"
                and change_facts.get("basis") in {"verified_code_change", "verified_external_condition_change"}
                and isinstance(change_facts.get("verification"), list) and bool(change_facts["verification"])
                and all(isinstance(item, str) and item.strip() for item in change_facts["verification"]),
                "standing prior-run causal change receipt invalid")
        previous = standing_attempt["previous"]
        if standing_attempt["ordinal"] == 1:
            require(previous == {"path": "docs/active/project/design/stage-c-route-a-v61-execution-no-go.json",
                                 "sha256": "4e015735f52a1848814d1895180fdbfb835e4d82d38717057d86fe10c49b9daa"},
                    "standing v61 predecessor binding invalid")
            baseline = json.loads(read_bound_file(previous["path"], previous["sha256"], "standing v61 predecessor"))
            prior_plan = json.loads(read_bound_file(baseline["planPath"], baseline["planSha256"], "standing v61 plan"))
            terminal = json.loads(read_bound_file(baseline["terminal"], baseline["terminalSha256"], "standing v61 terminal"))
            finished = parse_time(terminal["finishedAtUtc"])
            require(change_facts["basisRunId"] == baseline["runId"] == "gc-b6b-20261206T114418Z"
                    and change_facts["priorRefusal"] == baseline["graphOutcome"]["failureCode"]
                    and baseline.get("cleanupOk") is True and baseline.get("ownedRootRemoved") is True,
                    "standing change basis is not closed v61")
        else:
            require(isinstance(previous, dict) and set(previous) in (
                {"plan", "terminal", "controller"}, {"plan", "reservation", "controller"}),
                    "standing predecessor binding invalid")
            previous_data = {}
            for key, value in previous.items():
                require(isinstance(value, dict) and set(value) == {"path", "sha256"}, "standing predecessor file invalid")
                previous_data[key] = json.loads(read_bound_file(value["path"], value["sha256"], "standing predecessor"))
            prior_plan = previous_data["plan"]
            prior = prior_plan["previewOperation"]
            controller = previous_data["controller"]
            finished = parse_time(controller["finishedAtUtc"])
            require(prior.get("runId") == change_facts["basisRunId"] == controller.get("runId")
                    and prior.get("standingAttempt", {}).get("ordinal") == standing_attempt["ordinal"] - 1
                    and controller.get("schemaVersion") == "navia-hpreview-supervisor-exit/v2"
                    and controller.get("planSha256") == previous["plan"]["sha256"]
                    and controller.get("operatorExitObserved") is True and controller.get("rootAbsent") is True
                    and type(controller.get("exitCode")) is int and controller.get("custodyDisposal") != "bridge_removal_unproved"
                    and parse_time(prior_plan["atUtc"]) <= finished,
                    "standing predecessor operation or change basis disagrees")
            if "terminal" in previous_data:
                terminal = previous_data["terminal"]
                refuse_code = standing_predecessor_refusal(terminal)
                require(terminal.get("runId") == prior.get("runId") and terminal.get("ownedRootRemoved") is True
                        and terminal.get("ownedBrowserScratchRemoved") is True and parse_time(terminal["finishedAtUtc"]) <= finished
                        and change_facts["priorRefusal"] == refuse_code,
                        "standing predecessor product terminal not closed")
                if v66_build:
                    if standing_attempt["ordinal"] == 7:
                        exact_prior = (V67_PROVIDER_REFUSAL["runId"], V67_PROVIDER_REFUSAL["terminal"])
                        require(previous["plan"]["sha256"] == V67_PROVIDER_REFUSAL["plan"]
                                and previous["controller"]["sha256"] == V67_PROVIDER_REFUSAL["controller"]
                                and gate.get("standingRunStartsUsed") == (9 if renewed else 8),
                                "v68 predecessor or shared diagnostic accounting invalid")
                    else:
                        exact_prior = ((ROUTE_A_V66_RUN_ID, ROUTE_A_V66_TERMINAL_SHA256) if standing_attempt["ordinal"] == 6
                                       else (ROUTE_A_V65_RUN_ID, ROUTE_A_V65_TERMINAL_SHA256))
                    require((prior["runId"], previous["terminal"]["sha256"]) == exact_prior,
                            "v66 exact consumed predecessor missing")
            else:
                reservation = previous_data["reservation"]
                evidence_dir = ("docs/active/project/evidence/v3_media_companion/v3-completion/"
                                f"hpreview-{prior['runId']}")
                manifest = root / evidence_dir / "RESERVATION_CLOSEOUT.sha256"
                require(controller["exitCode"] != 0 and controller.get("custodyDisposal") == "no_bridge_disposal"
                        and reservation.get("schemaVersion") == "navia-hpreview-reservation-closeout/v1"
                        and reservation.get("planSha256") == previous["plan"]["sha256"]
                        and reservation.get("runId") == prior.get("runId")
                        and reservation.get("ownedRootAbsent") is True
                        and reservation.get("preflightDispatched") is False and reservation.get("runnerDispatched") is False
                        and reservation.get("failureCode") == change_facts["priorRefusal"] == "HPREVIEW_STANDING_RESERVED_NO_DISPATCH"
                        and parse_time(reservation["finishedAtUtc"]) <= finished
                        and previous["reservation"]["path"] == f"{evidence_dir}/reservation-closeout.json"
                        and manifest.is_file() and not manifest.is_symlink() and manifest.stat().st_size <= 160
                        and manifest.read_text(encoding="utf-8") == f"{previous['reservation']['sha256']}  reservation-closeout.json\n",
                        "standing reservation-only predecessor did not prove zero dispatch")
        require(finished < approved, "standing successor approved before predecessor finality")
        if standing_attempt["ordinal"] == 7:
            require(v66_build and "terminal" in previous_data, "v68 requires the exact closed v67 terminal and build")
            validate_v68_recipient_recovery(data, change_facts, operation["runId"], finished, approved, read_bound_file,
                                            renewed_authority=authority if renewed else None)
        elif v66_build and standing_attempt["ordinal"] == 6:
            witness = json.loads(read_bound_file(ROUTE_A_V67_AUDIO_WITNESS, ROUTE_A_V67_AUDIO_WITNESS_SHA256,
                                                  "v67 audio proof material witness"))
            before_audio, after_audio = witness["priorAudioFile"], witness["currentAudioFile"]
            require("terminal" in previous_data and change_facts["basis"] == "verified_code_change"
                    and change_facts["basisRunId"] == witness["consumedRunId"] == ROUTE_A_V66_RUN_ID
                    and change_facts["priorRefusal"] == witness["priorRefusal"] == "B6_DISPLAY_SOURCE_UNAVAILABLE"
                    and witness["priorTerminalSha256"] == ROUTE_A_V66_TERMINAL_SHA256
                    and witness["priorConcretePredicate"] == "UNKNOWN" and witness["rootDisposed"] is True
                    and witness["unresolvedCount"] == 0
                    and prior_plan["preparationEvidence"]["staticClosure"]["filesSha256"] == witness["priorClosureSha256"]
                    and prior_plan["previewOperation"]["sourceBuildBinding"]["extensionManifestSha256"] == ROUTE_A_V66_EXTENSION_SHA256
                    and before_audio["relative"] == after_audio["relative"] and before_audio["sha256"] != after_audio["sha256"]
                    and change_facts["sourceDelta"] == [{"path": after_audio["relative"],
                        "beforeSha256": before_audio["sha256"], "afterSha256": after_audio["sha256"]}],
                    "v67 material change must bind only the proven audio source delta")
            read_bound_file(after_audio["relative"], after_audio["sha256"], "v67 optimized audio source")
        elif v66_build:
            require(standing_attempt["ordinal"] == 5 and "terminal" in previous_data
                    and change_facts["basis"] == "verified_code_change"
                    and change_facts["basisRunId"] == ROUTE_A_V65_RUN_ID and change_facts["priorRefusal"] is None
                    and prior_plan["previewOperation"]["sourceBuildBinding"]["backgroundJsSha256"] == ROUTE_A_V65_BACKGROUND_SHA256
                    and change_facts["sourceDelta"] == [{
                        "path": "apps/chrome-extension/chrome-mv3-unpacked/background.js",
                        "beforeSha256": ROUTE_A_V65_BACKGROUND_SHA256,
                        "afterSha256": ROUTE_A_V66_BACKGROUND_SHA256}],
                    "v66 material change must bind the actual product build, without claiming the old failure cause")
        elif extra == "sourceDelta":
            def pin_set(candidate):
                binding = candidate["previewOperation"]["sourceBuildBinding"]
                require(is_preview_source_review_path(binding.get("sourceReview")), "standing source review path invalid")
                return json.loads(read_bound_file(binding["sourceReview"], binding["sourceReviewSha256"], "standing source review"))["sourcePins"]
            before, after = pin_set(prior_plan), pin_set(plan)
            if (change_facts["basisRunId"] == "gc-b6b-20261206T125727Z"
                    and change_facts["priorRefusal"] == "B6_DISPLAY_SOURCE_UNAVAILABLE"):
                witness = json.loads(read_bound_file(ROUTE_A_MAPPING_SCOPE, ROUTE_A_MAPPING_SCOPE_SHA256, "v62 mapping baseline"))
                observed = witness["priorExecutionEvidence"]
                closure = prior_plan["preparationEvidence"]["staticClosure"]
                require(witness["consumedRunId"] == change_facts["basisRunId"] and observed.get("same") is True
                        and observed.get("sha") == closure["filesSha256"] and closure.get("unresolvedCount") == 0,
                        "v62 mapping baseline did not match the frozen execution closure")
                for entry in observed["entries"]:
                    require(entry["relative"] in ROUTE_A_STANDING_CAUSAL_OWNERS["B6_DISPLAY_SOURCE_UNAVAILABLE"]
                            and before.get(entry["relative"], entry["sha256"]) == entry["sha256"],
                            "v62 mapping baseline source pin disagrees")
                    before[entry["relative"]] = entry["sha256"]
            if (change_facts["basisRunId"] == ROUTE_A_V63_RUN_ID
                    and change_facts["priorRefusal"] == ROUTE_A_BUNDLE_MANIFEST_DRIFT):
                witness = json.loads(read_bound_file(ROUTE_A_DISPLAY_SCOPE, ROUTE_A_DISPLAY_SCOPE_SHA256,
                                                     "v63 display baseline"))
                restore_route_a_before_pins(
                    before, witness, prior_plan["preparationEvidence"]["staticClosure"],
                    change_facts["basisRunId"],
                    ROUTE_A_STANDING_CAUSAL_OWNERS[ROUTE_A_BUNDLE_MANIFEST_DRIFT])
            # Keyed on the refusal, not on the basis run, so no other basis run
            # can reach the registered v64 owner without the bound witness.
            if change_facts["priorRefusal"] == ROUTE_A_V64_MEDIA_TASK_BLOCKED:
                witness = json.loads(read_bound_file(ROUTE_A_V64_MAPPING_SCOPE, ROUTE_A_V64_MAPPING_SCOPE_SHA256,
                                                     "v64 mapping baseline"))
                restore_route_a_v64_proof_context_pin(
                    before, witness, prior_plan["preparationEvidence"]["staticClosure"],
                    change_facts["basisRunId"], change_facts["sourceDelta"],
                    lambda relative: read_repository_source_digest(root, relative))
            validate_standing_source_delta(before, after, change_facts["sourceDelta"],
                                           change_facts["priorRefusal"], standing_attempt["ordinal"],
                                           read_bound_file)
        else:
            validate_standing_external_condition(change_facts["externalCondition"], change_facts["priorRefusal"],
                                                 change_facts["basisRunId"], finished, approved, read_bound_file)
    else:
        require("standingAttempt" not in gate and "standingAttempt" not in operation and "desktopDelivery" not in operation,
                "desktop delivery and standing claims require the standing profile")
    if "delegation" in policy or "graphDelegation" in gate or "routeAProposalSha256" in gate:
        recipient = (policy.get("delegation") or {}).get("recipientConfigSha256")
        if "routeAProposalSha256" in gate:
            short_root = standing or gate["routeAProposalSha256"] == ROUTE_A_SHORT_ROOT_SCOPE_SHA256
            followup = short_root or gate["routeAProposalSha256"] == ROUTE_A_FOLLOWUP_SCOPE_SHA256
            require(followup or gate["routeAProposalSha256"] == ROUTE_A_SCOPE_SHA256,
                    "prepared Route A proposal binding invalid")
            require(launcher is not None and launcher["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY,
                    "prepared Route A attempt store substitution refused")
            if followup:
                proposal = standing_path if standing else ROUTE_A_SHORT_ROOT_SCOPE if short_root else ROUTE_A_FOLLOWUP_SCOPE
                read_bound_file(proposal, gate["routeAProposalSha256"], "Route A followup proposal")
                qualification = ({"path": ROUTE_A_SHORT_ROOT_QUALIFICATION, "sha256": ROUTE_A_SHORT_ROOT_QUALIFICATION_SHA256}
                                 if short_root else {"path": ROUTE_A_QUALIFICATION, "sha256": ROUTE_A_QUALIFICATION_SHA256})
                approval_digest = ROUTE_A_SHORT_ROOT_APPROVAL_SHA256 if short_root else ROUTE_A_FOLLOWUP_APPROVAL_SHA256
                if v76_standing:
                    pass  # The active standing qualification was validated above.
                elif post_v74_successor:
                    require(operation.get("browserQualification") == gate.get("browserQualification"),
                            "post-V74 qualification binding disagrees")
                    post_v74_qualification_plan = validate_post_v74_qualification_record(operation, read_bound_file)
                elif v66_build:
                    require(operation.get("browserQualification") == gate.get("browserQualification"),
                            "v66 qualification binding disagrees")
                    v66_qualification_plan = validate_v66_qualification_record(operation, read_bound_file)
                else:
                    require(operation.get("browserQualification") == gate.get("browserQualification") == qualification,
                            "Route A followup qualification binding invalid")
                    facts = json.loads(read_bound_file(qualification["path"], qualification["sha256"],
                                                       "Route A browser qualification"))
                    require(facts.get("approvalSha256") == approval_digest
                            and facts.get("passed") is True and facts.get("observedExitCode") == 0
                            and facts.get("diagnostic", {}).get("ownedRootRemoved") is True,
                            "Route A followup browser qualification not closed")
                if short_root:
                    basename = operation.get("rootBinding", {}).get("basename")
                    require(isinstance(basename, str) and re.fullmatch(r"nhp-[a-f0-9]{16}", basename) is not None,
                            "Route A short root basename invalid")
                delegation = {"path": standing_path if standing else ROUTE_A_SHORT_ROOT_APPROVAL if short_root else ROUTE_A_FOLLOWUP_APPROVAL,
                              "sha256": standing_digest if standing else approval_digest,
                              "profile": (V76_STANDING_PROFILE if v76_standing else POST_V74_SUCCESSOR_PROFILE if post_v74_successor else
                                          ROUTE_A_SUPERVISION_SUCCESSOR_PROFILE if supervision_successor else
                                          ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE if cancellation_successor else
                                          "route_a_mapping_successor_once_v1" if mapping_successor else
                                          "route_a_controller_successor_once_v1" if controller_successor else
                                          "route_a_preflight_successor_once_v1" if fresh_preflight else
                                          "route_a_renewed_window_20261207" if renewed else "route_a_standing_window_20261206" if standing
                                          else "codex_delegated_route_a_short_root_once_v1" if short_root
                                          else "codex_delegated_route_a_followup_once_v1"),
                              "recipientConfigSha256": recipient}
            else:
                read_bound_file(ROUTE_A_SCOPE, ROUTE_A_SCOPE_SHA256, "Route A proposal")
                delegation = {"path": ROUTE_A_APPROVAL, "sha256": ROUTE_A_APPROVAL_SHA256,
                              "profile": "codex_delegated_route_a_once_v1", "recipientConfigSha256": recipient}
        else:
            delegation = {"path": HPREVIEW_HANDOFF_FRESH_APPROVAL, "sha256": HPREVIEW_HANDOFF_FRESH_APPROVAL_SHA256,
                          "profile": "codex_delegated_292_once", "recipientConfigSha256": recipient}
        require(policy.get("trustedUserClickRequired") is False
                and isinstance(recipient, str) and re.fullmatch(r"[a-f0-9]{64}", recipient) is not None
                and policy.get("delegation") == gate.get("graphDelegation") == delegation
                and review.get("graphDelegationReviewed") is True,
                "prepared preview graph delegation not independently bound")
        read_bound_file(delegation["path"], delegation["sha256"], "graph delegation approval")
    implementation_path = "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"
    tests_path = "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs"
    require(review.get("reviewedImplementation") == implementation_path
            and review.get("reviewedTests") == tests_path,
            "prepared preview review source identity invalid")
    read_bound_file(implementation_path, review.get("reviewedImplementationSha256", ""), "implementation")
    read_bound_file(tests_path, review.get("reviewedTestsSha256", ""), "tests")
    supporting_files = {
        "scripts/stage_b_b5_3/lib/candidate_flow.mjs",
        "scripts/stage_b_b5_3/lib/candidate_prepare.mjs",
        "scripts/stage_b_b5_3/test/b6lr2_browser_scratch_lifecycle.node-test.mjs",
    }
    if launcher is not None:
        supporting_files |= bridge_files
    if "routeAProposalSha256" in gate:
        supporting_files.add("scripts/stage_b_b5_3/lib/human_preview.mjs")
    fresh_pins = {"scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs",
                  "scripts/stage_b_b5_3/test/preview_attribution_draft.node-test.mjs"}
    if fresh_preflight or v76_standing:
        supporting_files |= fresh_pins
    if static_ordinal is not None:
        fresh_pins.remove("scripts/stage_b_b5_3/test/preview_attribution_draft.node-test.mjs")
    v78_second = v76_standing and operation.get("standingAttempt", {}).get("ordinal") == 15
    if v78_second:
        supporting_files |= {"scripts/stage_b_b5_3/lib/preview_v78_successor.mjs",
                             "scripts/stage_b_b5_3/test/preview_authority_envelope.node-test.mjs"}
    require(set(review.get("reviewedSupportingFiles", {})) == supporting_files,
            "prepared preview supporting review source set invalid")
    for path, digest in review["reviewedSupportingFiles"].items():
        read_bound_file(path, digest, "supporting implementation or tests")
    reviewed_gate_code = {
        "scripts/verify_v3_execution_control.py": "executionControlValidatorSha256",
        "scripts/test_verify_v3_execution_control.py": "executionControlTestsSha256",
        "scripts/test_verify_stage_c_web_scope.py": "stageCWebScopeTestsSha256",
        "scripts/verify_v3_stage_packet.py": "stagePacketValidatorSha256",
        "scripts/tests/test_verify_v3_stage_packet.py": "stagePacketTestsSha256",
    }
    require(review.get("reviewedGateCode") == {
        path: review.get("reviewedGateCode", {}).get(path) for path in reviewed_gate_code
    }, "prepared preview gate review source set invalid")
    for path, digest in review["reviewedGateCode"].items():
        require(isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest) is not None,
                "prepared preview gate review digest invalid")
        read_bound_file(path, digest, "gate review source")
    source_binding = operation.get("sourceBuildBinding", {})
    require(source_binding.get("sourceReview") == gate.get("sourceReview")
            and source_binding.get("sourceReviewSha256") == gate.get("sourceReviewSha256")
            and type(source_binding.get("sourcePinCount")) is int
            and (43 <= source_binding.get("sourcePinCount", 0) <= 64 if v76_standing else
                 source_binding.get("sourcePinCount") == fresh_pin_count if fresh_preflight
                 else valid_preview_source_pin_count(source_binding.get("sourcePinCount"), standing))
            and source_binding.get("s5AssetStatus") == "asset_identity_only_inference_unqualified",
            "prepared preview source/build freeze binding invalid")
    source_review_path = source_binding.get("sourceReview")
    source_review_sha256 = source_binding.get("sourceReviewSha256")
    require(is_preview_source_review_path(source_review_path),
            "prepared preview source review identity invalid")
    source_review = json.loads(read_bound_file(source_review_path, source_review_sha256, "source review"))
    pins = source_review.get("sourcePins")
    if "authoritySpend" in operation:
        require(isinstance(pins, dict) and all(rel in pins for rel in (
            "scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs",
            "scripts/stage_b_b5_3/lib/preview_local_standing_admission.mjs",
        )),
                "standing envelope implementation is not source-pinned")
    require(source_review.get("independent") is True and source_review.get("qaSourceReady") is True
            and source_review.get("mediaSourceReady") is True
            and source_review.get("fullQualificationPassed") is False
            and source_review.get("realModelOrBrowserPreviewPassed") is False
            and isinstance(pins, dict) and len(pins) == source_binding.get("sourcePinCount")
            and (43 <= len(pins) <= 64 and fresh_pins <= pins.keys() if v76_standing else
                 len(pins) == fresh_pin_count and fresh_pins <= pins.keys() if fresh_preflight
                 else valid_preview_source_pin_count(len(pins), standing)),
            "prepared preview source review qualification facts invalid")
    if mapping_successor:
        ref = source_binding["mappingMaterialVerification"]
    elif cancellation_successor or supervision_successor or post_v74_successor:
        ref = ROUTE_A_MAPPING_MATERIAL_REF
    if mapping_successor or cancellation_successor or supervision_successor or post_v74_successor:
        material = json.loads(read_bound_file(ref["path"], ref["sha256"], "guarded mapping material"))
        require(all(pins.get(path) == digest for path, digest in material["sourcePins"].items()
                    if path.startswith("services/local-runtime/navia_runtime/"))
                and pins.get("scripts/stage_b_b5_3/lib/source_producer_stages.mjs")
                == "e044f449327733d1a348e13295fac84d338a7dc2fec471b30fbfcb90fb832f02",
                "mapping material must be pinned in the snapshot")
    if v78_second or post_v79:
        material = json.loads(read_bound_file(V79_MAPPING_MATERIAL["path"], V79_MAPPING_MATERIAL["sha256"],
                                              "V79 mapping material"))
        require(all(pins.get(path) == digest for path, digest in material["sourcePins"].items()
                    if path.startswith("services/local-runtime/navia_runtime/"))
                and V78_SUCCESSOR_OWNER in pins and (not post_v79 or V79_SUCCESSOR_OWNER in pins),
                "V79 mapping material and admission owner must be snapshot-pinned")
    if cancellation_successor:
        ref = ROUTE_A_V72_PREVIOUS["plan"]
        prior_plan = json.loads(read_bound_file(ref["path"], ref["sha256"], "closed V72 plan"))
        prior_source = prior_plan["previewOperation"]["sourceBuildBinding"]
        prior_pins = json.loads(read_bound_file(prior_source["sourceReview"], prior_source["sourceReviewSha256"],
                                                "closed V72 source review"))["sourcePins"]
        proposal = read_cancellation_material(operation, read_bound_file)
        continuation = proposal["evidence"]["browserEquivalenceContinuation"]
        require(pins.keys() == prior_pins.keys() | {ROUTE_A_CANCELLATION_TRACE}
                and pins.get(ROUTE_A_CANCELLATION_TRACE) == continuation["passiveTraceHelperSha256"],
                "cancellation successor must retain the V72 direct pin set plus the passive trace")
    if supervision_successor:
        validate_supervision_source_pins(operation, pins, review, read_bound_file)
    if post_v74_successor:
        additions = {"scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
                     "scripts/stage_b_b5_3/lib/post_v74_qualification.mjs",
                     "scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs"}
        require(additions <= pins.keys(), "post-V74 successor source pins incomplete")
    if "routeAProposalSha256" in gate:
        require(ROUTE_A_REQUIRED_SOURCE_PINS <= pins.keys(), "prepared Route A source pins missing")
        if standing or gate["routeAProposalSha256"] in {ROUTE_A_FOLLOWUP_SCOPE_SHA256, ROUTE_A_SHORT_ROOT_SCOPE_SHA256}:
            short_root = standing or gate["routeAProposalSha256"] == ROUTE_A_SHORT_ROOT_SCOPE_SHA256
            qualification_plan = (v76_qualification_plan if v76_standing else post_v74_qualification_plan if post_v74_successor else
                v66_qualification_plan if v66_build else json.loads(read_bound_file(
                ROUTE_A_SHORT_ROOT_QUALIFICATION_PLAN if short_root else ROUTE_A_QUALIFICATION_PLAN,
                ROUTE_A_SHORT_ROOT_QUALIFICATION_PLAN_SHA256 if short_root else ROUTE_A_QUALIFICATION_PLAN_SHA256,
                "Route A browser qualification plan")))
            require(pins.get("scripts/stage_b_b5_3/lib/browser_launch.mjs") ==
                    qualification_plan["sourcePins"]["scripts/stage_b_b5_3/lib/browser_launch.mjs"]
                    and source_binding.get("extensionManifestSha256") == qualification_plan["extensionManifestSha256"],
                    "prepared Route A followup browser or extension differs from qualified stack")
            if short_root:
                equivalent_runner = v66_effective_runner_pin(operation, qualification_plan, read_bound_file) if v66_build else None
                for relative in ("scripts/stage_b_b5_3/run_one_bvid.mjs",
                                 "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
                                 "scripts/stage_b_b5_3/lib/extension_fixture.mjs"):
                    expected_pin = (equivalent_runner if relative == "scripts/stage_b_b5_3/run_one_bvid.mjs" and v66_build
                                    else qualification_plan["sourcePins"][relative])
                    require(pins.get(relative) == expected_pin,
                            "prepared Route A short root geometry differs from qualified stack")
        require(pins["scripts/stage_b_b5_3/lib/human_preview.mjs"]
                == review["reviewedSupportingFiles"]["scripts/stage_b_b5_3/lib/human_preview.mjs"],
                "prepared Route A graph consumer review disagrees")
    if standing:
        require(ROUTE_A_STANDING_PINS <= pins.keys(), "prepared standing source pins missing")
    for relative, expected_sha256 in pins.items():
        require(isinstance(expected_sha256, str) and re.fullmatch(r"[0-9a-f]{64}", expected_sha256) is not None,
                "prepared preview source pin malformed")
        read_bound_file(relative, expected_sha256, "source pin")
    if static_ordinal is not None:
        projection = dual_static_projection(plan, review, ordinal=static_ordinal)
        projection_path = {42: V105_STATIC_PROJECTION_PATH, 43: V106_STATIC_PROJECTION_PATH,
                           44: V107_STATIC_PROJECTION_PATH, 45: V108_STATIC_PROJECTION_PATH}[static_ordinal]
        require(v76_qualification_plan["sourcePins"].get(projection_path)
                == hashlib.sha256(projection).hexdigest(),
                "post-V105 dual candidate differs from the reviewed local static projection")
        require(read_bound_file(projection_path, hashlib.sha256(projection).hexdigest(),
                                "post-V105 static projection") == projection,
                "post-V105 static projection bytes disagree")
        if not static_only:
            validate_v105_final_static_projection(operation, gate, projection, read_bound_file, ordinal=static_ordinal)
    return binding


def v66_effective_runner_pin(operation: dict, qualification_plan: dict, read_bound_file) -> str:
    runner = "scripts/stage_b_b5_3/run_one_bvid.mjs"
    qualified = qualification_plan["sourcePins"][runner]
    source = operation.get("sourceBuildBinding", {})
    profile = operation.get("productConfirmationPolicy", {}).get("delegation", {}).get("profile")
    continuation_profiles = {ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE, ROUTE_A_SUPERVISION_SUCCESSOR_PROFILE}
    if "browserRunnerEquivalence" not in source:
        require(profile not in continuation_profiles | {"route_a_mapping_successor_once_v1"},
                "successor requires reviewed browser equivalence")
        return qualified
    path = "docs/active/project/design/gc-stage-c-visual-workspace/242-v66-browser-runner-equivalence.json"
    digest = "4e07945a0042cccd689404cf3c689261dcb68323843b6e849e3d0f7d50e111cb"
    require(source["browserRunnerEquivalence"] == {"path": path, "sha256": digest}
            and (operation.get("standingAttempt", {}).get("ordinal"), profile)
            in {(10, "route_a_mapping_successor_once_v1"), (11, ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE),
                (12, ROUTE_A_SUPERVISION_SUCCESSOR_PROFILE)},
            "v66 runner equivalence binding invalid")
    eq = json.loads(read_bound_file(path, digest, "v66 runner equivalence"))
    require(eq["historicalQualification"] == operation["browserQualification"]
            and eq["runner"]["path"] == runner and eq["runner"]["qualifiedSha256"] == qualified,
            "v66 runner equivalence does not match historical proof")
    effective = eq["runner"]["currentSha256"]
    if profile in continuation_profiles:
        proposal = read_cancellation_material(operation, read_bound_file)
        continuation = proposal["evidence"]["browserEquivalenceContinuation"]
        require(continuation["priorEquivalenceSha256"] == digest
                and continuation["reviewerAgentId"] == eq["reviewerAgentId"]
                and continuation["qualifiedRunnerSha256"] == qualified
                and continuation["v72RunnerSha256"] == effective,
                "cancellation successor browser equivalence continuation invalid")
        effective = continuation["currentRunnerSha256"]
        read_bound_file(ROUTE_A_CANCELLATION_TRACE, continuation["passiveTraceHelperSha256"], "passive trace helper")
    read_bound_file(runner, effective, "equivalent current runner")
    read_bound_file(eq["diagnosticHelper"]["path"], eq["diagnosticHelper"]["sha256"], "equivalent diagnostic helper")
    return effective


def validate_v66_qualification_record(operation: dict, read_bound_file) -> dict:
    qualification = operation.get("browserQualification")
    require(isinstance(qualification, dict) and set(qualification) == {"path", "sha256"}
            and isinstance(qualification["path"], str)
            and re.fullmatch(r"docs/active/project/evidence/v3_media_companion/v3-completion/"
                             r"hpreview-chromium-supervisor-[0-9a-f]{64}/qualification\.json", qualification["path"]),
            "v66 qualification path invalid")
    receipt = json.loads(read_bound_file(qualification["path"], qualification["sha256"], "v66 qualification"))
    approval_sha = receipt.get("approvalSha256")
    require(qualification["path"].endswith(f"hpreview-chromium-supervisor-{approval_sha}/qualification.json"),
            "v66 qualification path not bound to the approval")
    expected_manifest = f"{qualification['sha256']}  qualification.json\n".encode()
    read_bound_file(str(PurePosixPath(qualification["path"]).with_name("PAYLOAD_MANIFEST.sha256")),
                    hashlib.sha256(expected_manifest).hexdigest(), "v66 qualification payload manifest")
    plan = json.loads(read_bound_file(ROUTE_A_V66_QUALIFICATION_PLAN, receipt.get("planSha256"), "v66 qualification plan"))
    approval = json.loads(read_bound_file(ROUTE_A_V66_QUALIFICATION_APPROVAL, approval_sha, "v66 qualification approval"))
    mount = plan.get("mountBinding")
    source = operation.get("sourceBuildBinding", {})
    expected_flags = ("attemptClaimed", "browserContextReady", "localPageVerified", "browserClosed",
                      "ownedRootRemoved", "passed", "extensionWorkerVerified")
    diagnostic = receipt.get("diagnostic")
    parse_time = lambda value: datetime.fromisoformat(value.replace("Z", "+00:00"))
    require(receipt.get("schemaVersion") == "navia-route-a-v66-chromium-supervisor/v1"
            and plan.get("schemaVersion") == "navia-route-a-v66-chromium-qualification-plan/v1"
            and plan.get("proposalSha256") == ROUTE_A_V66_BUILD_SCOPE_SHA256
            and plan.get("approvalSha256") == approval_sha
            and approval.get("schemaVersion") == "navia-route-a-v66-chromium-approval/v1"
            and receipt.get("signal") is None and type(receipt.get("observedExitCode")) is int
            and receipt["observedExitCode"] == 0 and receipt.get("outcome") == "qualified" and receipt.get("passed") is True
            and receipt.get("namespaceExited") is True and receipt.get("hostBuildUnchanged") is True
            and receipt.get("ownedRootAbsent") is True
            and isinstance(diagnostic, dict) and set(diagnostic) == {*expected_flags, "launchAttempts", "failureCode"}
            and all(diagnostic.get(key) is True for key in expected_flags)
            and type(diagnostic.get("launchAttempts")) is int and diagnostic["launchAttempts"] == 1
            and diagnostic.get("failureCode") is None
            and type(receipt.get("standingStartsBefore")) is int and receipt["standingStartsBefore"] == 4
            and type(receipt.get("standingStartsReserved")) is int and receipt["standingStartsReserved"] == 1
            and (operation["standingAttempt"]["ordinal"] in (5, 6, 7)
                 or (operation["standingAttempt"]["ordinal"], operation.get("productConfirmationPolicy", {})
                     .get("delegation", {}).get("profile")) in ((8, "route_a_preflight_successor_once_v1"),
                                                               (9, "route_a_controller_successor_once_v1"),
                                                               (10, "route_a_mapping_successor_once_v1"),
                                                               (11, ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE),
                                                               (12, ROUTE_A_SUPERVISION_SUCCESSOR_PROFILE)))
            and operation["standingAttempt"]["ordinal"] + receipt["standingStartsReserved"]
            + int(operation["standingAttempt"]["ordinal"] == 7) <= 100
            and parse_time(approval["startsAtUtc"]) <= parse_time(receipt["finishedAtUtc"]) <= parse_time(approval["expiresAtUtc"])
            and parse_time(receipt["finishedAtUtc"]) <= parse_time(operation["limits"]["latestAdmissibleStartAtUtc"])
            and receipt.get("extensionManifestSha256") == plan.get("extensionManifestSha256") == ROUTE_A_V66_EXTENSION_SHA256
            and source.get("backgroundJsSha256") == ROUTE_A_V66_BACKGROUND_SHA256
            and isinstance(mount, dict) and mount == source.get("buildMount")
            and set(mount) == {"schemaVersion", "directoryIdentity"}
            and mount["schemaVersion"] == "navia-route-a-v66-build-mount/v1"
            and isinstance(mount["directoryIdentity"], dict) and set(mount["directoryIdentity"]) == {"dev", "ino", "uid"}
            and all(type(value) is int and 0 < value <= 2**53 - 1 for value in mount["directoryIdentity"].values())
            and receipt.get("mountBindingSha256") == hashlib.sha256(json.dumps(mount, separators=(",", ":")).encode()).hexdigest()
            and plan.get("previewOperation", {}).get("browserIdentity") == operation.get("browserIdentity")
            and plan.get("productSourcePins") == ROUTE_A_V66_PRODUCT_PINS,
            "v66 qualification not closed or differs from the planned build")
    for file, digest in ROUTE_A_V66_PRODUCT_PINS.items():
        read_bound_file(file, digest, "v66 corrected product source pin")
    return plan


def validate_pending_preview_plan_binding(gate: dict[str, Any], data: dict[str, Any], root: Path) -> None:
    """Bind offline correction to the exact pending plan without granting activation."""
    plan_path = gate.get("operationPlanPath")
    review_path = gate.get("operationReviewPath")
    plan_name = PurePosixPath(plan_path) if isinstance(plan_path, str) else PurePosixPath("/")
    review_name = PurePosixPath(review_path) if isinstance(review_path, str) else PurePosixPath("/")
    plan_version = re.fullmatch(r"242-bounded-B-prelaunch-v([0-9]+)-reviewed\.json", plan_name.name)
    review_version = re.fullmatch(r"242-bounded-B-prelaunch-v([0-9]+)-independent-review\.json", review_name.name)
    require(not plan_name.is_absolute() and not review_name.is_absolute()
            and plan_name.parent == PurePosixPath("docs/active/project/design/gc-stage-c-visual-workspace")
            and review_name.parent == plan_name.parent
            and plan_version is not None and review_version is not None
            and plan_version.group(1) == review_version.group(1),
            "pending preview plan or review path invalid")
    plan_file, review_file = root / plan_path, root / review_path
    require(plan_file.is_file() and not plan_file.is_symlink()
            and review_file.is_file() and not review_file.is_symlink(),
            "pending preview plan or review is missing")
    plan_bytes, review_bytes = plan_file.read_bytes(), review_file.read_bytes()
    plan_sha, review_sha = hashlib.sha256(plan_bytes).hexdigest(), hashlib.sha256(review_bytes).hexdigest()
    plan, review = json.loads(plan_bytes), json.loads(review_bytes)
    operation = plan.get("previewOperation", {})
    expected = {
        "operationProfile": "risk_v1",
        "operationPlanPath": plan_path,
        "operationPlanSha256": plan_sha,
        "operationReviewPath": review_path,
        "operationReviewSha256": review_sha,
        "operationRunId": operation.get("runId"),
        "operationAuthorizationId": operation.get("authorizationId"),
    }
    for key, value in expected.items():
        require(gate.get(key) == value, f"pending preview correction binding drift: {key}")
    require(plan.get("schemaVersion") == "navia-prospective-core-preview-prelaunch/v1"
            and plan.get("revision") == "risk-v1"
            and plan.get("status") == "PREPARED_AWAITING_CONTROL_ACTIVATION"
            and operation.get("status") == "READY_FOR_CONTROL_ACTIVATION"
            and preview_operation_identity_in_window(plan, operation)
            and operation.get("source") == {"order": 5, "bvid": "BV1HTbi6LERi", "nonCandidate": True}
            and operation.get("additionalSources") == [{"order": "6", "bvid": "BV1qM9fB8Eb2", "mode": "core"}],
            "pending preview plan identity or status invalid")
    limits = operation.get("limits", {})
    expected_limits = {
        "sources": 2, "primaryOrder": 5, "secondaryOrder": 6,
        "primaryGraphCompletions": 1, "primarySynthesisAndGraphRequests": 8,
        "secondaryGraphCompletions": 0, "secondarySynthesisRequests": 8,
        "retryBudget": 0, "reserveSources": 0, "substitutions": 0,
        "queueOrConcurrency": False, "totalSynthesisAndGraphRequests": 16,
    }
    require(all(type(limits.get(key)) is type(value) and limits.get(key) == value
                for key, value in expected_limits.items()),
            "pending preview plan limits invalid")
    require((data.get("currentAuthorization", {}).get("runId"),
             data.get("currentAuthorization", {}).get("authorizationId"))
            != (operation.get("runId"), operation.get("authorizationId")),
            "pending preview correction cannot reuse current authorization")
    review_result = review.get("result")
    review_pending = review_result == "PENDING_INDEPENDENT_REVIEW" and review.get("implementationReady") is False
    review_passed = review_result == "IMPLEMENTATION_REVIEW_PASS" and review.get("implementationReady") is True
    require(review.get("independent") is True
            and (review_pending or review_passed)
            and review.get("stagePass") is False
            and review.get("reviewedPlan") == plan_path
            and review.get("reviewedPlanSha256") == plan_sha
            and review.get("activation", {}).get("authorized") is False,
            "pending preview review must remain non-authorizing")


def validate_prepared_preview_time_window(plan: dict[str, Any], operation: dict[str, Any], now: datetime) -> None:
    limits = operation.get("limits", {})
    try:
        plan_at = datetime.fromisoformat(plan["atUtc"].replace("Z", "+00:00"))
        latest_start = datetime.fromisoformat(limits["latestAdmissibleStartAtUtc"].replace("Z", "+00:00"))
        session_stop = datetime.fromisoformat(limits["sessionStopAtUtc"].replace("Z", "+00:00"))
        cleanup_deadline = datetime.fromisoformat(limits["parentCleanupDeadlineUtc"].replace("Z", "+00:00"))
        delete_by = datetime.fromisoformat(operation["deleteByUtc"].replace("Z", "+00:00"))
    except (AttributeError, KeyError, TypeError, ValueError):
        raise ValueError("prepared preview operation time window invalid") from None
    times = (plan_at, latest_start, session_stop, cleanup_deadline, delete_by, now)
    require(all(value.tzinfo is not None and value.utcoffset() is not None for value in times),
            "prepared preview operation time window invalid")
    require(plan_at <= now <= latest_start < session_stop <= cleanup_deadline <= delete_by,
            "prepared preview operation window expired or invalid")


def preview_operation_identity_in_window(plan: dict[str, Any], operation: dict[str, Any]) -> bool:
    run_match = re.fullmatch(r"gc-b6b-([0-9]{8}T[0-9]{6}Z)", str(operation.get("runId", "")))
    auth_match = re.fullmatch(r"authorization-hpreview-c3b-([0-9]{8}T[0-9]{6}Z)",
                              str(operation.get("authorizationId", "")))
    if not run_match or not auth_match or run_match.group(1) != auth_match.group(1):
        return False
    try:
        identity_at = datetime.strptime(run_match.group(1), "%Y%m%dT%H%M%SZ").replace(tzinfo=timezone.utc)
        plan_at = datetime.fromisoformat(plan["atUtc"].replace("Z", "+00:00"))
        latest_start = datetime.fromisoformat(
            operation["limits"]["latestAdmissibleStartAtUtc"].replace("Z", "+00:00"))
    except (AttributeError, KeyError, TypeError, ValueError):
        return False
    return plan_at <= identity_at <= latest_start


def is_preview_source_review_path(value: Any) -> bool:
    if not isinstance(value, str):
        return False
    relative = PurePosixPath(value)
    expected_parent = PurePosixPath("docs/active/project/design/gc-stage-c-visual-workspace")
    match = re.fullmatch(r"242-preview-package-source-freeze-([0-9]{4}-[0-9]{2}-[0-9]{2})(?:-r[1-9][0-9]*)?\.json",
                         relative.name)
    if relative.is_absolute() or relative.parent != expected_parent or not match:
        return False
    try:
        return datetime.strptime(match.group(1), "%Y-%m-%d").strftime("%Y-%m-%d") == match.group(1)
    except ValueError:
        return False


def validate_stage_c_hpreview_permission_diagnostic_scope(scope: dict, root: Path) -> None:
    require(scope.get("schemaVersion") == "navia-stage-c-hpreview-offline-diagnostic-scope/v1"
            and scope.get("id") == "243-v52-permission-diagnostic-2026-12-04"
            and scope.get("status") == "SCOPE_REVIEWED_IMPLEMENTATION_READY"
            and scope.get("owner") == "Codex" and scope.get("stage") == "Stage C",
            "H-PREVIEW permission diagnostic scope identity invalid")
    require(scope.get("allowedFiles") == STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_FILES,
            "H-PREVIEW permission diagnostic allowlist invalid")
    workcard = scope.get("workcard")
    require(workcard == "docs/active/project/design/gc-stage-c-visual-workspace/"
            "243-v52-permission-observation-diagnostic-workcard-2026-12-04.md",
            "H-PREVIEW permission diagnostic workcard path invalid")
    workcard_path = root / workcard
    require(workcard_path.is_file() and not workcard_path.is_symlink()
            and hashlib.sha256(workcard_path.read_bytes()).hexdigest() == scope.get("workcardSha256"),
            "H-PREVIEW permission diagnostic workcard digest invalid")

    expected_pin_files = {
        "scripts/stage_b_b5_3/run_one_bvid.mjs",
        "scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs",
        "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
        "scripts/stage_b_b5_3/test/b6t_stage_a_observation.node-test.mjs",
        "scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs",
        "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
        "scripts/verify_v3_execution_control.py",
        "scripts/test_verify_v3_execution_control.py",
        "scripts/verify_v3_stage_packet.py",
        "scripts/tests/test_verify_v3_stage_packet.py",
    }
    pins = scope.get("baselinePins")
    require(isinstance(pins, dict) and set(pins) == expected_pin_files
            and all(re.fullmatch(r"[0-9a-f]{64}", str(value)) for value in pins.values()),
            "H-PREVIEW permission diagnostic baseline pins invalid")
    diagnostic = scope.get("diagnosticContract")
    require(diagnostic == {
        "fields": ["permissionNamed", "permissionHost"],
        "outcomes": ["match", "mismatch", "unavailable"],
        "terminalSchemaVersion": "navia-hpreview-bounded-terminal/v5",
        "terminalField": "permissionFieldDiagnostics",
        "terminalFieldExactKeys": ["field", "outcome"],
        "historicalTerminalVersionsPreserved": ["v1", "v2", "v3", "v4"],
        "rawPermissionValuesAllowed": False,
        "mismatchCanGrantPermission": False,
        "diagnosticCanChangeProductControlFlow": False,
    }, "H-PREVIEW permission diagnostic contract invalid")
    require(scope.get("permissions") == {
        "implementationAllowed": True,
        "harnessSourceChangesAllowed": True,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True,
        "localSyntheticTestsAllowed": True,
        "governanceChangesAllowed": "only to bind and validate this exact scope",
        "contractPolicy": "none",
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": False,
        "installationAllowed": False,
    }, "H-PREVIEW permission diagnostic permissions invalid")
    budgets = scope.get("externalBudgets")
    budget_keys = {
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
        "browserMaximum", "syntheticHeadlessBrowserMaximum", "runtimeMaximum",
        "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum",
        "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget",
    }
    require(isinstance(budgets, dict) and set(budgets) == budget_keys
            and all(type(value) is int and value == 0 for value in budgets.values()),
            "H-PREVIEW permission diagnostic budgets invalid")
    require(scope.get("immutableBoundaries") == {
        "publicProductContracts": True,
        "productAuthorizationAndConsent": True,
        "qualityThresholdsAndBudgets": True,
        "registryAndSourceOrder": True,
        "providerIdentity": True,
        "historicalEvidenceAndDisposedData": True,
        "executionClosureFailClosed": True,
        "liveOperationAuthority": True,
    }, "H-PREVIEW permission diagnostic immutable boundaries invalid")
    consumed = {
        "runId": "gc-b6b-20261204T083500Z",
        "authorizationId": "authorization-hpreview-c3b-20261204T083500Z",
        "retryAllowed": False,
    }
    require(scope.get("gateBinding") == {
        "status": "offline_scoped_correction",
        "kind": "codex_scoped_offline_correction",
        "owner": "Codex",
        "contractPolicy": "none",
        "consumedOperation": consumed,
        "postImplementationRestoration": "offline_design_required",
    }, "H-PREVIEW permission diagnostic gate binding invalid")
    require(scope.get("verification", {}).get("noLiveOperation") is True
            and scope.get("stagePass") is False and scope.get("humanPreviewDelivered") is False,
            "H-PREVIEW permission diagnostic exit claims invalid")


HPREVIEW_DELIVERY_SCOPE = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "250-hpreview-offline-delivery-scope-proposal.json"
)
HPREVIEW_DELIVERY_SCOPE_SHA256 = "88f228d70f2583e4dddf8154d7f531543b88f7f1e3881aa552329e9c6d1d1a33"
HPREVIEW_DELIVERY_REVIEW = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "251-hpreview-offline-delivery-scope-review.json"
)


HPREVIEW_PRELAUNCH_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/255-hpreview-owned-prelaunch-offline-scope.json"
HPREVIEW_PRELAUNCH_SCOPE_SHA256 = "8ae1985197cdb03686a273c56b7eea7aa4950fdba54ed747f5b744c4f684ffd3"
HPREVIEW_PRELAUNCH_REVIEW = (
    "docs/active/project/design/gc-stage-c-visual-workspace/256-hpreview-owned-prelaunch-scope-review.json"
)

HPREVIEW_BRIDGE_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/259-hpreview-launcher-custody-offline-scope.json"
HPREVIEW_BRIDGE_REVIEW = "docs/active/project/design/gc-stage-c-visual-workspace/260-hpreview-launcher-custody-scope-review.json"
HPREVIEW_COOKIE_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/263-hpreview-single-cookie-read-offline-scope.json"
HPREVIEW_COOKIE_REVIEW = "docs/active/project/design/gc-stage-c-visual-workspace/264-hpreview-single-cookie-read-scope-review.json"
HPREVIEW_HANDOFF_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/270-hpreview-preflight-handoff-offline-scope.json"
HPREVIEW_HANDOFF_REVIEW = "docs/active/project/design/gc-stage-c-visual-workspace/271-hpreview-preflight-handoff-scope-review.json"
HPREVIEW_ASYNC_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/274-hpreview-async-admission-proposed-scope.json"
HPREVIEW_ASYNC_APPROVAL = "docs/active/project/design/gc-stage-c-visual-workspace/276-hpreview-async-admission-receipt.json"
HPREVIEW_ASYNC_SHA256 = "b356c0b1c9f7fb7559a7886b8d39ce3ec9db34b36745d33496ee99d2bed112d3"
HPREVIEW_DELEGATED_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/279-hpreview-delegated-implementation-scope.json"
HPREVIEW_DELEGATED_SHA256 = "0039a9ff80d003b3c9fef6df60d5c02ed1da2b0e51e92e01e57a4170f4adb0cd"
HPREVIEW_DELEGATED_APPROVAL = "docs/active/project/design/gc-stage-c-visual-workspace/280-hpreview-delegated-user-decision.json"
HPREVIEW_DELEGATED_APPROVAL_SHA256 = "b5912b4f1c5a4c2c35cd91ddd117335c02f207d08934da40927995935087cdca"
HPREVIEW_FRESH_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/287-hpreview-fresh-delegated-proposed-bindings.json"
HPREVIEW_FRESH_SCOPE_SHA256 = "0d33a8ad71b85b784bc501b5ae203cbc8e66a80b27d760919b2cf4289c87b717"
HPREVIEW_FRESH_APPROVAL = "docs/active/project/design/gc-stage-c-visual-workspace/288-hpreview-fresh-delegated-user-approval.json"
HPREVIEW_FRESH_APPROVAL_SHA256 = "f06e99d5bab77cb653f07d5b0763777900fd37372d8e4e85a17e426785d2457b"
HPREVIEW_HANDOFF_FRESH_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/292-hpreview-handoff-and-fresh-admission-proposal.json"
HPREVIEW_HANDOFF_FRESH_SCOPE_SHA256 = "5c2138930ec913aa633a7cc3720e51cf6d70ec22f05acccd1009d519bd6f92f3"
HPREVIEW_HANDOFF_FRESH_APPROVAL = "docs/active/project/design/gc-stage-c-visual-workspace/293-hpreview-handoff-fresh-user-approval.json"
HPREVIEW_HANDOFF_FRESH_APPROVAL_SHA256 = "3796242652666df379f033b8ce6942b46af55e86992690c90fafbc947db90130"
ROUTE_A_SCOPE = "docs/active/project/design/stage-c-route-a-once-admission-proposal.json"
ROUTE_A_SCOPE_SHA256 = "ca8f1dc6cf42ae886c58c224fa5e0e96575062788de8a5413a3de2b6735d175d"
ROUTE_A_FOLLOWUP_SCOPE = "docs/active/project/design/stage-c-route-a-v59-followup-admission.md"
ROUTE_A_FOLLOWUP_SCOPE_SHA256 = "a506209376994087249d20664fbebf64927beafeff8aae7ad0cc0f49e3535761"
ROUTE_A_FOLLOWUP_APPROVAL = "docs/active/project/design/stage-c-route-a-v59-followup-approval.json"
ROUTE_A_FOLLOWUP_APPROVAL_SHA256 = "2e3e18e3b080c2e7863f17fab827ec418a13c6aa19be1a037c5824dcd2c5feee"
ROUTE_A_QUALIFICATION = "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-chromium-supervisor-2e3e18e3b080c2e7863f17fab827ec418a13c6aa19be1a037c5824dcd2c5feee/qualification.json"
ROUTE_A_QUALIFICATION_SHA256 = "e49a1eebb5f06f3b1c286aaa23bd680cd1a9536c410129d5a90a30f7e3cb8c59"
ROUTE_A_QUALIFICATION_PLAN = "docs/active/project/design/stage-c-route-a-chromium-qualification-plan.json"
ROUTE_A_QUALIFICATION_PLAN_SHA256 = "f1aa6af25c157d9c4c11ad62d4828f707dc872b51b7dd0f1f5632bc6adf52bec"
ROUTE_A_SHORT_ROOT_SCOPE = "docs/active/project/design/stage-c-route-a-v60-launch-parity.md"
ROUTE_A_STANDING = "docs/active/project/design/stage-c-route-a-hpreview-standing-window.json"
ROUTE_A_STANDING_SHA256 = "ec994c026d3d402ea547ce619a45fbfeed41b76a372bdd8fb9a34ca7afa5da9e"
ROUTE_A_RENEWED = "docs/active/project/design/stage-c-route-a-hpreview-renewed-window-2026-12-07.json"
ROUTE_A_RENEWED_SHA256 = "d9a1c3c16e32376d27adab9bb64af88dd63404262aec931f2600ae0d3c98bf58"
ROUTE_A_PREFLIGHT_SUCCESSOR = "docs/active/project/design/stage-c-route-a-hpreview-preflight-successor-profile.json"
ROUTE_A_PREFLIGHT_SUCCESSOR_SHA256 = "408e7a5e149399e13b0d4c1d4a9d87d0b413d239a95284ee42963028259c0a62"
ROUTE_A_PREFLIGHT_SUCCESSOR_APPROVAL = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-preflight-successor-user-approval.json"
)
ROUTE_A_CONTROLLER_SUCCESSOR = "docs/active/project/design/stage-c-route-a-hpreview-controller-successor-profile.json"
ROUTE_A_CONTROLLER_SUCCESSOR_SHA256 = "f7f9ae867cca65ab02687b711cded25dd3064bb999d358807cdb78dda22be734"
ROUTE_A_MAPPING_SUCCESSOR = "docs/active/project/design/stage-c-route-a-hpreview-mapping-successor-profile.json"
ROUTE_A_MAPPING_SUCCESSOR_SHA256 = "ace958a4a59e441617f0de03641a2be5aa5e7f04a0a1b9afc3327c59c3fe6d30"
ROUTE_A_CANCELLATION_SUCCESSOR = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v72-offline-admission-proposal.json")
ROUTE_A_CANCELLATION_SUCCESSOR_SHA256 = "77f245018c89ff828a51a8ac31d410e06dac4791e9043234ff0092a6eea9c94f"
ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE = "route_a_cancellation_successor_once_v1"
ROUTE_A_CANCELLATION_SUCCESSOR_APPROVAL = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-cancellation-successor-user-approval.json")
ROUTE_A_CANCELLATION_TRACE = "scripts/stage_b_b5_3/lib/stage_a_causal_trace.mjs"
ROUTE_A_SUPERVISION_SUCCESSOR = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v73-offline-admission-proposal.json")
ROUTE_A_SUPERVISION_SUCCESSOR_SHA256 = "3b60cd20ab1d42e5c667f5ce32837813e2f89bb0fd0795d93bace81a58bb8562"
ROUTE_A_SUPERVISION_SUCCESSOR_PROFILE = "route_a_supervision_successor_once_v1"
POST_V74_SUCCESSOR_PROFILE = "route_a_post_v74_successor_once_v1"
POST_V74_BASE = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-"
POST_V74_SUCCESSOR_MATERIAL = POST_V74_BASE + "successor-material.json"
POST_V74_SUCCESSOR_MATERIAL_SHA256 = "4bcecaace4983c67347c288a828bccb3c9a7d392160f445eca4064dd4b7d1c68"
POST_V74_SUCCESSOR_APPROVAL = POST_V74_BASE + "successor-user-approval.json"
POST_V74_QUALIFICATION_PLAN = POST_V74_BASE + "qualification-plan.json"
POST_V74_QUALIFICATION_REVIEW = POST_V74_BASE + "qualification-review.json"
POST_V74_LOCAL_GATE = "post_v74_local_qualification"
POST_V74_CORRECTED_APPROVAL = POST_V74_BASE + "corrected-user-approval.json"
POST_V74_CORRECTED_PLAN = POST_V74_BASE + "corrected-qualification-plan.json"
POST_V74_CORRECTED_REVIEW = POST_V74_BASE + "corrected-qualification-review.json"
POST_V74_CLOSED_LOCAL_RECEIPT = ("docs/active/project/evidence/v3_media_companion/v3-completion/"
    "hpreview-post-v74-chromium-215220320a7891dec0abee4db3d262e7ba5b3914b8bb51911aa7b1e0fbac426d/qualification.json")
POST_V74_CLOSED_LOCAL_RECEIPT_SHA256 = "45217e97a9577a72a7eb5925119c843743f520f9ede8a625719cc4a76df70d15"
POST_V74_LOCAL_RESERVATION = ("docs/active/project/evidence/v3_media_companion/v3-completion/"
                            "hpreview-post-v74-local-start-16.json")
POST_V74_LOCAL_LIMITS = {"browserStarts": 1, "realSiteVisits": 0, "cookieReads": 0, "providerRequests": 0,
                         "runtimeStarts": 0, "mediaTasks": 0, "retries": 0}
POST_V74_QUALIFICATION_PINS = {"scripts/stage_b_b5_3/" + name for name in (
    "bounded_human_preview_operation.mjs", "run_one_bvid.mjs", "qualify_post_v74_chromium.mjs",
    "lib/browser_launch.mjs", "lib/extension_fixture.mjs", "lib/preview_operation_custody.mjs",
    "lib/post_v74_qualification.mjs")} | {
        "scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py",
        "apps/chrome-extension/entrypoints/background/index.ts",
        "apps/chrome-extension/src/modules/media_companion/PortalProcessingOwnerGuard.ts",
    }
ROUTE_A_SUPERVISION_SUCCESSOR_APPROVAL = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-supervision-successor-user-approval.json")
ROUTE_A_V72_RUN_ID = "gc-b6b-20261207T101227Z"
ROUTE_A_V72_PREVIOUS = {
    "plan": {"path": "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v72-reviewed.json",
             "sha256": "4a9bc7901d959534a9ab74576c11bdb1cd63648bef0cfe98113caabccaddd8f5"},
    "terminal": {"path": f"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-{ROUTE_A_V72_RUN_ID}/preview-terminal.json",
                 "sha256": "16587de31109a6359c962741a767ca113013d8c1ce8940107ccdc6b4fed0e8bf"},
    "controller": {"path": f"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-{ROUTE_A_V72_RUN_ID}/controller-exit.json",
                   "sha256": "fee3cd72122105f6d2fe7722f0d7329410a6f82a0a9333bcaf4b8298ef869a17"},
}
ROUTE_A_MAPPING_SUCCESSOR_APPROVAL = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-mapping-successor-user-approval.json")
ROUTE_A_MAPPING_MATERIAL = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-mapping-material-v72.json")
ROUTE_A_MAPPING_MATERIAL_REF = {
    "path": ROUTE_A_MAPPING_MATERIAL, "sha256": "8b88a80bb70290fd357f541217e6afa577f90a73952f7e42774b43396ee99ed5",
}
ROUTE_A_MAPPING_GUARDED_RESULT = {"path": "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-mapping-guarded-result-v72.json",
                                  "sha256": "95a17762d58c684762bf0537fc84781d9c4fd39940aca909d66fe70a6413eb46"}
ROUTE_A_CONTROLLER_SUCCESSOR_APPROVAL = (
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-controller-successor-user-approval.json"
)
ROUTE_A_STANDING_PINS = {
    "scripts/stage_b_b5_3/lib/preview_standing_window.mjs",
    "scripts/stage_b_b5_3/lib/preview_desktop_delivery.mjs",
    "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
    *(f"services/local-runtime/navia_runtime/modules/media_companion/comprehension/{name}.py"
      for name in ("concept_graph", "diagnostics", "synthesis")),
}
ROUTE_A_SOURCE_PRODUCER_STAGES = (
    "pending_proof", "mapping_finalization", "callback_dispatch", "qualification", "write_completion",
)
ROUTE_A_V63_RUN_ID = "gc-b6b-20261206T131250Z"
ROUTE_A_BUNDLE_MANIFEST_DRIFT = "B6_BUNDLE_MANIFEST_DRIFT"
ROUTE_A_V64_RUN_ID = "gc-b6b-20261206T143604Z"
ROUTE_A_V64_MEDIA_TASK_BLOCKED = "B6_STAGE_A_MEDIA_TASK_BLOCKED"
# The consumed v64 media task refused before mapping finalization could prove a
# receipt, so the only causal owner this classification may admit is the
# pending-proof context the bound offline witness pins.
ROUTE_A_V64_CAUSAL_OWNER = ("services/local-runtime/navia_runtime/modules/media_companion/"
                            "acquisition/proof_context.py")
ROUTE_A_STANDING_CAUSAL_OWNERS = {
    "B6_DISPLAY_SOURCE_UNAVAILABLE": {
        f"services/local-runtime/navia_runtime/modules/media_companion/acquisition/{name}.py"
        for name in ("proof_context", "timeline_provenance", "downloaders/yt_dlp")
    },
    # The consumed v63 refusal stopped at the display bundle writer and its
    # validator. The concrete manifest predicate stays UNKNOWN, so this entry
    # names only the owners the public terminal actually reached.
    ROUTE_A_BUNDLE_MANIFEST_DRIFT: {
        "scripts/stage_b_b5_3/lib/display_capture.mjs", "scripts/stage_b_b5_3/lib/review_bundle.mjs",
    },
    # The consumed v64 media-task refusal is narrower than the v62 mapping
    # refusal it resembles: only the proof-context owner is admitted here.
    ROUTE_A_V64_MEDIA_TASK_BLOCKED: {ROUTE_A_V64_CAUSAL_OWNER},
    "CONCEPT_GRAPH_INVALID": {
        *(f"services/local-runtime/navia_runtime/modules/media_companion/comprehension/{name}.py"
          for name in ("concept_graph", "synthesis", "diagnostics")),
        "scripts/stage_b_b5_3/lib/human_preview.mjs", "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
    },
    "HPREVIEW_STANDING_RESERVED_NO_DISPATCH": {
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs", "scripts/stage_b_b5_3/lib/preview_standing_window.mjs",
    },
    "HPREVIEW_DESKTOP_DELIVERY_INCOMPLETE": {
        "scripts/stage_b_b5_3/lib/preview_desktop_delivery.mjs", "scripts/stage_b_b5_3/lib/human_preview.mjs",
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
    },
    "HPREVIEW_OPERATION_DISK_RESERVE_BREACHED": {
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs", "scripts/stage_b_b5_3/lib/candidate_flow.mjs",
    },
    "HPREVIEW_OPERATION_BROWSER_IDENTITY_INVALID": {
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs", "scripts/stage_b_b5_3/lib/browser_launch.mjs",
    },
}
ROUTE_A_STANDING_EXTERNAL_CONDITION = {
    "HPREVIEW_OPERATION_DISK_RESERVE_BREACHED": "disk_capacity",
    "HPREVIEW_OPERATION_BROWSER_IDENTITY_INVALID": "browser_host_readiness",
    "CONCEPT_PROVIDER_UNAVAILABLE": "provider_availability",
}
ROUTE_A_SHORT_ROOT_SCOPE_SHA256 = "4991c5622d354ab04c0e00bdb28e0e2177f43e50e9487c083cc0ba5a0a57978d"
ROUTE_A_SHORT_ROOT_APPROVAL = "docs/active/project/design/stage-c-route-a-v60-short-root-approval.json"
ROUTE_A_SHORT_ROOT_APPROVAL_SHA256 = "b770a9470271a3ed95be522daab036ef39552bd16a6347b6b44245317b5f60f3"
ROUTE_A_SHORT_ROOT_QUALIFICATION = "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-chromium-supervisor-b770a9470271a3ed95be522daab036ef39552bd16a6347b6b44245317b5f60f3/qualification.json"
ROUTE_A_SHORT_ROOT_QUALIFICATION_SHA256 = "55d29a773e3c4f4e8b2c74c41df834c9e9bcbb46e7abc6cdaec6568e5bf38070"
ROUTE_A_SHORT_ROOT_QUALIFICATION_PLAN = "docs/active/project/design/stage-c-route-a-short-root-qualification-plan.json"
ROUTE_A_SHORT_ROOT_QUALIFICATION_PLAN_SHA256 = "27245a849f8c0bd3e5e75823083cd4c5e78dd675bda2da487b2e225e5b0167f4"
ROUTE_A_CUSTODY_SCOPE = "docs/active/project/design/stage-c-route-a-v59-browser-custody-offline-scope.json"
ROUTE_A_CUSTODY_SCOPE_SHA256 = "29b264f9feb3630926650098348442fffa48c041309af2f4d0c9c65cc3ba434d"
ROUTE_A_GRAPH_SCOPE = "docs/active/project/design/stage-c-route-a-v61-graph-offline-scope.json"
ROUTE_A_MAPPING_SCOPE = "docs/active/project/design/stage-c-route-a-v62-mapping-offline-scope.json"
ROUTE_A_DISPLAY_SCOPE = "docs/active/project/design/stage-c-route-a-v63-display-offline-scope.json"
ROUTE_A_DISPLAY_SCOPE_SHA256 = "df23666ef5c27a181b75fd8359a8fd9289ad4bc66df08a4c0a3b64c797e7652c"
ROUTE_A_DISPLAY_ADMISSION_SCOPE = "docs/active/project/design/stage-c-route-a-v63-admission-offline-scope.json"
ROUTE_A_DISPLAY_ADMISSION_SCOPE_SHA256 = "078785304eae70e55356394bad17c6b67c123d8f2a50944542314161f0288ae3"
ROUTE_A_IMAGE_PRIVACY_SCOPE = "docs/active/project/design/stage-c-route-a-v63-image-privacy-offline-scope.json"
ROUTE_A_IMAGE_PRIVACY_SCOPE_SHA256 = "fc1dc368174a487722b53e43da0f0cf9d49432591514329ebe8c26b306fa3ef5"
ROUTE_A_V64_MAPPING_SCOPE = "docs/active/project/design/stage-c-route-a-v64-mapping-offline-scope.json"
ROUTE_A_V64_MAPPING_SCOPE_SHA256 = "4170d273f755470e3e1847ae76f976534afe7f436fbd3b90dc1f308c617845f9"
ROUTE_A_V65_AUTHORITY_SCOPE = "docs/active/project/design/stage-c-route-a-v65-early-authority-offline-scope.json"
ROUTE_A_V65_AUTHORITY_SCOPE_SHA256 = "0c2bd6bf1d4a58e95751fa0d399cb0978399901b0fa9beb82ea55779e8aee594"
ROUTE_A_V65_EPOCH_SCOPE = "docs/active/project/design/stage-c-route-a-v65-owner-epoch-offline-scope.json"
ROUTE_A_V65_EPOCH_SCOPE_SHA256 = "d3c29156d20a5a3c5e4531c2cd58944ae4be43942d2c3566f1cd0f9a6fc4a9e3"
ROUTE_A_V66_BUILD_SCOPE = "docs/active/project/design/stage-c-route-a-v66-build-custody-offline-scope.json"
ROUTE_A_V66_BUILD_SCOPE_SHA256 = "6feb3a6ce8397931c2dc7bee06832a34bbcfafefd00d6f539d857dc207d88234"
ROUTE_A_V67_AUDIO_SCOPE = "docs/active/project/design/stage-c-route-a-v67-audio-proof-efficiency-offline-scope.json"
ROUTE_A_V67_AUDIO_SCOPE_SHA256 = "e8819243b1bf099dac84589e819e1a93fd533a0c64db9d0a72631311a2a0d621"
ROUTE_A_V67_ADMISSION_SCOPE = "docs/active/project/design/stage-c-route-a-v67-admission-offline-scope.json"
ROUTE_A_V67_ADMISSION_SCOPE_SHA256 = "35990e49f228934e7e0b0ae90764f15c6b72095f229272e8f7ad7b6a4c9321fa"
ROUTE_A_V68_OFFLINE_SCOPE = "docs/active/project/design/stage-c-route-a-v68-preparation-scope-proposal.json"
ROUTE_A_V68_OFFLINE_SCOPE_SHA256 = "6b61df7a9349b5a18ffd3e0bc56428cd207f02984ba7e885a2378be5bc741796"
ROUTE_A_V68_OFFLINE_REVIEW = "docs/active/project/design/stage-c-route-a-v68-preparation-scope-review.json"
ROUTE_A_V68_OFFLINE_REVIEW_SHA256 = "35e800e7fcf6862e5c355d69817c3165e298f714f0fcbfe73d50de92f1129954"
V68_COPY_GUARD_ADDENDUM = {
    "path": "docs/active/project/design/stage-c-route-a-v68-copy-guard-offline-addendum.json",
    "sha256": "de5f5de9924e44c1f68e1358cf67979d4be089da1528ffb7b6fcec927d10317e",
    "reviewPath": "docs/active/project/design/stage-c-route-a-v68-copy-guard-offline-review.json",
    "reviewSha256": "8c5740ab68347cae9b475dbfe341c6fe516efd5f757b44569d553f366ebf2d14",
}
ROUTE_A_V68_NEUTRAL_GATE = "bounded_synthesis_neutral_diagnostic"
ROUTE_A_V68_NEUTRAL_BUDGET = dict.fromkeys((
    "runtimeMaximum", "browserMaximum", "cookieReadsMaximum", "userMediaTasksMaximum", "graphRequestsMaximum",
    "publicMetadataRequestsMaximum", "retryBudget", "reserveBudget"), 0) | {"providerRequestsMaximum": 1}


def validate_bounded_synthesis_neutral_diagnostic(data: dict, gate: dict, root: Path) -> None:
    active = data.get("activeDiagnosticAuthorization") or {}
    parent = data.get("standingDiagnosticRetryAuthorization") or {}
    consumed = data.get("currentAuthorization") or {}
    in_flight = data.get("inFlightAuthorizedOperation") or {}
    budget = gate.get("diagnosticBudget")
    attempt = gate.get("standingRunStartsUsed")
    windows = {
        7: ("2026-12-06T12:20:12Z", "2026-12-07T00:20:12Z"),
        8: ("2026-12-07T04:12:00Z", "2026-12-07T16:12:00Z"),
    }
    require(data.get("coordinate", {}).get("stage") == "Stage C"
            and gate.get("kind") == ROUTE_A_V68_NEUTRAL_GATE and gate.get("owner") == "Codex"
            and gate.get("implementationAllowed") is False and gate.get("visibleActionAllowed") is False
            and gate.get("fullGatesAllowed") is False and gate.get("semanticReviewAllowed") is False
            and type(attempt) is int and attempt in windows and budget == ROUTE_A_V68_NEUTRAL_BUDGET
            and all(type(value) is int for value in budget.values())
            and consumed.get("runId") == "gc-b6b-20261206T165407Z" and consumed.get("consumed") is True
            and in_flight.get("newInvocationsAllowed") is False and in_flight.get("mayContinueExistingProcess") is False
            and parent.get("status") == "active_until_v3_completion_or_user_cancellation"
            and parent.get("perOperationRequestBudget") == 1 and parent.get("unboundedRetryAllowed") is False
            and active.get("status") == "authorized_unconsumed" and active.get("consumed") is False
            and active.get("candidate") is False and active.get("sameLockedProviderRequired") is True
            and type(active.get("requestBudget")) is int and active["requestBudget"] == 1,
            "v68 diagnostic scope or standing authority invalid")
    diagnostic = active.get("diagnosticId")
    require(isinstance(diagnostic, str) and re.fullmatch(r"hpreview-synthesis-neutral-\d{8}T\d{6}Z", diagnostic)
            and active.get("authorizationId") == f"authorization-{diagnostic}",
            "v68 diagnostic identity invalid")
    folder = "docs/active/project/design/gc-stage-c-visual-workspace"
    def load_bound(role):
        relative = f"{folder}/242-{diagnostic}-{role}.json"
        require(active.get(f"{role}Path") == relative
                and read_repository_source_digest(root, relative) == active.get(f"{role}Sha256"),
                "v68 diagnostic plan or review digest invalid")
        return json.loads((root / relative).read_bytes())
    plan, review = load_bound("plan"), load_bound("review")
    if attempt == 8:
        require(read_repository_source_digest(root, ROUTE_A_RENEWED) == ROUTE_A_RENEWED_SHA256,
                "renewed diagnostic authority digest invalid")
        renewal = json.loads((root / ROUTE_A_RENEWED).read_bytes())
        require(diagnostic == renewal["diagnosticId"] and plan.get("successorRunId") == renewal["successorRunId"],
                "renewed diagnostic or successor identity invalid")
    from_at = datetime.fromisoformat(plan["notBeforeUtc"].replace("Z", "+00:00"))
    to_at = datetime.fromisoformat(plan["expiresAtUtc"].replace("Z", "+00:00"))
    window_start, window_end = map(datetime.fromisoformat, windows[attempt])
    store = gate.get("claimStoreIdentity")
    require(plan.get("schemaVersion") == "navia-hpreview-synthesis-neutral-plan/v1"
            and plan.get("diagnosticId") == diagnostic and plan.get("authorizationId") == active["authorizationId"]
            and plan.get("basisRunId") == consumed["runId"]
            and isinstance(store, dict) and set(store) == {"dev", "ino", "uid"}
            and all(type(value) is int and value >= 0 for value in store.values())
            and plan.get("claimStoreIdentity") == store
            and plan.get("recipientConfigSha256") == "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc"
            and plan.get("sharedStartNumber") == attempt + 1 and type(plan.get("requestBudget")) is int
            and plan["requestBudget"] == 1 and type(plan.get("retries")) is int and plan["retries"] == 0
            and window_start <= from_at <= utc_now() < to_at <= window_end and (to_at - from_at).total_seconds() <= 300
            and review.get("schemaVersion") == "navia-hpreview-synthesis-neutral-plan-review/v1"
            and review.get("result") == "READY_FOR_COORDINATOR_ACTIVATION"
            and review.get("independent") is True and review.get("singleSendAndCustodyReviewed") is True
            and isinstance(review.get("reviewerAgentId"), str) and review["reviewerAgentId"].strip()
            and review.get("planSha256") == active["planSha256"] and review.get("diagnosticId") == diagnostic,
            "v68 diagnostic review, recipient, expiry, or attempt count invalid")
ROUTE_A_V66_QUALIFICATION_PLAN = "docs/active/project/design/stage-c-route-a-v66-chromium-qualification-plan.json"
ROUTE_A_V66_QUALIFICATION_APPROVAL = "docs/active/project/design/stage-c-route-a-v66-chromium-approval.json"
ROUTE_A_V66_EXTENSION_SHA256 = "73d5edd2fad9e0fc47ef8526b4ab1e0cc2a0a47b0a2be87fbbfc729b30d344b8"
ROUTE_A_V66_BACKGROUND_SHA256 = "90de9bec4ecb3c8cd6a9f9ce8a8d8d4dc939902046c04aa327f4f0eaec156797"
ROUTE_A_V65_BACKGROUND_SHA256 = "4244ab733c692fc53a5b02c97b950f86419f89e6662c5e00f3cdc221a24e9bbf"
ROUTE_A_V65_RUN_ID = "gc-b6b-20261206T150309Z"
ROUTE_A_V65_TERMINAL_SHA256 = "499319578705f456e27095df503cc7adcb9f67da4712aae1f77d53b52ba88618"
ROUTE_A_V66_RUN_ID = "gc-b6b-20261206T162728Z"
ROUTE_A_V66_TERMINAL_SHA256 = "43ddb2e43eaa46b8811b59276fc9c44aefbe7247c87ba5f6d8c9a66a8532ad8d"
V67_PROVIDER_REFUSAL = {
    "runId": "gc-b6b-20261206T165407Z",
    "terminal": "03f733c485b900ba35fa55a3fe2e6184c1e5b26cce275827c9991db90778fd93",
    "controller": "9b6509ef2b9d0dfe681c9bb58c07dab3b614c93ab214dc96c633182a7450d63a",
    "plan": "3a98f23f3ff37e834ddf2129ac2f248ffa30181e202633a6b0c033eff190c867",
    "recipient": "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc",
}
ROUTE_A_V67_AUDIO_WITNESS = "docs/active/project/design/stage-c-route-a-v67-audio-proof-material-witness.json"
ROUTE_A_V67_AUDIO_WITNESS_SHA256 = "a62a81b6b10ea0002511fbc4bba4a6d4cd6e489269b43bfc9a1133616548539a"
ROUTE_A_V66_PRODUCT_PINS = {
    "apps/chrome-extension/entrypoints/background/index.ts": "23d1caebdfe79056ee0835f1e172457f96496d6107f4247905b189748b9fd7e1",
    "apps/chrome-extension/src/modules/media_companion/PortalProcessingOwnerGuard.ts": "3eed2e15a4d70cf47cc2d9dde1b535e02b486ba04c72c30e8ce6c918e8aafd3a",
}
ROUTE_A_MAPPING_SCOPE_SHA256 = "f4e8eb945f6696a856c4f884423c1acc5fe9f0808e0cb9548fe8279f7d848cca"
ROUTE_A_GRAPH_SCOPE_SHA256 = "6335975d25cb6e24270c73cad2904753df87192dff6b9b5fb0f5120bc73acf90"
ROUTE_A_APPROVAL = "docs/active/project/design/stage-c-route-a-once-admission-decision.json"
ROUTE_A_APPROVAL_SHA256 = "bf87ca331576d5923ee120218fb60d3497e7847b72f6da22e57199c353989761"
ROUTE_A_ATTEMPT_STORE_IDENTITY = {"dev": 2096, "ino": 106719, "uid": 1000}
ROUTE_A_REQUIRED_SOURCE_PINS = {
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
    "scripts/stage_b_b5_3/run_one_bvid.mjs",
    "scripts/stage_b_b5_3/lib/human_preview.mjs",
    "scripts/stage_b_b5_3/production_preflight.mjs",
}
POST_V74_CANCELLATION_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-cancellation-scope.json"
POST_V74_SUCCESSOR_OFFLINE_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-successor-offline-scope.json"
POST_V74_OFFLINE_SCOPES = {POST_V74_CANCELLATION_SCOPE, POST_V74_SUCCESSOR_OFFLINE_SCOPE}
V77_OFFLINE_SCOPE = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v77-offline-scope-proposal.json"
HPREVIEW_OFFLINE_SCOPES = {
    V77_OFFLINE_SCOPE: (
        "a79da64ed1fa76aedd4d9d0414904b352dd96683732d0066784e6661429b7a7b",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v77-offline-scope-review.json",
    ),
    POST_V74_SUCCESSOR_OFFLINE_SCOPE: (
        "cd132f3d536eac6b97fde91cdbbd0a332a9fa9d0f632e490457035b0cbdf729b",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-successor-offline-scope-review.json",
    ),
    POST_V74_CANCELLATION_SCOPE: (
        "b3ced1a24c4c2aa9f64c060632d23ab3364fcd2af81567befe61835422ae77a8",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-cancellation-scope-review.json",
    ),
    "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v73-supervision-offline-scope.json": (
        "5439ca1e17b5a68232853dae2f65fab774772ef082e7fef7fe60bd522e3f78b1",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v73-supervision-scope-review.json",
    ),
    "docs/active/project/design/stage-c-route-a-offline-scope-proposal.json": (
        "98bb4215ef3745baa5faa27fa8fc981dcbcaa5c942674ee2f1442108c35674cc",
        "docs/active/project/design/stage-c-route-a-offline-scope-review.json",
    ),
    HPREVIEW_DELIVERY_SCOPE: (HPREVIEW_DELIVERY_SCOPE_SHA256, HPREVIEW_DELIVERY_REVIEW),
    HPREVIEW_PRELAUNCH_SCOPE: (HPREVIEW_PRELAUNCH_SCOPE_SHA256, HPREVIEW_PRELAUNCH_REVIEW),
    HPREVIEW_BRIDGE_SCOPE: ("2010715b7c89ee7ccc1c499b25e0045062203521a0806d099c7b9a1e642187b8", HPREVIEW_BRIDGE_REVIEW),
    HPREVIEW_COOKIE_SCOPE: ("fe0b3c2719063123e920dbb47f2c7024469ae911a8ec896d92816a90ddd1a035", HPREVIEW_COOKIE_REVIEW),
    HPREVIEW_HANDOFF_SCOPE: ("8a1ba2ac5ca0d63d339b35a61bddd6b8d5ba210e67cecea2e4df7d2739fd11d1", HPREVIEW_HANDOFF_REVIEW),
}

def v63_bundle_manifest_drift_proved(terminal: dict) -> bool:
    """Bind only the order-5 facts the consumed v63 public terminal actually proved.

    The concrete v63 manifest predicate is UNKNOWN. This classifier makes the
    consumed refusal legible to the standing admission path; it is not a causal
    attribution and it cannot serve as the corrective code basis.
    """
    primary = next((row for row in terminal.get("sources", []) if row.get("order") == 5), {})
    attribution = terminal.get("primarySourceAttribution") or {}
    diagnostic = attribution.get("diagnostic") or {}
    binding = diagnostic.get("binding") or {}
    stages = diagnostic.get("stages", {})
    observation = diagnostic.get("observation") or {}
    transport = observation.get("transport") or {}
    predicate = terminal.get("previewPredicate") or {}
    ledger = terminal.get("actionLedger") or {}
    return (primary.get("failureCode") == ROUTE_A_BUNDLE_MANIFEST_DRIFT
            and attribution.get("qualified") is True
            and attribution.get("observationAvailability") == "valid"
            and all(binding.get(key) is True
                    for key in ("taskIdMatched", "sourceIdentityMatched", "acquisitionMatched"))
            and all(stages.get(stage) == {"outcome": "reached", "refusal": "none"}
                    for stage in ROUTE_A_SOURCE_PRODUCER_STAGES)
            and observation.get("descriptorState") == "ready"
            and observation.get("lastObservationPhase") == "complete"
            and observation.get("exceptionFamily") == "none"
            and observation.get("causeClass") == "none"
            and observation.get("enteredCount") == 1 and observation.get("completedCount") == 1
            and transport.get("readState") == "read"
            and transport.get("payloadClass") == "success_envelope"
            and transport.get("wrapperFailure") is None
            and predicate.get("primaryArtifactBound") is True
            and predicate.get("primaryDisplayCaptured") is False
            and ledger.get("displayOperation") == 1
            and ledger.get("decodeAttempt") == 6
            and ledger.get("pngPublished") == 6)


def v64_media_task_blocked_proved(terminal: dict) -> bool:
    """Bind only the order-5 facts the consumed v64 public terminal actually proved.

    The owned source observation is valid and 3/3 bound, mapping finalization
    and callback dispatch both refused, qualification and write were never
    reached, and neither graph nor display was entered. The concrete v64 inner
    predicate is UNKNOWN, so this classifier makes the consumed refusal legible
    to the standing admission path; it is not a causal attribution and it
    cannot serve as the corrective code basis.
    """
    sources = terminal.get("sources") or []
    primary = next((row for row in sources if row.get("order") == 5), None)
    secondary = next((row for row in sources if row.get("order") == 6), None)
    attribution = terminal.get("primarySourceAttribution") or {}
    diagnostic = attribution.get("diagnostic") or {}
    binding = diagnostic.get("binding") or {}
    stages = diagnostic.get("stages") or {}
    observation = diagnostic.get("observation")
    transport = observation.get("transport") if isinstance(observation, dict) else None
    predicate = terminal.get("previewPredicate")
    ledger = terminal.get("actionLedger")
    graph = terminal.get("graphOutcome")

    def stage_is(stage: str, outcome: str, refusal: str) -> bool:
        return stages.get(stage) == {"outcome": outcome, "refusal": refusal}

    return (isinstance(primary, dict)
            and primary.get("failureCode") == ROUTE_A_V64_MEDIA_TASK_BLOCKED
            and primary.get("disposition") == "blocked"
            and attribution.get("qualified") is False
            and attribution.get("observationAvailability") == "valid"
            and all(binding.get(key) is True
                    for key in ("taskIdMatched", "sourceIdentityMatched", "acquisitionMatched"))
            and stage_is("pending_proof", "reached", "none")
            and stage_is("mapping_finalization", "refused", "mapping_proof_failed")
            and stage_is("callback_dispatch", "refused", "callback_no_cache_provenance")
            and stage_is("qualification", "unreached", "none")
            and stage_is("write_completion", "unreached", "none")
            and isinstance(observation, dict)
            and observation.get("descriptorState") == "ready"
            and observation.get("lastObservationPhase") == "complete"
            and observation.get("exceptionFamily") == "none"
            and observation.get("causeClass") == "none"
            and observation.get("enteredCount") == 1 and observation.get("completedCount") == 1
            and isinstance(transport, dict)
            and transport.get("readState") == "read"
            and transport.get("payloadClass") == "success_envelope"
            and transport.get("wrapperFailure") is None
            # Secondary was never entered, and neither graph nor display was reached.
            and isinstance(secondary, dict)
            and secondary.get("qualified") is False and secondary.get("artifactBound") is False
            and secondary.get("requestCount") is None and secondary.get("attemptCount") is None
            and isinstance(graph, dict)
            and graph.get("terminal") is None and graph.get("failureCode") is None
            and isinstance(predicate, dict)
            and predicate.get("primarySourceQualified") is False
            and predicate.get("primaryArtifactBound") is False
            and predicate.get("primaryDisplayCaptured") is False
            and predicate.get("graphCompletions") is None
            and isinstance(ledger, dict)
            and ledger.get("sourceAttempt") == 1 and ledger.get("mediaTask") == 1
            and ledger.get("sourceCompletion") == 0 and ledger.get("runtimeSynthesize") == 0
            and ledger.get("providerCall") == 0 and ledger.get("displayOperation") == 0
            and ledger.get("decodeAttempt") == 0 and ledger.get("pngPublished") == 0)


def standing_predecessor_refusal(terminal: dict) -> Any:
    """Classify the bound predecessor refusal of a public preview terminal."""
    refusal = terminal.get("graphOutcome", {}).get("failureCode")
    if refusal and refusal != "unknown":
        return refusal
    primary = next((row for row in terminal.get("sources", []) if row.get("order") == 5), {})
    attribution = terminal.get("primarySourceAttribution") or {}
    diagnostic = attribution.get("diagnostic") or {}
    source_binding = diagnostic.get("binding") or {}
    mapping = diagnostic.get("stages", {}).get("mapping_finalization", {})
    if (primary.get("failureCode") == "B6_DISPLAY_SOURCE_UNAVAILABLE"
            and attribution.get("qualified") is False
            and attribution.get("observationAvailability") == "valid"
            and all(source_binding.get(key) is True
                    for key in ("taskIdMatched", "sourceIdentityMatched", "acquisitionMatched"))
            and mapping == {"outcome": "refused", "refusal": "mapping_proof_failed"}):
        return primary["failureCode"]
    if v63_bundle_manifest_drift_proved(terminal):
        return primary["failureCode"]
    if v64_media_task_blocked_proved(terminal):
        return primary["failureCode"]
    return terminal.get("failureCode")


def restore_route_a_before_pins(before: dict, witness: dict, prior_closure: dict,
                                basis_run_id: str, owners) -> None:
    """Restore before-pins the consumed run proved but the prior freeze omitted."""
    observed = witness["priorExecutionEvidence"]
    require(witness["consumedRunId"] == basis_run_id and observed.get("same") is True
            and observed.get("sha") == prior_closure["filesSha256"]
            and prior_closure.get("unresolvedCount") == 0
            and isinstance(observed.get("entries"), list) and observed["entries"],
            "Route A offline baseline did not match the frozen execution closure")
    for entry in observed["entries"]:
        require(entry["relative"] in owners
                and before.get(entry["relative"], entry["sha256"]) == entry["sha256"],
                "Route A offline baseline source pin disagrees")
        before[entry["relative"]] = entry["sha256"]


def read_repository_source_digest(root: Path, relative: str) -> str:
    """Digest the current bytes of one repository-relative source file."""
    return hashlib.sha256(read_repository_source_bytes(root, relative)).hexdigest()


def read_repository_source_bytes(root: Path, relative: str) -> bytes:
    rel = PurePosixPath(relative) if isinstance(relative, str) else PurePosixPath("/")
    require(not rel.is_absolute() and bool(rel.parts) and all(part not in {".", ".."} for part in rel.parts),
            "v64 proof-context path invalid")
    target = root
    for part in rel.parts:
        target = target / part
        require(not target.is_symlink(), "v64 proof-context path contains a symlink")
    require(target.is_file(), "v64 proof-context file is missing")
    return target.read_bytes()


def restore_route_a_v64_proof_context_pin(before: dict, witness: dict, prior_closure: dict,
                                          basis_run_id: str, delta: Any, current_digest) -> None:
    """Admit the v64 media-task refusal only through its bound proof-context owner.

    Keyed on the refusal by its caller, not on the basis run, so no other basis
    run can reach the registered v64 owner without the bound witness. Only the
    proof-context pin is restored, and the change is admitted only once the
    owner's current bytes actually differ from the pinned v64 r20 bytes.
    """
    observed = witness.get("priorExecutionEvidence")
    require(basis_run_id == ROUTE_A_V64_RUN_ID and witness.get("consumedRunId") == basis_run_id
            and isinstance(observed, dict) and observed.get("same") is True
            and observed.get("sha") == prior_closure["filesSha256"]
            and prior_closure.get("unresolvedCount") == 0
            and isinstance(observed.get("entries"), list) and observed["entries"],
            "v64 mapping baseline did not match the frozen execution closure")
    owner = ROUTE_A_V64_CAUSAL_OWNER
    entry = next((row for row in observed["entries"] if row.get("relative") == owner), None)
    require(isinstance(entry, dict)
            and re.fullmatch(r"[a-f0-9]{64}", str(entry.get("sha256", ""))) is not None
            and before.get(owner, entry["sha256"]) == entry["sha256"],
            "v64 mapping baseline source pin disagrees")
    before[owner] = entry["sha256"]
    require(isinstance(delta, list) and len(delta) == 1 and isinstance(delta[0], dict)
            and delta[0].get("path") == owner,
            "v64 material change must be exactly the proof-context causal owner")
    require(current_digest(owner) != entry["sha256"],
            "v64 proof-context causal owner still carries the pinned bytes")


def validate_standing_source_delta(before: dict, after: dict, delta: Any, prior_refusal: str,
                                   ordinal: int, read_bound_file) -> None:
    """Refuse any delta that is absent from both closures or misses the refusal owner."""
    require(isinstance(delta, list) and 1 <= len(delta) <= 16, "standing source delta missing")
    seen = set()
    for row in delta:
        require(isinstance(row, dict) and set(row) == {"path", "beforeSha256", "afterSha256"}
                and isinstance(row["path"], str)
                and row["path"].startswith(("scripts/stage_b_b5_3/", "services/local-runtime/navia_runtime/"))
                and not row["path"].startswith("scripts/stage_b_b5_3/test/")
                and row["path"] not in seen and before.get(row["path"]) == row["beforeSha256"]
                and after.get(row["path"]) == row["afterSha256"] and row["beforeSha256"] != row["afterSha256"],
                "standing causal source delta is not present in both closures")
        read_bound_file(row["path"], row["afterSha256"], "standing changed source")
        seen.add(row["path"])
    owners = ROUTE_A_STANDING_CAUSAL_OWNERS.get(prior_refusal, set())
    if prior_refusal == "CONCEPT_GRAPH_INVALID" and ordinal != 1:
        owners = {f"services/local-runtime/navia_runtime/modules/media_companion/comprehension/{name}.py"
                  for name in ("concept_graph", "synthesis")}
    require(bool(seen & owners),
            "standing delta does not touch the previous refusal owner")


def validate_standing_external_condition(condition: Any, prior_refusal: Any, basis_run_id: str,
                                         finished: datetime, approved: datetime, read_bound_file) -> None:
    """Refuse an external-condition claim whose predecessor code has no registered condition.

    The registry lookup must succeed before any value comparison: an unregistered
    predecessor code has no condition to compare against, so a null `condition`
    must never satisfy the equality check by matching a null lookup.
    """
    registered = ROUTE_A_STANDING_EXTERNAL_CONDITION.get(prior_refusal) if isinstance(prior_refusal, str) else None
    require(isinstance(condition, dict) and set(condition) == {"condition", "before", "after", "observedAtUtc", "receipt"}
            and isinstance(registered, str) and registered
            and condition["condition"] == registered
            and condition["before"] == "refused" and condition["after"] == "available"
            and finished < datetime.fromisoformat(condition["observedAtUtc"].replace("Z", "+00:00")) <= approved,
            "standing external condition did not change after predecessor")
    ref = condition["receipt"]
    expected = {key: value for key, value in condition.items() if key != "receipt"}
    expected.update(schemaVersion="navia-hpreview-external-condition/v1", basisRunId=basis_run_id)
    require(json.loads(read_bound_file(ref["path"], ref["sha256"], "standing external observation")) == expected,
            "standing external observation does not match")


def validate_preflight_successor_binding(data: dict, plan: dict, read_bound_file) -> None:
    operation = plan["previewOperation"]
    attempt = operation.get("standingAttempt") or {}
    if operation.get("productConfirmationPolicy", {}).get("delegation", {}).get("profile") == "route_a_mapping_successor_once_v1":
        validate_mapping_successor_binding(data, plan, read_bound_file)
        return
    controller_successor = (operation.get("productConfirmationPolicy", {}).get("delegation", {}).get("profile")
                            == "route_a_controller_successor_once_v1")
    ordinal, shared = (9, 11) if controller_successor else (8, 10)
    closed = data.get("v70DualPreviewCloseout" if controller_successor else "renewedDualPreviewCloseout") or {}
    prior = "gc-b6b-20261207T085513Z" if controller_successor else "gc-b6b-20261207T042000Z"
    plan_sha = ("041ecdcb75abcfe316717b3b9dc06ee05c1a21d2662e6aaf89a556ea2e4909f1" if controller_successor else
                "e6e2c57ca6ef3995a6eeffb8f1ae43d1cdea9e7cf3ccf0e66d4ec6e55707db8d")
    evidence = "docs/active/project/evidence/v3_media_companion/v3-completion"
    previous = {
        "plan": {"path": f"docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v{70 if controller_successor else 69}-reviewed.json",
                 "sha256": plan_sha},
        "preflight": {"path": f"{evidence}/hpreview-{prior}/preflight-failure.json",
                      "sha256": ("bb51f39f0334dc5d22a37e63f93449c9d8b0607330ab30d1bfd967c957a86ded" if controller_successor else
                                 "d3a4ba537a550a555bd2acee7bec4f434d47b1fffb3201932f37a0ac07b06617")},
        "controller": {"path": f"{evidence}/hpreview-controller-{prior}/controller-exit.json",
                       "sha256": ("3c0e0a5d936514d637e073bfeca42c1e969d59cd274197e9edaf5d9f8ab5eb11" if controller_successor else
                                  "47bd4637b0d2b2342b9d892bd07c77d78fc7cdc823bc9273b346d305e934d3bd")},
    }
    require(set(attempt) == {"ordinal", "previous", "changeEvidence"} and attempt["ordinal"] == ordinal
            and attempt["previous"] == previous and closed.get("runId") == prior
            and closed.get("planSha256") == plan_sha and closed.get("sharedStartNumber") == shared
            and closed.get("operationSlotSpent") is True and closed.get("ownedRootAbsent") is True
            and closed.get("status") == "preflight_no_go" and closed.get("productTerminal") is False
            and closed.get("preflightReceipt") == previous["preflight"]
            and closed.get("controllerReceipt") == previous["controller"],
            "fresh preflight predecessor is not the exact closed operation")
    def read(binding, label):
        return json.loads(read_bound_file(binding["path"], binding["sha256"], label))
    old_plan = read(previous["plan"], "closed preflight plan")["previewOperation"]
    preflight = read(previous["preflight"], "closed preflight refusal")
    controller = read(previous["controller"], "closed preflight controller")
    require(old_plan.get("runId") == prior and old_plan.get("standingAttempt", {}).get("ordinal") == ordinal - 1
            and operation["runId"] != prior and operation["authorizationId"] != old_plan["authorizationId"]
            and preflight.get("runId") == controller.get("runId") == prior
            and preflight.get("planSha256") == controller.get("planSha256") == plan_sha
            and preflight.get("cleanup") == {"scratchRemoved": True, "rootRemoved": True}
            and preflight.get("diagnostic", {}).get("failedCheckIds") == ["metadata.previewScope", "preflight.unhandled"]
            and (not controller_successor or preflight.get("diagnostic", {}).get("scopeHandshake")
                 == {"parent": "guard_refused", "child": "ipc_disconnected", "scopeCheck": "failed"})
            and controller.get("lastPhase") == "preflight_child_owned"
            and controller.get("operatorExitObserved") is True and controller.get("rootAbsent") is True
            and controller.get("exitCode") == 1 and controller.get("productTerminal") is False,
            "fresh preflight predecessor closure invalid")
    validate_fresh_successor_approval(data, plan, read_bound_file, controller, ordinal, shared,
                                      controller_successor=controller_successor)


def validate_mapping_successor_binding(data: dict, plan: dict, read_bound_file) -> None:
    operation = plan["previewOperation"]
    attempt = operation.get("standingAttempt") or {}
    run = "gc-b6b-20261207T092058Z"
    plan_sha = "7d9ebcdba78831146111b99d362560348d207c75455930766c0503175ed615d4"
    evidence = "docs/active/project/evidence/v3_media_companion/v3-completion"
    previous = {
        "plan": {"path": "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v71-reviewed.json", "sha256": plan_sha},
        "terminal": {"path": f"{evidence}/hpreview-{run}/preview-terminal.json", "sha256": "b7c188d60303cdbf3b6c87e0359835ee82830ef97bf21ac2e562d386101384a2"},
        "controller": {"path": f"{evidence}/hpreview-controller-{run}/controller-exit.json", "sha256": "6468d78ed8fd974a8c9ac6505b4b18442b2fe369d2e7447011549940eb172148"},
    }
    closed = data.get("v71DualPreviewCloseout") or {}
    require(set(attempt) == {"ordinal", "previous", "changeEvidence"} and attempt["ordinal"] == 10
            and attempt["previous"] == previous and closed.get("runId") == run and closed.get("planSha256") == plan_sha
            and closed.get("sharedStartNumber") == 12 and closed.get("operationSlotSpent") is True
            and closed.get("ownedRootAbsent") is True and closed.get("status") == "source_qualification_no_go"
            and closed.get("primarySourceQualified") is False and closed.get("order6Started") is False
            and closed.get("previewTerminal") == previous["terminal"] and closed.get("controllerReceipt") == previous["controller"],
            "mapping successor predecessor binding invalid")
    old_plan, terminal, controller = (json.loads(read_bound_file(ref["path"], ref["sha256"], "closed V71 fact"))
                                      for ref in previous.values())
    manifest = f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode()
    read_bound_file(f"{evidence}/hpreview-{run}/PAYLOAD_MANIFEST.sha256", hashlib.sha256(manifest).hexdigest(), "closed V71 manifest")
    prior = old_plan["previewOperation"]
    require(prior.get("runId") == run and prior.get("standingAttempt", {}).get("ordinal") == 9
            and operation["authorizationId"] != prior["authorizationId"] and operation["runId"] != run
            and all(row.get("runId") == run and row.get("planSha256") == plan_sha and row.get("stagePass") is False
                    for row in (terminal, controller))
            and terminal.get("preflightPassed") is True and terminal.get("operationSucceeded") is False
            and terminal.get("ownedRootRemoved") is True and terminal.get("ownedBrowserScratchRemoved") is True
            and terminal.get("primarySourceAttribution", {}).get("diagnostic", {}).get("stages", {})
            .get("mapping_finalization", {}).get("refusal") == "mapping_proof_failed"
            and terminal.get("actionLedgerIntegrityKnown") is True
            and terminal.get("actionLedger", {}).get("sourceAttempt") == 1
            and terminal.get("actionLedger", {}).get("providerCall") == 0
            and controller.get("lastPhase") == "runner_child_owned" and controller.get("operatorExitObserved") is True
            and controller.get("rootAbsent") is True and controller.get("exitCode") == 1,
            "mapping successor requires a clean, exact closed V71")
    ref = operation.get("sourceBuildBinding", {}).get("mappingMaterialVerification")
    require(ref == ROUTE_A_MAPPING_MATERIAL_REF, "mapping material binding missing")
    validate_guarded_mapping_material(read_bound_file)
    validate_fresh_successor_approval(data, plan, read_bound_file, controller, 10, 12,
                                      controller_successor=True, material_sha=ref["sha256"])


def validate_guarded_mapping_material(read_bound_file):
    ref = ROUTE_A_MAPPING_MATERIAL_REF
    material = json.loads(read_bound_file(ref["path"], ref["sha256"], "guarded mapping material"))
    evidence = json.loads(read_bound_file(ROUTE_A_MAPPING_GUARDED_RESULT["path"], ROUTE_A_MAPPING_GUARDED_RESULT["sha256"],
                                          "final guarded mapping result"))
    headroom = material.get("cacheBoundHeadroomMs")
    pins = material.get("sourcePins", {})
    base = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/"
    require(material.get("schemaVersion") == "navia-hpreview-mapping-material/v1"
            and material.get("independentReview") == "READY" and material.get("liveActions") is False
            and material.get("wallBudgetMs") == 10000 and material.get("metadataBytes") == 16777216
            and isinstance(headroom, list) and len(headroom) == 2
            and all(type(ms) is int and 1000 <= ms < 10000 for ms in headroom)
            and material.get("guardedTestsPassed") == 6 and material.get("guardVerified") is True
            and material.get("ownedRootRemoved") is True
            and material.get("guardedEvidence") == ROUTE_A_MAPPING_GUARDED_RESULT
            and evidence.get("exitCode") == 0 and evidence.get("guardStatus") == "verified"
            and evidence.get("networkDisabled") is True and evidence.get("cacheBoundHeadroomMs") == headroom
            and set(pins) == {base + n for n in ("audio_timing.py", "proof_context.py", "timeline_provenance.py")}
            | {"services/local-runtime/tests/test_v3_bounded_audio_timing_native.py"},
            "guarded mapping material not ready")
    for path, digest in pins.items():
        read_bound_file(path, digest, "guarded mapping material source pin")


def read_cancellation_material(operation, read_bound_file):
    source = operation.get("sourceBuildBinding", {})
    require("mappingMaterialVerification" not in source
            and source.get("cancellationMaterialVerification") == {
                "path": ROUTE_A_CANCELLATION_SUCCESSOR, "sha256": ROUTE_A_CANCELLATION_SUCCESSOR_SHA256},
            "cancellation successor material binding invalid")
    proposal = json.loads(read_bound_file(ROUTE_A_CANCELLATION_SUCCESSOR, ROUTE_A_CANCELLATION_SUCCESSOR_SHA256,
                                          "offline cancellation material"))
    manifest_path = str(PurePosixPath(ROUTE_A_CANCELLATION_SUCCESSOR).with_name("242-hpreview-v72-cancellation-offline.sha256"))
    manifest = read_bound_file(manifest_path, proposal["evidence"]["cancellationDeltaManifestSha256"],
                               "cancellation delta manifest")
    closeout = "scripts/stage_b_b5_3/lib/preview_closeout.mjs"
    digests = re.findall(rf"^([0-9a-f]{{64}})  {re.escape(closeout)}$", manifest.decode(), re.MULTILINE)
    require(len(digests) == 1, "cancellation delta manifest must uniquely bind preview closeout")
    read_bound_file(closeout, digests[0], "cancellation preview closeout")
    return proposal


def validate_cancellation_successor_binding(data: dict, plan: dict, read_bound_file) -> None:
    operation = plan["previewOperation"]
    attempt = operation.get("standingAttempt") or {}
    previous = ROUTE_A_V72_PREVIOUS
    run, plan_sha = ROUTE_A_V72_RUN_ID, previous["plan"]["sha256"]
    closed = data.get("v72DualPreviewCloseout") or {}
    cancelled = {"state": "cancelled", "reason": "cancelled"}
    proposal = read_cancellation_material(operation, read_bound_file)
    require(proposal["evidence"]["sourceProof"]["guardedResultSha256"] == ROUTE_A_MAPPING_GUARDED_RESULT["sha256"],
            "cancellation successor guarded mapping result disagrees")
    validate_guarded_mapping_material(read_bound_file)
    require(set(attempt) == {"ordinal", "previous", "changeEvidence"} and attempt["ordinal"] == 11
            and attempt["previous"] == previous and closed.get("runId") == run and closed.get("planSha256") == plan_sha
            and closed.get("sharedStartNumber") == 13 and closed.get("operationSlotSpent") is True
            and closed.get("retryAllowed") is False and closed.get("ownedRootAbsent") is True
            and closed.get("status") == "stage_a_media_task_cancelled" and closed.get("primaryTaskTerminal") == cancelled
            and closed.get("cancellationInitiatorKnown") is False and closed.get("primarySourceQualified") is False
            and closed.get("order6Started") is False and closed.get("previewTerminal") == previous["terminal"]
            and closed.get("controllerReceipt") == previous["controller"],
            "cancellation successor predecessor binding invalid")
    old_plan, terminal, controller = (json.loads(read_bound_file(ref["path"], ref["sha256"], "closed V72 fact"))
                                      for ref in previous.values())
    manifest = f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode()
    read_bound_file(str(PurePosixPath(previous["terminal"]["path"]).with_name("PAYLOAD_MANIFEST.sha256")),
                    hashlib.sha256(manifest).hexdigest(), "closed V72 manifest")
    prior = old_plan["previewOperation"]
    require(prior.get("runId") == run and prior.get("standingAttempt", {}).get("ordinal") == 10
            and operation["authorizationId"] != prior["authorizationId"] and operation["runId"] != run
            and operation.get("rootBinding", {}).get("basename") != prior["rootBinding"]["basename"]
            and all(row.get("runId") == run and row.get("planSha256") == plan_sha and row.get("stagePass") is False
                    for row in (terminal, controller))
            and terminal.get("authorizationId") == prior["authorizationId"]
            and terminal.get("schemaVersion") == "navia-hpreview-bounded-terminal/v6"
            and terminal.get("mediaTaskTerminal") == cancelled
            and any(source.get("order") == 5 and source.get("failureCode") == "B6_STAGE_A_MEDIA_TASK_BLOCKED"
                    for source in terminal.get("sources", []))
            and terminal.get("preflightPassed") is True and terminal.get("operationSucceeded") is False
            and terminal.get("ownedRootRemoved") is True and terminal.get("ownedBrowserScratchRemoved") is True
            and terminal.get("actionLedgerIntegrityKnown") is True
            and terminal.get("actionLedger", {}).get("sourceAttempt") == 1
            and terminal.get("actionLedger", {}).get("mediaTask") == 1
            and terminal.get("actionLedger", {}).get("runtimeSynthesize") == 0
            and terminal.get("actionLedger", {}).get("providerCall") == 0
            and controller.get("schemaVersion") == "navia-hpreview-supervisor-exit/v2"
            and controller.get("lastPhase") == "runner_child_owned" and controller.get("operatorExitObserved") is True
            and controller.get("rootAbsent") is True and controller.get("exitCode") == 1,
            "cancellation successor requires a clean, exact closed V72")
    require(operation.get("bridgeInvocation", {}).get("controllerTransport") == {
        "mode": "owned_pty", "tty": True, "retainUntilExit": True, "rejectNonTtyBeforeClaim": True,
    }, "cancellation successor requires owned PTY")
    validate_fresh_successor_approval(data, plan, read_bound_file, controller, 11, 13,
                                      controller_successor=True, material_sha=ROUTE_A_CANCELLATION_SUCCESSOR_SHA256,
                                      cancellation_successor=True)


def read_supervision_material(operation, read_bound_file):
    require(operation.get("sourceBuildBinding", {}).get("supervisionMaterialVerification") == {
        "path": ROUTE_A_SUPERVISION_SUCCESSOR, "sha256": ROUTE_A_SUPERVISION_SUCCESSOR_SHA256,
    }, "supervision successor material binding invalid")
    return json.loads(read_bound_file(ROUTE_A_SUPERVISION_SUCCESSOR, ROUTE_A_SUPERVISION_SUCCESSOR_SHA256,
                                      "offline supervision material"))


def validate_supervision_source_pins(operation, pins, review, read_bound_file):
    proposal = read_supervision_material(operation, read_bound_file)
    evidence = proposal["evidence"]
    ref = evidence["supervisionCorrection"]
    result = json.loads(read_bound_file(ref["path"], ref["sha256"], "supervision offline result"))
    corrected = result["sourcePins"]
    require(result.get("sourceReview") == "READY" and result.get("liveAdmissionGranted") is False
            and result.get("originalStopReasonKnown") is False and result.get("graphCleanupKnown") is False
            and result.get("consumedBasis") == proposal["predecessor"]["runId"]
            and corrected.keys() == set(evidence["closure"]["changedPriorPins"]),
            "supervision offline result does not bind the reviewed correction")
    ref = proposal["predecessor"]["plan"]
    prior = json.loads(read_bound_file(ref["path"], ref["sha256"], "closed V73 plan"))
    source = prior["previewOperation"]["sourceBuildBinding"]
    prior_pins = json.loads(read_bound_file(source["sourceReview"], source["sourceReviewSha256"],
                                          "closed V73 source review"))["sourcePins"]
    supporting = review["reviewedSupportingFiles"]
    # The caller already checked these review digests against the current bytes.
    registration = {
        "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs": review["reviewedImplementationSha256"],
        **{path: supporting[path] for path in (
            "scripts/stage_b_b5_3/lib/human_preview.mjs",
            "scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs",
            "scripts/stage_b_b5_3/test/preview_attribution_draft.node-test.mjs",
        )},
    }
    require(len(prior_pins) == 38 and corrected.keys() <= prior_pins.keys()
            and registration.keys() <= prior_pins.keys()
            and all(prior_pins[path] != digest for path, digest in corrected.items())
            and pins == (prior_pins | corrected | registration),
            "supervision successor must retain the exact V73 pins with only reviewed correction and registration drift")


def validate_supervision_successor_binding(data: dict, plan: dict, read_bound_file) -> None:
    operation = plan["previewOperation"]
    proposal = read_supervision_material(operation, read_bound_file)
    read_cancellation_material(operation, read_bound_file)
    validate_guarded_mapping_material(read_bound_file)
    predecessor = proposal["predecessor"]
    previous = {key: predecessor[key] for key in ("plan", "terminal", "controller", "localPurge")}
    run, plan_sha = predecessor["runId"], previous["plan"]["sha256"]
    attempt = operation.get("standingAttempt") or {}
    closed = data.get("v73DualPreviewCloseout") or {}
    require(set(attempt) == {"ordinal", "previous", "changeEvidence"} and attempt["ordinal"] == 12
            and attempt["previous"] == previous and closed.get("runId") == run and closed.get("planSha256") == plan_sha
            and closed.get("sharedStartNumber") == 14 and closed.get("operationSlotSpent") is True
            and closed.get("retryAllowed") is False and closed.get("status") == "graph_interrupted_no_go"
            and closed.get("originalControllerRootAbsent") is False and closed.get("ownedRootAbsent") is True
            and closed.get("graphCleanupKnown") is False and closed.get("graphTerminalKnown") is False
            and closed.get("stopInitiatorKnown") is False and closed.get("order6Started") is False
            and all(closed.get(key) is True for key in ("primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured"))
            and closed.get("previewTerminal") == previous["terminal"] and closed.get("controllerReceipt") == previous["controller"]
            and closed.get("ownedRootPurge") == previous["localPurge"],
            "supervision successor predecessor binding invalid")
    old_plan, terminal, controller, purge = (
        json.loads(read_bound_file(ref["path"], ref["sha256"], "closed V73 fact")) for ref in previous.values())
    manifest = f"{previous['terminal']['sha256']}  preview-terminal.json\n".encode()
    read_bound_file(str(PurePosixPath(previous["terminal"]["path"]).with_name("PAYLOAD_MANIFEST.sha256")),
                    hashlib.sha256(manifest).hexdigest(), "closed V73 manifest")
    purge_manifest = f"{previous['localPurge']['sha256']}  post-exit-owned-root-purge.json\n".encode()
    read_bound_file(str(PurePosixPath(previous["localPurge"]["path"]).with_name("OWNED_ROOT_PURGE.sha256")),
                    hashlib.sha256(purge_manifest).hexdigest(), "closed V73 purge manifest")
    prior = old_plan["previewOperation"]
    graph = terminal.get("graphOutcome", {})
    require(prior.get("runId") == run and prior.get("standingAttempt", {}).get("ordinal") == 11
            and operation["authorizationId"] != prior["authorizationId"] and operation["runId"] != run
            and operation.get("rootBinding", {}).get("basename") != prior["rootBinding"]["basename"]
            and all(row.get("runId") == run and row.get("planSha256") == plan_sha and row.get("stagePass") is False
                    for row in (terminal, controller, purge))
            and terminal.get("authorizationId") == prior["authorizationId"]
            and terminal.get("schemaVersion") == "navia-hpreview-bounded-terminal/v6"
            and terminal.get("ownedRootRemoved") is False and terminal.get("preflightPassed") is True
            and terminal.get("operationSucceeded") is False
            and graph == {"terminal": None, "failureCode": None, "cleanupState": "unknown"}
            and terminal.get("resourceFacts", {}).get("sigtermSent") is True
            and controller.get("schemaVersion") == "navia-hpreview-supervisor-exit/v2"
            and controller.get("lastPhase") == "runner_child_owned" and controller.get("operatorExitObserved") is True
            and controller.get("rootAbsent") is False and controller.get("exitCode") == 1,
            "supervision successor requires the original unresolved V73 closeout")
    parse_time = lambda value: datetime.fromisoformat(value.replace("Z", "+00:00"))
    removed = parse_time(purge["removedAtUtc"])
    require(purge.get("schemaVersion") == "navia-hpreview-owned-root-purge/v1"
            and purge.get("terminal") == previous["terminal"] and purge.get("controller") == previous["controller"]
            and all(purge.get(key) is True for key in ("removedBeforeOriginalCutoff", "exactOwnedRootAbsent",
                                                       "tombstoneAbsent", "ownedPidRecordsClosed"))
            and purge.get("processReferences") == purge.get("ownedMounts") == 0
            and purge.get("applicationGraphCleanupKnown") is False and purge.get("publicTerminalRewritten") is False
            and parse_time(controller["finishedAtUtc"]) < removed < parse_time(prior["deleteByUtc"])
            and removed < parse_time(plan["atUtc"]),
            "supervision successor requires separate timely V73 local purge, not graph cleanup")
    require(operation.get("bridgeInvocation", {}).get("controllerTransport") == {
        "mode": "owned_pty", "tty": True, "retainUntilExit": True, "rejectNonTtyBeforeClaim": True,
    }, "supervision successor requires owned PTY")
    validate_fresh_successor_approval(data, plan, read_bound_file, controller, 12, 14,
                                      controller_successor=True, material_sha=ROUTE_A_SUPERVISION_SUCCESSOR_SHA256,
                                      supervision_successor=True)


def validate_post_v74_successor_binding(data, plan, read_bound_file):
    operation = plan["previewOperation"]
    attempt = operation["standingAttempt"]
    material = json.loads(read_bound_file(POST_V74_SUCCESSOR_MATERIAL, POST_V74_SUCCESSOR_MATERIAL_SHA256,
                                         "post-V74 material"))
    predecessor = material["predecessor"]
    previous = {key: value for key, value in predecessor.items() if key != "runId"}
    require(set(attempt) == {"ordinal", "previous", "changeEvidence"}
            and attempt["ordinal"] == 13 and attempt["previous"] == previous,
            "post-V74 predecessor binding invalid")
    receipts = {key: json.loads(read_bound_file(ref["path"], ref["sha256"], f"post-V74 predecessor {key}"))
                for key, ref in previous.items()}
    terminal, controller, sidecar = [receipts[key] for key in ("terminal", "controller", "cancellationObservation")]
    closed = data.get("v74DualPreviewCloseout", {})
    require(closed.get("runId") == predecessor["runId"] != operation["runId"]
            and closed.get("planSha256") == previous["plan"]["sha256"]
            and closed.get("sharedStartNumber") == 15 and closed.get("operationSlotSpent") is True
            and closed.get("ownedRootAbsent") is True and closed.get("retryAllowed") is False
            and closed.get("order6Started") is False
            and all(row.get("runId") == predecessor["runId"] and row.get("planSha256") == previous["plan"]["sha256"]
                    for row in (terminal, controller, sidecar))
            and terminal.get("authorizationId") != operation["authorizationId"]
            and terminal.get("mediaTaskTerminal") == {"state": "cancelled", "reason": "cancelled"}
            and terminal.get("ownedRootRemoved") is True and terminal.get("ownedBrowserScratchRemoved") is True
            and controller.get("operatorExitObserved") is True and controller.get("rootAbsent") is True
            and controller.get("exitCode") == 1 and sidecar.get("terminalSha256") == previous["terminal"]["sha256"]
            and sidecar.get("initiator") == "unknown"
            and sidecar.get("observedRequests") == [{"route": "projection", "actor": "worker", "http2xxObserved": True}],
            "post-V74 predecessor is not the spent and cleaned public cancellation")
    local_shared = 17 if operation["sourceBuildBinding"].get("qualificationSharedStart") == 17 else 16
    if local_shared == 17:
        require_post_v74_local_closeout(data, read_bound_file)
    validate_fresh_successor_approval(data, plan, read_bound_file, controller, 13, local_shared,
                                      controller_successor=True, material_sha=POST_V74_SUCCESSOR_MATERIAL_SHA256,
                                      post_v74=True)


def post_v74_utc(value):
    require(isinstance(value, str) and re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z", value),
            "post-V74 timestamp invalid")
    return datetime.fromisoformat(value.replace("Z", "+00:00"))

def post_v74_preview_deadline(value):
    require(isinstance(value, str) and re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ", value),
            "post-V74 live cutoff must use whole-second UTC")
    return post_v74_utc(value[:-1] + ".000Z")


def require_post_v74_local_closeout(data, read_bound_file):
    closed = json.loads(read_bound_file(POST_V74_CLOSED_LOCAL_RECEIPT, POST_V74_CLOSED_LOCAL_RECEIPT_SHA256,
                                      "spent post-V74 local qualification"))
    require(data.get("postV74LocalCloseout") == {
        "sharedStart": 16, "qualificationPassed": True, "previewStarted": False,
        "receipt": {"path": POST_V74_CLOSED_LOCAL_RECEIPT, "sha256": POST_V74_CLOSED_LOCAL_RECEIPT_SHA256},
        "stopReason": "live_timestamp_contract_disagreement",
    } and closed.get("localSharedStart") == 16 and closed.get("exitCode") == 0
        and closed.get("ownedRootRemoved") is True,
        "post-V74 corrected qualification requires the spent cleanup receipt")


def validate_post_v74_local_plan(local, approval, approval_sha, read_bound_file, now):
    material = json.loads(read_bound_file(POST_V74_SUCCESSOR_MATERIAL, POST_V74_SUCCESSOR_MATERIAL_SHA256,
                                         "post-V74 material"))
    build = material["build"]
    corrected = local.get("sharedStart") == 17 and type(local.get("sharedStart")) is int
    extra = {"sharedStart"} if corrected else set()
    local_terms = {**POST_V74_LOCAL_LIMITS, **({"sharedStart": 17} if corrected else {})}
    required_pins = POST_V74_QUALIFICATION_PINS | ({"scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs"} if corrected else set())
    require(isinstance(local, dict) and set(local) == ({
        "schemaVersion", "approvalSha256", "materialSha256", "intentSha256", "browserIdentity", "mountBinding",
        "extensionManifestSha256", "backgroundJsSha256", "rootBasename", "notBeforeUtc", "expiresAtUtc",
        "sourcePins", "limits",
    } | extra) and local["schemaVersion"] == "navia-hpreview-post-v74-qualification-plan/v1"
        and local["approvalSha256"] == approval_sha and local["materialSha256"] == POST_V74_SUCCESSOR_MATERIAL_SHA256
        and approval.get("materialVerificationSha256") == POST_V74_SUCCESSOR_MATERIAL_SHA256
        and approval.get("decision") == "user_approved_local_qualification_then_one_full_preview"
        and local["extensionManifestSha256"] == build["manifestSha256"]
        and local["backgroundJsSha256"] == build["backgroundJsSha256"]
        and isinstance(local["rootBasename"], str) and re.fullmatch(r"nhp-[a-f0-9]{16}", local["rootBasename"])
        and local["rootBasename"] != approval.get("shortRoot")
        and set(local["sourcePins"]) == required_pins
        and json.dumps(local["limits"], sort_keys=True) == json.dumps(POST_V74_LOCAL_LIMITS, sort_keys=True)
        and json.dumps(approval.get("localQualification"), sort_keys=True)
            == json.dumps({"intentSha256": local["intentSha256"], **local_terms}, sort_keys=True),
        "post-V74 local qualification plan or budget invalid")
    identity = local["mountBinding"]
    require(set(identity) == {"schemaVersion", "directoryIdentity"}
            and identity["schemaVersion"] == "navia-hpreview-post-v74-build-mount/v1"
            and set(identity["directoryIdentity"]) == {"dev", "ino", "uid"}
            and all(type(value) is int and value > 0 for value in identity["directoryIdentity"].values()),
            "post-V74 mount identity invalid")
    browser = local["browserIdentity"]
    require(set(browser) == {"source", "transportClass", "headless", "playwrightVersion", "executableBasename",
                             "executableBytes", "executableSha256"}
            and browser["transportClass"] == "linux_playwright" and browser["headless"] is False
            and browser["executableBasename"] == "chrome" and type(browser["executableBytes"]) is int
            and browser["executableBytes"] > 0 and re.fullmatch(r"[a-f0-9]{64}", browser["executableSha256"]),
            "post-V74 browser identity invalid")
    intent = {"local": {key: value for key, value in local.items() if key not in {"intentSha256", "approvalSha256"}},
              "runId": approval["runId"], "authorizationId": approval["authorizationId"], "realRootBasename": approval["shortRoot"]}
    digest = hashlib.sha256(json.dumps(intent, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()).hexdigest()
    require(local["intentSha256"] == digest
            and post_v74_utc(approval["notBeforeUtc"]) <= post_v74_utc(local["notBeforeUtc"]) <= now
                < post_v74_utc(local["expiresAtUtc"]) <= post_v74_utc(approval["expiresAtUtc"])
            and (post_v74_utc(local["expiresAtUtc"]) - post_v74_utc(local["notBeforeUtc"])).total_seconds() <= 1800,
            "post-V74 intent digest or time window invalid")
    for relative, sha in local["sourcePins"].items():
        read_bound_file(relative, sha, "post-V74 local qualifier source")
    return local


def validate_post_v74_qualification_record(operation, read_bound_file):
    proof = operation.get("browserQualification", {})
    binding = operation["sourceBuildBinding"]
    approval_ref = operation["standingAttempt"]["changeEvidence"]
    shared = 17 if binding.get("qualificationSharedStart") == 17 else 16
    plan_path = POST_V74_CORRECTED_PLAN if shared == 17 else POST_V74_QUALIFICATION_PLAN
    review_path = POST_V74_CORRECTED_REVIEW if shared == 17 else POST_V74_QUALIFICATION_REVIEW
    approval_path = POST_V74_CORRECTED_APPROVAL if shared == 17 else POST_V74_SUCCESSOR_APPROVAL
    receipt_path = ("docs/active/project/evidence/v3_media_companion/v3-completion/"
                    f"hpreview-post-v74-chromium-{approval_ref['sha256']}/qualification.json")
    require(set(proof) == {"plan", "review", "receipt"}
            and all(set(ref) == {"path", "sha256"} for ref in proof.values())
            and proof["plan"]["path"] == plan_path
            and proof["review"]["path"] == review_path
            and proof["receipt"]["path"] == receipt_path,
            "post-V74 qualification proof references invalid")
    approval = json.loads(read_bound_file(approval_path, approval_ref["sha256"], "post-V74 approval"))
    local = json.loads(read_bound_file(plan_path, proof["plan"]["sha256"], "post-V74 local plan"))
    review = json.loads(read_bound_file(review_path, proof["review"]["sha256"], "post-V74 local review"))
    receipt = json.loads(read_bound_file(receipt_path, proof["receipt"]["sha256"], "post-V74 local outcome"))
    manifest = (proof["receipt"]["sha256"] + "  qualification.json\n").encode()
    read_bound_file(receipt_path.rsplit("/", 1)[0] + "/PAYLOAD_MANIFEST.sha256",
                    hashlib.sha256(manifest).hexdigest(), "post-V74 local qualification manifest")
    reservation_path = POST_V74_LOCAL_RESERVATION.replace("-16.json", "-17.json") if shared == 17 else POST_V74_LOCAL_RESERVATION
    reservation = json.loads(read_bound_file(reservation_path, receipt.get("reservationSha256"),
                                             "post-V74 physical local slot"))
    now = utc_now()
    validate_post_v74_local_plan(local, approval, approval_ref["sha256"], read_bound_file, now)
    require(local["intentSha256"] == binding.get("qualificationIntentSha256") and local.get("sharedStart", 16) == shared
            and local["browserIdentity"] == operation["browserIdentity"]
            and local["mountBinding"] == binding["buildMount"] and local["extensionManifestSha256"] == binding["extensionManifestSha256"]
            and local["backgroundJsSha256"] == binding["backgroundJsSha256"] and binding["extensionFileCount"] == 99
            and post_v74_preview_deadline(operation["deleteByUtc"]) <= post_v74_utc(local["expiresAtUtc"])
            and reservation == {"schemaVersion": "navia-hpreview-post-v74-local-reservation/v1",
                                "localSharedStart": shared, "intentSha256": local["intentSha256"],
                                "approvalSha256": local["approvalSha256"], "planSha256": proof["plan"]["sha256"],
                                "reviewSha256": proof["review"]["sha256"]}
            and review.get("schemaVersion") == "navia-hpreview-post-v74-qualification-review/v1"
            and review.get("planSha256") == proof["plan"]["sha256"] and review.get("result") == "READY"
            and review.get("independentNoncontributor") is True,
            "post-V74 local qualification plan or independent binding invalid")
    positive = {
        "schemaVersion": "navia-hpreview-post-v74-qualification/v1", "intentSha256": local["intentSha256"],
        "planSha256": proof["plan"]["sha256"], "reviewSha256": proof["review"]["sha256"],
        "approvalSha256": local["approvalSha256"], "browserExecutableSha256": local["browserIdentity"]["executableSha256"],
        "extensionManifestSha256": local["extensionManifestSha256"], "backgroundJsSha256": local["backgroundJsSha256"],
        "localSharedStart": shared, "exitCode": 0, "exitObserved": True, "namespaceExited": True, "browserClosed": True,
        "scratchRemoved": True, "ownedRootRemoved": True, "hostBuildUnchanged": True,
        "diagnostic": {"launchAttempts": 1, "muted": True, "localPageVerified": True, "exactWorkerVerified": True},
        "reservationSha256": receipt.get("reservationSha256"),
        "startedAtUtc": receipt.get("startedAtUtc"), "finishedAtUtc": receipt.get("finishedAtUtc"),
    }
    require(json.dumps(receipt, sort_keys=True) == json.dumps(positive, sort_keys=True)
            and post_v74_utc(local["notBeforeUtc"]) <= post_v74_utc(receipt["startedAtUtc"])
            <= post_v74_utc(receipt["finishedAtUtc"]) <= now < post_v74_utc(local["expiresAtUtc"]),
            "post-V74 local qualification exit or cleanup was not proved")
    return local


def validate_post_v74_local_gate(data, gate, root):
    admission = gate.get("postV74LocalQualificationAdmission")
    require(gate.get("kind") == POST_V74_LOCAL_GATE and gate.get("owner") == "Codex"
            and data.get("coordinate", {}).get("stage") == "Stage C"
            and gate.get("entrypoint") == "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs"
            and gate.get("contractPolicy") == "none" and type(gate.get("standingRunStartsUsed")) is int
            and gate["standingRunStartsUsed"] in (15, 16)
            and all(gate.get(key) is False for key in ("visibleActionAllowed", "implementationAllowed",
                "productSourceChangesAllowed", "testFixtureChangesAllowed", "semanticReviewAllowed", "fullGatesAllowed",
                "claudeDispatchAllowed", "requiresNewUserAuthorization", "installationAllowed"))
            and not any(key in gate for key in ("operationRunId", "operationAuthorizationId", "operationPlanPath", "graphDelegation"))
            and isinstance(admission, dict) and set(admission) == {"planSha256", "reviewSha256", "approvalSha256", "intentSha256"}
            and all(isinstance(val, str) and re.fullmatch(r"[a-f0-9]{64}", val) for val in admission.values()),
            "post-V74 local gate is not an exact isolated admission")
    limits = ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
              "syntheticHeadlessBrowserMaximum", "runtimeMaximum", "userMediaTasksMaximum", "downloadsMaximum",
              "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget",
              "publicMetadataRequestsMaximum")
    require(all(type(gate.get(key)) is int and gate[key] == int(key == "browserMaximum") for key in limits),
            "post-V74 local gate widened its external budgets")
    closed = data.get("v74DualPreviewCloseout", {})
    spent = data.get("activePreflightSuccessorAuthorization", {})
    require(spent.get("status") == "completed_budget_spent" and spent.get("consumed") is True
            and spent.get("runId") == closed.get("runId") == "gc-b6b-20261207T122230Z"
            and spent.get("planSha256") == closed.get("planSha256")
            and closed.get("operationSlotSpent") is True and closed.get("ownedRootAbsent") is True,
            "post-V74 local gate must retain the spent predecessor")

    def read_pinned(relative, expected, purpose):
        require(isinstance(expected, str) and re.fullmatch(r"[a-f0-9]{64}", expected)
                and read_repository_source_digest(root, relative) == expected, f"{purpose} drift")
        return (root / relative).read_bytes()

    corrected = gate["standingRunStartsUsed"] == 16
    if corrected:
        require_post_v74_local_closeout(data, read_pinned)
    approval = json.loads(read_pinned(POST_V74_CORRECTED_APPROVAL if corrected else POST_V74_SUCCESSOR_APPROVAL,
                                    admission["approvalSha256"], "post-V74 approval"))
    local = json.loads(read_pinned(POST_V74_CORRECTED_PLAN if corrected else POST_V74_QUALIFICATION_PLAN,
                                 admission["planSha256"], "post-V74 local plan"))
    review = json.loads(read_pinned(POST_V74_CORRECTED_REVIEW if corrected else POST_V74_QUALIFICATION_REVIEW,
                                  admission["reviewSha256"], "post-V74 local review"))
    validate_post_v74_local_plan(local, approval, admission["approvalSha256"], read_pinned, utc_now())
    require(local["intentSha256"] == admission["intentSha256"] and local.get("sharedStart", 16) == gate["standingRunStartsUsed"] + 1
            and approval.get("schemaVersion") == "navia-hpreview-preflight-successor-approval/v1"
            and re.fullmatch(r"gc-b6b-\d{8}T\d{6}Z", approval.get("runId", ""))
            and approval["runId"] != spent["runId"]
            and approval.get("authorizationId") == approval["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-")
            and review.get("schemaVersion") == "navia-hpreview-post-v74-qualification-review/v1"
            and review.get("planSha256") == admission["planSha256"] and review.get("result") == "READY"
            and review.get("independentNoncontributor") is True,
            "post-V74 local gate approval or review invalid")


def validate_fresh_successor_approval(data, plan, read_bound_file, controller, ordinal, shared, *,
                                      controller_successor, material_sha=None, cancellation_successor=False,
                                      supervision_successor=False, post_v74=False):
    operation = plan["previewOperation"]
    attempt = operation["standingAttempt"]
    change = attempt["changeEvidence"]
    require(isinstance(change, dict) and set(change) == {"path", "sha256"}
            and change["path"] == ((POST_V74_CORRECTED_APPROVAL if shared == 17 else POST_V74_SUCCESSOR_APPROVAL) if post_v74
                                   else ROUTE_A_SUPERVISION_SUCCESSOR_APPROVAL if supervision_successor
                                   else ROUTE_A_CANCELLATION_SUCCESSOR_APPROVAL if cancellation_successor
                                   else ROUTE_A_MAPPING_SUCCESSOR_APPROVAL if material_sha is not None
                                   else ROUTE_A_CONTROLLER_SUCCESSOR_APPROVAL if controller_successor
                                   else ROUTE_A_PREFLIGHT_SUCCESSOR_APPROVAL),
            "fresh preflight successor requires an exact new USER approval record")
    active = data.get("activePreflightSuccessorAuthorization")
    require(active == {
        "schemaVersion": "navia-hpreview-preflight-successor-authority/v1",
        "status": "approved_one_use", "runId": operation["runId"], "authorizationId": operation["authorizationId"],
        "approvalSha256": change["sha256"], "planSha256": data.get("nextClaudeCodeGate", {}).get("operationPlanSha256"),
    } and re.fullmatch(r"[a-f0-9]{64}", str(active.get("planSha256"))) is not None,
            "fresh preflight approval requires independent execution-control binding")
    approval = json.loads(read_bound_file(change["path"], change["sha256"], "fresh USER approval"))
    recipient = operation.get("productConfirmationPolicy", {}).get("delegation", {}).get("recipientConfigSha256")
    limits = {"sourceOrder": [5, 6], "providerRequests": [8, 8], "graphRequests": [1, 0], "cookieReads": 1,
              "metadataRequests": 2, "browsers": 1, "runtimes": 1, "retries": 0, "reserves": 0, "substitutions": 0,
              "concurrentSources": False, "downloads": 2, "imports": 0, "rawUploads": 0, "audioOutput": 0,
              "tabCapture": 0, "sessionMs": 1800000, "freeBytes": 8589934592}
    keys = {"schemaVersion", "decision", "runId", "authorizationId", "shortRoot", "ordinal",
            "previousSharedStart", "notBeforeUtc", "expiresAtUtc", "providerEvidencePolicy",
            "recipientConfigSha256", "providerMetadataSha256", "limits"}
    if controller_successor:
        keys.add("controllerTransport")
    if material_sha is not None:
        keys.add("materialVerificationSha256")
    if post_v74:
        keys.add("localQualification")
    parse_time = lambda value: datetime.fromisoformat(value.replace("Z", "+00:00"))
    require(isinstance(approval, dict) and set(approval) == keys
            and approval["schemaVersion"] == "navia-hpreview-preflight-successor-approval/v1"
            and approval["decision"] == ("user_approved_local_qualification_then_one_full_preview" if post_v74
                                         else "user_approved_one_full_preview_after_supervision_no_go" if supervision_successor
                                         else "user_approved_one_full_preview_after_cancellation_no_go" if cancellation_successor
                                         else "user_approved_one_full_preview_after_mapping_no_go" if material_sha is not None
                                         else "user_approved_one_full_preview_after_preflight_no_go")
            and (material_sha is None or approval["materialVerificationSha256"] == material_sha)
            and approval["runId"] == operation["runId"] and approval["authorizationId"] == operation["authorizationId"]
            and approval["shortRoot"] == operation.get("rootBinding", {}).get("basename")
            and type(approval["ordinal"]) is int and approval["ordinal"] == ordinal
            and type(approval["previousSharedStart"]) is int and approval["previousSharedStart"] == shared
            and (not controller_successor or approval["controllerTransport"] == "owned_pty")
            and approval["providerEvidencePolicy"] == "first_request_inside_candidate_only"
            and approval["recipientConfigSha256"] == recipient == V67_PROVIDER_REFUSAL["recipient"]
            and approval["providerMetadataSha256"] == "346013e8985a34b9bbc2d13a267724efa2bb58c08254853dc4e548f7979a7c24"
            and json.dumps(approval["limits"], sort_keys=True) == json.dumps(limits, sort_keys=True)
            and all(isinstance(approval[key], str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z", approval[key])
                    for key in ("notBeforeUtc", "expiresAtUtc")),
            "fresh preflight successor approval or budgets invalid")
    start, expiry = map(parse_time, (approval["notBeforeUtc"], approval["expiresAtUtc"]))
    prepared, disposal = map(parse_time, (plan["atUtc"], operation["deleteByUtc"]))
    latest = parse_time(operation["limits"]["latestAdmissibleStartAtUtc"])
    exact_short_window = supervision_successor or cancellation_successor or post_v74
    if exact_short_window:
        window = data.get("nextClaudeCodeGate", {}).get("standingWindow") or {}
        require(window.get("startsAtUtc") == approval["notBeforeUtc"]
                and window.get("endsAtUtc") == approval["expiresAtUtc"],
                "successor gate dates must match the exact approval")
    require(parse_time(controller["finishedAtUtc"]) < prepared and start <= prepared < disposal <= expiry
            and prepared <= utc_now() < latest
            and (exact_short_window or not controller_successor
                 or parse_time("2026-12-07T09:11:00.000Z") <= start <= expiry <= parse_time("2026-12-07T21:11:00.000Z"))
            and (disposal - prepared).total_seconds() <= 1800
            and (expiry - start).total_seconds() <= (1800 if exact_short_window else 43200),
            "fresh preflight successor time bounds invalid")


def validate_v68_recipient_recovery(data: dict, change: dict, successor: str, finished: datetime,
                                    approved: datetime, read_bound_file, *, renewed_authority: dict | None = None) -> None:
    facts = change.get("externalCondition")
    require(change.get("basis") == "verified_external_condition_change"
            and change.get("basisRunId") == V67_PROVIDER_REFUSAL["runId"]
            and change.get("priorRefusal") == "B6_CANDIDATE_SEQUENCER_FAILED"
            and isinstance(facts, dict) and set(facts) == {"condition", "receipt", "diagnosticPlan", "diagnosticReview"}
            and facts["condition"] == "grounded_synthesis_recipient_availability",
            "v68 material basis must be an actual synthesis diagnostic")
    def read(role):
        ref = facts[role]
        require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}, "v68 diagnostic file binding invalid")
        return json.loads(read_bound_file(ref["path"], ref["sha256"], f"v68 {role}"))
    receipt, plan, review = read("receipt"), read("diagnosticPlan"), read("diagnosticReview")
    diagnostic = plan.get("diagnosticId")
    require(isinstance(diagnostic, str) and re.fullmatch(r"hpreview-synthesis-neutral-\d{8}T\d{6}Z", diagnostic),
            "v68 diagnostic identity invalid")
    dir_path = "docs/active/project/design/gc-stage-c-visual-workspace"
    evidence = "docs/active/project/evidence/v3_media_companion/v3-completion"
    spent = data.get("activeDiagnosticAuthorization") or {}
    expected_start = 9 if renewed_authority else 8
    expiry = (datetime.fromisoformat(renewed_authority["endUtc"]) if renewed_authority
              else datetime(2026, 12, 7, 0, 20, 12, tzinfo=timezone.utc))
    require(facts["diagnosticPlan"]["path"] == f"{dir_path}/242-{diagnostic}-plan.json"
            and facts["diagnosticReview"]["path"] == f"{dir_path}/242-{diagnostic}-review.json"
            and facts["receipt"]["path"] == f"{evidence}/{diagnostic}.json"
            and spent.get("status") == "completed_available" and spent.get("consumed") is True
            and spent.get("diagnosticId") == diagnostic and spent.get("sharedStartNumber") == expected_start
            and (not renewed_authority or diagnostic == renewed_authority["diagnosticId"])
            and spent.get("planSha256") == facts["diagnosticPlan"]["sha256"]
            and spent.get("reviewSha256") == facts["diagnosticReview"]["sha256"]
            and spent.get("receiptSha256") == facts["receipt"]["sha256"]
            and review.get("schemaVersion") == "navia-hpreview-synthesis-neutral-plan-review/v1"
            and review.get("result") == "READY_FOR_COORDINATOR_ACTIVATION"
            and review.get("independent") is True and review.get("singleSendAndCustodyReviewed") is True
            and review.get("diagnosticId") == diagnostic and review.get("planSha256") == facts["diagnosticPlan"]["sha256"],
            "v68 diagnostic not reviewed or not consumed by the actual source owner")
    start, expires, observed = (datetime.fromisoformat(value.replace("Z", "+00:00")) for value in
                               (plan["notBeforeUtc"], plan["expiresAtUtc"], receipt["finishedAtUtc"]))
    expected = {"schemaVersion": "navia-hpreview-synthesis-neutral-closeout/v1", "diagnosticId": diagnostic,
                "basisRunId": V67_PROVIDER_REFUSAL["runId"], "successorRunId": successor,
                "planSha256": facts["diagnosticPlan"]["sha256"], "sharedStartNumber": expected_start,
                "finishedAtUtc": receipt["finishedAtUtc"], "providerMetadataSha256": receipt.get("providerMetadataSha256"),
                "observed": {"requestCount": 1, "upstreamHttpStatus": 200, "recipientMatched": True,
                             "neutralResponseValid": True, "failureClass": "none"},
                "resource": {"started": True, "exitObserved": True, "exitCode": 0, "signal": None,
                             "processGroupClosed": True, "rootAbsent": True},
                "available": True, "candidate": False, "stagePass": False}
    require(plan.get("schemaVersion") == "navia-hpreview-synthesis-neutral-plan/v1"
            and plan.get("basisRunId") == V67_PROVIDER_REFUSAL["runId"] and plan.get("successorRunId") == successor
            and plan.get("recipientConfigSha256") == V67_PROVIDER_REFUSAL["recipient"]
            and plan.get("sharedStartNumber") == expected_start and type(plan.get("requestBudget")) is int and plan["requestBudget"] == 1
            and type(plan.get("retries")) is int and plan["retries"] == 0
            and finished < start <= observed <= min(approved, expires)
            and expires <= expiry
            and (approved - observed).total_seconds() <= 1800
            and isinstance(receipt.get("providerMetadataSha256"), str)
            and re.fullmatch(r"[a-f0-9]{64}", receipt["providerMetadataSha256"])
            and json.dumps(receipt, sort_keys=True) == json.dumps(expected, sort_keys=True),
            "v68 diagnostic receipt is not a fresh bound successful observation")


def validate_hpreview_delivery_scope(scope: dict, gate: dict, root: Path) -> None:
    scope_digest, review_path = HPREVIEW_OFFLINE_SCOPES[gate["correctionScope"]]
    require(gate.get("correctionScopeSha256") == scope_digest
            and scope.get("schemaVersion") == "navia-hpreview-offline-delivery-scope-proposal/v1"
            and scope.get("newOperationAllowed") is False
            and gate.get("consumedOperation") == scope.get("consumedOperation"),
            "H-PREVIEW delivery exact scope binding invalid")
    require(all(type(gate.get(key)) is type(value) and gate[key] == value
                for key, value in scope["proposedGate"].items())
            and all(type(gate.get(key)) is int and gate[key] == value == 0
                    for key, value in scope["externalBudgets"].items())
            and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                               "operationPlanPath", "operationReviewPath")),
            "H-PREVIEW delivery offline permissions invalid")
    workcard = root / scope["workcard"]
    require(workcard.is_file() and not workcard.is_symlink()
            and hashlib.sha256(workcard.read_bytes()).hexdigest() == scope["baselinePins"][scope["workcard"]],
            "H-PREVIEW delivery workcard drift")
    review = root / review_path
    if gate["correctionScope"] == V77_OFFLINE_SCOPE:
        basis = scope["basis"]
        require(all(gate.get(key) == scope[key] for key in (
                    "allowedProductFiles", "allowedTestFiles", "allowedHarnessFiles", "allowedGovernanceFiles"))
                and gate.get("standingRunStartsUsed") == 18
                and all(read_repository_source_digest(root, ref["path"]) == ref["sha256"] for ref in basis.values()),
                "V77 exact offline file scope or spent basis drift")
        terminal, controller, stop = (
            json.loads((root / basis[key]["path"]).read_bytes())
            for key in ("previewTerminal", "controllerReceipt", "runnerStopObservation")
        )
        require(all(row["runId"] == gate["consumedOperation"]["runId"]
                    and row["planSha256"] == gate["spentOperationPlanSha256"]
                    for row in (terminal, controller, stop))
                and terminal["authorizationId"] == gate["consumedOperation"]["authorizationId"]
                and terminal.get("operationSucceeded") is False and terminal.get("ownedRootRemoved") is True
                and controller.get("operatorExitObserved") is True and controller.get("rootAbsent") is True
                and stop.get("terminalSha256") == basis["previewTerminal"]["sha256"],
                "V77 offline scope does not bind the spent V76 closeout")
    if gate["correctionScope"] in POST_V74_OFFLINE_SCOPES:
        basis = scope["basis"]
        require(all(gate.get(key) == scope[key] for key in (
                    "allowedProductFiles", "allowedTestFiles", "allowedHarnessFiles", "allowedGovernanceFiles"))
                and gate.get("standingRunStartsUsed") == 15
                and all(read_repository_source_digest(root, ref["path"]) == ref["sha256"]
                        for key, ref in basis.items() if key != "runId"),
                "Post-V74 cancellation scope or public basis drift")
        terminal, controller, observation = (
            json.loads((root / basis[key]["path"]).read_text(encoding="utf-8"))
            for key in ("terminal", "controller", "cancellationObservation")
        )
        require(basis["runId"] == gate["consumedOperation"]["runId"]
                and terminal["authorizationId"] == gate["consumedOperation"]["authorizationId"]
                and all(row["runId"] == basis["runId"] and row["planSha256"] == gate.get("spentOperationPlanSha256")
                        for row in (terminal, controller, observation))
                and observation["terminalSha256"] == basis["terminal"]["sha256"],
                "Post-V74 public cancellation receipts do not bind the spent plan")
    if gate["correctionScope"].endswith("/242-hpreview-v73-supervision-offline-scope.json"):
        require(gate.get("allowedHarnessFiles") == scope["allowedHarnessFiles"]
                and gate.get("allowedGovernanceFiles") == scope["allowedGovernanceFiles"]
                and gate.get("standingRunStartsUsed") == 14
                and all(read_repository_source_digest(root, ref["path"]) == ref["sha256"]
                        for key, ref in scope["basis"].items() if key != "runId"),
                "V73 supervision writable scope or consumed evidence drift")
    if gate["correctionScope"] == "docs/active/project/design/stage-c-route-a-offline-scope-proposal.json":
        require(gate.get("scopeReviewSha256") == "e510fe1438421443f8f186618947643fa0f920867a04cb5ea4d14305a65d2c7a"
                and gate.get("allowedHarnessFiles") == scope["allowedHarnessFiles"]
                and gate.get("allowedGovernanceFiles") == scope["allowedGovernanceFiles"],
                "H-PREVIEW route A exact independent review or writable scope invalid")
    require(gate.get("scopeReviewPath") == review_path
            and review.is_file() and not review.is_symlink()
            and hashlib.sha256(review.read_bytes()).hexdigest() == gate.get("scopeReviewSha256"),
            "H-PREVIEW delivery scope review digest invalid")
    facts = json.loads(review.read_text(encoding="utf-8"))
    require(facts.get("scopeSha256") == scope_digest
            and facts.get("result") == "SCOPE_REVIEW_READY"
            and facts.get("independent") is True
            and facts.get("reviewerRole") == "independent_noncontributor"
            and isinstance(facts.get("reviewerAgentId"), str) and facts["reviewerAgentId"].strip()
            and facts.get("liveActions") is False,
            "H-PREVIEW delivery independent scope review invalid")


def validate_v98_layout_offline_scope(data, gate, root):
    def read(ref):
        raw = read_repository_source_bytes(root, ref["path"])
        require(hashlib.sha256(raw).hexdigest() == ref["sha256"], "V98 offline scope or public evidence drift")
        return raw

    require(data.get("v98PreviewCloseout") == V98_LAYOUT_CLOSEOUT
            and gate.get("correctionScopeSha256") == V98_LAYOUT_SCOPE["sha256"]
            and gate.get("userDecisionPath") == V98_LAYOUT_APPROVAL["path"]
            and gate.get("userDecisionSha256") == V98_LAYOUT_APPROVAL["sha256"],
            "V98 offline scope, approval or closeout reference invalid")
    read(V98_LAYOUT_SCOPE)
    approval = parse_standing_json(read(V98_LAYOUT_APPROVAL), "V98 layout offline approval")
    closeout = parse_standing_json(read(V98_LAYOUT_CLOSEOUT), "V98 closeout")
    terminal = parse_standing_json(read(closeout["publicTerminal"]), "V98 terminal")
    controller = parse_standing_json(read(closeout["controller"]), "V98 controller")
    for role in ("plan", "review"):
        read(closeout[role])
    local = parse_standing_json(read(closeout["localQualification"]["plan"]), "V98 local baseline")
    harness = "scripts/stage_b_b5_3/lib/human_preview.mjs"
    test = "scripts/stage_b_b5_3/test/human_preview.node-test.mjs"
    packet = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
    governance = ["scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py",
                  "docs/active/project/design/v3-execution-control.json", f"{packet}/stage-control.json",
                  f"{packet}/PAYLOAD_MANIFEST.sha256", V98_LAYOUT_APPROVAL["path"]]
    # The live files may change under this offline gate; the baseline remains bound to V98's reviewed bytes.
    require(approval["scope"] == V98_LAYOUT_SCOPE and approval["predecessorCloseout"] == V98_LAYOUT_CLOSEOUT
            and approval["baselineSourcePins"] == {key: local["sourcePins"][key] for key in (harness, test)}
            and approval["externalActionsAllowed"] is False and approval["activatesAnyOperation"] is False
            and approval["finalIndependentReviewRequired"] is True
            and gate.get("allowedHarnessFiles") == [harness] and gate.get("allowedTestFiles") == [test]
            and gate.get("allowedProductFiles") == [] and gate.get("allowedGovernanceFiles") == governance
            and gate.get("entrypoint") == test and gate.get("harnessSourceChangesAllowed") is True
            and gate.get("productSourceChangesAllowed") is False and gate.get("privateToolImplementationAllowed") is False
            and gate.get("automaticTakeoverAllowed") is False and gate.get("installationAllowed") is False
            and gate.get("contractPolicy") == "none"
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
                "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum",
                "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget", "runtimeMaximum",
                "publicMetadataRequestsMaximum"))
            and not any(key in gate for key in ("operationRunId", "operationAuthorizationId", "operationPlanPath",
                                               "operationReviewPath", "standingLocalQualificationAdmission",
                                               "graphDelegation", "strictGraphRouting", "diagnosticAdmission"))
            and "previewStandingAuthority" not in data,
            "V98 offline write scope or zero-effect boundary invalid")
    require(closeout["operationSlotSpent"] is True and closeout["retryAllowed"] is False
            and gate.get("consumedOperation") == {"runId": closeout["runId"],
                "authorizationId": terminal["authorizationId"], "retryAllowed": False}
            and closeout["runId"] == controller["runId"] == terminal["runId"]
            and gate.get("spentOperationPlanSha256") == closeout["plan"]["sha256"]
            == controller["planSha256"] == terminal["planSha256"]
            and terminal["reviewSha256"] == closeout["review"]["sha256"]
            and read(closeout["terminalManifest"]) == f"{closeout['publicTerminal']['sha256']}  preview-terminal.json\n".encode()
            and terminal["graphOutcome"]["terminal"] == "published" and terminal["graphOutboundRequests"] is None
            and terminal["previewPredicate"]["layoutDragged"] is True
            and terminal["previewPredicate"]["layoutReopened"] is False
            and terminal["operationSucceeded"] is False and terminal["requestTotalsKnown"] is False
            and terminal["ownedRootRemoved"] is True and terminal["ownedBrowserScratchRemoved"] is True
            and controller["operatorExitObserved"] is True and controller["exitCode"] == 1 and controller["rootAbsent"] is True,
            "V98 offline scope does not bind the spent layout-reopen no-go")


V99_FINISH_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v99-finish-correction-scope.md"
V99_FINISH_APPROVAL = f"{_PREVIEW_DESIGN}/242-hpreview-post-v99-finish-correction-approval.json"


def validate_v99_b_offline_scope(data, gate, root):
    def read(ref):
        raw = read_repository_source_bytes(root, ref["path"])
        require(hashlib.sha256(raw).hexdigest() == ref["sha256"], "V99 B offline evidence drift")
        return raw

    approval = parse_standing_json(read(V99_B_APPROVAL), "V99 B conditional approval")
    scope = approval["scope"]
    require(scope == {"path": V99_B_SCOPE, "sha256": gate.get("correctionScopeSha256")}
            and gate.get("userDecisionPath") == V99_B_APPROVAL["path"]
            and gate.get("userDecisionSha256") == V99_B_APPROVAL["sha256"]
            and data.get("v99PreviewCloseout") == approval["predecessorCloseout"]
            and approval["offlineExternalActionsAllowed"] is False
            and approval["activatesAnyOperation"] is False
            and approval["finalIndependentReviewRequired"] is True, "V99 B offline approval mismatch")
    read(scope)
    closeout = parse_standing_json(read(approval["predecessorCloseout"]), "V99 closeout")
    terminal = parse_standing_json(read(closeout["publicTerminal"]), "V99 terminal")
    packet = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
    require(gate.get("allowedProductFiles") == ["services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py"]
            and gate.get("allowedHarnessFiles") == ["scripts/stage_b_b5_3/lib/preview_v79_successor.mjs","scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs","scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"]
            and gate.get("allowedTestFiles") == ["services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py","scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs","scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs"]
            and gate.get("allowedGovernanceFiles") == ["scripts/verify_v3_execution_control.py",
                "scripts/verify_v3_stage_packet.py", "docs/active/project/design/v3-execution-control.json",
                f"{packet}/stage-control.json", f"{packet}/PAYLOAD_MANIFEST.sha256", V99_B_APPROVAL["path"]]
            and gate.get("entrypoint") == "scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs"
            and gate.get("productSourceChangesAllowed") is True and gate.get("harnessSourceChangesAllowed") is True
            and all(gate.get(key) is False for key in ("privateToolImplementationAllowed", "installationAllowed",
                                                     "automaticTakeoverAllowed"))
            and gate.get("contractPolicy") == "none"
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
                "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum",
                "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget", "runtimeMaximum",
                "publicMetadataRequestsMaximum"))
            and not any(key in gate for key in ("operationRunId", "operationAuthorizationId", "operationPlanPath",
                                               "operationReviewPath", "standingLocalQualificationAdmission",
                                               "graphDelegation", "strictGraphRouting", "diagnosticAdmission"))
            and "previewStandingAuthority" not in data, "V99 B offline write scope or external boundary invalid")
    require(closeout["operationSlotSpent"] is True and closeout["retryAllowed"] is False
            and gate.get("consumedOperation") == {"runId": closeout["runId"],
                "authorizationId": terminal["authorizationId"], "retryAllowed": False}
            and closeout["runId"] == terminal["runId"]
            and gate.get("spentOperationPlanSha256") == closeout["plan"]["sha256"] == terminal["planSha256"]
            and terminal["operationSucceeded"] is False and terminal["ownedRootRemoved"] is True,
            "V99 B offline scope must retain the consumed no-go")


def validate_v99_finish_offline_scope(data, gate, root):
    def read(path, digest):
        raw = read_repository_source_bytes(root, path)
        require(hashlib.sha256(raw).hexdigest() == digest, "V99 finish scope evidence drift")
        return raw

    approval_digest = "76d265561b304b284e7e4995d28fdf283d22b45bd0b359f1f1e22039c36ce7eb"
    require(gate.get("userDecisionPath") == V99_FINISH_APPROVAL
            and gate.get("userDecisionSha256") == approval_digest, "V99 finish approval not bound")
    approval = parse_standing_json(read(V99_FINISH_APPROVAL, approval_digest), "V99 finish approval")
    scope = approval["scope"]
    closeout_ref = approval["predecessorCloseout"]
    design_review = approval["independentDesignReview"]
    review_digest = hashlib.sha256(json.dumps(design_review, sort_keys=True, separators=(",", ":"),
                                              ensure_ascii=False).encode()).hexdigest()
    require(scope == {"path": V99_FINISH_SCOPE, "sha256": gate.get("correctionScopeSha256")}
            and data.get("v99PreviewCloseout") == closeout_ref
            and design_review["scopeSha256"] == scope["sha256"]
            and design_review["result"] == "READY_FOR_OFFLINE_DESIGN"
            and gate.get("scopeReviewSha256") == review_digest
            and approval["section"] == "A" and approval["externalActionsAllowed"] is False
            and approval["activatesAnyOperation"] is False
            and approval["finalIndependentReviewRequired"] is True, "V99 finish authorization mismatch")
    read(scope["path"], scope["sha256"])
    closeout = parse_standing_json(read(closeout_ref["path"], closeout_ref["sha256"]), "V99 closeout")
    terminal_ref = closeout["publicTerminal"]
    terminal = parse_standing_json(read(terminal_ref["path"], terminal_ref["sha256"]), "V99 terminal")
    runtime = "services/local-runtime/navia_runtime/modules/media_companion/comprehension"
    stage = "scripts/stage_b_b5_3"
    packet = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
    require(gate.get("allowedProductFiles") == [f"{runtime}/{name}.py"
                for name in ("synthesis", "diagnostics", "concept_graph")]
            and gate.get("allowedHarnessFiles") == [f"{stage}/{name}.mjs"
                for name in ("lib/human_preview", "lib/preview_closeout", "bounded_human_preview_operation")]
            and gate.get("allowedTestFiles") == ["services/local-runtime/tests/test_v3_concept_graph.py",
                f"{stage}/test/human_preview.node-test.mjs", f"{stage}/test/bounded_human_preview_operation.node-test.mjs"]
            and gate.get("allowedGovernanceFiles") == ["scripts/verify_v3_execution_control.py",
                "scripts/verify_v3_stage_packet.py", "docs/active/project/design/v3-execution-control.json",
                f"{packet}/stage-control.json", f"{packet}/PAYLOAD_MANIFEST.sha256", V99_FINISH_APPROVAL]
            and gate.get("entrypoint") == f"{stage}/test/human_preview.node-test.mjs"
            and gate.get("productSourceChangesAllowed") is True and gate.get("harnessSourceChangesAllowed") is True
            and all(gate.get(key) is False for key in ("privateToolImplementationAllowed",
                "installationAllowed", "automaticTakeoverAllowed"))
            and gate.get("contractPolicy") == "none"
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
                "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum",
                "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget", "runtimeMaximum",
                "publicMetadataRequestsMaximum"))
            and not any(key in gate for key in ("operationRunId", "operationAuthorizationId", "operationPlanPath",
                                               "operationReviewPath", "standingLocalQualificationAdmission",
                                               "graphDelegation", "strictGraphRouting", "diagnosticAdmission"))
            and "previewStandingAuthority" not in data, "V99 finish write scope or external boundary invalid")
    require(closeout["operationSlotSpent"] is True and closeout["retryAllowed"] is False
            and gate.get("consumedOperation") == {"runId": closeout["runId"],
                "authorizationId": terminal["authorizationId"], "retryAllowed": False}
            and closeout["runId"] == terminal["runId"]
            and gate.get("spentOperationPlanSha256") == closeout["plan"]["sha256"] == terminal["planSha256"]
            and terminal["operationSucceeded"] is False and terminal["ownedRootRemoved"] is True,
            "V99 finish scope must retain the consumed no-go")


def validate_v99_synthetic_admission(data, gate, root, *, now=None):
    return _validate_strict_synthetic_admission(data, gate, root, now=now, v107=False)


def validate_v107_synthetic_admission(data, gate, root, *, now=None):
    return _validate_strict_synthetic_admission(data, gate, root, now=now, v107=True)


def _validate_strict_synthetic_admission(data, gate, root, *, now, v107):
    def read(ref, label):
        require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}
                and v79_digest(ref["sha256"]), f"{label} reference invalid")
        raw = read_repository_source_bytes(root, ref["path"])
        require(hashlib.sha256(raw).hexdigest() == ref["sha256"], f"{label} drift")
        return parse_standing_json(raw, label)

    approval = V107_ENDPOINT_APPROVAL if v107 else V99_B_APPROVAL
    gate_kind = V107_SYNTHETIC_GATE if v107 else V99_B_SYNTHETIC_GATE
    version = "v107" if v107 else "post-v99"
    previous = V106_CLOSEOUT if v107 else V99_PREVIOUS["closeout"]
    previous_key = "v106PreviewCloseout" if v107 else "v99PreviewCloseout"
    qualification_key = "v107StrictQualification" if v107 else "v99StrictQualification"
    admission_key = "v107SyntheticAdmission" if v107 else "v99SyntheticAdmission"
    require(gate.get("kind") == gate_kind and gate.get("owner") == "Codex"
            and data.get("coordinate", {}).get("stage") == "Stage C"
            and data.get(previous_key) == previous
            and data.get("currentAuthorization", {}).get("consumed") is True
            and gate.get("contractPolicy") == "none"
            and "previewStandingAuthority" not in data and qualification_key not in data
            and all(type(gate.get(key)) is int and gate[key] == (1 if key == "providerRequestsMaximum" else 0)
                    for key in V99_B_EFFECT_KEYS)
            and all(gate.get(key) is False for key in ("implementationAllowed", "visibleActionAllowed",
                "harnessSourceChangesAllowed", "productSourceChangesAllowed", "testFixtureChangesAllowed",
                "localSyntheticTestsAllowed", "fullGatesAllowed", "claudeDispatchAllowed",
                "semanticReviewAllowed", "privateToolImplementationAllowed", "installationAllowed")),
            f"{version} synthetic gate cannot authorize any other effect")
    binding = gate.get(admission_key)
    require(isinstance(binding, dict) and set(binding) == {"plan", "review"},
            "post-V99 synthetic plan and review missing")
    plan = read(binding["plan"], f"{version} synthetic plan")
    review = read(binding["review"], f"{version} synthetic independent review")
    approved = read(approval, f"{version} user approval")
    after = "2026-12-10T06:38:01.422Z"
    if v107:
        closed = read(previous, "V106 consumed closeout")
        after = closed["disposal"]["verifiedAtUtc"]
        require(approved["predecessorCloseout"] == previous
                and data.get("v99StrictQualification") == approved["priorQualification"]
                and gate.get("consumedOperation") == {"runId": closed["runId"],
                    "authorizationId": "authorization-hpreview-c3b-20261211T070852Z", "retryAllowed": False}
                and gate.get("spentOperationPlanSha256") == closed["plan"]["sha256"]
                and closed["operationSlotSpent"] is True and closed["retryAllowed"] is False
                and "v99SyntheticAdmission" not in gate and "strictGraphRouting" not in gate,
                "V107 synthetic gate must retain the exact consumed V106 anchor")
    require(set(plan) == {"schemaVersion", "operationId", "authorizationId", "approval", "endpoint", "model",
                "startAtUtc", "latestStartAtUtc", "deleteByUtc", "evidenceCount", "fixtureSha256", "requestSha256",
                "requestBytes", "recipeSha256", "parentRecipeSha256", "credentialPathSha256", "pythonSha256", "nodeSha256",
                "sourcePins", "attemptStoreIdentity"}
            and plan["schemaVersion"] == f"navia-hpreview-{version}-strict-synthetic-plan/v1"
            and isinstance(plan["operationId"], str)
            and re.fullmatch(rf"hpreview-{version}-strict-synthetic-\d{{8}}T\d{{6}}Z", plan["operationId"]) is not None
            and plan["authorizationId"] == f"authorization-hpreview-{version}-strict-{approval['sha256'][:32]}"
            and plan["approval"] == approval
            and plan["endpoint"] == "https://api.deepseek.com/beta/chat/completions"
            and plan["model"] == _V97_STRICT_RECIPIENT["modelId"]
            and type(plan["evidenceCount"]) is int and plan["evidenceCount"] == 96
            and type(plan["requestBytes"]) is int and 0 < plan["requestBytes"] <= 262144
            and all(v79_digest(plan[key]) for key in ("fixtureSha256", "requestSha256", "recipeSha256",
                                                      "parentRecipeSha256", "credentialPathSha256", "pythonSha256", "nodeSha256"))
            and plan["attemptStoreIdentity"] == ROUTE_A_ATTEMPT_STORE_IDENTITY
            and gate.get("entrypoint") == binding["plan"]["path"],
            f"{version} synthetic plan identity or bounds invalid")
    require(set(review) == {"schemaVersion", "planSha256", "reviewerAgentId", "result", "independent"}
            and review["schemaVersion"] == f"navia-hpreview-{version}-strict-synthetic-review/v1"
            and review["planSha256"] == binding["plan"]["sha256"]
            and isinstance(review["reviewerAgentId"], str) and bool(review["reviewerAgentId"])
            and review["result"] == "READY_FOR_ONE_SYNTHETIC_POST" and review["independent"] is True,
            "post-V99 strict plan lacks independent review")
    source_dir = str(PurePosixPath(V99_STRICT_SOURCE).parent)
    require(isinstance(plan["sourcePins"], dict) and set(plan["sourcePins"]) == {
                V99_STRICT_SOURCE, f"{source_dir}/synthesis.py", f"{source_dir}/concept_graph_contracts.py",
                f"{source_dir}/diagnostics.py", "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
                "scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py",
                f"{_V95_CONTRACT_ROOTS[0]}PAYLOAD_MANIFEST.sha256"},
            "post-V99 strict plan source set invalid")
    for path, digest in plan["sourcePins"].items():
        require(v79_digest(digest) and hashlib.sha256(read_repository_source_bytes(root, path)).hexdigest() == digest,
                "post-V99 strict source drift")
    if v107:
        inherited = read(approved["priorQualification"], "inherited V99 synthetic qualification")
        require(plan["fixtureSha256"] == V107_FIXTURE_SHA256
                and plan["sourcePins"][V99_STRICT_SOURCE] == V107_PROMPT_PINS[V99_STRICT_SOURCE]
                and plan["requestSha256"] != inherited["requestSha256"],
                "V107 synthetic fixture or strict prompt drift")
    start, latest, delete = (v79_utc(plan[key]) for key in ("startAtUtc", "latestStartAtUtc", "deleteByUtc"))
    require(v79_utc(after) < start <= (utc_now() if now is None else now) < latest < delete
            and (delete - start).total_seconds() <= 900, "post-V99 synthetic window closed or unbounded")
    return plan


def validate_v100_offline_scope(data, gate, root):
    def read(ref):
        raw = read_repository_source_bytes(root, ref["path"])
        require(hashlib.sha256(raw).hexdigest() == ref["sha256"], "post-V100 offline evidence drift")
        return parse_standing_json(raw, "post-V100 offline evidence")

    approval = read(V100_APPROVAL)
    scope = approval["scope"]
    require(scope == {"path": V100_SCOPE, "sha256": gate.get("correctionScopeSha256")}
            and gate.get("userDecisionPath") == V100_APPROVAL["path"]
            and gate.get("userDecisionSha256") == V100_APPROVAL["sha256"]
            and hashlib.sha256(read_repository_source_bytes(root, V100_SCOPE)).hexdigest() == scope["sha256"]
            and approval["predecessorCloseout"] == data.get("v100PreviewCloseout")
            and approval["strictSyntheticQualification"] == data.get("v99StrictQualification")
            and approval["activatesAnyOperation"] is False and approval["offlineExternalActionsAllowed"] is False,
            "post-V100 exact approval mismatch")
    result = read(approval["predecessorCloseout"])
    packet = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
    require(gate.get("allowedHarnessFiles") == ["scripts/stage_b_b5_3/lib/preview_v79_successor.mjs","scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs","scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"]
            and gate.get("allowedTestFiles") == ["scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs","scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs"]
            and gate.get("allowedProductFiles") == []
            and gate.get("allowedGovernanceFiles") == ["scripts/verify_v3_execution_control.py",
                "scripts/verify_v3_stage_packet.py", "docs/active/project/design/v3-execution-control.json",
                f"{packet}/stage-control.json", f"{packet}/PAYLOAD_MANIFEST.sha256", V100_APPROVAL["path"]]
            and gate.get("entrypoint") == "scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs"
            and gate.get("harnessSourceChangesAllowed") is True and gate.get("productSourceChangesAllowed") is False
            and gate.get("contractPolicy") == "none"
            and all(gate.get(k) is False for k in ("installationAllowed", "privateToolImplementationAllowed",
                                                  "automaticTakeoverAllowed"))
            and all(type(gate.get(k)) is int and gate[k] == 0 for k in V99_B_EFFECT_KEYS)
            and not any(k in gate for k in ("operationRunId", "standingLocalQualificationAdmission", "v99SyntheticAdmission"))
            and "previewStandingAuthority" not in data, "post-V100 offline write scope or effect boundary invalid")
    require(result["operationSlotSpent"] is True and result["retryAllowed"] is False
            and gate.get("consumedOperation") == {"runId": result["runId"],
                "authorizationId": result["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "retryAllowed": False}
            and gate.get("spentOperationPlanSha256") == result["plan"]["sha256"],
            "post-V100 scope must bind the spent slot")


def validate_v101_offline_scope(data, gate, root):
    def read(ref):
        raw = read_repository_source_bytes(root, ref["path"])
        require(hashlib.sha256(raw).hexdigest() == ref["sha256"], "post-V101 offline evidence drift")
        return parse_standing_json(raw, "post-V101 offline evidence")

    preparing_admission = gate["correctionScope"] == V101_ADMISSION_SCOPE
    approval_ref = V101_ADMISSION_APPROVAL if preparing_admission else V101_APPROVAL
    approval = read(approval_ref)
    scope_path = V101_ADMISSION_SCOPE if preparing_admission else V101_SCOPE
    control_key = "postV101ConditionalApproval" if preparing_admission else "postV101OfflineApproval"
    require(data.get(control_key) == approval_ref
            and gate.get("userDecisionPath") == approval_ref["path"]
            and gate.get("userDecisionSha256") == approval_ref["sha256"]
            and approval["scope"] == {"path": scope_path, "sha256": gate.get("correctionScopeSha256")}
            and read_repository_source_digest(root, scope_path) == approval["scope"]["sha256"]
            and data.get("v101PreviewCloseout") == approval["predecessorCloseout"]
            and (approval["offlineExternalActionsAllowed"] is False
                 and data.get("postV101OfflineResult") == approval["reviewedOfflineResult"] if preparing_admission
                 else type(approval["externalActionsMaximum"]) is int and approval["externalActionsMaximum"] == 0)
            and approval["activatesAnyOperation"] is False and approval["finalIndependentReviewRequired"] is True,
            "post-V101 exact offline approval mismatch")
    require(all(gate.get(key) == approval[key] for key in ("allowedHarnessFiles", "allowedTestFiles",
                                                            "allowedGovernanceFiles"))
            and gate.get("allowedProductFiles") == []
            and gate.get("entrypoint") == approval["allowedTestFiles"][0]
            and gate.get("harnessSourceChangesAllowed") is True and gate.get("contractPolicy") == "none"
            and all(gate.get(key) is False for key in ("installationAllowed", "privateToolImplementationAllowed",
                                                       "automaticTakeoverAllowed", "productSourceChangesAllowed"))
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS)
            and not any(key in gate for key in ("operationRunId", "standingLocalQualificationAdmission",
                                               "v99SyntheticAdmission", "operationPlanPath", "strictGraphRouting"))
            and "previewStandingAuthority" not in data, "post-V101 offline write scope or effect boundary invalid")
    closed = read(approval["predecessorCloseout"])
    consumed = gate.get("consumedOperation")
    require(closed["operationSlotSpent"] is True and closed["retryAllowed"] is False
            and isinstance(consumed, dict) and consumed.get("retryAllowed") is False
            and consumed == {"runId": closed["runId"],
                "authorizationId": closed["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "retryAllowed": False}
            and gate.get("spentOperationPlanSha256") == closed["plan"]["sha256"],
            "post-V101 offline scope must retain the consumed identity")


V103_SECONDARY_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v103-secondary-scope.md"
V103_SECONDARY_APPROVAL = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v103-secondary-approval.json",
    "sha256": "952ff7fd42806ee97a8187e937431d54bec5ba72f5524ccff018d5d730e35dbd",
}


def read_v103_admission_basis(data, approval, read, read_bound_file):
    require(data.get("postV103AdmissionApproval") == V103_ADMISSION_APPROVAL
            and data.get("v103PreviewCloseout") == approval["predecessorCloseout"] == V103_PREVIOUS["closeout"]
            and data.get("postV103SecondaryOfflineResult") == approval["reviewedOfflineResult"] == V103_SECONDARY_OFFLINE_RESULT
            and approval["schemaVersion"] == "navia-hpreview-post-v103-admission-approval/v1"
            and approval["scope"]["path"] == V103_ADMISSION_SCOPE and approval["allowedProductFiles"] == []
            and approval["activatesAnyOperation"] is False and approval["finalIndependentReviewRequired"] is True
            and type(approval["externalActionsMaximum"]) is int and approval["externalActionsMaximum"] == 0,
            "post-V103 exact zero-effect admission wiring approval mismatch")
    read_bound_file(V103_ADMISSION_SCOPE, approval["scope"]["sha256"], "post-V103 admission scope")
    offline = read(V103_SECONDARY_OFFLINE_RESULT, "post-V103 secondary offline result")
    require(offline["schemaVersion"] == "navia-hpreview-post-v103-secondary-offline-result/v1"
            and offline["status"] == "reviewed_offline_diagnostic_ready"
            and offline["predecessor"] == V103_PREVIOUS["closeout"] and offline["approval"] == V103_SECONDARY_APPROVAL
            and offline["nextAdmissionRequest"] == approval["scope"]
            and offline["independentReview"]["independent"] is True and offline["independentReview"]["result"] == "READY"
            and offline["historicalSecondaryFirstFailure"] == "unknown"
            and offline["ownedStagedBuildRemoved"] is True
            and type(offline["externalActions"]) is int and offline["externalActions"] == 0
            and all(offline[key] is False for key in ("productBehaviorChanged", "realOperationActivated", "stagePass")),
            "post-V103 secondary offline result does not bind the reviewed diagnostic and admission request")
    return offline


V104_QUALIFICATION_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v104-qualification-scope.md"
V104_QUALIFICATION_APPROVAL = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v104-qualification-approval.json",
    "sha256": "5531a69aa14be5b04f57a36d22dd797c900b1aea434e602c550234b413008812",
}
V104_REUSE_SCOPE = f"{_PREVIEW_DESIGN}/242-hpreview-post-v104-reuse-scope.md"
V104_REUSE_APPROVAL = {
    "path": f"{_PREVIEW_DESIGN}/242-hpreview-post-v104-reuse-approval.json",
    "sha256": "0b30197e3889fd6cef3bf571613d085d575782facce6fd7511911562c733ffca",
}


def read_v104_admission_basis(data, approval, read, read_bound_file):
    require(data.get("postV104AdmissionApproval") == V104_ADMISSION_APPROVAL
            and data.get("v104PreviewCloseout") == approval["predecessorCloseout"] == V104_PREVIOUS["closeout"]
            and data.get("postV104QualificationOfflineResult") == approval["reviewedOfflineResult"]
            == V104_QUALIFICATION_OFFLINE_RESULT
            and approval["schemaVersion"] == "navia-hpreview-post-v104-admission-approval/v1"
            and approval["scope"]["path"] == V104_ADMISSION_SCOPE and approval["allowedProductFiles"] == []
            and approval["activatesAnyOperation"] is False and approval["finalIndependentReviewRequired"] is True
            and type(approval["externalActionsMaximum"]) is int and approval["externalActionsMaximum"] == 0,
            "post-V104 exact zero-effect admission wiring approval mismatch")
    read_bound_file(V104_ADMISSION_SCOPE, approval["scope"]["sha256"], "post-V104 admission scope")
    offline = read(V104_QUALIFICATION_OFFLINE_RESULT, "post-V104 qualification offline result")
    require(offline["schemaVersion"] == "navia-hpreview-post-v104-qualification-offline-result/v1"
            and offline["status"] == "reviewed_offline_reuse_fix_ready"
            and offline["predecessor"] == V104_PREVIOUS["closeout"] and offline["approval"] == V104_REUSE_APPROVAL
            and offline["nextAdmissionRequest"] == approval["scope"]
            and offline["independentReview"]["independent"] is True and offline["independentReview"]["result"] == "READY"
            and offline["historicalSecondaryFirstProducerStage"] == "unknown"
            and offline["ownedStagedBuildRemoved"] is True
            and type(offline["externalActions"]) is int and offline["externalActions"] == 0
            and all(offline[key] is False for key in ("qualificationOrReadinessRelaxed", "realOperationActivated", "stagePass"))
            and all(offline["acceptedSources"].get(path) == digest for path, digest in approval["baselineSourcePins"].items()
                    if path in offline["acceptedSources"])
            and all(v79_digest(offline["acceptedSources"].get(path)) for path in V104_QUALIFICATION_EXECUTION_PINS),
            "post-V104 qualification offline result does not bind the reviewed reuse fix and admission request")
    pin_proof = read(offline["qualificationPinProof"], "post-V104 offline qualification pin proof")
    require(pin_proof["schemaVersion"] == "navia-hpreview-post-v104-qualification-pin-proof/v1"
            and pin_proof["approvalSha256"] == V104_REUSE_APPROVAL["sha256"]
            and pin_proof["liveActions"] is False
            and type(pin_proof["closureUnresolved"]) is int and pin_proof["closureUnresolved"] == 0
            and all(pin_proof[key] is True for key in ("positiveAccepted", "negativeRejected",
                                                       "strictRuntimeLoadVerified", "temporarySnapshotRemoved")),
            "post-V104 reviewed offline qualification pin proof invalid")
    return offline


def read_v105_local_only_closeout(data, read):
    require(data.get("v105LocalOnlyCloseout") == V105_CLOSEOUT,
            "post-V105 local-only closeout reference invalid")
    closed = read(V105_CLOSEOUT, "V105 local-only closeout")
    disposal, actual = closed["disposal"], closed["actual"]
    require(closed["schemaVersion"] == "navia-hpreview-v105-local-only-closeout/v1"
            and closed["status"] == "closed_local_qualified_dual_not_admitted"
            and closed["predecessorCloseout"] == V104_PREVIOUS["closeout"]
            and closed["snapshotPinProof"] == data.get("v104SnapshotPinProof")
            and closed["localSlotSpent"] is True and closed["dualSlotSpent"] is False
            and closed["envelopeClosed"] is True and closed["retryAllowed"] is False
            and all(disposal[key] is True for key in ("localRunDebitPresent", "localRootAbsent",
                "dualRootAbsent", "stagingAbsent", "stagedCredentialNeverCreated", "hostBuildUnchanged"))
            and all(type(value) is int and value == expected for value, expected in (
                (disposal["dualDebitMarkersAbsent"], 4), (actual["disconnectedBrowserLaunches"], 1),
                *((actual[key], 0) for key in ("visibleDualStarts", "cookieReads", "providerCalls", "realMediaTasks"))))
            and actual["desktopDelivery"] is False and actual["stagePass"] is False
            and v79_run_time(closed["qualifiedLocalRunId"]) < v79_run_time(closed["dualDraftRunId"])
            < v79_utc(closed["atUtc"]),
            "post-V105 local-only closeout does not fence the spent qualification")
    return closed


def read_v105_admission_basis(data, approval, read, read_bound_file):
    require(data.get("postV105AdmissionApproval") == V105_SCOPE
            and approval["schemaVersion"] == "navia-hpreview-post-v105-admission-approval/v1"
            and approval["decision"] == "\u6279\u51c6\u7ee7\u7eed"
            and approval["localOnlyCloseout"] == V105_CLOSEOUT
            and approval["predecessorCloseout"] == V104_PREVIOUS["closeout"]
            and approval["reviewedOfflineResult"] == V104_QUALIFICATION_OFFLINE_RESULT
            and approval["scope"]["path"] == V105_REQUEST_PATH and approval["allowedProductFiles"] == []
            and approval["activatesAnyOperation"] is False and approval["finalIndependentReviewRequired"] is True
            and type(approval["externalActionsMaximum"]) is int and approval["externalActionsMaximum"] == 0,
            "post-V105 exact zero-effect admission wiring approval mismatch")
    read_bound_file(V105_REQUEST_PATH, approval["scope"]["sha256"], "post-V105 admission request")
    read_v105_local_only_closeout(data, read)
    return read_v104_admission_basis(data, read(V104_ADMISSION_APPROVAL, "post-V104 admission approval"),
                                    read, read_bound_file)


def validate_v104_offline_design(data, gate, root):
    def read_bound_file(path, digest, label):
        raw = read_repository_source_bytes(root, path)
        require(hashlib.sha256(raw).hexdigest() == digest, f"{label} evidence drift")
        return raw

    def read(ref, label):
        return read_v79_record(ref, label, read_bound_file)

    require(gate.get("consumedOperation") == {
        "runId": V104_RUN, "authorizationId": V104_RUN.replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
        "retryAllowed": False,
    } and gate.get("spentOperationPlanSha256") == V104_PREVIOUS["plan"]["sha256"]
        and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS)
        and "previewStandingAuthority" not in data
        and not any(key in gate for key in ("operationRunId", "operationPlanPath", "standingLocalQualificationAdmission",
                                            "v99SyntheticAdmission", "strictGraphRouting", "diagnosticAdmission",
                                            "previewOperationBinding")),
        "post-V104 offline design must retain the consumed operation and zero active effects")
    read_v104_admission_basis(data, read(V104_ADMISSION_APPROVAL, "post-V104 admission approval"), read, read_bound_file)
    read_v104_closed_basis(data, read, read_bound_file)
    if any(key in data for key in V105_CONTROL_KEYS[len(V104_CONTROL_KEYS):]):
        read_v105_admission_basis(data, read(V105_SCOPE, "post-V105 admission approval"), read, read_bound_file)


def validate_v102_causal_scope(data, gate, root):
    def read_bound_file(path, digest, label):
        raw = read_repository_source_bytes(root, path)
        require(hashlib.sha256(raw).hexdigest() == digest, f"{label} evidence drift")
        return raw

    def read(ref, label="offline causal evidence"):
        return read_v79_record(ref, label, read_bound_file)

    reuse = gate.get("correctionScope") == V104_REUSE_SCOPE
    qualification = reuse or gate.get("correctionScope") == V104_QUALIFICATION_SCOPE
    v104_admission = gate.get("correctionScope") == V104_ADMISSION_SCOPE
    admission = gate.get("correctionScope") == V103_ADMISSION_SCOPE
    secondary = gate.get("correctionScope") == V103_SECONDARY_SCOPE
    observed = gate.get("correctionScope") == V102_OBSERVED_SCOPE
    scope = (V104_ADMISSION_SCOPE if v104_admission else V104_REUSE_SCOPE if reuse else V104_QUALIFICATION_SCOPE if qualification else V103_ADMISSION_SCOPE if admission else V103_SECONDARY_SCOPE if secondary
             else V102_OBSERVED_SCOPE if observed else V102_CAUSAL_SCOPE)
    ref = (V104_ADMISSION_APPROVAL if v104_admission else V104_REUSE_APPROVAL if reuse else V104_QUALIFICATION_APPROVAL if qualification else V103_ADMISSION_APPROVAL if admission else V103_SECONDARY_APPROVAL if secondary
           else V102_OBSERVED_APPROVAL if observed else V102_CAUSAL_APPROVAL)
    approval = read(ref)
    if reuse:
        require(approval.get("previousOfflineScope") == data.get("postV104QualificationOfflineApproval") == V104_QUALIFICATION_APPROVAL
                and approval["allowedProductFiles"] == [
                    "services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py"],
                "post-V104 reuse scope may only change its exact product owner")
    if admission:
        read_v103_admission_basis(data, approval, read, read_bound_file)
    if v104_admission:
        read_v104_admission_basis(data, approval, read, read_bound_file)
        read_v104_closed_basis(data, read, read_bound_file)
    closeout = read(approval["predecessorCloseout"])
    consumed = gate.get("consumedOperation")
    key = ("postV104AdmissionApproval" if v104_admission else "postV104ReuseOfflineApproval" if reuse else "postV104QualificationOfflineApproval" if qualification else "postV103AdmissionApproval" if admission else "postV103SecondaryOfflineApproval" if secondary
           else "postV102ObservedApproval" if observed else "postV102CausalApproval")
    require(data.get(key) == ref
            and data.get("v104PreviewCloseout" if qualification or v104_admission else "v103PreviewCloseout" if admission or secondary else "v102PreviewCloseout") == approval["predecessorCloseout"]
            and (not qualification or closeout.get("status") == "closed_no_complete_human_preview"
                 and closeout["actual"]["secondaryFirstRefusal"] == {"stage": "source_qualification",
                     "category": "source_unavailable", "qualificationEvidence": "valid"})
            and (not (admission or secondary) or closeout.get("status") == "closed_consumed_primary_full_secondary_not_ready")
            and (not observed or data.get("postV102CausalResult") == approval["causalResult"]
                 and read(approval["causalResult"])["productionBehaviorChanged"] is False)
            and approval["scope"] == {"path": scope, "sha256": gate.get("correctionScopeSha256")}
            and read_repository_source_digest(root, scope) == approval["scope"]["sha256"]
            and gate.get("userDecisionPath") == ref["path"]
            and gate.get("userDecisionSha256") == ref["sha256"]
            and type(approval["externalActionsMaximum"]) is int and approval["externalActionsMaximum"] == 0
            and approval["activatesAnyOperation"] is False and approval["finalIndependentReviewRequired"] is True
            and closeout["operationSlotSpent"] is True and closeout["retryAllowed"] is False
            and isinstance(consumed, dict) and consumed.get("retryAllowed") is False
            and consumed == {"runId": closeout["runId"],
                             "authorizationId": closeout["runId"].replace(
                                 "gc-b6b-", "authorization-hpreview-c3b-", 1), "retryAllowed": False}
            and gate.get("spentOperationPlanSha256") == closeout["plan"]["sha256"],
            "post-V102 causal scope or consumed identity mismatch")
    require(all(gate.get(key) == approval[key] for key in ("allowedTestFiles", "allowedHarnessFiles",
                                                           "allowedProductFiles", "allowedGovernanceFiles"))
            and gate.get("entrypoint") == approval["allowedTestFiles"][0]
            and gate.get("contractPolicy") == "none"
            and all(gate.get(key) is False for key in ("installationAllowed", "privateToolImplementationAllowed",
                                                       "automaticTakeoverAllowed"))
            and gate.get("productSourceChangesAllowed") is reuse
            and gate.get("harnessSourceChangesAllowed") is (observed or secondary or admission or qualification or v104_admission)
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS)
            and not any(key in gate for key in ("operationRunId", "operationPlanPath", "standingLocalQualificationAdmission"))
            and "previewStandingAuthority" not in data, "post-V102 scope cannot authorize external effects")
    if admission or v104_admission:
        require(not any(key in gate for key in ("v99SyntheticAdmission", "strictGraphRouting", "diagnosticAdmission",
                                               "previewOperationBinding")),
                "offline successor wiring cannot carry an operation admission")


def read_v107_combined_approval(data, read, read_bound_file):
    ref = data.get("postV107AdmissionApproval", {})
    require(ref == V107_COMBINED_APPROVAL,
            "post-V107 combined approval reference invalid")
    approval = read(ref, "post-V107 combined approval")
    require(approval == {
        "schemaVersion": "navia-hpreview-post-v107-combined-approval/v1",
        "scope": V107_COMBINED_SCOPE,
        "predecessorCloseout": V107_CLOSEOUT,
        "strictSyntheticQualification": V107_STRICT_QUALIFICATION,
        "offlineExternalActionsAllowed": False,
        "activatesAnyOperation": False,
        "conditionalExecutionApproved": True,
        "finalIndependentReviewRequired": True,
    } and all(type(approval[key]) is bool for key in (
        "offlineExternalActionsAllowed", "activatesAnyOperation",
        "conditionalExecutionApproved", "finalIndependentReviewRequired"))
        and data.get("v107PreviewCloseout") == V107_CLOSEOUT
        and data.get("v107StrictQualification") == V107_STRICT_QUALIFICATION,
        "post-V107 exact combined approval mismatch")
    read_bound_file(V107_COMBINED_SCOPE["path"], V107_COMBINED_SCOPE["sha256"], "post-V107 combined scope")
    return ref


def read_v108_combined_approval(data, read, read_bound_file):
    ref = data.get("postV108AdmissionApproval", {})
    require(ref == V108_COMBINED_APPROVAL,
            "post-V108 combined approval reference invalid")
    approval = read(ref, "post-V108 combined approval")
    require(approval == {
        "schemaVersion": "navia-hpreview-post-v108-combined-approval/v1",
        "scope": V108_COMBINED_SCOPE,
        "predecessorCloseout": V108_CLOSEOUT,
        "strictSyntheticQualification": V108_STRICT_QUALIFICATION,
        "operatorRoleMigration": V108_OPERATOR_MIGRATION,
        "offlineExternalActionsAllowed": False,
        "activatesAnyOperation": False,
        "conditionalExecutionApproved": True,
        "finalIndependentReviewRequired": True,
    } and all(type(approval[key]) is bool for key in (
        "offlineExternalActionsAllowed", "activatesAnyOperation",
        "conditionalExecutionApproved", "finalIndependentReviewRequired"))
        and data.get("v108PreviewCloseout") == V108_CLOSEOUT
        and data.get("v108StrictQualification") == V108_STRICT_QUALIFICATION,
        "post-V108 exact combined approval mismatch")
    read_bound_file(V108_COMBINED_SCOPE["path"], V108_COMBINED_SCOPE["sha256"], "post-V108 combined scope")
    return ref


def validate_v108_operator_migration_record(ref, read_bound_file):
    require(ref == V108_OPERATOR_MIGRATION, "post-V108 operator role migration reference invalid")
    migration = read_v79_record(ref, "post-V108 operator role migration", read_bound_file)
    require(migration["schemaVersion"] == "navia-hpreview-operator-role-migration/v1"
            and migration["migrationKind"] == "explicit_role_migration"
            and migration["approvedBy"] == "user"
            and migration["newOperator"] == "ClaudeCode"
            and migration["newOperatorRole"] == V108_OPERATOR_ROLE
            and migration["externalActionsAllowed"] is False
            and migration["stagePass"] is False
            and migration["formalStagePassClaimed"] is False
            and migration["frozenRecordsUnchanged"] is True
            and migration["requiresIndependentReview"] is True
            and migration["invariants"] == list(V108_MIGRATION_INVARIANTS),
            "post-V108 operator role migration invariants invalid")
    return migration


def v108_operator_binding(data):
    require(data.get("postV108OperatorRoleMigration") == V108_OPERATOR_MIGRATION,
            "post-V108 operator role migration reference invalid")
    return {"operatorRole": V108_OPERATOR_ROLE, "operatorRoleMigration": V108_OPERATOR_MIGRATION}


def read_v108_operator_role_migration(data, read, read_bound_file):
    ref = data.get("postV108OperatorRoleMigration", {})
    require(ref == V108_OPERATOR_MIGRATION,
            "post-V108 operator role migration reference invalid")
    migration = validate_v108_operator_migration_record(ref, read_bound_file)
    binding = migration["operatorAttributionBinding"]
    require(binding["rule"] == "operator_field_change_requires_bound_migration_record"
            and binding["requiredFields"] == ["operatorRole", "operatorRoleMigration"]
            and binding["operatorRoleValue"] == V108_OPERATOR_ROLE
            and binding["frozenUserAuthorizationsUnchanged"] == list(V108_FROZEN_USER_AUTHORIZATIONS),
            "post-V108 operator attribution binding invalid")
    decisions = migration["registrationDecisions"]
    require(decisions["gateOwner"] == "ClaudeCode"
            and decisions["gateOwnerFallback"] == "Codex"
            and decisions["allowedProductFiles"] == []
            and decisions["productSourceChangesAllowed"] is False
            and decisions["allowedHarnessFiles"] == list(V108_HARNESS_FILES)
            and decisions["harnessSourceChangesAllowed"] is True
            and decisions["allowedTestFiles"] == list(V108_TEST_FILES)
            and decisions["externalBudgetsRemainZero"] is True
            and decisions["consumedOperationUnchanged"] == {
                "runId": V108_RUN,
                "authorizationId": "authorization-hpreview-c3b-20261211T114235Z",
                "retryAllowed": False}
            and decisions["spentOperationPlanSha256Unchanged"] == V108_PREVIOUS["plan"]["sha256"],
            "post-V108 registration decisions drift from the frozen offline scope")
    review_ref = data.get("postV108OperatorRoleMigrationReview", {})
    require(review_ref == V108_OPERATOR_MIGRATION_REVIEW,
            "post-V108 operator role migration review reference invalid")
    review = read(review_ref, "post-V108 operator role migration scope review")
    require(set(review) == {"schemaVersion", "reviewed", "scope", "independent", "reviewerAgentId", "result",
                            "liveActions", "externalActions", "stagePass", "checks", "conclusion"}
            and review["schemaVersion"] == "navia-hpreview-operator-role-migration-scope-review/v1"
            and review["reviewed"] == V108_OPERATOR_MIGRATION
            and review["scope"] == V108_COMBINED_SCOPE
            and review["independent"] is True
            and isinstance(review["reviewerAgentId"], str) and bool(review["reviewerAgentId"])
            and review["result"] == "OFFLINE_SCOPE_READY"
            and review["liveActions"] is False
            and review["externalActions"] == 0
            and review["stagePass"] is False
            and isinstance(review["checks"], list) and bool(review["checks"])
            and all(set(check) == {"id", "result"} and isinstance(check["id"], str) and bool(check["id"])
                    and check["result"] in ("pass", "not_applicable") for check in review["checks"])
            and isinstance(review["conclusion"], str) and bool(review["conclusion"]),
            "post-V108 operator role migration scope review invalid")
    return migration


def validate_v107_offline_scope(data, gate, root):
    def read_bound_file(path, digest, label):
        raw = read_repository_source_bytes(root, path)
        require(hashlib.sha256(raw).hexdigest() == digest, f"{label} digest mismatch")
        return raw

    def read(ref, label):
        return read_v79_record(ref, label, read_bound_file)

    ref = read_v107_combined_approval(data, read, read_bound_file)
    closed = read(V107_CLOSEOUT, "V107 spent closeout")
    packet = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
    require(gate.get("correctionScopeSha256") == V107_COMBINED_SCOPE["sha256"]
            and gate.get("userDecisionPath") == ref["path"] and gate.get("userDecisionSha256") == ref["sha256"]
            and gate.get("allowedHarnessFiles") == list(V107_HARNESS_FILES)
            and gate.get("allowedTestFiles") == list(V107_TEST_FILES)
            and gate.get("allowedProductFiles") == []
            and gate.get("allowedGovernanceFiles") == [*V107_VALIDATOR_FILES,
                "docs/active/project/design/v3-execution-control.json",
                f"{packet}/stage-control.json", f"{packet}/PAYLOAD_MANIFEST.sha256", ref["path"]]
            and gate.get("entrypoint") == V107_TEST_FILES[0]
            and gate.get("harnessSourceChangesAllowed") is True and gate.get("contractPolicy") == "none"
            and all(gate.get(key) is False for key in ("installationAllowed", "privateToolImplementationAllowed",
                                                       "automaticTakeoverAllowed", "productSourceChangesAllowed"))
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS)
            and not any(key in gate for key in V107_OFFLINE_ACTIVE_FIELDS)
            and not any(key in data for key in V107_OFFLINE_ACTIVE_FIELDS if key != "previewOperationBinding")
            and ("previewOperationBinding" not in data or data["previewOperationBinding"] == V107_LEGACY_PREVIEW_BINDING)
            and ("browserQualificationAdmission" not in gate or (
                isinstance(gate["browserQualificationAdmission"], dict)
                and gate["browserQualificationAdmission"].get("status") == "consumed_qualified"
                and gate["browserQualificationAdmission"].get("dualVideoAllowed") is False))
            and isinstance(data.get("currentAuthorization"), dict)
            and data["currentAuthorization"].get("consumed") is True,
            "post-V107 offline write scope or effect boundary invalid")
    require(closed["operationSlotSpent"] is True and closed["retryAllowed"] is False
            and gate.get("consumedOperation") == {"runId": closed["runId"],
                "authorizationId": closed["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "retryAllowed": False}
            and gate["consumedOperation"]["retryAllowed"] is False
            and gate.get("spentOperationPlanSha256") == closed["plan"]["sha256"],
            "post-V107 offline scope must retain the consumed identity")


def validate_v108_offline_scope(data, gate, root, profile):
    def read_bound_file(path, digest, label):
        raw = read_repository_source_bytes(root, path)
        require(hashlib.sha256(raw).hexdigest() == digest, f"{label} digest mismatch")
        return raw

    key, gate_id, scope, ref = profile
    require(data.get(key) == ref and data.get("v108PreviewCloseout") == V108_CLOSEOUT,
            "post-V108 registration or closeout reference invalid")
    registration = read_v79_record(ref, "post-V108 offline registration", read_bound_file)
    read_bound_file(scope["path"], scope["sha256"], "post-V108 offline workcard")
    closed = read_v79_record(V108_CLOSEOUT, "V108 spent closeout", read_bound_file)
    require(closed["operationSlotSpent"] is True and closed["retryAllowed"] is False
            and gate.get("consumedOperation") == {"runId": closed["runId"],
                "authorizationId": closed["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "retryAllowed": False}
            and gate["consumedOperation"]["retryAllowed"] is False
            and gate.get("spentOperationPlanSha256") == closed["plan"]["sha256"],
            "post-V108 offline scope must retain the consumed identity")
    packet = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
    readonly_fixture = key == "order6ReadonlyFixtureOfflineRegistration"
    runtime_ready = key == "order6RuntimeReadyQualificationOfflineRegistration"
    shared_egress = key == "order6SharedEgressOfflineRegistration"
    identity_wiring = key == ORDER6_IDENTITY_OFFLINE_KEY
    live_wiring = key == ORDER6_REAL_OFFLINE_KEY or identity_wiring
    real_transport_offline = key == "order6RealTransportOfflineRegistration" or shared_egress or live_wiring
    if real_transport_offline:
        prior = data.get("order6RuntimeReadyQualificationCloseout")
        require(isinstance(prior, dict)
                and prior.get("status") == "consumed_local_synthetic_qualification_passed"
                and prior.get("qualificationPassed") is True and prior.get("ownedRootRemoved") is True
                and prior.get("retryAllowed") is False and prior.get("activatesAnyOperation") is False
                and prior.get("result") == registration["syntheticPredecessorResult"]
                and prior.get("debit") == registration["syntheticPredecessorDebit"]
                and (registration["cookieInputAuthorizedForReviewedRunOnly"] is True
                     if live_wiring else registration["cookieInputAuthorized"] is False)
                and registration["activatesAnyOperation"] is False,
                "order-6 real transport offline scope must preserve the spent synthetic result and forbid Cookie authority")
        for name in ("result", "debit"):
            read_bound_file(prior[name]["path"], prior[name]["sha256"], f"Runtime-ready spent {name}")
    if shared_egress or live_wiring:
        prior_offline = data.get("order6SharedEgressOfflineCloseout" if live_wiring
                                 else "order6RealTransportOfflineCloseout")
        outcome = registration["offlinePredecessorResult"]
        require(isinstance(prior_offline, dict) and prior_offline.get("result") == outcome
                and prior_offline.get("activatesAnyOperation") is False,
                "order-6 shared egress must preserve the offline transport closeout")
        read_bound_file(outcome["path"], outcome["sha256"], "order-6 offline transport result")
    if identity_wiring:
        prior_real = registration["realPredecessorCloseout"]
        require(data.get(ORDER6_REAL_CLOSEOUT_KEY) == prior_real,
                "public identity correction must preserve the spent real closeout")
        for name in ("plan", "review", "debit", "result"):
            read_bound_file(prior_real[name]["path"], prior_real[name]["sha256"], f"preceding real {name}")
        require(registration["credentialPredecessorRegistration"] == ORDER6_REAL_REGISTRATION,
                "public identity correction requires the original credential registration")
        original = read_v79_record(ORDER6_REAL_REGISTRATION, "previous credential registration", read_bound_file)
        require(registration["cookieBinding"] == original["cookieBinding"],
                "public identity correction cannot replace the registered credential identity")
    if runtime_ready:
        require(data.get(ORDER6_RUNTIME_STARTUP_CLOSEOUT_KEY) == ORDER6_RUNTIME_STARTUP_CLOSEOUT
                and registration["offlineRuntimeResult"] == ORDER6_RUNTIME_STARTUP_CLOSEOUT["result"]
                and data.get(ORDER6_LOCAL_PREDECESSOR_KEY) == ORDER6_LOCAL_PREDECESSOR
                and data.get(ORDER6_READONLY_CLOSEOUT_KEY) == ORDER6_READONLY_CLOSEOUT,
                "order-6 Runtime-ready scope must preserve both spent qualifications and the offline result")
        outcome = registration["offlineRuntimeResult"]
        read_bound_file(outcome["path"], outcome["sha256"], "order-6 offline Runtime result")
    if key == "order6RuntimeStartupOfflineRegistration":
        prior = data.get("order6ReadonlyFixtureQualificationCloseout")
        require(isinstance(prior, dict)
                and prior.get("status") == "consumed_local_qualification_refused_runtime"
                and prior.get("retryAllowed") is False and prior.get("activatesAnyOperation") is False
                and prior.get("result") == registration["predecessorCloseout"]
                and prior.get("debit") == registration["predecessorDebit"],
                "order-6 Runtime startup scope must preserve the spent readonly-fixture qualification")
        for name in ("result", "debit"):
            read_bound_file(prior[name]["path"], prior[name]["sha256"], f"readonly-fixture spent {name}")
    projection = key == ORDER6_PROJECTION_PROFILE[0]
    runtime_claim = key == ORDER6_CLAIM_PROFILE[0]
    workspace = key == ORDER6_SUPPLEMENT_WORKSPACE_PROFILE[0]
    tree = key == ORDER6_SUPPLEMENT_TREE_PROFILE[0]
    supplement = key == ORDER6_SUPPLEMENT_PROFILE[0] or workspace or tree
    if projection or runtime_claim or supplement:
        authority = registration["standingAuthorization"]
        predecessor = (data.get(ORDER6_WORKSPACE_CLOSEOUT_KEY, {}).get("result") if tree else
                       data.get(ORDER6_SUPPLEMENT_CLOSEOUT_KEY, {}).get("result") if workspace else
                       data.get(ORDER6_PROJECTION_CLOSEOUT_KEY, {}).get("result")
                       if runtime_claim or supplement else ORDER6_IDENTITY_CLOSEOUT["result"])
        authority_key = ORDER6_SUPPLEMENT_AUTHORIZATION_KEY if supplement else "v3StandingAcceptanceAuthorization"
        require(data.get(authority_key) == authority
                and registration["predecessorResult"] == predecessor
                and registration["activatesAnyOperation"] is False
                and type(registration["externalActionsMaximum"]) is int
                and registration["externalActionsMaximum"] == 0,
                "order-6 projection registration must be offline and preserve the spent diagnostic")
        read_bound_file(authority["path"], authority["sha256"], "V3 standing authorization")
        if tree:
            validate_order6_projection_closeout(data, gate, root, supplement=True, workspace=True)
        elif workspace:
            validate_order6_projection_closeout(data, gate, root, supplement=True)
        elif runtime_claim or supplement:
            validate_order6_projection_closeout(data, gate, root)
        else:
            validate_order6_identity_closeout(data, gate, root)
    harness_files = {
        ORDER6_SUPPLEMENT_TREE_PROFILE[0]: [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        ORDER6_SUPPLEMENT_WORKSPACE_PROFILE[0]: [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        ORDER6_SUPPLEMENT_PROFILE[0]: [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        ORDER6_CLAIM_PROFILE[0]: ["scripts/stage_b_b5_3/order6_local_qualification.py"],
        ORDER6_PROJECTION_PROFILE[0]: [
            "scripts/stage_b_b5_3/lib/strict_json.mjs",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
            "scripts/stage_b_b5_3/order6_local_qualification.py",
        ],
        ORDER6_IDENTITY_OFFLINE_KEY: [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        ORDER6_REAL_OFFLINE_KEY: [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        "order6SharedEgressOfflineRegistration": ["scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"],
        "order6RealTransportOfflineRegistration": [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        "order6RuntimeReadyQualificationOfflineRegistration": [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        "order6RuntimeStartupOfflineRegistration": [
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        "order6ReadonlyFixtureOfflineRegistration": [
            "scripts/stage_b_b5_3/lib/extension_fixture.mjs",
            "scripts/stage_b_b5_3/order6_local_qualification.py",
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
        ],
        "postV108Order6ControllerOfflineRegistration": ["scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"],
        "postV108Order6LocalQualificationOfflineRegistration": [
            "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
            "scripts/stage_b_b5_3/order6_local_qualification.py",
        ],
    }.get(key, [])
    require(gate.get("id") == gate_id and gate.get("correctionScopeSha256") == scope["sha256"]
            and gate.get("userDecisionPath") == ref["path"] and gate.get("userDecisionSha256") == ref["sha256"]
            and gate.get("allowedHarnessFiles") == registration.get("allowedHarnessFiles", []) == harness_files
            and gate.get("harnessSourceChangesAllowed") is bool(harness_files)
            and gate.get("allowedTestFiles") == registration["allowedTestFiles"]
            and gate.get("allowedProductFiles") == registration["allowedProductFiles"]
            and gate.get("allowedGovernanceFiles") == [*V107_VALIDATOR_FILES,
                "docs/active/project/design/v3-execution-control.json",
                f"{packet}/stage-control.json", f"{packet}/PAYLOAD_MANIFEST.sha256", ref["path"],
                *(["docs/active/project/design/v3-next-goal.md"] if readonly_fixture else [])]
            and gate.get("entrypoint") == registration["allowedTestFiles"][0]
            and gate.get("productSourceChangesAllowed") is (
                not (readonly_fixture or runtime_ready or real_transport_offline or projection or runtime_claim or supplement))
            and gate.get("contractPolicy") == "none"
            and all(gate.get(key) is False for key in ("installationAllowed", "privateToolImplementationAllowed",
                                                       "automaticTakeoverAllowed"))
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS)
            and not any(key in gate for key in V108_OFFLINE_ACTIVE_FIELDS)
            and not any(key in data for key in V108_OFFLINE_ACTIVE_FIELDS if key != "previewOperationBinding")
            and ("previewOperationBinding" not in data or data["previewOperationBinding"] == V107_LEGACY_PREVIEW_BINDING)
            and all("browserQualificationAdmission" not in row or (
                isinstance(row["browserQualificationAdmission"], dict)
                and row["browserQualificationAdmission"].get("status") == "consumed_qualified"
                and row["browserQualificationAdmission"].get("dualVideoAllowed") is False) for row in (gate, data))
            and isinstance(data.get("currentAuthorization"), dict)
            and data["currentAuthorization"].get("consumed") is True,
            "post-V108 offline write scope or effect boundary invalid")


def gate_owner_is_bound(data: dict, gate: dict, root: Path) -> bool:
    """Bounded owner acceptance: Codex always, ClaudeCode only under a bound migration record."""
    owner = gate.get("owner")
    if owner == "Codex":
        return True
    if owner != "ClaudeCode" or data.get("postV108OperatorRoleMigration") != V108_OPERATOR_MIGRATION \
            or data.get("postV108OperatorRoleMigrationReview") != V108_OPERATOR_MIGRATION_REVIEW:
        return False

    def read_bound_file(path, digest, label):
        raw = read_repository_source_bytes(root, path)
        require(hashlib.sha256(raw).hexdigest() == digest, f"{label} digest mismatch")
        return raw

    try:
        validate_v108_operator_migration_record(V108_OPERATOR_MIGRATION, read_bound_file)
        review = read_v79_record(V108_OPERATOR_MIGRATION_REVIEW,
                                 "post-V108 operator role migration scope review", read_bound_file)
        if review.get("result") != "OFFLINE_SCOPE_READY" or review.get("reviewed") != V108_OPERATOR_MIGRATION:
            return False
    except (ValueError, OSError):
        return False
    return True


def validate_v109_successor_pin_proof(data: dict, read, root: Path) -> None:
    """Bind the ordinal-45 execution pin proof to the executable closure on disk.

    The proof is accepted only when its declared build facts equal the build this
    successor reproduced from the current sources, its closure topology equals
    the historical V108 closure, and its execution pin digest equals the digest
    of the sixty-four executable sources as they exist right now. A drifted
    source is refused.
    """
    ref = data.get("v108SnapshotPinProof", {})
    require(isinstance(ref, dict) and set(ref) == {"path", "sha256"}
            and ref["path"] == V108_SNAPSHOT_PIN_PROOF_PATH and v79_digest(ref["sha256"]),
            "post-V108 successor execution pin proof reference invalid")
    proof = read(ref, "post-V108 successor execution pin proof")
    review_ref = proof.get("buildReview", {})
    require(isinstance(review_ref, dict) and set(review_ref) == {"path", "sha256"}
            and isinstance(review_ref["path"], str) and bool(review_ref["path"])
            and v79_digest(review_ref["sha256"]),
            "post-V108 successor build review reference invalid")
    review = read(review_ref, "post-V108 successor build review")
    build_facts = review.get("build", {})
    reproduction = build_facts.get("rebuildReproduction", {})
    require(review.get("schemaVersion") == "navia-hpreview-v108-build-review/v1"
            and review.get("scope") == V108_COMBINED_APPROVAL
            and review.get("independent") is True and review.get("result") == "OFFLINE_BUILD_READY"
            and review.get("liveActions") is False
            and review_ref != V108_BUILD_REVIEW
            and isinstance(review.get("sourcePins"), dict) and bool(review["sourcePins"])
            and all(hashlib.sha256(read_repository_source_bytes(root, path)).hexdigest() == digest
                    for path, digest in review["sourcePins"].items())
            and isinstance(reproduction, dict) and reproduction.get("reproduced") is True
            and reproduction.get("rebuiltFileCount") == build_facts.get("extensionFileCount")
            and reproduction.get("rebuiltManifestSha256") == build_facts.get("extensionManifestSha256")
            and reproduction.get("rebuiltBackgroundJsSha256") == build_facts.get("backgroundJsSha256"),
            "post-V108 successor build review is not a reproduced build of the current sources")
    freeze = read(V108_SOURCE_FREEZE, "post-V108 source freeze")
    build = {"extensionFileCount": build_facts["extensionFileCount"],
             "extensionManifestSha256": build_facts["extensionManifestSha256"],
             "backgroundJsSha256": build_facts["backgroundJsSha256"]}
    reviewed = {V100_REVIEW_ONLY_TEST: hashlib.sha256(
        read_repository_source_bytes(root, V100_REVIEW_ONLY_TEST)).hexdigest()}
    read_v100_snapshot_pin_proof(data, read, build, reviewed, version="v108")
    current = {path: hashlib.sha256(read_repository_source_bytes(root, path)).hexdigest()
               for path in freeze["sourcePins"]}
    require(len(current) == proof["sourcePinCount"]
            and hashlib.sha256(json.dumps(current, sort_keys=True, separators=(",", ":"),
                                          ensure_ascii=False).encode("utf-8")).hexdigest()
            == proof["executionPinsSha256"],
            "post-V108 successor execution pin proof does not match the current executable closure")


def validate_v109_successor_offline_scope(data: dict, gate: dict, root: Path) -> None:
    def read_bound_file(path, digest, label):
        raw = read_repository_source_bytes(root, path)
        require(hashlib.sha256(raw).hexdigest() == digest, f"{label} digest mismatch")
        return raw

    def read(ref, label):
        return read_v79_record(ref, label, read_bound_file)

    key, gate_id, scope, ref = V108_SUCCESSOR_PROFILE
    require(data.get(key) == ref and data.get("v108PreviewCloseout") == V108_CLOSEOUT,
            "post-V108 successor registration or closeout reference invalid")
    registration = read(ref, "post-V108 successor offline registration")
    require(registration == {
        "schemaVersion": "navia-hpreview-post-v108-successor-offline-registration/v1",
        "scope": V108_COMBINED_SCOPE,
        "combinedApproval": V108_COMBINED_APPROVAL,
        "operatorRoleMigration": V108_OPERATOR_MIGRATION,
        "predecessorCloseout": V108_CLOSEOUT,
        "operatorRole": V108_OPERATOR_ROLE,
        "allowedProductFiles": [],
        "allowedHarnessFiles": list(V108_HARNESS_FILES),
        "allowedTestFiles": list(V108_TEST_FILES),
        "allowedGovernanceFiles": list(V108_GOVERNANCE_FILES),
        "productSourceChangesAllowed": False,
        "harnessSourceChangesAllowed": True,
        "testFixtureChangesAllowed": True,
        "externalActionsMaximum": 0,
        "activatesAnyOperation": False,
        "contractPolicy": "none",
    }, "post-V108 successor registration record mismatch")
    read_bound_file(scope["path"], scope["sha256"], "post-V108 successor offline scope")
    read_bound_file(V108_COMBINED_APPROVAL["path"], V108_COMBINED_APPROVAL["sha256"], "post-V108 combined approval")
    read_v108_operator_role_migration(data, read, read_bound_file)
    require(data.get("v108StrictQualification") == V108_STRICT_QUALIFICATION
            and data.get("v107StrictQualification") == V108_STRICT_QUALIFICATION,
            "post-V108 successor offline scope must reuse the strict synthetic qualification unchanged")
    authorization = data.get("currentAuthorization", {})
    require(isinstance(authorization, dict) and authorization.get("consumed") is True,
            "post-V108 successor offline scope must retain the consumed authorization")
    validate_v109_successor_pin_proof(data, read, root)
    closed = read(V108_CLOSEOUT, "V108 spent closeout")
    require(closed["operationSlotSpent"] is True and closed["retryAllowed"] is False
            and closed["localSlotSpent"] is True
            and gate.get("consumedOperation") == {"runId": closed["runId"],
                "authorizationId": closed["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "retryAllowed": False}
            and gate.get("spentOperationPlanSha256") == closed["plan"]["sha256"],
            "post-V108 successor scope must retain the consumed identity")
    require(gate.get("id") == gate_id
            and gate.get("owner") == "ClaudeCode"
            and gate.get("correctionScope") == scope["path"]
            and gate.get("correctionScopeSha256") == scope["sha256"]
            and gate.get("userDecisionPath") == ref["path"]
            and gate.get("userDecisionSha256") == ref["sha256"]
            and gate.get("allowedHarnessFiles") == list(V108_HARNESS_FILES)
            and gate.get("harnessSourceChangesAllowed") is True
            and gate.get("allowedTestFiles") == list(V108_TEST_FILES)
            and gate.get("testFixtureChangesAllowed") is True
            and gate.get("allowedProductFiles") == []
            and gate.get("productSourceChangesAllowed") is False
            and gate.get("allowedGovernanceFiles") == list(V108_GOVERNANCE_FILES)
            and gate.get("contractPolicy") == "none"
            and gate.get("entrypoint") in V108_TEST_FILES,
            "post-V108 successor offline write scope invalid")
    require(all(gate.get(key) is False for key in ("installationAllowed", "privateToolImplementationAllowed",
                "automaticTakeoverAllowed", "visibleActionAllowed", "semanticReviewAllowed", "fullGatesAllowed"))
            and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS)
            and not any(key in gate for key in V108_OFFLINE_ACTIVE_FIELDS)
            and "postV108StaticAdmission" not in gate
            and not any(key in data for key in V108_OFFLINE_ACTIVE_FIELDS)
            and "postV108StaticAdmission" not in data,
            "post-V108 successor offline effect boundary invalid")


def validate_stage_c_scoped_correction(data: dict, gate: dict, root: Path) -> None:
    require(data.get("coordinate", {}).get("stage") == "Stage C"
            and data.get("coordinate", {}).get("state") == "offline_scoped_correction",
            "scoped correction coordinate invalid")
    require(gate.get("kind") == "codex_scoped_offline_correction"
            and gate_owner_is_bound(data, gate, root)
            and gate.get("status") == "offline_scoped_correction",
            "scoped correction owner or gate invalid")
    relative = gate.get("correctionScope")
    expected_flags = {
        "requiresExplicitUserAuthorization": False,
        "requiresNewUserAuthorization": False,
        "implementationAllowed": True,
        "testFixtureChangesAllowed": True,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": relative in {ROUTE_A_DISPLAY_SCOPE, ROUTE_A_DISPLAY_ADMISSION_SCOPE,
                                             ROUTE_A_IMAGE_PRIVACY_SCOPE, ROUTE_A_V64_MAPPING_SCOPE,
                                             POST_V74_SUCCESSOR_OFFLINE_SCOPE,
                                             ROUTE_A_V65_AUTHORITY_SCOPE, ROUTE_A_V65_EPOCH_SCOPE,
                                             ORDER6_PROJECTION_PROFILE[2]["path"], ORDER6_CLAIM_PROFILE[2]["path"],
                                             ORDER6_SUPPLEMENT_PROFILE[2]["path"],
                                             ORDER6_SUPPLEMENT_WORKSPACE_PROFILE[2]["path"],
                                             ORDER6_SUPPLEMENT_TREE_PROFILE[2]["path"]},
        "localSyntheticTestsAllowed": True,
    }
    for field, expected in expected_flags.items():
        require(type(gate.get(field)) is type(expected) and gate[field] == expected,
                f"scoped correction gate {field} invalid")
    if relative == V98_LAYOUT_SCOPE["path"]:
        validate_v98_layout_offline_scope(data, gate, root)
        return
    if relative == V99_FINISH_SCOPE:
        validate_v99_finish_offline_scope(data, gate, root)
        return
    if relative == V99_B_SCOPE:
        validate_v99_b_offline_scope(data, gate, root)
        return
    if relative == V100_SCOPE:
        validate_v100_offline_scope(data, gate, root)
        return
    if relative in (V101_SCOPE, V101_ADMISSION_SCOPE):
        validate_v101_offline_scope(data, gate, root)
        return
    if relative == V107_COMBINED_SCOPE["path"]:
        validate_v107_offline_scope(data, gate, root)
        return
    if relative == V108_COMBINED_SCOPE["path"]:
        validate_v109_successor_offline_scope(data, gate, root)
        return
    for profile in V108_OFFLINE_PROFILES:
        if relative == profile[2]["path"]:
            validate_v108_offline_scope(data, gate, root, profile)
            return
    if relative in (V102_CAUSAL_SCOPE, V102_OBSERVED_SCOPE, V103_SECONDARY_SCOPE, V103_ADMISSION_SCOPE,
                    V104_QUALIFICATION_SCOPE, V104_REUSE_SCOPE, V104_ADMISSION_SCOPE):
        validate_v102_causal_scope(data, gate, root)
        return
    authorization = data.get("currentAuthorization", {})
    consumed = gate.get("consumedOperation", {})
    if relative in POST_V74_OFFLINE_SCOPES:
        authorization = data.get("activePreflightSuccessorAuthorization", {})
        closed = data.get("v74DualPreviewCloseout", {})
        require(authorization.get("status") == "completed_budget_spent"
                and authorization.get("planSha256") == closed.get("planSha256")
                and authorization.get("planSha256") == gate.get("spentOperationPlanSha256")
                and authorization.get("runId") == closed.get("runId")
                and closed.get("operationSlotSpent") is True and closed.get("retryAllowed") is False,
                "Post-V74 correction requires the latest spent operation")
    require(authorization.get("consumed") is True
            and isinstance(authorization.get("runId"), str) and authorization["runId"]
            and consumed.get("runId") == authorization.get("runId")
            and consumed.get("authorizationId") == authorization.get("authorizationId")
            and consumed.get("retryAllowed") is False,
            "scoped correction must retain the consumed operation identity")
    if relative == STAGE_C_PREVIEW_OPERATION_SCOPE:
        require(gate.get("productSourceChangesAllowed") is False,
                "preview operation correction cannot change product source")
    elif relative == STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE:
        require(gate.get("productSourceChangesAllowed") is False
                and gate.get("harnessSourceChangesAllowed") is True
                and gate.get("testFixtureChangesAllowed") is True
                and gate.get("localSyntheticTestsAllowed") is True
                and gate.get("fullGatesAllowed") is False
                and gate.get("claudeDispatchAllowed") is False,
                "H-PREVIEW diagnostic implementation permissions invalid")
    elif relative == STAGE_C_HPREVIEW_FINALIZATION_SCOPE:
        require(gate.get("productSourceChangesAllowed") is False,
                "H-PREVIEW finalization cannot change product source")
    require(gate.get("contractPolicy") == "none"
            and all(type(gate.get(field)) is int and gate[field] == 0 for field in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                "retryBudget", "reserveBudget"))
            and gate.get("installationAllowed") is False,
            "scoped correction external-action or contract boundary invalid")
    require(relative in {STAGE_C_CORRECTION_SCOPE, STAGE_C_PREVIEW_OPERATION_SCOPE,
                         STAGE_C_HPREVIEW_FINALIZATION_SCOPE,
                         STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE, HPREVIEW_ASYNC_SCOPE,
                         HPREVIEW_DELEGATED_SCOPE, HPREVIEW_FRESH_SCOPE, HPREVIEW_HANDOFF_FRESH_SCOPE, ROUTE_A_SCOPE,
                         ROUTE_A_CUSTODY_SCOPE, ROUTE_A_GRAPH_SCOPE, ROUTE_A_MAPPING_SCOPE, ROUTE_A_DISPLAY_SCOPE,
                         ROUTE_A_DISPLAY_ADMISSION_SCOPE, ROUTE_A_IMAGE_PRIVACY_SCOPE, ROUTE_A_V64_MAPPING_SCOPE,
                         ROUTE_A_V65_AUTHORITY_SCOPE, ROUTE_A_V65_EPOCH_SCOPE, ROUTE_A_V66_BUILD_SCOPE,
                         ROUTE_A_V67_AUDIO_SCOPE, ROUTE_A_V67_ADMISSION_SCOPE, ROUTE_A_V68_OFFLINE_SCOPE,
                         "docs/active/project/design/gc-stage-c-visual-workspace/282-hpreview-cookie-admission-offline-scope.json", *HPREVIEW_OFFLINE_SCOPES},
            "scoped correction manifest path invalid")
    manifest = root / relative
    require(manifest.is_file() and not manifest.is_symlink()
            and hashlib.sha256(manifest.read_bytes()).hexdigest() == gate.get("correctionScopeSha256"),
            "scoped correction manifest digest invalid")
    scope = json.loads(manifest.read_text(encoding="utf-8"))
    if relative == ROUTE_A_V68_OFFLINE_SCOPE:
        require(gate.get("correctionScopeSha256") == ROUTE_A_V68_OFFLINE_SCOPE_SHA256
                and gate.get("scopeReviewPath") == ROUTE_A_V68_OFFLINE_REVIEW
                and gate.get("scopeReviewSha256") == ROUTE_A_V68_OFFLINE_REVIEW_SHA256
                and read_repository_source_digest(root, ROUTE_A_V68_OFFLINE_REVIEW) == ROUTE_A_V68_OFFLINE_REVIEW_SHA256,
                "v68 exact offline proposal or independent review drift")
        review = json.loads((root / ROUTE_A_V68_OFFLINE_REVIEW).read_bytes())
        window = dict(scope["standingWindow"])
        starts_used = window.pop("actualStartsUsed")
        basis_run = scope["consumedRunId"]
        evidence = "docs/active/project/evidence/v3_media_companion/v3-completion/"
        prior_files = {
            "planSha256": "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v67-reviewed.json",
            "terminalSha256": f"{evidence}hpreview-{basis_run}/preview-terminal.json",
            "controllerSha256": f"{evidence}hpreview-controller-{basis_run}/controller-exit.json",
            "closeoutSha256": "docs/active/project/design/stage-c-route-a-v67-execution-no-go.json",
        }
        require(all(read_repository_source_digest(root, filename) == scope["priorEvidence"][field]
                    for field, filename in prior_files.items()),
                "v68 consumed predecessor evidence drift")
        harness_files = list(scope["proposedHarnessBaselinePins"]) + scope["proposedDiagnosticFilesRequiredAbsentAtBaseline"]
        if "metadataCopyGuardAddendum" in gate:
            require(gate["metadataCopyGuardAddendum"] == V68_COPY_GUARD_ADDENDUM
                    and read_repository_source_digest(root, V68_COPY_GUARD_ADDENDUM["path"]) == V68_COPY_GUARD_ADDENDUM["sha256"]
                    and read_repository_source_digest(root, V68_COPY_GUARD_ADDENDUM["reviewPath"]) == V68_COPY_GUARD_ADDENDUM["reviewSha256"],
                    "v68 exact one-file copy guard addendum invalid")
            harness_files.append("apps/chrome-extension/e2e/lib/v3WpBVisibleSession/visionProvider.mjs")
        require(review.get("independent") is True
                and review.get("result") == "READY_TO_REQUEST_EXACT_OFFLINE_REGISTRATION"
                and review.get("scope") == {"path": relative, "sha256": ROUTE_A_V68_OFFLINE_SCOPE_SHA256}
                and review.get("liveActions") is False and review.get("diagnosticLaunchAuthorized") is False
                and review.get("candidateLaunchAuthorized") is False
                and read_repository_source_digest(root, review["workcard"]["path"]) == review["workcard"]["sha256"]
                and scope.get("activeRealRunsAllowed") is False
                and consumed == {"runId": scope["consumedRunId"],
                                 "authorizationId": scope["consumedAuthorizationId"], "retryAllowed": False}
                and gate.get("standingWindow") == window and gate.get("standingRunStartsUsed") == starts_used
                and gate.get("allowedProductFiles") == scope["allowedProductFiles"] == []
                and gate.get("allowedHarnessFiles") == harness_files
                and gate.get("allowedGovernanceFiles") == list(scope["proposedGovernanceBaselinePins"])
                and gate.get("harnessSourceChangesAllowed") is True
                and gate.get("productSourceChangesAllowed") is False
                and gate.get("privateToolImplementationAllowed") is False
                and all(type(gate.get(key)) is int and gate[key] == value == 0
                        for key, value in scope["offlineBudget"].items())
                and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                                   "operationPlanPath", "operationReviewPath", "graphDelegation",
                                                   "diagnosticAdmission")),
                "v68 exact offline paths, consumed operation, or budget invalid")
    elif relative in {ROUTE_A_GRAPH_SCOPE, ROUTE_A_MAPPING_SCOPE, ROUTE_A_DISPLAY_SCOPE,
                    ROUTE_A_DISPLAY_ADMISSION_SCOPE, ROUTE_A_IMAGE_PRIVACY_SCOPE, ROUTE_A_V64_MAPPING_SCOPE,
                    ROUTE_A_V65_AUTHORITY_SCOPE, ROUTE_A_V65_EPOCH_SCOPE, ROUTE_A_V66_BUILD_SCOPE,
                    ROUTE_A_V67_AUDIO_SCOPE, ROUTE_A_V67_ADMISSION_SCOPE}:
        expected_digest = {
            ROUTE_A_GRAPH_SCOPE: ROUTE_A_GRAPH_SCOPE_SHA256, ROUTE_A_MAPPING_SCOPE: ROUTE_A_MAPPING_SCOPE_SHA256,
            ROUTE_A_DISPLAY_SCOPE: ROUTE_A_DISPLAY_SCOPE_SHA256,
            ROUTE_A_DISPLAY_ADMISSION_SCOPE: ROUTE_A_DISPLAY_ADMISSION_SCOPE_SHA256,
            ROUTE_A_IMAGE_PRIVACY_SCOPE: ROUTE_A_IMAGE_PRIVACY_SCOPE_SHA256,
            ROUTE_A_V64_MAPPING_SCOPE: ROUTE_A_V64_MAPPING_SCOPE_SHA256,
            ROUTE_A_V65_AUTHORITY_SCOPE: ROUTE_A_V65_AUTHORITY_SCOPE_SHA256,
            ROUTE_A_V65_EPOCH_SCOPE: ROUTE_A_V65_EPOCH_SCOPE_SHA256,
            ROUTE_A_V66_BUILD_SCOPE: ROUTE_A_V66_BUILD_SCOPE_SHA256,
            ROUTE_A_V67_AUDIO_SCOPE: ROUTE_A_V67_AUDIO_SCOPE_SHA256,
            ROUTE_A_V67_ADMISSION_SCOPE: ROUTE_A_V67_ADMISSION_SCOPE_SHA256,
        }[relative]
        require(gate.get("correctionScopeSha256") == expected_digest
                and scope["activeRealRunsAllowed"] is False
                and scope["consumedRunId"] == consumed.get("runId")
                and all(gate.get(key) == scope[key] for key in (
                    "allowedHarnessFiles", "allowedProductFiles", "allowedGovernanceFiles", "standingWindow"))
                and gate.get("harnessSourceChangesAllowed") is (relative != ROUTE_A_V67_AUDIO_SCOPE)
                and gate.get("productSourceChangesAllowed") is (relative in {
                    ROUTE_A_GRAPH_SCOPE, ROUTE_A_MAPPING_SCOPE, ROUTE_A_V64_MAPPING_SCOPE,
                    ROUTE_A_V65_EPOCH_SCOPE, ROUTE_A_V67_AUDIO_SCOPE})
                and gate.get("privateToolImplementationAllowed") is False
                and all(type(gate.get(key)) is int and gate[key] == 0
                        for key in ("runtimeMaximum", "publicMetadataRequestsMaximum"))
                and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                                   "operationPlanPath", "operationReviewPath", "graphDelegation")),
                "Route A offline scope or action boundary invalid")
        if relative == ROUTE_A_V67_AUDIO_SCOPE:
            require(all(read_repository_source_digest(root, path) == digest
                        for path, digest in scope["protectedOwnerPins"].items()),
                    "v67 frozen proof owner or refusal catalog drifted")
    elif relative == ROUTE_A_CUSTODY_SCOPE:
        workpack = root / scope["workpack"]
        require(gate.get("correctionScopeSha256") == ROUTE_A_CUSTODY_SCOPE_SHA256
                and gate.get("userDecisionPath") == ROUTE_A_CUSTODY_SCOPE
                and gate.get("userDecisionSha256") == ROUTE_A_CUSTODY_SCOPE_SHA256
                and workpack.is_file() and not workpack.is_symlink()
                and hashlib.sha256(workpack.read_bytes()).hexdigest() == scope["workpackSha256"]
                and scope["consumedRunId"] == consumed.get("runId")
                and scope["freshRunAuthorized"] is False
                and gate.get("allowedHarnessFiles") == scope["allowedHarnessFiles"]
                and gate.get("allowedGovernanceFiles") == scope["allowedGovernanceFiles"]
                and gate.get("harnessSourceChangesAllowed") is True
                and gate.get("productSourceChangesAllowed") is False
                and gate.get("privateToolImplementationAllowed") is False
                and all(type(gate.get(key)) is int and gate[key] == 0
                        for key in ("runtimeMaximum", "publicMetadataRequestsMaximum"))
                and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                                   "operationPlanPath", "operationReviewPath", "graphDelegation")),
                "Route A browser custody offline scope or action boundary invalid")
    elif relative == ROUTE_A_SCOPE:
        decision = root / ROUTE_A_APPROVAL
        require(gate.get("correctionScopeSha256") == ROUTE_A_SCOPE_SHA256
                and gate.get("userDecisionPath") == ROUTE_A_APPROVAL
                and gate.get("userDecisionSha256") == ROUTE_A_APPROVAL_SHA256
                and decision.is_file() and not decision.is_symlink()
                and hashlib.sha256(decision.read_bytes()).hexdigest() == ROUTE_A_APPROVAL_SHA256,
                "Route A exact offline approval binding invalid")
        approval = json.loads(decision.read_bytes())
        require(approval.get("proposalSha256") == ROUTE_A_SCOPE_SHA256
                and approval.get("activationApplied") is False
                and scope.get("consumedOperation") == consumed.get("runId")
                and gate.get("allowedHarnessFiles") == list(scope["baselineSourcePins"])
                and gate.get("allowedGovernanceFiles") == scope["governanceRecordPaths"]
                and gate.get("harnessSourceChangesAllowed") is True
                and gate.get("productSourceChangesAllowed") is False
                and gate.get("privateToolImplementationAllowed") is False
                and all(type(gate.get(key)) is int and gate[key] == 0
                        for key in ("runtimeMaximum", "publicMetadataRequestsMaximum"))
                and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                                   "operationPlanPath", "operationReviewPath", "graphDelegation")),
                "Route A offline scope or action boundary invalid")
    elif relative == "docs/active/project/design/gc-stage-c-visual-workspace/282-hpreview-cookie-admission-offline-scope.json":
        direction = root / "docs/active/project/design/gc-stage-c-visual-workspace/283-hpreview-cookie-admission-user-direction.json"
        require(gate.get("correctionScopeSha256") == "a5d03646748d1946d0804c0bb26e4ea3305307c46e2ed612b7b1cf3d31be178d"
                and gate.get("scopeReviewPath") == "docs/active/project/design/gc-stage-c-visual-workspace/283-hpreview-cookie-admission-user-direction.json"
                and gate.get("scopeReviewSha256") == "28cb47197b62ecfc1a76c4b02a22d11a787bfe5b531990b34f90d833275d66f9"
                and direction.is_file() and not direction.is_symlink()
                and hashlib.sha256(direction.read_bytes()).hexdigest() == gate["scopeReviewSha256"]
                and gate.get("harnessSourceChangesAllowed") is True
                and gate.get("productSourceChangesAllowed") is False
                and gate.get("privateToolImplementationAllowed") is False
                and type(gate.get("runtimeMaximum")) is int and gate["runtimeMaximum"] == 0
                and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                                   "operationPlanPath", "operationReviewPath")),
                "H-PREVIEW pre-claim launch input offline scope invalid")
    elif relative in (HPREVIEW_DELEGATED_SCOPE, HPREVIEW_FRESH_SCOPE, HPREVIEW_HANDOFF_FRESH_SCOPE):
        digest, approval_path, approval_digest = {
            HPREVIEW_DELEGATED_SCOPE: (HPREVIEW_DELEGATED_SHA256, HPREVIEW_DELEGATED_APPROVAL, HPREVIEW_DELEGATED_APPROVAL_SHA256),
            HPREVIEW_FRESH_SCOPE: (HPREVIEW_FRESH_SCOPE_SHA256, HPREVIEW_FRESH_APPROVAL, HPREVIEW_FRESH_APPROVAL_SHA256),
            HPREVIEW_HANDOFF_FRESH_SCOPE: (HPREVIEW_HANDOFF_FRESH_SCOPE_SHA256, HPREVIEW_HANDOFF_FRESH_APPROVAL,
                                         HPREVIEW_HANDOFF_FRESH_APPROVAL_SHA256),
        }[relative]
        approval = root / approval_path
        require(gate.get("correctionScopeSha256") == digest
                and gate.get("scopeReviewPath") == approval_path
                and gate.get("scopeReviewSha256") == approval_digest
                and approval.is_file() and not approval.is_symlink()
                and hashlib.sha256(approval.read_bytes()).hexdigest() == approval_digest
                and gate.get("harnessSourceChangesAllowed") is True
                and gate.get("productSourceChangesAllowed") is False
                and gate.get("privateToolImplementationAllowed") is False
                and type(gate.get("runtimeMaximum")) is int and gate["runtimeMaximum"] == 0
                and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                                   "operationPlanPath", "operationReviewPath")),
                "H-PREVIEW delegated offline scope or authority invalid")
    elif relative == HPREVIEW_ASYNC_SCOPE:
        approval = root / HPREVIEW_ASYNC_APPROVAL
        require(gate.get("correctionScopeSha256") == HPREVIEW_ASYNC_SHA256
                and gate.get("scopeReviewPath") == HPREVIEW_ASYNC_APPROVAL
                and approval.is_file() and not approval.is_symlink()
                and hashlib.sha256(approval.read_bytes()).hexdigest() == gate.get("scopeReviewSha256")
                and json.loads(approval.read_bytes()).get("scopeSha256") == HPREVIEW_ASYNC_SHA256
                and json.loads(approval.read_bytes()).get("decision") == "USER_APPROVED_274_OFFLINE_THEN_ONE_FRESH_RUN"
                and gate.get("harnessSourceChangesAllowed") is True
                and gate.get("productSourceChangesAllowed") is False
                and gate.get("privateToolImplementationAllowed") is False
                and type(gate.get("runtimeMaximum")) is int and gate["runtimeMaximum"] == 0
                and not any(key in gate for key in ("operationRunId", "operationAuthorizationId",
                                                   "operationPlanPath", "operationReviewPath")),
                "H-PREVIEW async offline scope or authority invalid")
    elif relative in HPREVIEW_OFFLINE_SCOPES:
        validate_hpreview_delivery_scope(scope, gate, root)
    elif relative == STAGE_C_PREVIEW_OPERATION_SCOPE:
        require(gate.get("productSourceChangesAllowed") is False,
                "preview operation correction cannot change product source")
        validate_stage_c_preview_operation_scope(scope, root)
        validate_pending_preview_plan_binding(gate, data, root)
    elif relative == STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE:
        validate_stage_c_hpreview_permission_diagnostic_scope(scope, root)
        consumed = scope["gateBinding"]["consumedOperation"]
        authorization = data.get("currentAuthorization", {})
        require(gate.get("consumedOperation") == consumed
                and authorization.get("consumed") is True
                and authorization.get("runId") == consumed["runId"]
                and authorization.get("authorizationId") == consumed["authorizationId"],
                "H-PREVIEW diagnostic consumed operation binding invalid")
        review_path = "docs/active/project/design/gc-stage-c-visual-workspace/"
        review_path += "245-v52-permission-diagnostic-independent-review-2026-12-04.json"
        review_file = root / review_path
        require(gate.get("scopeReviewPath") == review_path
                and review_file.is_file() and not review_file.is_symlink()
                and hashlib.sha256(review_file.read_bytes()).hexdigest() == gate.get("scopeReviewSha256"),
                "H-PREVIEW diagnostic scope review binding invalid")
        review = json.loads(review_file.read_text(encoding="utf-8"))
        require(review.get("independent") is True
                and review.get("reviewer", {}).get("role") == "independent_noncontributor"
                and review.get("result") == "SCOPE_REVIEW_READY"
                and review.get("scope") == relative
                and review.get("scopeSha256") == gate.get("correctionScopeSha256")
                and review.get("workcardSha256") == scope.get("workcardSha256")
                and review.get("liveActions") is False
                and review.get("implementationExecuted") is False
                and review.get("stagePass") is False,
                "H-PREVIEW diagnostic independent scope review invalid")
    elif relative == STAGE_C_HPREVIEW_FINALIZATION_SCOPE:
        validate_stage_c_hpreview_finalization_scope(scope, root)
    else:
        validate_stage_c_correction_scope(scope, root)


def read_spent_order6_qualification(data, key, prior, read_record):
    require(data.get(key) == prior, "order-6 qualification must preserve the spent predecessor")
    plan = read_record(prior["plan"], prior["plan"]["path"], 256 * 1024)
    review = read_record(prior["review"], prior["review"]["path"], 16 * 1024)
    debit = read_record(prior["debit"], prior["debit"]["path"], 4096)
    result = read_record(prior["result"], prior["result"]["path"], 32 * 1024)
    require(debit == {
        "schemaVersion": "navia-order6-local-debit/v1",
        "runId": prior["runId"], "planSha256": prior["plan"]["sha256"],
        "syntheticChromiumStartsMaximum": 1,
    } and type(debit["syntheticChromiumStartsMaximum"]) is int
            and plan["runId"] == prior["runId"] and review["plan"] == prior["plan"]
            and result["runId"] == prior["runId"] and result["planSha256"] == prior["plan"]["sha256"]
            and result["debitSha256"] == prior["debit"]["sha256"]
            and result["qualificationPassed"] is False and result["retryPerformed"] is False,
            "order-6 qualification predecessor debit or result invalid")
    return plan


def require_unused_order6_debit(data, root, prefix, closeout_key):
    require(closeout_key not in data, "order-6 qualification is already closed")
    try:
        (root / f"{prefix}-debit.json").lstat()
    except FileNotFoundError:
        pass
    else:
        raise ValueError("order-6 qualification debit path is already occupied")


def validate_order6_qualification_lineage(data, root, gate_id, read_record):
    prefix, _, closeout_key = ORDER6_QUALIFICATION_RECORDS[gate_id]
    require_unused_order6_debit(data, root, prefix, closeout_key)
    if gate_id != ORDER6_LOCAL_GATE_ID:
        read_spent_order6_qualification(data, ORDER6_LOCAL_PREDECESSOR_KEY, ORDER6_LOCAL_PREDECESSOR, read_record)
    if gate_id == ORDER6_RUNTIME_READY_GATE_ID:
        prior = read_spent_order6_qualification(data, ORDER6_READONLY_CLOSEOUT_KEY, ORDER6_READONLY_CLOSEOUT,
                                               read_record)
        require(data.get(ORDER6_RUNTIME_STARTUP_CLOSEOUT_KEY) == ORDER6_RUNTIME_STARTUP_CLOSEOUT,
                "order-6 Runtime-ready qualification must preserve the offline Runtime closeout")
        ref = ORDER6_RUNTIME_STARTUP_CLOSEOUT["result"]
        evidence = read_record(ref, ref["path"], 32 * 1024)
        return prior, evidence
    return None


def validate_runtime_ready_source_pins(pins, lineage):
    previous_plan, evidence = lineage
    previous_pins = previous_plan["sourcePins"]
    runtime_file = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/order6_diagnostic.py"
    allowed_changes = {ORDER6_LOCAL_SUPERVISOR, "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
                       runtime_file, *V107_VALIDATOR_FILES}
    require(isinstance(pins, dict) and len(previous_pins) == 358 and pins.keys() == previous_pins.keys()
            and all(path in allowed_changes or digest == previous_pins[path] for path, digest in pins.items())
            and pins[runtime_file] == evidence["review"]["reviewedSha256"][runtime_file],
            "order-6 Runtime-ready source pins differ from the approved predecessor delta")


def read_order6_record(root, ref, path, maximum):
    require(isinstance(ref, dict) and set(ref) == {"path", "sha256"} and ref["path"] == path
            and v79_digest(ref["sha256"]), "order-6 reference invalid")
    file = root / path
    require(file.resolve(strict=True) == file and file.is_file(), "order-6 record path invalid")
    with file.open("rb") as stream:
        raw = stream.read(maximum + 1)
    require(len(raw) <= maximum and hashlib.sha256(raw).hexdigest() == ref["sha256"],
            "order-6 record size or digest invalid")
    return parse_standing_json(raw, "order-6 admission record")


def validate_order6_identity_closeout(data, gate, root):
    closeout = ORDER6_IDENTITY_CLOSEOUT
    require(data.get(ORDER6_IDENTITY_CLOSEOUT_KEY) == closeout,
            "order-6 public identity spent closeout invalid")
    if gate.get("id") == ORDER6_IDENTITY_CLOSEOUT_GATE_ID:
        require(gate.get("status") == "offline_design_required"
                and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS),
                "order-6 public identity closeout must be offline with zero effects")
    for name, maximum in (("plan", 128 * 1024), ("review", 16 * 1024), ("debit", 4096), ("result", 32 * 1024)):
        ref = closeout[name]
        read_order6_record(root, ref, ref["path"], maximum)


def validate_order6_projection_closeout(data, gate, root, *, supplement=False, workspace=False, tree=False):
    closeout_key = ORDER6_SUPPLEMENT_CLOSEOUT_KEY if supplement else ORDER6_PROJECTION_CLOSEOUT_KEY
    closeout_gate = ORDER6_SUPPLEMENT_CLOSEOUT_GATE_ID if supplement else ORDER6_PROJECTION_CLOSEOUT_GATE_ID
    prefix = ORDER6_SUPPLEMENT_LIVE_PREFIX if supplement else ORDER6_PROJECTION_LIVE_PREFIX
    registration_ref = ORDER6_SUPPLEMENT_LIVE_REGISTRATION if supplement else ORDER6_PROJECTION_LIVE_REGISTRATION
    if workspace:
        require(supplement, "workspace closeout must use supplemental allowance")
        closeout_key, closeout_gate = ORDER6_WORKSPACE_CLOSEOUT_KEY, ORDER6_WORKSPACE_CLOSEOUT_GATE_ID
        prefix, registration_ref = ORDER6_WORKSPACE_LIVE_PREFIX, ORDER6_WORKSPACE_LIVE_REGISTRATION
    if tree:
        require(supplement and not workspace, "tree closeout must use its supplemental slot")
        closeout_key, closeout_gate = ORDER6_TREE_CLOSEOUT_KEY, ORDER6_TREE_CLOSEOUT_GATE_ID
        prefix, registration_ref = ORDER6_TREE_LIVE_PREFIX, ORDER6_TREE_LIVE_REGISTRATION
    authority_key = ORDER6_SUPPLEMENT_AUTHORIZATION_KEY if supplement else "v3StandingAcceptanceAuthorization"
    package_id = "order6TransportDiagnosticSupplement" if supplement else "order6TransportDiagnostic"
    closed = data.get(closeout_key)
    require(isinstance(closed, dict)
            and set(closed) == {"runId", "plan", "review", "debit", "result", "activatesAnyOperation"}
            and closed["activatesAnyOperation"] is False,
            "order-6 projection closeout references invalid")
    if gate.get("id") == closeout_gate:
        require(gate.get("status") == "offline_design_required"
                and all(type(gate.get(key)) is int and gate[key] == 0 for key in V99_B_EFFECT_KEYS),
                "order-6 projection closeout must have zero effects")
    def read(name, limit):
        return read_order6_record(root, closed[name], f"{prefix}-{name}.json", limit)
    plan, review, result = read("plan", 128 * 1024), read("review", 16 * 1024), read("result", 32 * 1024)
    supervisor = result["supervisorResult"]
    require(plan["runId"] == result["runId"] == closed["runId"]
            and plan["registration"] == registration_ref
            and result["schemaVersion"] == "navia-order6-real-transport-closeout/v1"
            and review["plan"] == closed["plan"] and review["independent"] is True and review["result"] == "READY"
            and result["planSha256"] == closed["plan"]["sha256"]
            and result["reviewSha256"] == closed["review"]["sha256"]
            and type(result["supervisorExitCode"]) is int
            and supervisor["schemaVersion"] == "navia-order6-real-transport-supervisor-result/v1"
            and result["dualPreviewDelivered"] is False
            and result["retryPerformed"] is False and result["activatesAnyOperation"] is False,
            "order-6 projection terminal result or reviewed plan mismatch")
    if closed["debit"] is None:
        require(result["debitSha256"] is None and supervisor.get("debited") is not True
                and not os.path.lexists(root / f"{prefix}-debit.json"),
                "order-6 projection has a possible reservation that cannot be cleared")
        return
    debit = read("debit", 4096)
    require(debit == {
        "schemaVersion": "navia-order6-real-transport-debit/v2", "runId": closed["runId"],
        "planSha256": closed["plan"]["sha256"], "order6AttemptsMaximum": 1,
        "standingAuthorizationSha256": data[authority_key]["sha256"],
        "packageId": package_id, "reservedEffects": order6_real_effect_budget(),
    } and type(debit["order6AttemptsMaximum"]) is int
            and all(type(value) is int for value in debit["reservedEffects"].values())
            and result["debitSha256"] == closed["debit"]["sha256"]
            and supervisor.get("runId") == closed["runId"],
            "order-6 projection debit or standing reservation mismatch")


def validate_order6_local_qualification(data: dict, gate: dict, root: Path) -> None:
    """Validate the reviewed one-shot synthetic Chromium plan, without effects."""
    gate_id = gate.get("id")
    require(gate_id in ORDER6_QUALIFICATION_REFS, "order-6 local qualification gate profile invalid")
    refs = ORDER6_QUALIFICATION_REFS[gate_id]
    prefix, registration_ref, _ = ORDER6_QUALIFICATION_RECORDS[gate_id]
    require(gate.get("entrypoint") == ORDER6_LOCAL_SUPERVISOR
            and gate.get("requiresNewUserAuthorization") is False
            and gate.get("qualificationExecutor", "Codex") == "Codex"
            and gate.get("contractPolicy") == "none"
            and all(gate.get(key) is False for key in (
                "implementationAllowed", "visibleActionAllowed", "semanticReviewAllowed", "fullGatesAllowed",
                "productSourceChangesAllowed", "harnessSourceChangesAllowed", "testFixtureChangesAllowed",
                "localSyntheticTestsAllowed", "privateToolImplementationAllowed", "installationAllowed",
                "claudeDispatchAllowed", "automaticTakeoverAllowed"))
            and all(type(gate.get(key)) is int and gate[key] == int(key == "syntheticHeadlessBrowserMaximum")
                    for key in V99_B_EFFECT_KEYS)
            and not any(key in gate for key in (*V108_OFFLINE_ACTIVE_FIELDS, "correctionScope",
                        "correctionScopeSha256", "userDecisionPath", "userDecisionSha256", "allowedHarnessFiles",
                        "allowedProductFiles", "allowedTestFiles", "allowedGovernanceFiles"))
            and not any(key in data for key in V108_OFFLINE_ACTIVE_FIELDS if key != "previewOperationBinding")
            and data.get("previewOperationBinding", V107_LEGACY_PREVIEW_BINDING) == V107_LEGACY_PREVIEW_BINDING
            and isinstance(data.get("currentAuthorization"), dict)
            and data["currentAuthorization"].get("consumed") is True
            and all("browserQualificationAdmission" not in row or (
                isinstance(row["browserQualificationAdmission"], dict)
                and row["browserQualificationAdmission"].get("status") == "consumed_qualified"
                and row["browserQualificationAdmission"].get("dualVideoAllowed") is False) for row in (gate, data)),
            "order-6 local qualification authority invalid")

    def read_record(ref, path, maximum):
        return read_order6_record(root, ref, path, maximum)

    require(data.get("v108PreviewCloseout") == V108_CLOSEOUT, "order-6 local qualification lacks V108 closeout")
    closed = read_record(V108_CLOSEOUT, V108_CLOSEOUT["path"], 32 * 1024)
    require(closed["operationSlotSpent"] is True and closed["retryAllowed"] is False
            and gate.get("consumedOperation") == {
                "runId": closed["runId"],
                "authorizationId": closed["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "retryAllowed": False}
            and gate.get("spentOperationPlanSha256") == closed["plan"]["sha256"],
            "order-6 local qualification must retain the spent V108 identity")
    lineage = validate_order6_qualification_lineage(data, root, gate_id, read_record)
    plan_ref = gate.get(refs[0])
    plan = read_record(plan_ref, f"{prefix}-plan.json", 256 * 1024)
    review = read_record(gate.get(refs[1]), f"{prefix}-review.json", 16 * 1024)
    require(set(review) == {"schemaVersion", "plan", "independent", "reviewerAgentId", "result",
                           "externalActionsMaximum"}
            and review["schemaVersion"] == "navia-order6-local-qualification-review/v1"
            and review["plan"] == plan_ref and review["independent"] is True
            and isinstance(review["reviewerAgentId"], str) and bool(review["reviewerAgentId"].strip())
            and review["result"] == "READY"
            and type(review["externalActionsMaximum"]) is int and review["externalActionsMaximum"] == 0,
            "order-6 local qualification independent review invalid")
    require(set(plan) == {"schemaVersion", "runId", "deadlineUtc", "sourcePins", "browserPath", "browserSha256",
                          "browserBytes", "ytDlpPath", "ytDlpSha256", "pythonPath", "nodePath", "registration"}
            and plan["schemaVersion"] == "navia-order6-local-qualification-plan/v1"
            and isinstance(plan["runId"], str) and re.fullmatch(r"[A-Za-z0-9_-]{1,96}", plan["runId"])
            and plan["runId"] not in {closed["runId"], ORDER6_LOCAL_PREDECESSOR["runId"],
                                      ORDER6_READONLY_CLOSEOUT["runId"]}
            and plan["registration"] == registration_ref
            and type(plan["browserBytes"]) is int and plan["browserBytes"] == 278568152
            and plan["browserSha256"] == "2d18db9d8608b052b6a552ee00ec1e830f93692e928b65ecc67d693bd33fe801"
            and v79_digest(plan["ytDlpSha256"])
            and all(isinstance(plan[key], str) and PurePosixPath(plan[key]).is_absolute()
                    and "\x00" not in plan[key] for key in ("browserPath", "ytDlpPath", "pythonPath", "nodePath")),
            "order-6 local qualification plan invalid")
    require(0 < (post_v74_preview_deadline(plan["deadlineUtc"]) - utc_now()).total_seconds() <= 900,
            "order-6 local qualification deadline outside the launch window")
    registration = read_record(registration_ref, registration_ref["path"], 16 * 1024)
    workcard = registration["scope"]
    require(read_repository_source_digest(root, workcard["path"]) == workcard["sha256"],
            "order-6 local qualification workcard drift")

    pins = plan["sourcePins"]
    if lineage is not None:
        validate_runtime_ready_source_pins(pins, lineage)
    validate_order6_source_closure(pins, root)


def validate_order6_source_closure(pins, root):
    extension = "apps/chrome-extension/chrome-mv3-unpacked"
    runtime = "services/local-runtime/navia_runtime"
    required = {ORDER6_LOCAL_SUPERVISOR, "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs",
                f"{runtime}/modules/media_companion/acquisition/order6_diagnostic.py",
                f"{extension}/manifest.json", f"{extension}/background.js", *V107_VALIDATOR_FILES}
    required.update(f"scripts/stage_b_b5_3/lib/{name}.mjs" for name in (
        "browser_launch", "extension_fixture", "execution_closure", "owned_chrome",
        "preflight_runtime", "process_ownership", "preview_operation_custody", "registry", "strict_json",
    ))
    require(isinstance(pins, dict) and required <= pins.keys(), "order-6 local qualification missing required source pins")
    for relative, digest in pins.items():
        require(relative.startswith(("scripts/", "apps/chrome-extension/", f"{runtime}/"))
                and all(part and not part.startswith(".") for part in relative.split("/"))
                and "\\" not in relative and "\x00" not in relative and v79_digest(digest)
                and read_repository_source_digest(root, relative) == digest,
                "order-6 local qualification source pin drift")
    runtime_non_source = {"node_modules", "__pycache__", ".git", ".venv", "venv", ".pytest_cache", ".mypy_cache"}

    def raise_walk_error(error):
        raise error

    for tree, extension_tree in ((extension, True), (runtime, False)):
        for directory, subdirs, files in os.walk(root / tree, onerror=raise_walk_error):
            if not extension_tree:
                subdirs[:] = [name for name in subdirs if name not in runtime_non_source]
            for name in (*subdirs, *files):
                member = Path(directory) / name
                require(not member.is_symlink(), "order-6 local qualification source tree contains a symlink")
            for name in files:
                if extension_tree or name.endswith(".py"):
                    relative = (Path(directory) / name).relative_to(root).as_posix()
                    require(relative in pins, "order-6 local qualification source closure incomplete")


def order6_real_effect_budget():
    return {key: int(key in ORDER6_REAL_NONZERO_EFFECTS) for key in V99_B_EFFECT_KEYS}


def validate_order6_real_plan(plan, registration, prior_plan, spent_run_ids,
                             registration_ref=ORDER6_REAL_REGISTRATION, *, authorization_expiry=None):
    tool_fields = ("browserPath", "browserSha256", "browserBytes", "ytDlpPath", "ytDlpSha256",
                   "pythonPath", "nodePath")
    require(set(plan) == {"schemaVersion", "runId", "deadlineUtc", "sourcePins", "registration",
                          "cookiePathSha256", "cookieBinding", "egressPolicy", *tool_fields}
            and plan["schemaVersion"] == "navia-order6-real-transport-plan/v1"
            and isinstance(plan["runId"], str) and re.fullmatch(r"[A-Za-z0-9_-]{1,96}", plan["runId"])
            and plan["runId"] not in spent_run_ids
            and plan["registration"] == registration_ref
            and plan["egressPolicy"] == registration["egressPolicy"] == "shared-runtime-downloader-app-only/v1"
            and plan["cookieBinding"] == registration["cookieBinding"]
            and plan["cookiePathSha256"] == registration["cookieBinding"]["pathSha256"]
            and all(type(plan[key]) is type(prior_plan[key]) and plan[key] == prior_plan[key]
                    for key in tool_fields),
            "order-6 real plan, Cookie identity, egress policy or reviewed tools invalid")
    require(0 < (post_v74_preview_deadline(plan["deadlineUtc"]) - utc_now()).total_seconds() <= 900,
            "order-6 real diagnostic deadline outside the launch window")
    if registration_ref in (ORDER6_PROJECTION_LIVE_REGISTRATION, ORDER6_SUPPLEMENT_LIVE_REGISTRATION,
                             ORDER6_WORKSPACE_LIVE_REGISTRATION, ORDER6_TREE_LIVE_REGISTRATION):
        require(authorization_expiry is not None
                and post_v74_preview_deadline(plan["deadlineUtc"]) <= authorization_expiry,
                "order-6 projection diagnostic deadline exceeds standing authorization")
    pins = plan["sourcePins"]
    previous = prior_plan["sourcePins"]
    allowed_delta = {*registration["allowedHarnessFiles"], *V107_VALIDATOR_FILES}
    require(isinstance(pins, dict) and len(previous) == 358 and pins.keys() == previous.keys()
            and all(path in allowed_delta or digest == previous[path] for path, digest in pins.items()),
            "order-6 real source pins differ from the approved predecessor delta")
    if registration_ref == ORDER6_IDENTITY_REGISTRATION:
        identity_owner = "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"
        require(pins[identity_owner] != previous[identity_owner],
                "order-6 public identity cannot replay the unchanged real diagnostic")
    if registration_ref in (ORDER6_PROJECTION_LIVE_REGISTRATION, ORDER6_SUPPLEMENT_LIVE_REGISTRATION,
                             ORDER6_WORKSPACE_LIVE_REGISTRATION, ORDER6_TREE_LIVE_REGISTRATION):
        require(all(path in pins and pins[path] != previous[path] for path in registration["allowedHarnessFiles"]),
                "order-6 projection live requires the finalized correction, not the spent build")


def read_spent_order6_real_predecessor(data, registration, read_record):
    prior = registration["realPredecessorCloseout"]
    require(data.get(ORDER6_REAL_CLOSEOUT_KEY) == prior
            and prior["status"] == "consumed_real_diagnostic_identity_refused"
            and prior["ownedRootRemoved"] is True and prior["realTransportReached"] is False
            and prior["retryAllowed"] is False and prior["activatesAnyOperation"] is False,
            "order-6 public identity lost the spent real closeout")
    plan = read_record(prior["plan"], f"{ORDER6_REAL_PREFIX}-plan.json", 256 * 1024)
    review = read_record(prior["review"], f"{ORDER6_REAL_PREFIX}-review.json", 16 * 1024)
    debit = read_record(prior["debit"], f"{ORDER6_REAL_PREFIX}-debit.json", 4096)
    result = read_record(prior["result"], f"{ORDER6_REAL_PREFIX}-result.json", 32 * 1024)
    require(plan["runId"] == prior["runId"] == result["runId"]
            and plan["registration"] == registration["credentialPredecessorRegistration"] == ORDER6_REAL_REGISTRATION
            and plan["cookieBinding"] == registration["cookieBinding"]
            and review["plan"] == prior["plan"]
            and debit == {"schemaVersion": "navia-order6-real-transport-debit/v1", "runId": prior["runId"],
                          "planSha256": prior["plan"]["sha256"], "order6AttemptsMaximum": 1}
            and type(debit["order6AttemptsMaximum"]) is int
            and result["planSha256"] == prior["plan"]["sha256"]
            and result["reviewSha256"] == prior["review"]["sha256"]
            and result["debitSha256"] == prior["debit"]["sha256"]
            and result["supervisorResult"]["debited"] is True
            and result["supervisorResult"]["ownedRootRemoved"] is True
            and result["supervisorResult"]["operation"]["publicIdentityOutcome"] == "identity_refused"
            and result["realTransportReached"] is False and result["retryPerformed"] is False,
            "order-6 public identity predecessor plan, debit or terminal result invalid")
    return plan


def validate_order6_real_diagnostic(data, gate, root):
    budget = order6_real_effect_budget()
    profile = ORDER6_REAL_PROFILES.get(gate.get("id"))
    require(profile is not None
            and gate.get("kind") == gate.get("status") == ORDER6_REAL_STATUS
            and data.get("coordinate", {}).get("stage") == "Stage C"
            and gate.get("owner") == "Codex" and gate.get("entrypoint") == ORDER6_LOCAL_SUPERVISOR
            and gate.get("contractPolicy") == "none"
            and all(gate.get(key) is False for key in ORDER6_REAL_DISABLED_FLAGS)
            and all(type(gate.get(key)) is int and gate[key] == value for key, value in budget.items())
            and not any(key in gate for key in (*V108_OFFLINE_ACTIVE_FIELDS, "correctionScope",
                        "correctionScopeSha256", "userDecisionPath", "userDecisionSha256", "allowedHarnessFiles",
                        "allowedProductFiles", "allowedTestFiles", "allowedGovernanceFiles"))
            and not any(key in data for key in V108_OFFLINE_ACTIVE_FIELDS if key != "previewOperationBinding")
            and data.get("previewOperationBinding", V107_LEGACY_PREVIEW_BINDING) == V107_LEGACY_PREVIEW_BINDING
            and isinstance(data.get("currentAuthorization"), dict)
            and data["currentAuthorization"].get("consumed") is True
            and all("browserQualificationAdmission" not in row or (
                isinstance(row["browserQualificationAdmission"], dict)
                and row["browserQualificationAdmission"].get("status") == "consumed_qualified"
                and row["browserQualificationAdmission"].get("dualVideoAllowed") is False) for row in (gate, data)),
            "order-6 real diagnostic authority invalid")
    prefix, refs, scope, registration_ref, closeout_key = profile
    require_unused_order6_debit(data, root, prefix, closeout_key)

    def read_record(ref, path, maximum):
        return read_order6_record(root, ref, path, maximum)

    registration = read_record(registration_ref, registration_ref["path"], 16 * 1024)
    require(registration["scope"] == scope
            and read_repository_source_digest(root, scope["path"]) == scope["sha256"]
            and registration["cookieInputAuthorizedForReviewedRunOnly"] is True
            and registration["finalIndependentReviewRequired"] is True
            and registration["activatesAnyOperation"] is False
            and registration["futureEffectBudget"] == budget,
            "order-6 real diagnostic registration or approved counters invalid")
    require(data.get("v108PreviewCloseout") == V108_CLOSEOUT, "order-6 real diagnostic lacks V108 closeout")
    closed = read_record(V108_CLOSEOUT, V108_CLOSEOUT["path"], 32 * 1024)
    require(closed["operationSlotSpent"] is True and closed["retryAllowed"] is False
            and gate.get("consumedOperation") == {
                "runId": closed["runId"],
                "authorizationId": closed["runId"].replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "retryAllowed": False}
            and gate.get("spentOperationPlanSha256") == closed["plan"]["sha256"],
            "order-6 real diagnostic must retain the spent V108 identity")
    read_spent_order6_qualification(data, ORDER6_LOCAL_PREDECESSOR_KEY, ORDER6_LOCAL_PREDECESSOR, read_record)
    read_spent_order6_qualification(data, ORDER6_READONLY_CLOSEOUT_KEY, ORDER6_READONLY_CLOSEOUT, read_record)
    require(data.get(ORDER6_RUNTIME_STARTUP_CLOSEOUT_KEY) == ORDER6_RUNTIME_STARTUP_CLOSEOUT,
            "order-6 real diagnostic lost the offline Runtime closeout")
    offline_ref = registration["offlinePredecessorResult"]
    offline = data.get("order6SharedEgressOfflineCloseout")
    require(isinstance(offline, dict) and offline.get("result") == offline_ref
            and offline.get("status") == "offline_verified_real_admission_missing"
            and offline.get("activatesAnyOperation") is False,
            "order-6 real diagnostic lost the offline shared egress closeout")
    read_record(offline_ref, offline_ref["path"], 32 * 1024)
    prior = data.get("order6RuntimeReadyQualificationCloseout")
    result_ref = registration["syntheticPredecessorResult"]
    debit_ref = registration["syntheticPredecessorDebit"]
    result = read_record(result_ref, f"{ORDER6_RUNTIME_READY_PREFIX}-result.json", 32 * 1024)
    prior_plan_ref = {"path": f"{ORDER6_RUNTIME_READY_PREFIX}-plan.json", "sha256": result["planSha256"]}
    prior_review_ref = {"path": f"{ORDER6_RUNTIME_READY_PREFIX}-review.json", "sha256": result["reviewSha256"]}
    require(prior == {
        "status": "consumed_local_synthetic_qualification_passed", "runId": result["runId"],
        "result": result_ref, "debit": debit_ref, "plan": prior_plan_ref, "review": prior_review_ref,
        "qualificationPassed": True, "ownedRootRemoved": True, "retryAllowed": False,
        "activatesAnyOperation": False,
    } and result["qualificationPassed"] is True and result["retryPerformed"] is False,
            "order-6 real diagnostic lost the spent successful qualification closeout")
    prior_plan = read_record(prior_plan_ref, prior_plan_ref["path"], 256 * 1024)
    prior_review = read_record(prior_review_ref, prior_review_ref["path"], 16 * 1024)
    debit = read_record(debit_ref, f"{ORDER6_RUNTIME_READY_PREFIX}-debit.json", 4096)
    require(prior_plan["runId"] == result["runId"] and prior_review["plan"] == prior_plan_ref
            and result["debitSha256"] == debit_ref["sha256"]
            and debit == {"schemaVersion": "navia-order6-local-debit/v1", "runId": result["runId"],
                          "planSha256": prior_plan_ref["sha256"], "syntheticChromiumStartsMaximum": 1}
            and type(debit["syntheticChromiumStartsMaximum"]) is int,
            "order-6 real diagnostic synthetic predecessor debit invalid")
    authorization_expiry = None
    spent_ids = {closed["runId"], result["runId"], ORDER6_LOCAL_PREDECESSOR["runId"],
                 ORDER6_READONLY_CLOSEOUT["runId"]}
    if gate["id"] == ORDER6_IDENTITY_GATE_ID:
        prior_plan = read_spent_order6_real_predecessor(data, registration, read_record)
        spent_ids.add(prior_plan["runId"])
    if gate["id"] == ORDER6_PROJECTION_LIVE_GATE_ID:
        validate_order6_identity_closeout(data, gate, root)
        authority = registration["standingAuthorization"]
        require(data.get("v3StandingAcceptanceAuthorization") == authority,
                "order-6 projection must bind the standing authorization")
        offline = ORDER6_PROJECTION_PROFILE[3]
        require(registration["offlinePredecessorRegistration"] == offline,
                "order-6 projection must bind the matching offline approval")
        read_record(offline, offline["path"], 16 * 1024)
        standing = read_record(authority, authority["path"], 16 * 1024)
        authorization_expiry = post_v74_preview_deadline(standing["effectiveExpiryUtcCeiling"])
        require(standing["validationPackages"]["order6TransportDiagnostic"] ==
                {"maximumStarts": 1, "providerRequestsMaximum": 0, "graphRequestsMaximum": 0, "retryBudget": 0}
                and standing["activatesAnyOperation"] is False
                and utc_now() < authorization_expiry,
                "order-6 projection standing allowance or expiry invalid")
        predecessor = read_record(ORDER6_IDENTITY_REGISTRATION, ORDER6_IDENTITY_REGISTRATION["path"], 16 * 1024)
        closure = ORDER6_IDENTITY_CLOSEOUT
        prior_plan = read_record(closure["plan"], closure["plan"]["path"], 256 * 1024)
        require(registration["credentialPredecessorRegistration"] == ORDER6_IDENTITY_REGISTRATION
                and prior_plan["registration"] == ORDER6_IDENTITY_REGISTRATION
                and prior_plan["runId"] == closure["runId"]
                and registration["cookieBinding"] == predecessor["cookieBinding"] == prior_plan["cookieBinding"],
                "order-6 projection must preserve the exact spent credential binding")
        spent_ids.update((closure["runId"], data[ORDER6_REAL_CLOSEOUT_KEY]["runId"]))
    supplemental_slots = {
        ORDER6_SUPPLEMENT_LIVE_GATE_ID: (1, ORDER6_SUPPLEMENT_PROFILE[3]),
        ORDER6_WORKSPACE_LIVE_GATE_ID: (2, ORDER6_SUPPLEMENT_WORKSPACE_PROFILE[3]),
        ORDER6_TREE_LIVE_GATE_ID: (3, ORDER6_SUPPLEMENT_TREE_PROFILE[3]),
    }
    if gate["id"] in supplemental_slots:
        ordinal, offline = supplemental_slots[gate["id"]]
        validate_order6_projection_closeout(data, gate, root)
        authority_ref = registration["standingAuthorization"]
        require(data.get(ORDER6_SUPPLEMENT_AUTHORIZATION_KEY) == authority_ref
                and registration["slotOrdinal"] == ordinal
                and type(registration["slotOrdinal"]) is int
                and registration["offlinePredecessorRegistration"] == offline,
                "order-6 supplemental slot or authorization binding invalid")
        authority = read_record(authority_ref, authority_ref["path"], 16 * 1024)
        require(authority["parentAuthorization"] == data.get("v3StandingAcceptanceAuthorization")
                and authority["predecessor"] == data[ORDER6_PROJECTION_CLOSEOUT_KEY]["result"]
                and authority["firstCorrection"] == data.get("order6RuntimeClaimOfflineResult")
                and type(authority["maximumAdditionalStarts"]) is int and authority["maximumAdditionalStarts"] == 5
                and authority["slotOrdinals"] == [1, 2, 3, 4, 5]
                and authority["packageId"] == "order6TransportDiagnosticSupplement"
                and authority["perStartEffects"] == budget and authority["serialOnly"] is True
                and authority["activatesAnyOperation"] is False,
                "order-6 supplemental allowance or immutable predecessor invalid")
        authorization_expiry = post_v74_preview_deadline(authority["effectiveExpiryUtcCeiling"])
        correction = authority["firstCorrection"]
        read_record(correction, correction["path"], 16 * 1024)
        read_record(offline, offline["path"], 16 * 1024)
        require(not any(os.path.lexists(root / f"{_PREVIEW_DESIGN}/242-hpreview-order6-supplement-{n:02}-live-debit.json")
                        for n in range(ordinal, 16)),
                "order-6 supplemental slot cannot supersede a debit at its slot or later")
        baseline = ORDER6_PROJECTION_LIVE_REGISTRATION
        closure = data[ORDER6_PROJECTION_CLOSEOUT_KEY]
        if ordinal >= 2:
            validate_order6_projection_closeout(data, gate, root, supplement=True)
            baseline = ORDER6_SUPPLEMENT_LIVE_REGISTRATION
            closure = data[ORDER6_SUPPLEMENT_CLOSEOUT_KEY]
        if ordinal == 3:
            validate_order6_projection_closeout(data, gate, root, supplement=True, workspace=True)
            baseline = ORDER6_WORKSPACE_LIVE_REGISTRATION
            closure = data[ORDER6_WORKSPACE_CLOSEOUT_KEY]
            spent_ids.add(data[ORDER6_SUPPLEMENT_CLOSEOUT_KEY]["runId"])
        if ordinal >= 2:
            require(registration["previousResult"] == closure["result"] and closure["debit"] is not None,
                    "order-6 supplemental candidate must preserve the spent predecessor slot")
            earlier = read_record(closure["result"], closure["result"]["path"], 32 * 1024)
            old = earlier["supervisorResult"]
            op = old["operation"]
            require(earlier["realTransportReached"] is False and old["ownedRootRemoved"] is True
                    and old["ownedNamespaceEmpty"] is True and old["ownedMountUnmounted"] is True
                    and op["phase"] == "workspace" and op["effects"]["cookieReadAttempts"] == 0,
                    "order-6 workspace candidate requires the closed pre-read refusal")
            if ordinal == 3:
                require(op.get("workspaceOutcome") == "isolation_unproved",
                        "order-6 tree correction must follow the attributed isolation refusal")
        credential = registration["credentialPredecessorRegistration"]
        original = read_record(baseline, baseline["path"], 16 * 1024)
        prior_plan = read_record(closure["plan"], closure["plan"]["path"], 128 * 1024)
        require(credential == baseline
                and registration["cookieBinding"] == original["cookieBinding"] == prior_plan["cookieBinding"],
                "order-6 supplemental credential binding drift")
        spent_ids.update((closure["runId"], data[ORDER6_PROJECTION_CLOSEOUT_KEY]["runId"],
                          ORDER6_IDENTITY_CLOSEOUT["runId"], data[ORDER6_REAL_CLOSEOUT_KEY]["runId"]))
    plan_key, review_key = refs
    plan_ref = gate.get(plan_key)
    plan = read_record(plan_ref, f"{prefix}-plan.json", 256 * 1024)
    review = read_record(gate.get(review_key), f"{prefix}-review.json", 16 * 1024)
    require(set(review) == {"schemaVersion", "plan", "independent", "reviewerAgentId", "result",
                           "externalActionsMaximum"}
            and review["schemaVersion"] == "navia-order6-real-transport-review/v1"
            and review["plan"] == plan_ref and review["independent"] is True
            and isinstance(review["reviewerAgentId"], str) and bool(review["reviewerAgentId"].strip())
            and review["result"] == "READY"
            and type(review["externalActionsMaximum"]) is int and review["externalActionsMaximum"] == 0,
            "order-6 real diagnostic independent review invalid")
    validate_order6_real_plan(plan, registration, prior_plan, spent_ids, registration_ref,
                              authorization_expiry=authorization_expiry)
    validate_order6_source_closure(plan["sourcePins"], root)


def validate_stage_c_offline_qualification(data: dict, gate: dict, root: Path) -> None:
    require(data.get("coordinate", {}).get("stage") == "Stage C", "qualification must remain in Stage C")
    require(gate.get("kind") == "offline_qualification" and gate.get("owner") == "Codex",
            "qualification owner invalid")
    if gate.get("id") in ORDER6_QUALIFICATION_REFS:
        validate_order6_local_qualification(data, gate, root)
        return
    correction = gate.get("testCorrectionScope") is not None
    for field in ("implementationAllowed", "visibleActionAllowed", "semanticReviewAllowed"):
        require(gate.get(field) is False, f"qualification must forbid {field}")
    require(gate.get("fullGatesAllowed") is (not correction), "qualification full gate missing")
    if correction:
        relative = "docs/active/project/design/gc-stage-c-visual-workspace/242-qualification-test-isolation-correction.json"
        require(gate.get("testCorrectionScope") == relative, "qualification test correction scope invalid")
        file = root / relative
        require(file.is_file() and not file.is_symlink()
                and hashlib.sha256(file.read_bytes()).hexdigest() == gate.get("testCorrectionScopeSha256"),
                "qualification test correction scope drift")
        scope = json.loads(file.read_text())
        require(scope.get("schemaVersion") == "navia-qualification-test-correction/v1"
                and scope.get("owner") == "Codex" and scope.get("allowedFiles") == [
            "scripts/stage_b_b5_3/test/action_ledger.node-test.mjs",
            "scripts/test_verify_gc_b6b_source_proof_policy.py",
            "scripts/test_verify_v3_execution_control.py",
            "scripts/test_verify_v3_execution_control_current_fixture.py",
            "scripts/qualification_historical_d1_fixture.py",
            "scripts/verify_v3_execution_control.py",
            "scripts/tests/test_verify_v3_stage_packet.py",
            "docs/active/project/design/v3-execution-control.json",
            "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json",
            "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/PAYLOAD_MANIFEST.sha256",
            "docs/active/project/design/gc-stage-c-visual-workspace/242-qualification-test-isolation-correction.json",
            "docs/active/project/design/gc-stage-c-visual-workspace/242-test-isolation-source-ready-corrective-2026-12-01.json"], "qualification test correction files invalid")
        for key, expected in (("productSourceChangesAllowed", False), ("guardOrConftestChangesAllowed", False),
                              ("fullGatesAllowed", False), ("providerRequestsMaximum", 0), ("cookieReadsMaximum", 0),
                              ("browserMaximum", 0), ("mediaTasksMaximum", 0), ("sourceFreezeMustRemainUnchanged", True)):
            require(type(scope.get(key)) is type(expected) and scope[key] == expected, "qualification test correction limits invalid")
        require(gate.get("testFixtureChangesAllowed") is True and gate.get("productSourceChangesAllowed") is False
                and gate.get("qualificationExecutor") == "Codex"
                and gate.get("claudeDispatchAllowed") is False, "qualification test correction permissions invalid")
    else:
        executor = gate.get("qualificationExecutor", "Codex")
        require(executor in {"Codex", "ClaudeCode"}, "qualification executor invalid")
        require(type(gate.get("claudeDispatchAllowed")) is bool
                and (gate["claudeDispatchAllowed"] is False or executor == "ClaudeCode"),
                "qualification must forbid claudeDispatchAllowed without explicit executor")
        require(gate.get("productSourceChangesAllowed") is False and gate.get("testFixtureChangesAllowed") is False,
                "qualification must forbid source and fixture changes")
        if executor == "ClaudeCode":
            prompt = "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-qualification-execution.md"
            require(gate.get("qualificationExecutionPrompt") == prompt
                    and hashlib.sha256((root / prompt).read_bytes()).hexdigest() == gate.get("qualificationExecutionPromptSha256"),
                    "qualification execution prompt drift")
            fixture = "docs/active/project/design/gc-stage-c-visual-workspace/242-test-isolation-source-ready-corrective-2026-12-01.json"
            require(gate.get("qualificationFixtureReview") == fixture
                    and hashlib.sha256((root / fixture).read_bytes()).hexdigest() == gate.get("qualificationFixtureReviewSha256"),
                    "qualification fixture review drift")
            review = json.loads((root / fixture).read_text())
            expected_fixture_files = {
                "services/local-runtime/tests/runtime_test_isolation.py",
                "services/local-runtime/tests/test_v1_5_runtime_profile.py",
                "scripts/stage_b_b5_3/test/test_web_preview_runtime.py",
                "services/local-runtime/tests/binding_acquisition_fixture.py",
            }
            require(review.get("independent") is True
                    and review.get("verdict") == "SOURCE_READY_FOR_CONSOLIDATED_QUALIFICATION"
                    and set(review.get("fixturePins", {})) == expected_fixture_files,
                    "qualification fixture source not ready")
            for file, digest in review["fixturePins"].items():
                require(hashlib.sha256((root / file).read_bytes()).hexdigest() == digest,
                        "qualification fixture source drift")
    relative = "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-offline-qualification.json"
    require(gate.get("qualificationManifest") == relative, "qualification manifest invalid")
    path = root / relative
    require(path.is_file() and not path.is_symlink()
            and hashlib.sha256(path.read_bytes()).hexdigest() == gate.get("qualificationManifestSha256"),
            "qualification manifest drift")
    plan = json.loads(path.read_text())
    for key, expected in (("schemaVersion", "navia-stage-c-offline-qualification/v1"), ("owner", "Codex"),
                          ("stage", "Stage C"), ("implementationAllowed", False), ("visibleActionAllowed", False),
                          ("providerRequestsMaximum", 0), ("cookieReadsMaximum", 0), ("userMediaTasksMaximum", 0),
                          ("graphRequestsMaximum", 0), ("syntheticHeadlessBrowserMaximum", 1),
                          ("maximumRootLifetimeSeconds", 7200), ("serialHeavyJobs", True),
                          ("grantsRealPreview", False), ("stagePass", False)):
        require(type(plan.get(key)) is type(expected) and plan[key] == expected,
                f"qualification scope {key} invalid")
    review_path = root / "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-11-30.json"
    require(plan.get("sourceReview") == str(review_path.relative_to(root)), "qualification review missing")
    require(hashlib.sha256(review_path.read_bytes()).hexdigest() == plan.get("sourceReviewSha256"),
            "qualification review drift")
    review = json.loads(review_path.read_text())
    require(review.get("independent") is True and review.get("qaSourceReady") is True
            and review.get("mediaSourceReady") is True, "qualification source not ready")
    pins = review.get("sourcePins", {})
    require(isinstance(pins, dict) and len(pins) == 9, "qualification source pins missing")
    for file, digest in pins.items():
        require(isinstance(file, str) and not Path(file).is_absolute() and ".." not in Path(file).parts
                and isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest) is not None,
                "qualification historical source pin invalid")
    require(data.get("currentAuthorization", {}).get("consumed") is True,
            "qualification cannot revive consumed authorization")


def validate_stage_c_preview_admission(data: dict, gate: dict, root: Path) -> None:
    require(data.get("coordinate", {}).get("stage") == "Stage C",
            "preview admission must remain in Stage C")
    require(gate.get("kind") == "risk_based_preview_admission" and gate.get("owner") == "Codex",
            "preview admission owner invalid")
    expected = {
        "implementationAllowed": False,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": False,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "localSyntheticTestsAllowed": True,
        "claudeDispatchAllowed": False,
        "providerRequestsMaximum": 0,
        "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0,
        "browserMaximum": 0,
        "syntheticHeadlessBrowserMaximum": 0,
        "userMediaTasksMaximum": 0,
        "downloadsMaximum": 0,
        "importsMaximum": 0,
        "audioOutputMaximum": 0,
        "tabCaptureMaximum": 0,
        "retryBudget": 0,
        "reserveBudget": 0,
    }
    for key, value in expected.items():
        require(type(gate.get(key)) is type(value) and gate.get(key) == value,
                f"preview admission permission {key} invalid")
    require(gate.get("requiresExplicitUserAuthorization") is False
            and gate.get("requiresNewUserAuthorization") is False,
            "preview admission must not create an authorization handback")
    amendment = "docs/active/project/design/gc-stage-c-visual-workspace/242-risk-based-human-preview-admission-2026-12-02.md"
    policy = "docs/active/project/design/v3-preview-acceptance.spec.md"
    qualification = "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-qualification-resume-result-2026-12-02.json"
    source_review = gate.get("sourceReview")
    require(is_preview_source_review_path(source_review), "preview admission source review path invalid")
    for path_key, digest_key, relative in (
        ("riskAdmissionRecord", "riskAdmissionRecordSha256", amendment),
        ("previewAcceptancePolicy", "previewAcceptancePolicySha256", policy),
        ("qualificationReceipt", "qualificationReceiptSha256", qualification),
        ("sourceReview", "sourceReviewSha256", source_review),
    ):
        file = root / relative
        require(gate.get(path_key) == relative and file.is_file() and not file.is_symlink()
                and hashlib.sha256(file.read_bytes()).hexdigest() == gate.get(digest_key),
                f"preview admission binding {path_key} invalid")
    receipt = json.loads((root / qualification).read_text(encoding="utf-8"))
    require(receipt.get("verdicts", {}).get("fullQualificationPassed") is False
            and receipt.get("domains", [{}])[0].get("verdict") == "FAIL",
            "preview admission must preserve the incomplete qualification result")
    source = json.loads((root / source_review).read_text(encoding="utf-8"))
    pins = source.get("sourcePins", {})
    require(source.get("independent") is True and source.get("qaSourceReady") is True
            and source.get("mediaSourceReady") is True and isinstance(pins, dict)
            and valid_preview_source_pin_count(len(pins)),
            "preview admission source freeze invalid")
    for file, digest in pins.items():
        target = root / file
        require(target.is_file() and not target.is_symlink()
                and hashlib.sha256(target.read_bytes()).hexdigest() == digest,
                "preview admission current source pin drift")
    authorization = data.get("currentAuthorization", {})
    require(authorization.get("consumed") is True,
            "preview admission cannot revive a spent operation")


def validate_stage_c_preview_binding_correction(data: dict, gate: dict, root: Path) -> None:
    require(data.get("coordinate", {}).get("stage") == "Stage C"
            and data.get("coordinate", {}).get("state") == "offline_preview_binding_correction",
            "preview binding correction coordinate invalid")
    expected = {
        "kind": "offline_preview_binding_correction",
        "owner": "Codex",
        "status": "offline_preview_binding_correction",
        "requiresExplicitUserAuthorization": False,
        "requiresNewUserAuthorization": False,
        "implementationAllowed": True,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": False,
        "automaticTakeoverAllowed": False,
        "localSyntheticTestsAllowed": True,
        "installationAllowed": False,
    }
    for key, value in expected.items():
        require(type(gate.get(key)) is type(value) and gate.get(key) == value,
                f"preview binding correction permission {key} invalid")
    for key in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                "retryBudget", "reserveBudget"):
        require(type(gate.get(key)) is int and gate[key] == 0,
                f"preview binding correction requires zero {key}")
    require(gate.get("contractPolicy") == "none"
            and gate.get("correctionScope") == STAGE_C_PREVIEW_BINDING_CORRECTION_SCOPE,
            "preview binding correction scope or contract policy invalid")
    scope_file = root / STAGE_C_PREVIEW_BINDING_CORRECTION_SCOPE
    require(scope_file.is_file() and not scope_file.is_symlink()
            and hashlib.sha256(scope_file.read_bytes()).hexdigest() == gate.get("correctionScopeSha256"),
            "preview binding correction scope digest invalid")
    scope = json.loads(scope_file.read_text(encoding="utf-8"))
    require(scope.get("schemaVersion") == "navia-stage-c-governance-correction-scope/v1"
            and scope.get("id") == "242-v48-current-preview-binding-correction-2026-12-04"
            and scope.get("status") == "PROPOSED_PENDING_REVIEW"
            and scope.get("allowedFiles") == STAGE_C_PREVIEW_BINDING_CORRECTION_FILES
            and scope.get("immutableBoundaries", {}).get("productAndHarnessOperationSource") is True,
            "preview binding correction allowlist or immutable boundary invalid")
    for rel, digest in scope.get("preChangePins", {}).items():
        require(rel in STAGE_C_PREVIEW_BINDING_CORRECTION_FILES
                and isinstance(digest, str) and re.fullmatch(r"[0-9a-f]{64}", digest) is not None,
                "preview binding correction baseline pin malformed")
    review_path = scope.get("newIndependentReviewRecord")
    require(review_path == STAGE_C_PREVIEW_BINDING_CORRECTION_FILES[8],
            "preview binding correction independent review path invalid")
    review_file = root / review_path
    require(review_file.is_file() and not review_file.is_symlink(),
            "preview binding correction independent review missing")
    review = json.loads(review_file.read_text(encoding="utf-8"))
    require(review.get("independent") is True
            and review.get("reviewer", {}).get("role") == "independent_noncontributor"
            and review.get("result") == "SCOPE_REVIEW_READY"
            and review.get("reviewedScope") == STAGE_C_PREVIEW_BINDING_CORRECTION_SCOPE
            and review.get("reviewedScopeSha256") == gate.get("correctionScopeSha256")
            and review.get("activation", {}).get("authorized") is False
            and review.get("liveActions") is False
            and review.get("stagePass") is False,
            "preview binding correction scope review invalid")
    plan_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v49-reviewed.json"
    plan_file = root / plan_path
    require(plan_file.is_file() and not plan_file.is_symlink(), "fresh v49 plan missing")
    plan = json.loads(plan_file.read_text(encoding="utf-8"))
    operation = plan.get("previewOperation", {})
    current = data.get("currentAuthorization", {})
    require(plan.get("status") == "PREPARED_AWAITING_CONTROL_ACTIVATION"
            and operation.get("status") == "READY_FOR_CONTROL_ACTIVATION"
            and operation.get("runId") != current.get("runId")
            and operation.get("authorizationId") != current.get("authorizationId")
            and operation.get("consumed") is False
            and plan.get("stagePass") is False
            and plan.get("formalB6B7StageCV3Pass") is False,
            "fresh v49 plan identity or non-authorizing status invalid")
    require(gate.get("operationPlanPath") is None
            and gate.get("operationReviewPath") is None
            and gate.get("operationRunId") is None
            and gate.get("operationAuthorizationId") is None
            and gate.get("liveRunAuthorizationPath") is None
            and gate.get("liveRunAuthorizationSha256") is None,
            "temporary governance gate must not bind or activate an operation")
    require(current.get("consumed") is True,
            "temporary governance gate must retain the spent current authorization")


def validate_risk_bounded_preview(data: dict, gate: dict, root: Path) -> None:
    require(data.get("coordinate", {}).get("stage") == "Stage C"
            and data.get("coordinate", {}).get("state") == "bounded_preview_operation"
            and gate.get("status") == "bounded_preview_operation"
            and gate.get("kind") == "bounded_user_preview"
            and gate_owner_is_bound(data, gate, root),
            "risk-bounded preview coordinate or owner invalid")
    expected_permissions = {
        "requiresExplicitUserAuthorization": False,
        "requiresNewUserAuthorization": False,
        "implementationAllowed": False,
        "productSourceChangesAllowed": False,
        "visibleActionAllowed": True,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": False,
        "automaticTakeoverAllowed": False,
        "sourceReady": True,
        "sourceOwnerBlocked": False,
        "contractPolicy": "none",
        "providerRequestsMaximum": 16,
        "graphRequestsMaximum": 1,
        "cookieReadsMaximum": 1,
        "browserMaximum": 1,
        "syntheticHeadlessBrowserMaximum": 0,
        "userMediaTasksMaximum": 2,
        "downloadsMaximum": 2,
        "importsMaximum": 0,
        "audioOutputMaximum": 0,
        "tabCaptureMaximum": 0,
        "retryBudget": 0,
        "reserveBudget": 0,
        "installationAllowed": False,
        "contractRoot": "docs/active/project/contracts/gc-audio-timing-bounded-v3",
        "contractManifestSha256": "72ce50fa4548c8eab0686dfe546cb6df43e9b3a556e068f63bf438a2f44c534f",
    }
    for field, expected in expected_permissions.items():
        require(type(gate.get(field)) is type(expected) and gate.get(field) == expected,
                f"risk-bounded preview permission invalid: {field}")
    if "routeAProposalSha256" in gate:
        require(type(gate.get("publicMetadataRequestsMaximum")) is int and gate["publicMetadataRequestsMaximum"] == 2,
                "Route A live metadata budget invalid")
    validate_prepared_preview_binding(gate, data, root)
    for path_key, digest_key, expected_path in (
        ("riskAdmissionRecord", "riskAdmissionRecordSha256",
         "docs/active/project/design/gc-stage-c-visual-workspace/242-risk-based-human-preview-admission-2026-12-02.md"),
        ("previewAcceptancePolicy", "previewAcceptancePolicySha256",
         "docs/active/project/design/v3-preview-acceptance.spec.md"),
        ("qualificationReceipt", "qualificationReceiptSha256",
         "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-qualification-resume-result-2026-12-02.json"),
    ):
        target = root / expected_path
        require(gate.get(path_key) == expected_path and target.is_file() and not target.is_symlink()
                and hashlib.sha256(target.read_bytes()).hexdigest() == gate.get(digest_key),
                f"risk-bounded preview admission evidence drift: {path_key}")
    qualification = json.loads((root / gate["qualificationReceipt"]).read_text(encoding="utf-8"))
    require(qualification.get("verdicts", {}).get("fullQualificationPassed") is False,
            "risk-bounded preview cannot relabel incomplete full qualification")
    contract_root = root / gate["contractRoot"]
    contract_manifest = contract_root / "PAYLOAD_MANIFEST.sha256"
    require(contract_manifest.is_file() and not contract_manifest.is_symlink()
            and hashlib.sha256(contract_manifest.read_bytes()).hexdigest() == gate["contractManifestSha256"],
            "risk-bounded preview contract identity drift")


def validate_bounded_preview(data: dict, gate: dict, root: Path) -> None:
    if gate.get("operationProfile") == "risk_v1":
        validate_risk_bounded_preview(data, gate, root)
        return
    require(gate.get("kind") == "bounded_user_preview" and gate.get("owner") == "Codex",
            "preview owner disagrees")
    require(gate.get("implementationAllowed") is False and gate.get("visibleActionAllowed") is True
            and gate.get("semanticReviewAllowed") is False and gate.get("claudeDispatchAllowed") is False
            and gate.get("fullGatesAllowed") is False, "preview phase permissions invalid")
    validate_bounded_contract(gate, root)
    directory = root / "docs/active/project/design/gc-stage-c-visual-workspace"
    revisions = {
        "v1": ("242-bounded-B-prelaunch-reviewed.json",
               "fef07aef390212892a247eb26ec516035c6f6f2bb38a6f2f71557cb29fa35111",
               "242-bounded-B-prelaunch-review.json"),
        "v2": ("242-bounded-B-prelaunch-v2-reviewed.json",
               "8ef0bf150646e66f1091f02477780c15dc4215ccc3a4279e56fa273d573fd95f",
               "242-bounded-B-prelaunch-v2-review.json"),
        "v3": ("242-bounded-B-prelaunch-v3-reviewed.json",
               "c195db3b3aee86b81cfd16c54d218963a9b1a247e3ae11a76da9dc82376f8d02",
               "242-bounded-B-prelaunch-v3-review.json"),
        "v4": ("242-bounded-B-prelaunch-v4-reviewed.json",
               "48a5bf18d104d471368fe9d40ef269d808a4682a3fe615a5e96c6c7e1876b055",
               "242-bounded-B-prelaunch-v4-review.json"),
        "v5": ("242-bounded-B-prelaunch-v5-reviewed.json",
               "738059f3de23b3645dc8cca2f72f144b844a74dfeb3602c04b3e514cd4c75b46",
               "242-bounded-B-prelaunch-v5-review.json"),
        "v6": ("242-bounded-B-prelaunch-v6-reviewed.json",
               "fa45e7067b014bd4cb14ea335f23f24ce7f82095ff0b3b60bcdb783f2910dfae",
               "242-bounded-B-prelaunch-v6-review.json"),
        "v7": ("242-bounded-B-prelaunch-v7-reviewed.json",
               "3a8b41a8517b2461a560134323c47d96655b8e82f6704dbea8740803265e8cdc",
               "242-bounded-B-prelaunch-v7-review.json"),
        "v9": ("242-bounded-B-prelaunch-v9-reviewed.json",
               "a8bc3a12e9a4f3cb66e7a540f35dfbbe5368748d571e7e70a822785e272d1aed",
               "242-bounded-B-prelaunch-v9-review.json"),
        "v10": ("242-bounded-B-prelaunch-v10-reviewed.json",
                "513300d94cff5fe7b417f3c0e971fa1349438725342cb7b0f9aec80fba391e47",
                "242-bounded-B-prelaunch-v10-review.json"),
        "v11": ("242-bounded-B-prelaunch-v11-reviewed.json",
                "a50ae2b249ca5689e275040d55d7c15c4f7374d6563b8e7941c2e4bb4607726f",
                "242-bounded-B-prelaunch-v11-review.json"),
        "v12": ("242-bounded-B-prelaunch-v12-reviewed.json",
                "84aaa3fe1c1e2aa09d6b414c7481537ce46f55d26dbd2bd54d2db15eec2ba8f2",
                "242-bounded-B-prelaunch-v12-review.json"),
        "v13": ("242-bounded-B-prelaunch-v13-reviewed.json",
                "8b71b89dbccd77ef312dca908f5204f65f25a1110057a3002b6f3b0664cdcbc7",
                "242-bounded-B-prelaunch-v13-review.json"),
        "v14": ("242-bounded-B-prelaunch-v14-reviewed.json",
                "0c344ca1c2cc4e0e9afb25be43617183a531cdb5b47f43ae5ab277713cecb281",
                "242-bounded-B-prelaunch-v14-review.json"),
        "v15": ("242-bounded-B-prelaunch-v15-reviewed.json",
                "f8660d8cd884ae8f53a63e3114a33e928c48a46d19658dc1932ffd48422c92dd",
                "242-bounded-B-prelaunch-v15-review.json"),
        "v16": ("242-bounded-B-prelaunch-v16-reviewed.json",
                "39d9e3c26100c7f80dfbf58ddfeb6d9e418a82fcf8fc3f22d35a6b7e7bc33250",
                "242-bounded-B-prelaunch-v16-review.json"),
        "v17": ("242-bounded-B-prelaunch-v17-reviewed.json",
                "0cb0f2aa4caefb61290347e71a64686e54c7532a60383ee7d03c6d2b40c61423",
                "242-bounded-B-prelaunch-v17-review.json"),
        "v18": ("242-bounded-B-prelaunch-v18-reviewed.json",
                "c27f196b46ecdfeab2d63772aecf0bd53536e817481511e5867bc2a336b41bf3",
                "242-bounded-B-prelaunch-v18-review.json"),
        "v19": ("242-bounded-B-prelaunch-v19-reviewed.json",
                "e42fb7f5511a7d56ecc42035fdcb88311aad6c040fdc2e55fe636d17b696d809",
                "242-bounded-B-prelaunch-v19-review.json"),
        "v20": ("242-bounded-B-prelaunch-v20-reviewed.json",
                "6aca4282ddf3eaadcf7b765138f3a9d1c3fd07f8030b6ae422f0db49028da461",
                "242-bounded-B-prelaunch-v20-review.json"),
        "v21": ("242-bounded-B-prelaunch-v21-reviewed.json",
                "cf261a279c31431fa7b47945ac56193948aa751ed19e451f1b38c5dac0519998",
                "242-bounded-B-prelaunch-v21-review.json"),
        "v22": ("242-bounded-B-prelaunch-v22-reviewed.json",
                "c282a85b203057d54d57b7f9745b410c5e6c49b016588e059acdc5d08754738a",
                "242-bounded-B-prelaunch-v22-review.json"),
        "v23": ("242-bounded-B-prelaunch-v23-reviewed.json",
                "2b56d2a20a990058c3375d1f4fb778ead88e89293cd89f62af95742b0b647d80",
                "242-bounded-B-prelaunch-v23-review.json"),
        "v24": ("242-bounded-B-prelaunch-v24-reviewed.json",
                "0fd381f969883ffb51a4547d3738c5c1ea2cfb3ea77036648090a1c21e0b2507",
                "242-bounded-B-prelaunch-v24-review.json"),
        "v25": ("242-bounded-B-prelaunch-v25-reviewed.json",
                "5b5cd5248e3424d339996b52f89e9f01290d46dffc0c7e11aa15569c92b98e48",
                "242-bounded-B-prelaunch-v25-review.json"),
        "v26": ("242-bounded-B-prelaunch-v26-reviewed.json",
                "6161dafd96b4de4e7742b5c0503a69b1073758a3b448b68b9e33f7a25a37974e",
                "242-bounded-B-prelaunch-v26-review.json"),
        "v27": ("242-bounded-B-prelaunch-v27-reviewed.json",
                "bd6b09fa5752b711feaac346ba8c4b6e5a16be88c5d796289970798b589c24a3",
                "242-bounded-B-prelaunch-v27-review.json"),
        "v28": ("242-bounded-B-prelaunch-v28-reviewed.json",
                "382b17dc88f4b64f6d89e5a04cda7249265063d171782c14b27c6daab3939546",
                "242-bounded-B-prelaunch-v28-review.json"),
        "v29": ("242-bounded-B-prelaunch-v29-reviewed.json",
                "6959307350543da61acca5c554a5fd0b7140f4fed2c41a6441f67c5003d6ec01",
                "242-bounded-B-prelaunch-v29-review.json"),
        "v30": ("242-bounded-B-prelaunch-v30-reviewed.json",
                "c4b6a15a8002f8fce4b6e97edf9da6d99b017df85d99fc9caa011d0aa8ab6591",
                "242-bounded-B-prelaunch-v30-review.json"),
    }
    revision = gate.get("prelaunchRevision", "v1")
    require(revision in revisions, "preview review revision unknown")
    snapshot_name, expected, review_name = revisions[revision]
    snapshot_file = directory / snapshot_name
    require(hashlib.sha256(snapshot_file.read_bytes()).hexdigest() == expected, "preview reviewed snapshot drift")
    review_file = directory / review_name
    require(hashlib.sha256(review_file.read_bytes()).hexdigest() == gate.get("prelaunchReviewSha256"),
            "preview READY binding drift")
    review = json.loads(review_file.read_text())
    require(review.get("independent") is True and review.get("result") == "READY_FOR_COORDINATOR_ACTIVATION"
            and review.get("snapshotSha256") == expected, "preview independent READY missing")
    reviewed = json.loads(snapshot_file.read_text())
    planned = reviewed["previewOperation"]
    operation = data.get("boundedPreviewOperation", {})
    reviewed_stop = reviewed.get("sessionStopAtUtc")
    if revision == "v5":
        timing_file = directory / "242-bounded-B-prelaunch-v5-timing-correction.json"
        timing_sha = "521147a25a405598c804be5f0ad02e180ee3e9d63b4dad387ea91923f82519bd"
        require(hashlib.sha256(timing_file.read_bytes()).hexdigest() == timing_sha
                and gate.get("timingCorrectionSha256") == timing_sha, "preview timing correction drift")
        timing = json.loads(timing_file.read_text())
        require(timing["planSha256"] == expected and timing["runId"] == planned["runId"]
                and timing["sourceCorrectionSha256"] == review.get("sourceCorrectionSha256")
                and timing["originalStopAtUtc"] == reviewed_stop
                and timing["correctedStopAtUtc"] < reviewed_stop
                and timing["originalActivatedAtUtc"] == operation.get("activatedAtUtc"),
                "preview timing correction binding invalid")
        timing_review_file = directory / "242-bounded-B-prelaunch-v5-timing-review.json"
        require(hashlib.sha256(timing_review_file.read_bytes()).hexdigest() == gate.get("timingReviewSha256"),
                "preview timing review drift")
        timing_review = json.loads(timing_review_file.read_text())
        require(timing_review.get("independent") is True
                and timing_review.get("result") == "READY_FOR_COORDINATOR_ACTIVATION"
                and timing_review.get("timingCorrectionSha256") == timing_sha,
                "preview timing review missing")
        reviewed_stop = timing["correctedStopAtUtc"]
    if revision in {"v2", "v3", "v4", "v5", "v6", "v7", "v9", "v10", "v11", "v12", "v13", "v14", "v15", "v16", "v17", "v18", "v19", "v20", "v21", "v22", "v23", "v24", "v25", "v26", "v27", "v28", "v29", "v30"}:
        require(operation.get("sessionStopAtUtc") == reviewed_stop,
                "preview reviewed stop binding disagrees")
    if revision in {"v3", "v4", "v5", "v6", "v7", "v9", "v10", "v11", "v12", "v13", "v14", "v15", "v16", "v17", "v18", "v19", "v20", "v21", "v22", "v23", "v24", "v25", "v26", "v27", "v28", "v29", "v30"}:
        require(utc_now() <= datetime.fromisoformat(reviewed["latestAdmissibleStartAtUtc"].replace("Z", "+00:00"))
                or operation.get("phase") != "authorized_unconsumed", "preview admission window closed")
    for key in ("runId", "authorizationId", "root", "source", "limits", "deleteByUtc", "cookieFile"):
        require(json.dumps(operation.get(key), sort_keys=True) == json.dumps(planned[key], sort_keys=True),
                f"preview {key} binding disagrees")
    require(operation.get("source") == {"order": 5, "bvid": "BV1HTbi6LERi", "nonCandidate": True},
            "preview source scope invalid")
    if revision in {"v22", "v23", "v24", "v25", "v26", "v27", "v28", "v29", "v30"}:
        require(operation.get("previewMode") == "core"
                and operation["limits"].get("graphCompletions") == 0
                and type(operation["limits"].get("graphCompletions")) is int
                and operation["limits"].get("synthesisAndGraphRequests") == 8
                and operation["limits"].get("retries") == 0, "core preview graph budget invalid")
    if revision in {"v23", "v24", "v25", "v26", "v27", "v28", "v29", "v30"}:
        require(operation.get("additionalSources") == [{"order": "6", "bvid": "BV1qM9fB8Eb2"}]
                and operation["limits"].get("sources") == 2
                and operation["limits"].get("tasksMaximum") == 2
                and operation["limits"].get("totalSynthesisAndGraphRequests") == 16,
                "two-video preview scope or total budget invalid")
    authorization = data.get("currentAuthorization", {})
    require((authorization.get("authorizationId"), authorization.get("runId"))
            == (planned["authorizationId"], planned["runId"]), "preview authorization identity invalid")
    require((operation.get("phase"), authorization.get("consumed")) in {
        ("authorized_unconsumed", False), ("running_consumed", True), ("awaiting_human", True)},
        "preview consumption lifecycle invalid")
    require(type(authorization.get("consumed")) is bool, "preview consumption type invalid")
    def utc(value):
        require(isinstance(value, str) and value.endswith("Z"), "preview UTC invalid")
        return datetime.fromisoformat(value[:-1] + "+00:00")
    start, stop = utc(operation.get("activatedAtUtc")), utc(operation.get("sessionStopAtUtc"))
    if revision in {"v3", "v4", "v5", "v6", "v7", "v9", "v10", "v11", "v12", "v13", "v14", "v15", "v16", "v17", "v18", "v19", "v20", "v21", "v22", "v23", "v24", "v25", "v26", "v27", "v28", "v29", "v30"}:
        require(start <= utc(reviewed["latestAdmissibleStartAtUtc"]), "preview activation window invalid")
    require(start <= utc_now() < stop <= utc(planned["limits"]["parentCleanupDeadlineUtc"])
            < utc(planned["deleteByUtc"]) and 0 < (stop - start).total_seconds() * 1000
            <= planned["limits"]["sessionMaximumMilliseconds"], "preview deadline invalid")


def validate_bounded_webpage(data: dict[str, Any], gate: dict[str, Any], root: Path) -> None:
    directory = root / "docs/active/project/design/gc-stage-c-visual-workspace"
    revision = gate.get("webpageRevision", "w1")
    plans = {
        "w1": "58c6b4745e9021f79b2ff5e787d3898df39048b412b00c5fa221b1357693cfbf",
        "w2": "5ec4c95b6e71881e5a983e745f81135e59c4de4a47c9dc0e3af2277a5135a43b",
        "w3": "e010b2dcfa9597b6782c151f2158dc250cb009f74b77fb0d46e502cea63d6323",
        "w4": "b17d04ffacc76d4ea689345b8667f86267c122dc34cff07cce5ce622b5aee98f",
        "w5": "c9d20a56104651963ba927436474ce4cd903cdb13023fbe1bc1c5deebffec66c",
        "w6": "369d71d2b9abc80494d6de5f97e414589e71854b192e29abd38930418a6bc691",
        "w7": "522523a072a85e9ee204f5960466260bfd990a453e0b2c772d0b613165cb1bca",
    }
    require(revision in plans, "webpage revision unsupported")
    plan_file = directory / f"242-webpage-prelaunch-{revision}.json"
    expected = plans[revision]
    require(hashlib.sha256(plan_file.read_bytes()).hexdigest() == expected, "webpage plan drift")
    plan = json.loads(plan_file.read_text())
    review_file = directory / f"242-webpage-prelaunch-{revision}-review.json"
    require(hashlib.sha256(review_file.read_bytes()).hexdigest() == gate.get("webpageReviewSha256"),
            "webpage review binding drift")
    review = json.loads(review_file.read_text())
    require(review.get("independent") is True and review.get("result") == "READY_FOR_COORDINATOR_ACTIVATION"
            and review.get("planSha256") == expected, "webpage independent review missing")
    require(gate.get("kind") == "bounded_webpage_preview" and gate.get("owner") == "Codex"
            and gate.get("implementationAllowed") is False and gate.get("visibleActionAllowed") is True
            and gate.get("fullGatesAllowed") is False and gate.get("claudeDispatchAllowed") is False
            and gate.get("semanticReviewAllowed") is False,
            "webpage phase permissions invalid")
    require(data.get("currentAuthorization", {}).get("consumed") is True,
            "webpage cannot revive a media authorization")
    operation = data.get("currentWebpageOperation", {})
    for key in ("runId", "root", "deleteByUtc", "sessionStopAtUtc", "limits", "samples"):
        require(operation.get(key) == plan[key], f"webpage {key} binding disagrees")
    require(operation.get("candidate") is False and operation.get("stagePass") is False,
            "webpage cannot become formal acceptance")
    require((operation.get("phase"), operation.get("consumed")) in {
        ("authorized_unconsumed", False), ("running_consumed", True), ("awaiting_human", True)},
        "webpage consumption lifecycle invalid")
    require(type(operation.get("consumed")) is bool, "webpage consumption type invalid")
    def utc(value):
        require(isinstance(value, str) and value.endswith("Z"), "webpage UTC invalid")
        return datetime.fromisoformat(value[:-1] + "+00:00")
    start, stop = utc(operation.get("activatedAtUtc")), utc(plan["sessionStopAtUtc"])
    latest = utc(plan["latestStartAtUtc"])
    require(start <= latest and start <= utc_now() < stop < utc(plan["deleteByUtc"])
            and 0 < (stop - start).total_seconds() <= 2700, "webpage deadline invalid")
    require(operation["phase"] != "authorized_unconsumed" or utc_now() <= latest,
            "webpage start window closed")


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
        "offline_package_implementation",
        "bounded_preview_operation",
        "bounded_webpage_operation",
        "offline_qualification",
        ORDER6_REAL_STATUS,
        "bounded_preview_admission",
        "offline_scoped_correction",
        "offline_preview_binding_correction",
        ROUTE_A_V68_NEUTRAL_GATE,
        V99_B_SYNTHETIC_GATE,
        V107_SYNTHETIC_GATE,
        POST_V74_LOCAL_GATE,
        "standing_local_qualification",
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
    order6_refs = {key for refs in ORDER6_QUALIFICATION_REFS.values() for key in refs}
    require(not order6_refs.intersection(data),
            "order-6 local qualification references belong to the next gate")
    gate_refs = order6_refs.intersection(gate)
    real_refs = ORDER6_REAL_ALL_REFS
    require(not real_refs.intersection(data), "order-6 real diagnostic references belong to the next gate")
    real_profile = ORDER6_REAL_PROFILES.get(gate.get("id"))
    if (real_profile is not None or gate.get("kind") == ORDER6_REAL_STATUS
            or gate.get("status") == ORDER6_REAL_STATUS or real_refs.intersection(gate)):
        require(gate.get("status") == ORDER6_REAL_STATUS and real_profile is not None
                and real_refs.intersection(gate) == set(real_profile[1]),
                "order-6 real diagnostic requires its exact gate")
    expected_refs = ORDER6_QUALIFICATION_REFS.get(gate.get("id"))
    if expected_refs is not None or gate_refs:
        require(gate.get("status") == "offline_qualification" and expected_refs is not None
                and gate_refs == set(expected_refs),
                "order-6 local qualification requires its exact gate")
    for key, gate_id, scope, _ in V108_OFFLINE_PROFILES:
        if key in data or gate.get("id") == gate_id or gate.get("correctionScope") == scope["path"]:
            require(gate.get("status") == "offline_scoped_correction"
                    and gate.get("correctionScope") == scope["path"],
                    "post-V108 registration requires the exact offline correction gate")
    for key, gate_id, scope, _ in V109_OFFLINE_PROFILES:
        if key in data or gate.get("id") == gate_id or gate.get("correctionScope") == scope["path"]:
            require(gate.get("status") == "offline_scoped_correction"
                    and gate.get("correctionScope") == scope["path"],
                    "post-V108 successor registration requires the exact offline correction gate")
    authorization = data.get("currentAuthorization")
    if gate.get("id") == ORDER6_IDENTITY_CLOSEOUT_GATE_ID or ORDER6_IDENTITY_CLOSEOUT_KEY in data:
        validate_order6_identity_closeout(data, gate, root)
    if (gate.get("id") == ORDER6_PROJECTION_CLOSEOUT_GATE_ID or ORDER6_PROJECTION_CLOSEOUT_KEY in data
            or (gate.get("id") != ORDER6_PROJECTION_LIVE_GATE_ID
                and os.path.lexists(root / f"{ORDER6_PROJECTION_LIVE_PREFIX}-debit.json"))):
        validate_order6_projection_closeout(data, gate, root)
    if (gate.get("id") == ORDER6_SUPPLEMENT_CLOSEOUT_GATE_ID or ORDER6_SUPPLEMENT_CLOSEOUT_KEY in data
            or (gate.get("id") != ORDER6_SUPPLEMENT_LIVE_GATE_ID
                and os.path.lexists(root / f"{ORDER6_SUPPLEMENT_LIVE_PREFIX}-debit.json"))):
        validate_order6_projection_closeout(data, gate, root, supplement=True)
    if (gate.get("id") == ORDER6_WORKSPACE_CLOSEOUT_GATE_ID or ORDER6_WORKSPACE_CLOSEOUT_KEY in data
            or (gate.get("id") != ORDER6_WORKSPACE_LIVE_GATE_ID
                and os.path.lexists(root / f"{ORDER6_WORKSPACE_LIVE_PREFIX}-debit.json"))):
        validate_order6_projection_closeout(data, gate, root, supplement=True, workspace=True)
    if (gate.get("id") == ORDER6_TREE_CLOSEOUT_GATE_ID or ORDER6_TREE_CLOSEOUT_KEY in data
            or (gate.get("id") != ORDER6_TREE_LIVE_GATE_ID
                and os.path.lexists(root / f"{ORDER6_TREE_LIVE_PREFIX}-debit.json"))):
        validate_order6_projection_closeout(data, gate, root, supplement=True, tree=True)
    if gate.get("status") == "offline_qualification":
        validate_stage_c_offline_qualification(data, gate, root)
    if gate.get("status") == ORDER6_REAL_STATUS:
        validate_order6_real_diagnostic(data, gate, root)
    if gate.get("status") == "bounded_preview_admission":
        validate_stage_c_preview_admission(data, gate, root)
    if gate.get("status") == "offline_preview_binding_correction":
        validate_stage_c_preview_binding_correction(data, gate, root)
    if gate.get("status") == "offline_scoped_correction":
        validate_stage_c_scoped_correction(data, gate, root)
    if gate.get("status") == V99_B_SYNTHETIC_GATE:
        validate_v99_synthetic_admission(data, gate, root)
    if gate.get("status") == V107_SYNTHETIC_GATE:
        validate_v107_synthetic_admission(data, gate, root)
    if gate.get("status") == ROUTE_A_V68_NEUTRAL_GATE:
        validate_bounded_synthesis_neutral_diagnostic(data, gate, root)
    if gate.get("status") == POST_V74_LOCAL_GATE:
        validate_post_v74_local_gate(data, gate, root)
    if gate.get("status") == "standing_local_qualification":
        validate_standing_local_gate(data, gate, root)
    if gate.get("status") == "offline_package_implementation":
        require(gate.get("kind") == "codex_user_delivery" and gate.get("owner") == "Codex",
                "delivery implementation owner disagrees")
        require(gate.get("implementationAllowed") is True and gate.get("claudeDispatchAllowed") is False,
                "delivery implementation authority is missing")
        require(gate.get("visibleActionAllowed") is False and gate.get("fullGatesAllowed") is False,
                "offline delivery cannot grant live or full gates")
        work = validate_bounded_contract(gate, root)
        require(work.get("liveAllowed") is False, "offline delivery work cannot grant live")
    if gate.get("status") == "bounded_preview_operation":
        validate_bounded_preview(data, gate, root)
    if gate.get("status") == "bounded_webpage_operation":
        validate_bounded_webpage(data, gate, root)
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
        if gate.get("implementationProfile") in {"stage_c_web_source_return_v1", "stage_c_media_preview_integration_v1"}:
            validate_stage_c_web_scope(data, gate, root)
        else:
            validate_product_contract_gate(gate, root)
    if gate.get("status") == "offline_design_required":
        require(gate.get("kind") == "offline_product_design", "design gate has the wrong kind")
        require(gate_owner_is_bound(data, gate, root), "design authority must be the bound master")
        require(gate.get("contractPolicy") == "none" and gate.get("claudeDispatchAllowed") is False,
                "offline design cannot change contracts or dispatch")
        for field in (
            "visibleActionAllowed",
            "implementationAllowed",
            "productSourceChangesAllowed",
            "harnessSourceChangesAllowed",
            "testFixtureChangesAllowed",
            "privateToolImplementationAllowed",
            "semanticReviewAllowed",
            "fullGatesAllowed",
        ):
            require(gate.get(field) is False, f"design gate must forbid {field}")
        for field in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
                      "userMediaTasksMaximum", "downloadsMaximum", "retryBudget", "reserveBudget"):
            require(gate.get(field) == 0, f"offline design must have zero {field}")
        require(isinstance(authorization, dict), "design gate must retain the spent authorization")
        require(authorization.get("consumed") is True, "design gate cannot expose an unconsumed child")
        require(isinstance(authorization.get("runId"), str) and authorization["runId"], "design gate lacks its spent run id")
        if (gate.get("id") == "STAGE-C-HPREVIEW-POST-V104-ADMISSION-DESIGN"
                or gate.get("consumedOperation", {}).get("runId") == V104_RUN) and any(
                    key in data for key in ("postV104AdmissionApproval", "postV104QualificationOfflineResult")):
            validate_v104_offline_design(data, gate, root)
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
    if gate.get("status") == "blocked_until_explicit_authorization":
        require(gate.get("kind") == "independent_review"
                and gate.get("owner") == "Codex",
                "blocked preview gate owner or kind invalid")
        require(gate.get("requiresExplicitUserAuthorization") is False
                and gate.get("requiresNewUserAuthorization") is True,
                "blocked preview checkpoint must remain inert and require a fresh operation authorization")
        for field in ("implementationAllowed", "productSourceChangesAllowed", "testFixtureChangesAllowed",
                      "visibleActionAllowed", "semanticReviewAllowed", "fullGatesAllowed",
                      "claudeDispatchAllowed", "automaticTakeoverAllowed"):
            require(gate.get(field) is False, f"blocked preview gate must forbid {field}")
        for field in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                      "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                      "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                      "retryBudget", "reserveBudget"):
            require(gate.get(field) == 0, f"blocked preview gate must have zero {field}")
        require(isinstance(authorization, dict) and authorization.get("consumed") is True
                and isinstance(authorization.get("runId"), str) and authorization["runId"],
                "blocked preview gate must retain the consumed operation identity")
        consumed = gate.get("consumedOperation")
        require(isinstance(consumed, dict)
                and consumed.get("runId") == authorization.get("runId")
                and consumed.get("authorizationId") == authorization.get("authorizationId")
                and consumed.get("retryAllowed") is False,
                "blocked preview gate consumed-operation receipt invalid")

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
    parser.add_argument("--check-post-v105-static-admission", nargs=2, metavar=("PATH", "SHA256"))
    parser.add_argument("--check-post-v106-static-admission", nargs=2, metavar=("PATH", "SHA256"))
    parser.add_argument("--check-post-v107-static-admission", nargs=2, metavar=("PATH", "SHA256"))
    parser.add_argument("--check-post-v108-static-admission", nargs=2, metavar=("PATH", "SHA256"))
    args = parser.parse_args()
    try:
        data = parse_standing_json(args.control.read_bytes(), "execution control")
        checks = [(ordinal, record) for ordinal, record in (
            (42, args.check_post_v105_static_admission), (43, args.check_post_v106_static_admission),
            (44, args.check_post_v107_static_admission),
            (45, args.check_post_v108_static_admission),
        ) if record is not None]
        if checks:
            require(len(checks) == 1, "select exactly one static admission")
            ordinal, (path, digest) = checks[0]
            gate = data["nextClaudeCodeGate"]
            ref = gate.get("standingLocalQualificationAdmission", {})
            require(args.control == CONTROL and gate.get("status") == "standing_local_qualification"
                    and standing_local_successor_ordinal(ref) == ordinal
                    and ref.get(static_admission_key(ordinal)) == {"path": path, "sha256": digest},
                    "provisional admission is not bound by the current local gate")
            validate_standing_local_gate(data, gate, ROOT)
            print(f"V3 post-V{ordinal + 63} static admission OK (no operation admitted)")
            return
        validate(data)
    except (OSError, KeyError, TypeError, ValueError) as error:
        raise SystemExit(str(error)) from error
    coordinate = data["coordinate"]
    print(f"V3 execution control OK: {len(data['roadmap'])} roadmap items, current={coordinate['stage']}/{coordinate['workpack']}")


if __name__ == "__main__":
    main()
