#!/usr/bin/env python3
"""Validate a Navia V3 stage packet and its payload manifest."""

from __future__ import annotations

import argparse
import hashlib
import importlib
import json
import re
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
DEFAULT_PACKET = ROOT / "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31"
HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "244-v52-permission-diagnostic-scope-2026-12-04.json"
)
HPREVIEW_PERMISSION_DIAGNOSTIC_REVIEW = (
    "docs/active/project/design/gc-stage-c-visual-workspace/"
    "245-v52-permission-diagnostic-independent-review-2026-12-04.json"
)
V68_NEUTRAL_DIAGNOSTIC = "bounded_synthesis_neutral_diagnostic"
REQUIRED_FILES = (
    "00-coordinate.md",
    "01-scope-and-non-goals.md",
    "02-architecture-and-ownership.md",
    "03-workpack-plan.md",
    "04-acceptance-matrix.md",
    "05-risk-and-authorization-register.md",
    "06-claudecode-stage-prompt.md",
    "07-codex-checkpoint-plan.md",
    "stage-control.json",
)


def require(condition: bool, message: str) -> None:
    if not condition:
        raise ValueError(message)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def execution_control_module():
    try:
        module = importlib.import_module("verify_v3_execution_control")
    except ModuleNotFoundError as error:
        if error.name != "verify_v3_execution_control":
            raise
        module = importlib.import_module("scripts.verify_v3_execution_control")
    return module


def validate_execution_control(data: dict[str, Any]) -> None:
    execution_control_module().validate(data)


def read_standing_projection(path: Path, label: str) -> dict[str, Any]:
    return execution_control_module().parse_standing_json(path.read_bytes(), label)


def validate_manifest(packet: Path, *, stage_control_bytes: bytes | None = None) -> None:
    manifest = packet / "PAYLOAD_MANIFEST.sha256"
    require(manifest.is_file(), "missing PAYLOAD_MANIFEST.sha256")
    rows = [line for line in manifest.read_text(encoding="utf-8").splitlines() if line]
    require(len(rows) == len(REQUIRED_FILES), "manifest must cover every payload exactly once")
    seen: set[str] = set()
    for row in rows:
        match = re.fullmatch(r"([0-9a-f]{64})  ([A-Za-z0-9._-]+)", row)
        require(match is not None, f"invalid manifest row: {row}")
        expected, name = match.groups()
        require(name in REQUIRED_FILES, f"unexpected manifest payload: {name}")
        require(name not in seen, f"duplicate manifest payload: {name}")
        seen.add(name)
        actual = (hashlib.sha256(stage_control_bytes).hexdigest()
                  if name == "stage-control.json" and stage_control_bytes is not None else sha256(packet / name))
        require(actual == expected, f"manifest drift: {name}")
    require(seen == set(REQUIRED_FILES), "manifest payload set is incomplete")


def validate_scoped_correction_binding(data: dict[str, Any], execution_control: dict[str, Any]) -> None:
    validate_execution_control(execution_control)
    module = execution_control_module()
    gate = execution_control["nextClaudeCodeGate"]
    require(data.get("status") == "offline_scoped_correction"
            and execution_control["coordinate"].get("state") == data.get("status"),
            "correction packet coordinate disagrees")
    require(execution_control["coordinate"] == data.get("coordinate"),
            "correction packet coordinate disagrees")
    require(gate.get("kind") == "codex_scoped_offline_correction"
            and module.gate_owner_is_bound(execution_control, gate, ROOT),
            "correction packet owner or gate disagrees")
    require(data.get("implementationAllowed") is True
            and data.get("visibleActionAllowed") is False
            and data.get("fullGatesAllowed") is False
            and data.get("contractPolicy") == "none",
            "correction packet permissions invalid")
    budget_keys = (
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
        "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
        "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
        "retryBudget", "reserveBudget",
    )
    for registration_key, _, scope, _ in module.V108_OFFLINE_PROFILES:
        if gate.get("correctionScope") == scope["path"]:
            budget_keys = module.V99_B_EFFECT_KEYS
            require(all(key in data and data[key] == execution_control[key]
                        for key in (registration_key, "v108PreviewCloseout"))
                    and (registration_key != "order6RuntimeStartupOfflineRegistration"
                         or data.get("order6ReadonlyFixtureQualificationCloseout")
                         == execution_control.get("order6ReadonlyFixtureQualificationCloseout"))
                    and (registration_key != "order6RuntimeReadyQualificationOfflineRegistration"
                         or all(data.get(key) == execution_control.get(key)
                                for key in module.ORDER6_RUNTIME_READY_HISTORY_KEYS))
                    and (registration_key != "order6RealTransportOfflineRegistration"
                         or data.get("order6RuntimeReadyQualificationCloseout")
                         == execution_control.get("order6RuntimeReadyQualificationCloseout"))
                    and (registration_key != "order6SharedEgressOfflineRegistration"
                         or all(data.get(key) == execution_control.get(key) for key in (
                             "order6RuntimeReadyQualificationCloseout", "order6RealTransportOfflineCloseout")))
                    and (registration_key != "order6SharedEgressLiveOfflineRegistration"
                         or all(data.get(key) == execution_control.get(key) for key in (
                             "order6RuntimeReadyQualificationCloseout", "order6SharedEgressOfflineCloseout")))
                    and (registration_key != module.ORDER6_IDENTITY_OFFLINE_KEY
                         or all(data.get(key) == execution_control.get(key)
                                for key in (*module.ORDER6_REAL_HISTORY_KEYS, module.ORDER6_REAL_CLOSEOUT_KEY)))
                    and (registration_key != module.ORDER6_PROJECTION_PROFILE[0]
                         or all(data.get(key) == execution_control.get(key)
                                for key in ("v3StandingAcceptanceAuthorization",
                                            module.ORDER6_IDENTITY_CLOSEOUT_KEY)))
                    and (registration_key != module.ORDER6_CLAIM_PROFILE[0]
                         or all(data.get(key) == execution_control.get(key)
                                for key in ("v3StandingAcceptanceAuthorization",
                                            module.ORDER6_PROJECTION_CLOSEOUT_KEY)))
                    and (registration_key != module.ORDER6_SUPPLEMENT_PROFILE[0]
                         or all(data.get(key) == execution_control.get(key)
                                for key in (module.ORDER6_SUPPLEMENT_AUTHORIZATION_KEY,
                                            module.ORDER6_PROJECTION_CLOSEOUT_KEY)))
                    and (registration_key != module.ORDER6_SUPPLEMENT_WORKSPACE_PROFILE[0]
                         or all(data.get(key) == execution_control.get(key)
                                for key in (module.ORDER6_SUPPLEMENT_AUTHORIZATION_KEY,
                                            module.ORDER6_SUPPLEMENT_CLOSEOUT_KEY)))
                    and (registration_key != module.ORDER6_SUPPLEMENT_TREE_PROFILE[0]
                         or all(data.get(key) == execution_control.get(key)
                                for key in (module.ORDER6_SUPPLEMENT_AUTHORIZATION_KEY,
                                            module.ORDER6_WORKSPACE_CLOSEOUT_KEY)))
                    and all(key in data and type(data[key]) is type(gate[key]) and data[key] == gate[key]
                            for key in (*module.V107_OFFLINE_PROJECTION_FIELDS, "entrypoint",
                                        "requiresExplicitUserAuthorization", "requiresNewUserAuthorization"))
                    and data["consumedOperation"].get("retryAllowed") is False
                    and data.get("browserQualificationAdmission") == gate.get("browserQualificationAdmission")
                    and not any(key in data for key in module.V108_OFFLINE_ACTIVE_FIELDS),
                    "post-V108 offline packet registration, scope or consumed identity disagrees")
    if gate.get("correctionScope") == module.V107_COMBINED_SCOPE["path"]:
        budget_keys = module.V99_B_EFFECT_KEYS
        require(all(key in data and data[key] == execution_control[key] for key in module.V107_OFFLINE_CONTROL_KEYS)
                and all(key in data and type(data[key]) is type(gate[key]) and data[key] == gate[key]
                        for key in module.V107_OFFLINE_PROJECTION_FIELDS)
                and data["consumedOperation"].get("retryAllowed") is False
                and data.get("browserQualificationAdmission") == gate.get("browserQualificationAdmission")
                and not any(key in data for key in module.V107_OFFLINE_ACTIVE_FIELDS),
                "post-V107 offline packet approval, scope or consumed identity disagrees")
    if gate.get("correctionScope") == module.V108_COMBINED_SCOPE["path"]:
        budget_keys = module.V99_B_EFFECT_KEYS
        require(all(key in data and data[key] == execution_control[key]
                    for key in (*module.V108_CONTROL_KEYS, module.V108_SUCCESSOR_OFFLINE_KEY,
                                "v108PreviewCloseout"))
                and all(key in data and type(data[key]) is type(gate[key]) and data[key] == gate[key]
                        for key in module.V107_OFFLINE_PROJECTION_FIELDS)
                and data["consumedOperation"].get("retryAllowed") is False
                and data.get("browserQualificationAdmission") == gate.get("browserQualificationAdmission")
                and not any(key in data for key in module.V108_OFFLINE_ACTIVE_FIELDS)
                and "postV108StaticAdmission" not in data,
                "post-V108 successor offline packet registration, scope or consumed identity disagrees")
    if gate.get("correctionScope") == execution_control_module().V100_SCOPE:
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        require(all(data.get(key) == execution_control.get(key) for key in ("v100PreviewCloseout", "v99StrictQualification"))
                and all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate.get(key)
                        for key in ("consumedOperation", "spentOperationPlanSha256", "userDecisionPath",
                                    "userDecisionSha256", "allowedHarnessFiles", "allowedTestFiles",
                                    "allowedProductFiles", "allowedGovernanceFiles", "harnessSourceChangesAllowed",
                                    "productSourceChangesAllowed", "testFixtureChangesAllowed", "localSyntheticTestsAllowed")),
                "post-V100 offline scope projection disagrees")
    if gate.get("correctionScope") in (execution_control_module().V101_SCOPE, execution_control_module().V101_ADMISSION_SCOPE):
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        fields = ("consumedOperation", "spentOperationPlanSha256", "userDecisionPath", "userDecisionSha256",
                  "allowedHarnessFiles", "allowedTestFiles", "allowedProductFiles", "allowedGovernanceFiles",
                  "harnessSourceChangesAllowed", "productSourceChangesAllowed", "testFixtureChangesAllowed",
                  "localSyntheticTestsAllowed", "semanticReviewAllowed", "privateToolImplementationAllowed",
                  "installationAllowed", "claudeDispatchAllowed", "automaticTakeoverAllowed")
        consumed = data.get("consumedOperation")
        require(isinstance(consumed, dict) and consumed.get("retryAllowed") is False
                and all(data.get(key) == execution_control.get(key) for key in (
                    "v101PreviewCloseout", "postV101OfflineApproval", "postV101OfflineResult", "postV101ConditionalApproval"))
                and all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate[key] for key in fields)
                and not any(key in data for key in ("previewStandingAuthority", "standingLocalQualificationAdmission",
                                                    "previewOperationBinding", "strictGraphRouting", "diagnosticAdmission")),
                "post-V101 offline scope projection disagrees")
    if gate.get("correctionScope") in (execution_control_module().V102_CAUSAL_SCOPE,
                                       execution_control_module().V102_OBSERVED_SCOPE,
                                       execution_control_module().V103_SECONDARY_SCOPE,
                                       execution_control_module().V103_ADMISSION_SCOPE,
                                       execution_control_module().V104_QUALIFICATION_SCOPE,
                                       execution_control_module().V104_REUSE_SCOPE,
                                       execution_control_module().V104_ADMISSION_SCOPE):
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        consumed = data.get("consumedOperation")
        scope = gate.get("correctionScope")
        if scope == execution_control_module().V104_ADMISSION_SCOPE:
            projection = ("v104PreviewCloseout", "postV104QualificationOfflineResult", "postV104AdmissionApproval",
                          "v99StrictQualification", "v104SnapshotPinProof")
        elif scope == execution_control_module().V104_REUSE_SCOPE:
            projection = ("v104PreviewCloseout", "postV104QualificationOfflineApproval", "postV104ReuseOfflineApproval")
        elif scope == execution_control_module().V104_QUALIFICATION_SCOPE:
            projection = ("v104PreviewCloseout", "postV104QualificationOfflineApproval")
        elif scope == execution_control_module().V103_ADMISSION_SCOPE:
            projection = ("v103PreviewCloseout", "postV103SecondaryOfflineResult", "postV103AdmissionApproval",
                          "v99StrictQualification", "v103SnapshotPinProof")
        elif scope == execution_control_module().V103_SECONDARY_SCOPE:
            projection = ("v103PreviewCloseout", "postV103SecondaryOfflineApproval")
        else:
            projection = ("v102PreviewCloseout", "postV102CausalApproval", "postV102CausalResult", "postV102ObservedApproval")
        require(isinstance(consumed, dict) and consumed.get("retryAllowed") is False
                and all(data.get(key) == execution_control.get(key) for key in projection)
                and all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate.get(key)
                        for key in ("allowedTestFiles", "allowedHarnessFiles", "allowedProductFiles", "allowedGovernanceFiles",
                                    "consumedOperation", "spentOperationPlanSha256", "userDecisionPath", "userDecisionSha256",
                                    "localSyntheticTestsAllowed", "testFixtureChangesAllowed", "harnessSourceChangesAllowed",
                                    "productSourceChangesAllowed", "privateToolImplementationAllowed", "installationAllowed",
                                    "claudeDispatchAllowed", "automaticTakeoverAllowed"))
                and not any(key in data for key in ("previewStandingAuthority", "standingLocalQualificationAdmission",
                                                    "previewOperationBinding", "strictGraphRouting", "diagnosticAdmission")),
                "causal or successor-wiring offline projection disagrees")
    if gate.get("correctionScope") in (execution_control_module().V98_LAYOUT_SCOPE["path"],
                                       execution_control_module().V99_FINISH_SCOPE,
                                       execution_control_module().V99_B_SCOPE):
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        closeout_key = ("v98PreviewCloseout" if gate["correctionScope"] == execution_control_module().V98_LAYOUT_SCOPE["path"]
                        else "v99PreviewCloseout")
        require(data.get(closeout_key) == execution_control.get(closeout_key)
                and (gate["correctionScope"] != execution_control_module().V99_FINISH_SCOPE
                     or data.get("scopeReviewSha256") == gate.get("scopeReviewSha256"))
                and all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate.get(key)
                        for key in ("consumedOperation", "spentOperationPlanSha256", "userDecisionPath",
                                    "userDecisionSha256", "allowedHarnessFiles", "allowedTestFiles",
                                    "allowedProductFiles", "allowedGovernanceFiles", "harnessSourceChangesAllowed",
                                    "testFixtureChangesAllowed", "localSyntheticTestsAllowed", "productSourceChangesAllowed",
                                    "semanticReviewAllowed", "privateToolImplementationAllowed", "installationAllowed",
                                    "claudeDispatchAllowed", "automaticTakeoverAllowed"))
                and not any(key in data for key in ("previewStandingAuthority", "standingLocalQualificationAdmission",
                                                    "previewOperationBinding", "strictGraphRouting", "diagnosticAdmission")),
                "scoped layout/finish packet approval or closeout disagrees")
    if gate.get("correctionScope") in (
        "docs/active/project/design/gc-stage-c-visual-workspace/"
        "250-hpreview-offline-delivery-scope-proposal.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/255-hpreview-owned-prelaunch-offline-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/259-hpreview-launcher-custody-offline-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/263-hpreview-single-cookie-read-offline-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/270-hpreview-preflight-handoff-offline-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/274-hpreview-async-admission-proposed-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/279-hpreview-delegated-implementation-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/282-hpreview-cookie-admission-offline-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/287-hpreview-fresh-delegated-proposed-bindings.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/292-hpreview-handoff-and-fresh-admission-proposal.json",
        "docs/active/project/design/stage-c-route-a-offline-scope-proposal.json",
    ):
        budget_keys += ("runtimeMaximum",)
        require(data.get("scopeReviewPath") == gate.get("scopeReviewPath")
                and data.get("scopeReviewSha256") == gate.get("scopeReviewSha256")
                and all(type(data.get(key)) is bool and data[key] is gate.get(key) for key in (
                    "harnessSourceChangesAllowed", "localSyntheticTestsAllowed",
                    "productSourceChangesAllowed", "testFixtureChangesAllowed", "semanticReviewAllowed",
                    "privateToolImplementationAllowed", "installationAllowed", "claudeDispatchAllowed")),
                "H-PREVIEW delivery packet scope review or flags disagree")
    if gate.get("correctionScope") in {
        "docs/active/project/design/stage-c-route-a-once-admission-proposal.json",
        "docs/active/project/design/stage-c-route-a-v59-browser-custody-offline-scope.json",
    }:
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        require(all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate.get(key) for key in (
            "userDecisionPath", "userDecisionSha256", "allowedHarnessFiles", "allowedGovernanceFiles",
            "harnessSourceChangesAllowed", "localSyntheticTestsAllowed", "productSourceChangesAllowed",
            "testFixtureChangesAllowed", "semanticReviewAllowed", "privateToolImplementationAllowed",
            "installationAllowed", "claudeDispatchAllowed")),
            "Route A packet approval or writable scope disagrees")
    if gate.get("correctionScope") in {
        "docs/active/project/design/stage-c-route-a-v61-graph-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v62-mapping-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v63-display-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v63-admission-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v63-image-privacy-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v64-mapping-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v65-early-authority-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v65-owner-epoch-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v66-build-custody-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v67-audio-proof-efficiency-offline-scope.json",
        "docs/active/project/design/stage-c-route-a-v67-admission-offline-scope.json",
    }:
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        require(all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate.get(key) for key in (
            "allowedHarnessFiles", "allowedProductFiles", "allowedGovernanceFiles", "standingWindow",
            "harnessSourceChangesAllowed", "productSourceChangesAllowed", "testFixtureChangesAllowed")),
            "Route A offline packet scope disagrees")
    if gate.get("correctionScope") == "docs/active/project/design/stage-c-route-a-offline-scope-proposal.json":
        budget_keys += ("publicMetadataRequestsMaximum",)
        require(data.get("allowedHarnessFiles") == gate.get("allowedHarnessFiles")
                and data.get("allowedGovernanceFiles") == gate.get("allowedGovernanceFiles"),
                "H-PREVIEW route A packet writable scope disagrees")
    if gate.get("correctionScope") == "docs/active/project/design/stage-c-route-a-v68-preparation-scope-proposal.json":
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        require(all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate.get(key)
                    for key in ("allowedHarnessFiles", "allowedProductFiles", "allowedGovernanceFiles",
                                "standingWindow", "standingRunStartsUsed", "scopeReviewPath", "scopeReviewSha256",
                                "harnessSourceChangesAllowed", "productSourceChangesAllowed",
                                "testFixtureChangesAllowed", "localSyntheticTestsAllowed", "claudeDispatchAllowed",
                                "privateToolImplementationAllowed", "installationAllowed"))
                and not any(key in data for key in ("diagnosticAdmission", "previewOperationBinding", "graphDelegation")),
                "v68 exact offline packet scope or review disagrees")
        require(data.get("metadataCopyGuardAddendum") == gate.get("metadataCopyGuardAddendum"),
                "v68 copy guard addendum packet disagrees")
    if gate.get("correctionScope") == "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v73-supervision-offline-scope.json":
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        require(all(key in data and data[key] == gate.get(key) for key in (
            "allowedHarnessFiles", "allowedGovernanceFiles", "scopeReviewPath", "scopeReviewSha256",
            "standingRunStartsUsed", "harnessSourceChangesAllowed", "localSyntheticTestsAllowed",
            "productSourceChangesAllowed", "testFixtureChangesAllowed")),
            "V73 supervision packet scope disagrees")
    if gate.get("correctionScope") in {
        "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-cancellation-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-successor-offline-scope.json",
        "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v77-offline-scope-proposal.json",
    }:
        budget_keys += ("runtimeMaximum", "publicMetadataRequestsMaximum")
        require(all(key in data and type(data[key]) is type(gate.get(key)) and data[key] == gate.get(key)
                    for key in ("allowedHarnessFiles", "allowedProductFiles", "allowedTestFiles",
                                "allowedGovernanceFiles", "scopeReviewPath", "scopeReviewSha256",
                                "standingRunStartsUsed", "spentOperationPlanSha256",
                                "harnessSourceChangesAllowed", "localSyntheticTestsAllowed",
                                "productSourceChangesAllowed", "testFixtureChangesAllowed", "semanticReviewAllowed",
                                "privateToolImplementationAllowed", "installationAllowed", "claudeDispatchAllowed"))
                and not any(key in data for key in ("diagnosticAdmission", "previewOperationBinding", "graphDelegation")),
                "H-PREVIEW post-run correction packet scope disagrees")
    budget = data.get("previewOperationBudget")
    require(isinstance(budget, dict) and set(budget) == set(budget_keys)
            and all(type(value) is int and value == 0 for value in budget.values()),
            "correction packet must bind complete zero external budgets")
    require(data.get("correctionScope") == gate.get("correctionScope")
            and data.get("correctionScopeSha256") == gate.get("correctionScopeSha256"),
            "correction packet scope binding disagrees")
    if gate.get("correctionScope") == (
        "docs/active/project/design/gc-stage-c-visual-workspace/"
        "242-bounded-preview-operation-correction-2026-12-02.json"
    ):
        keys = (
            "operationProfile", "operationPlanPath", "operationPlanSha256",
            "operationReviewPath", "operationReviewSha256", "operationRunId",
            "operationAuthorizationId",
        )
        expected = {key: gate.get(key) for key in keys}
        require(data.get("previewOperationBinding") == expected,
                "correction packet preview operation binding disagrees")
    if gate.get("correctionScope") == HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE:
        require(gate.get("harnessSourceChangesAllowed") is True
                and gate.get("productSourceChangesAllowed") is False
                and gate.get("testFixtureChangesAllowed") is True
                and gate.get("localSyntheticTestsAllowed") is True
                and gate.get("claudeDispatchAllowed") is False
                and gate.get("scopeReviewPath") == HPREVIEW_PERMISSION_DIAGNOSTIC_REVIEW,
                "permission diagnostic execution-control permissions invalid")
        require(data.get("scopeReviewPath") == gate.get("scopeReviewPath")
                and data.get("scopeReviewSha256") == gate.get("scopeReviewSha256"),
                "permission diagnostic independent-review binding disagrees")
        require(data.get("productSourceChangesAllowed") is False
                and data.get("testFixtureChangesAllowed") is True
                and data.get("semanticReviewAllowed") is False,
                "permission diagnostic packet permissions invalid")


def validate_preview_admission_binding(data: dict[str, Any], execution_control: dict[str, Any]) -> None:
    validate_execution_control(execution_control)
    gate = execution_control["nextClaudeCodeGate"]
    require(data.get("status") == "bounded_preview_admission"
            and execution_control["coordinate"].get("state") == data.get("status"),
            "preview admission packet coordinate disagrees")
    require(execution_control["coordinate"] == data.get("coordinate"),
            "preview admission packet coordinate disagrees")
    require(gate.get("kind") == "risk_based_preview_admission"
            and gate.get("owner") == "Codex"
            and gate.get("visibleActionAllowed") is False
            and gate.get("fullGatesAllowed") is False,
            "preview admission packet cannot grant live or full acceptance")
    require(data.get("implementationAllowed") is False
            and data.get("visibleActionAllowed") is False
            and data.get("fullGatesAllowed") is False
            and data.get("contractPolicy") == "none"
            and data.get("riskAdmissionRecordSha256") == gate.get("riskAdmissionRecordSha256"),
            "preview admission packet permissions or policy binding invalid")
    budget_keys = (
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
        "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
        "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
        "retryBudget", "reserveBudget",
    )
    zero_budget = {key: 0 for key in budget_keys}
    require(data.get("previewOperationBudget") == zero_budget
            and all(type(gate.get(key)) is int and gate.get(key) == 0 for key in budget_keys),
            "preview admission packet must bind complete zero external budgets")


def validate_preview_binding_correction_binding(data: dict[str, Any], execution_control: dict[str, Any]) -> None:
    validate_execution_control(execution_control)
    gate = execution_control["nextClaudeCodeGate"]
    require(data.get("status") == "offline_preview_binding_correction"
            and execution_control.get("coordinate", {}).get("state") == data.get("status")
            and data.get("coordinate") == execution_control.get("coordinate"),
            "preview binding correction packet coordinate disagrees")
    require(gate.get("kind") == "offline_preview_binding_correction"
            and gate.get("owner") == "Codex"
            and data.get("implementationAllowed") is True
            and data.get("productSourceChangesAllowed") is False
            and data.get("testFixtureChangesAllowed") is True
            and data.get("visibleActionAllowed") is False
            and data.get("semanticReviewAllowed") is False
            and data.get("fullGatesAllowed") is False
            and data.get("contractPolicy") == "none",
            "preview binding correction packet permissions invalid")
    require(data.get("correctionScope") == gate.get("correctionScope")
            and data.get("correctionScopeSha256") == gate.get("correctionScopeSha256"),
            "preview binding correction packet scope binding disagrees")
    budget_keys = (
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
        "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
        "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
        "retryBudget", "reserveBudget",
    )
    require(data.get("previewOperationBudget") == {key: 0 for key in budget_keys},
            "preview binding correction packet must have zero external budgets")


def validate_v81_closeout_projection(data: dict[str, Any], execution_control: dict[str, Any]) -> None:
    expected = execution_control.get("v81DualPreviewCloseout")
    require(isinstance(expected, dict)
            and json.dumps(data.get("v81DualPreviewCloseout"), sort_keys=True) == json.dumps(expected, sort_keys=True),
            "post-V81 packet closeout projection disagrees")


def validate_successor_standing_projection(data: dict[str, Any], execution_control: dict[str, Any], ordinal: int) -> None:
    control = execution_control_module()
    closeout_key, closeout_ref, version = {
        19: ("v82LocalOnlyPreviewCloseout", control.V82_PREVIOUS["controller"], "V82"),
        20: ("v83PreviewCloseout", control.V83_PREVIOUS["closeout"], "V83"),
        21: ("v84PreviewCloseout", control.V84_PREVIOUS["closeout"], "V84"),
        22: ("v85PreviewCloseout", control.V85_PREVIOUS["closeout"], "V85"),
        23: ("v86PreviewCloseout", control.V86_PREVIOUS["closeout"], "V86"),
        24: ("v87PreviewCloseout", control.V87_PREVIOUS["closeout"], "V87"),
        25: ("v88PreviewCloseout", control.V88_PREVIOUS["closeout"], "V88"),
        26: ("v89PreviewCloseout", control.V89_PREVIOUS["closeout"], "V89"),
        27: ("v90PreviewCloseout", control.V90_PREVIOUS["closeout"], "V90"),
        28: ("v91PreviewCloseout", control.V91_PREVIOUS["closeout"], "V91"),
        29: ("v92PreviewCloseout", control.V92_PREVIOUS["closeout"], "V92"),
        30: ("v93PreviewCloseout", control.V93_PREVIOUS["closeout"], "V93"),
        31: ("v94PreviewCloseout", control.V94_PREVIOUS["closeout"], "V94"),
        32: ("v95PreviewCloseout", control.V95_PREVIOUS["closeout"], "V95"),
        33: ("v96PreviewCloseout", control.V96_PREVIOUS["closeout"], "V96"),
        34: ("v97PreviewCloseout", control.V97_PREVIOUS["closeout"], "V97"),
        35: ("v98PreviewCloseout", control.V98_PREVIOUS["closeout"], "V98"),
        36: ("v99PreviewCloseout", control.V99_PREVIOUS["closeout"], "V99"),
        37: ("v100PreviewCloseout", control.V100_PREVIOUS["closeout"], "V100"),
        38: ("v101PreviewCloseout", control.V101_PREVIOUS["closeout"], "V101"),
        39: ("v102PreviewCloseout", control.V102_PREVIOUS["closeout"], "V102"),
        40: ("v103PreviewCloseout", control.V103_PREVIOUS["closeout"], "V103"),
        41: ("v104PreviewCloseout", control.V104_PREVIOUS["closeout"], "V104"),
        42: ("v104PreviewCloseout", control.V104_PREVIOUS["closeout"], "V105"),
        43: ("v106PreviewCloseout", control.V106_CLOSEOUT, "V106"),
        44: ("v107PreviewCloseout", control.V107_CLOSEOUT, "V107"),
        45: ("v108PreviewCloseout", control.V108_CLOSEOUT, "V108"),
    }[ordinal]
    references = {closeout_key: closeout_ref}
    if ordinal >= 36:
        references["v99StrictQualification"] = execution_control.get("v99StrictQualification")
        require(isinstance(references["v99StrictQualification"], dict), "post-V99 packet synthetic receipt absent")
    if ordinal == 37:
        references["v100SnapshotPinProof"] = execution_control.get("v100SnapshotPinProof")
        require(isinstance(references["v100SnapshotPinProof"], dict), "post-V100 packet execution pin proof absent")
    if ordinal == 38:
        pin_proof = execution_control.get("v101SnapshotPinProof")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V101_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"]),
                "post-V101 packet execution pin proof absent or invalid")
        references.update(v101SnapshotPinProof=pin_proof, postV101ConditionalApproval=control.V101_ADMISSION_APPROVAL,
                          postV101OfflineResult=control.V101_OFFLINE_RESULT)
    if ordinal == 39:
        pin_proof = execution_control.get("v102SnapshotPinProof")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V102_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"]),
                "post-V102 packet execution pin proof absent or invalid")
        references.update(v102SnapshotPinProof=pin_proof, postV102ObservedApproval=control.V102_OBSERVED_APPROVAL,
                          postV102CausalResult=control.V102_CAUSAL_RESULT)
    if ordinal == 40:
        pin_proof = execution_control.get("v103SnapshotPinProof")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V103_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"]),
                "post-V103 packet execution pin proof absent or invalid")
        references.update(v103SnapshotPinProof=pin_proof, postV103AdmissionApproval=control.V103_ADMISSION_APPROVAL,
                          postV103SecondaryOfflineResult=control.V103_SECONDARY_OFFLINE_RESULT)
    if ordinal in (41, 42):
        pin_proof = execution_control.get("v104SnapshotPinProof")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V104_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"]),
                "post-V104 packet execution pin proof absent or invalid")
        references.update(v104SnapshotPinProof=pin_proof, postV104AdmissionApproval=control.V104_ADMISSION_APPROVAL,
                          postV104QualificationOfflineResult=control.V104_QUALIFICATION_OFFLINE_RESULT)
    if ordinal == 42:
        pin_proof = execution_control.get("v105SnapshotPinProof")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V105_SNAPSHOT_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"]),
                "post-V105 packet execution pin proof absent or invalid")
        references.update(v105SnapshotPinProof=pin_proof, postV105AdmissionApproval=control.V105_SCOPE,
                          v105LocalOnlyCloseout=control.V105_CLOSEOUT)
    if ordinal == 43:
        pin_proof = execution_control.get("v106SnapshotPinProof")
        qualification = execution_control.get("v107StrictQualification")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V106_SNAPSHOT_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"])
                and isinstance(qualification, dict) and qualification != references["v99StrictQualification"],
                "post-V106 packet pin proof or new strict qualification absent or invalid")
        references.update(v106SnapshotPinProof=pin_proof, postV106AdmissionApproval=control.V106_SCOPE,
                          v107StrictQualification=qualification)
    if ordinal == 44:
        pin_proof = execution_control.get("v107SnapshotPinProof")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V107_SNAPSHOT_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"]),
                "post-V107 packet execution pin proof absent or invalid")
        references.update(v107SnapshotPinProof=pin_proof, postV107AdmissionApproval=control.V107_COMBINED_APPROVAL,
                          v107StrictQualification=control.V107_STRICT_QUALIFICATION)
    if ordinal == 45:
        pin_proof = execution_control.get("v108SnapshotPinProof")
        require(isinstance(pin_proof, dict) and set(pin_proof) == {"path", "sha256"}
                and pin_proof["path"] == control.V108_SNAPSHOT_PIN_PROOF_PATH and control.v79_digest(pin_proof["sha256"]),
                "post-V108 packet execution pin proof absent or invalid")
        references.update(v108SnapshotPinProof=pin_proof, postV108AdmissionApproval=control.V108_COMBINED_APPROVAL,
                          v108StrictQualification=control.V108_STRICT_QUALIFICATION)
    if ordinal < 34:
        references["hpreviewStandingUserDirection"] = control.V82_STANDING_DIRECTION
    for key, reference in references.items():
        require(data.get(key) == execution_control.get(key) == reference,
                f"post-{version} packet {key} projection disagrees")


def validate_bounded_preview_operation_binding(data: dict[str, Any], execution_control: dict[str, Any]) -> None:
    validate_execution_control(execution_control)
    gate = execution_control["nextClaudeCodeGate"]
    require(data.get("status") == "bounded_preview_operation"
            and execution_control.get("coordinate", {}).get("state") == data.get("status")
            and data.get("coordinate") == execution_control.get("coordinate"),
            "bounded preview packet coordinate disagrees")
    require(gate.get("operationProfile") == "risk_v1"
            and gate.get("kind") == "bounded_user_preview"
            and data.get("implementationAllowed") is False
            and data.get("visibleActionAllowed") is True
            and data.get("fullGatesAllowed") is False
            and data.get("contractPolicy") == "none",
            "bounded preview packet permissions invalid")
    binding_keys = (
        "operationProfile", "operationPlanPath", "operationPlanSha256",
        "operationReviewPath", "operationReviewSha256", "operationRunId",
        "operationAuthorizationId",
    )
    require(data.get("previewOperationBinding") == {key: gate.get(key) for key in binding_keys},
            "bounded preview operation binding disagrees")
    require(data.get("previewStandingAuthority") == execution_control.get("previewStandingAuthority"),
            "bounded preview packet standing authority disagrees")
    if "routeAProposalSha256" in gate or "routeAProposalSha256" in data:
        require("routeAProposalSha256" in gate
                and data.get("routeAProposalSha256") == gate["routeAProposalSha256"]
                and data.get("graphDelegation") == gate.get("graphDelegation")
                and data.get("browserQualification") == gate.get("browserQualification"),
                "bounded Route A approval binding disagrees")
    require(data.get("standingAttempt") == gate.get("standingAttempt"),
            "bounded standing attempt binding disagrees")
    if gate.get("graphDelegation", {}).get("profile") == "route_a_post_v74_successor_once_v1":
        require(type(data.get("standingRunStartsUsed")) is int
                and data["standingRunStartsUsed"] == gate.get("standingRunStartsUsed")
                and data["standingRunStartsUsed"] in (16, 17),
                "post-V74 live packet slot disagrees")
    attempt = data.get("standingAttempt") or {}
    post_v79 = attempt.get("ordinal") in tuple(execution_control_module().MOUNTED_STANDING_PREDECESSORS)
    if post_v79:
        admission = gate.get("postV79Admission")
        require(type(attempt["ordinal"]) is int
                and gate.get("graphDelegation", {}).get("profile") == "route_a_v76_standing_successor_v1"
                and "routeAProposalSha256" in gate
                and isinstance(admission, dict) and set(admission) == {"path", "sha256"}
                and data.get("postV79Admission") == attempt.get("changeEvidence") == admission
                and (attempt["ordinal"] != 18 or attempt.get("previous") == execution_control_module().V81_PREVIOUS)
                and (attempt["ordinal"] != 19 or attempt.get("previous") == execution_control_module().V82_PREVIOUS)
                and (attempt["ordinal"] != 20 or attempt.get("previous") == execution_control_module().V83_PREVIOUS)
                and (attempt["ordinal"] != 21 or attempt.get("previous") == execution_control_module().V84_PREVIOUS)
                and (attempt["ordinal"] != 22 or attempt.get("previous") == execution_control_module().V85_PREVIOUS)
                and (attempt["ordinal"] != 23 or attempt.get("previous") == execution_control_module().V86_PREVIOUS)
                and (attempt["ordinal"] != 24 or attempt.get("previous") == execution_control_module().V87_PREVIOUS)
                and (attempt["ordinal"] != 25 or attempt.get("previous") == execution_control_module().V88_PREVIOUS)
                and (attempt["ordinal"] != 26 or attempt.get("previous") == execution_control_module().V89_PREVIOUS)
                and (attempt["ordinal"] != 27 or attempt.get("previous") == execution_control_module().V90_PREVIOUS)
                and (attempt["ordinal"] != 28 or attempt.get("previous") == execution_control_module().V91_PREVIOUS)
                and (attempt["ordinal"] != 29 or attempt.get("previous") == execution_control_module().V92_PREVIOUS)
                and (attempt["ordinal"] != 30 or attempt.get("previous") == execution_control_module().V93_PREVIOUS)
                and (attempt["ordinal"] != 31 or attempt.get("previous") == execution_control_module().V94_PREVIOUS)
                and (attempt["ordinal"] != 32 or attempt.get("previous") == execution_control_module().V95_PREVIOUS)
                and (attempt["ordinal"] != 33 or attempt.get("previous") == execution_control_module().V96_PREVIOUS)
                and (attempt["ordinal"] != 34 or attempt.get("previous") == execution_control_module().V97_PREVIOUS)
                and (attempt["ordinal"] != 35 or attempt.get("previous") == execution_control_module().V98_PREVIOUS)
                and (attempt["ordinal"] != 36 or attempt.get("previous") == execution_control_module().V99_PREVIOUS)
                and (attempt["ordinal"] != 37 or attempt.get("previous") == execution_control_module().V100_PREVIOUS)
                and (attempt["ordinal"] != 38 or attempt.get("previous") == execution_control_module().V101_PREVIOUS)
                and (attempt["ordinal"] != 39 or attempt.get("previous") == execution_control_module().V102_PREVIOUS)
                and (attempt["ordinal"] != 40 or attempt.get("previous") == execution_control_module().V103_PREVIOUS)
                and (attempt["ordinal"] not in (41, 42) or attempt.get("previous") == execution_control_module().V104_PREVIOUS)
                and (attempt["ordinal"] != 43 or attempt.get("previous") == execution_control_module().V106_PREVIOUS)
                and (attempt["ordinal"] != 44 or attempt.get("previous") == execution_control_module().V107_PREVIOUS)
                and (attempt["ordinal"] != 45 or attempt.get("previous") == execution_control_module().V108_PREVIOUS)
                and all("browserQualificationDelta" not in row for row in (data, gate)),
                "post-V79 dual packet admission disagrees")
        if attempt["ordinal"] == 18:
            validate_v81_closeout_projection(data, execution_control)
        if attempt["ordinal"] >= 19:
            validate_successor_standing_projection(data, execution_control, attempt["ordinal"])
        if attempt["ordinal"] >= 34:
            require(data.get("strictGraphRouting") == gate["strictGraphRouting"],
                    "strict graph routing packet projection disagrees")
        if attempt["ordinal"] in execution_control_module().STATIC_DUAL_ORDINALS:
            static_key = execution_control_module().static_admission_key(attempt["ordinal"])
            require(all(data.get(key) == gate[key] for key in ("browserObserver", static_key)),
                    "dual local proof packet projection disagrees")
    else:
        require("postV79Admission" not in data and "postV79Admission" not in gate,
                "mounted standing dual packet admission requires ordinal 16 through 44")
    if not post_v79 and gate.get("graphDelegation", {}).get("profile") == "route_a_v76_standing_successor_v1":
        attempt = data.get("standingAttempt", {})
        second = attempt.get("ordinal") == 15
        expected_change = (execution_control.get("v79MappingMaterial") if second
                           else data.get("previewStandingAuthority", {}).get("approval"))
        require(isinstance(data.get("previewStandingAuthority"), dict)
                and attempt.get("ordinal") in (14, 15) and isinstance(expected_change, dict)
                and attempt.get("changeEvidence") == expected_change
                and (not second or data.get("browserQualificationDelta") == gate.get("browserQualificationDelta")),
                "V76 standing packet decision or predecessor disagrees")
    budget_keys = (
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
        "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
        "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
        "retryBudget", "reserveBudget",
    )
    if "routeAProposalSha256" in gate:
        budget_keys += ("publicMetadataRequestsMaximum",)
    require(data.get("previewOperationBudget") == {key: gate.get(key) for key in budget_keys},
            "bounded preview operation budget disagrees")
    if post_v79:
        require(all(type(value) is int for value in data["previewOperationBudget"].values()),
                "post-V79 dual packet budget is not exact")


def validate_standing_local_qualification_binding(data: dict[str, Any], execution_control: dict[str, Any]) -> None:
    validate_execution_control(execution_control)
    gate = execution_control["nextClaudeCodeGate"]
    fields = ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
              "runtimeMaximum", "userMediaTasksMaximum", "publicMetadataRequestsMaximum", "downloadsMaximum",
              "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum", "syntheticHeadlessBrowserMaximum",
              "retryBudget", "reserveBudget")
    admission = gate.get("standingLocalQualificationAdmission")
    require(data.get("coordinate") == execution_control["coordinate"]
            and gate["status"] == data["status"]
            and data.get("previewStandingAuthority") == execution_control.get("previewStandingAuthority")
            and data.get("standingLocalQualificationAdmission") == admission
            and data.get("previewOperationBudget") == {key: gate[key] for key in fields}
            and all(type(value) is int for value in data["previewOperationBudget"].values())
            and all(data.get(field) is False for field in ("implementationAllowed", "visibleActionAllowed", "fullGatesAllowed")),
            "standing local qualification packet disagrees")
    if isinstance(admission, dict) and "postV79Admission" in admission:
        require(data.get("contractPolicy") == gate.get("contractPolicy") == "none",
                "post-V79 local qualification packet cannot change contracts")
        if admission.get("previousPlan") == execution_control_module().V81_PREVIOUS["plan"]:
            validate_v81_closeout_projection(data, execution_control)
        if admission.get("previousPlan") == execution_control_module().V82_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 19)
        if admission.get("previousPlan") == execution_control_module().V83_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 20)
        if admission.get("previousPlan") == execution_control_module().V84_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 21)
        if admission.get("previousPlan") == execution_control_module().V85_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 22)
        if admission.get("previousPlan") == execution_control_module().V86_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 23)
        if admission.get("previousPlan") == execution_control_module().V87_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 24)
        if admission.get("previousPlan") == execution_control_module().V88_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 25)
        if admission.get("previousPlan") == execution_control_module().V89_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 26)
        if admission.get("previousPlan") == execution_control_module().V90_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 27)
        if admission.get("previousPlan") == execution_control_module().V91_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 28)
        if admission.get("previousPlan") == execution_control_module().V92_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 29)
        if admission.get("previousPlan") == execution_control_module().V93_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 30)
        if admission.get("previousPlan") == execution_control_module().V94_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 31)
        if admission.get("previousPlan") == execution_control_module().V95_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 32)
        if admission.get("previousPlan") == execution_control_module().V96_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 33)
        if admission.get("previousPlan") == execution_control_module().V97_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 34)
        if admission.get("previousPlan") == execution_control_module().V98_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 35)
        if admission.get("previousPlan") == execution_control_module().V99_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 36)
        if admission.get("previousPlan") == execution_control_module().V100_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 37)
        if admission.get("previousPlan") == execution_control_module().V101_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 38)
        if admission.get("previousPlan") == execution_control_module().V102_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 39)
        if admission.get("previousPlan") == execution_control_module().V103_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 40)
        if admission.get("previousPlan") == execution_control_module().V104_PREVIOUS["plan"]:
            ordinal = execution_control_module().standing_local_successor_ordinal(admission)
            validate_successor_standing_projection(data, execution_control, ordinal)
        if admission.get("previousPlan") == execution_control_module().V106_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 43)
        if admission.get("previousPlan") == execution_control_module().V107_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 44)
        if admission.get("previousPlan") == execution_control_module().V108_PREVIOUS["plan"]:
            validate_successor_standing_projection(data, execution_control, 45)


def validate_neutral_diagnostic_binding(data: dict[str, Any], execution_control: dict[str, Any]) -> None:
    validate_execution_control(execution_control)
    gate = execution_control["nextClaudeCodeGate"]
    active = execution_control["activeDiagnosticAuthorization"]
    require(data.get("status") == V68_NEUTRAL_DIAGNOSTIC and gate.get("status") == V68_NEUTRAL_DIAGNOSTIC
            and data.get("coordinate") == execution_control["coordinate"]
            and data.get("diagnosticBinding") == {key: active[key] for key in
                ("diagnosticId", "authorizationId", "planPath", "planSha256", "reviewPath", "reviewSha256")}
            and data.get("diagnosticBudget") == gate["diagnosticBudget"]
            and all(type(value) is int for value in data["diagnosticBudget"].values())
            and data.get("diagnosticClaimStoreIdentity") == gate["claimStoreIdentity"]
            and data.get("visibleActionAllowed") is False and data.get("implementationAllowed") is False
            and data.get("semanticReviewAllowed") is False and data.get("fullGatesAllowed") is False,
            "v68 diagnostic packet identity or budget disagrees")


def validate_order6_real_projection(data, control):
    module = execution_control_module()
    gate = control["nextClaudeCodeGate"]
    profile = module.ORDER6_REAL_PROFILES.get(gate.get("id"))
    require(profile is not None, "order-6 real diagnostic packet gate profile invalid")
    refs = profile[1]
    history = module.ORDER6_REAL_HISTORY_KEYS
    if gate["id"] == module.ORDER6_IDENTITY_GATE_ID:
        history = (*history, module.ORDER6_REAL_CLOSEOUT_KEY)
    if gate["id"] == module.ORDER6_PROJECTION_LIVE_GATE_ID:
        history = (*history, module.ORDER6_REAL_CLOSEOUT_KEY, module.ORDER6_IDENTITY_CLOSEOUT_KEY,
                   "v3StandingAcceptanceAuthorization")
    if gate["id"] in (module.ORDER6_SUPPLEMENT_LIVE_GATE_ID, module.ORDER6_WORKSPACE_LIVE_GATE_ID,
                      module.ORDER6_TREE_LIVE_GATE_ID):
        history = (*history, module.ORDER6_REAL_CLOSEOUT_KEY, module.ORDER6_IDENTITY_CLOSEOUT_KEY,
                   module.ORDER6_PROJECTION_CLOSEOUT_KEY, module.ORDER6_SUPPLEMENT_AUTHORIZATION_KEY,
                   "v3StandingAcceptanceAuthorization", "order6RuntimeClaimOfflineResult")
    if gate["id"] in (module.ORDER6_WORKSPACE_LIVE_GATE_ID, module.ORDER6_TREE_LIVE_GATE_ID):
        history = (*history, module.ORDER6_SUPPLEMENT_CLOSEOUT_KEY)
    if gate["id"] == module.ORDER6_TREE_LIVE_GATE_ID:
        history = (*history, module.ORDER6_WORKSPACE_CLOSEOUT_KEY)
    budget = data.get("previewOperationBudget")
    expected = module.order6_real_effect_budget()
    require(data.get("status") == module.ORDER6_REAL_STATUS
            and gate.get("status") == gate.get("kind") == module.ORDER6_REAL_STATUS
            and data.get("coordinate") == control.get("coordinate")
            and module.ORDER6_REAL_ALL_REFS.intersection(data) == set(refs)
            and all(key in data and data[key] == gate.get(key) for key in (
                *refs, "consumedOperation", "spentOperationPlanSha256", "entrypoint"))
            and all(data.get(key) == control.get(key) for key in history)
            and isinstance(budget, dict) and budget.keys() == expected.keys()
            and all(type(budget[key]) is int and budget[key] == gate.get(key) == value
                    for key, value in expected.items())
            and all(data.get(key) is False for key in module.ORDER6_REAL_DISABLED_FLAGS)
            and data.get("contractPolicy") == gate.get("contractPolicy") == "none"
            and data.get("browserQualificationAdmission") == gate.get("browserQualificationAdmission")
            and not any(key in data for key in (*module.V108_OFFLINE_ACTIVE_FIELDS, "correctionScope",
                        "correctionScopeSha256", "userDecisionPath", "userDecisionSha256", "allowedHarnessFiles",
                        "allowedProductFiles", "allowedTestFiles", "allowedGovernanceFiles")),
            "order-6 real diagnostic packet plan, permission, budget or spent identity disagrees")


def validate_control(data: dict[str, Any], packet: Path, *,
                     v99_synthetic_execution_control: dict[str, Any] | None = None,
                     v107_synthetic_execution_control: dict[str, Any] | None = None) -> None:
    module = execution_control_module()
    require(data.get("schemaVersion") == "navia-v3-stage-packet/v1", "invalid schemaVersion")
    require(
        data.get("status") in {
            "blocked_until_explicit_authorization",
            "authorized_awaiting_claudecode",
            "offline_corrective_required",
            "awaiting_independent_review",
            "offline_design_required",
            "offline_implementation_awaiting_claudecode",
            "offline_package_implementation",
            "offline_qualification",
            module.ORDER6_REAL_STATUS,
            "bounded_preview_admission",
            "offline_scoped_correction",
            "offline_preview_binding_correction",
            "bounded_preview_operation",
            "bounded_webpage_operation",
            V68_NEUTRAL_DIAGNOSTIC,
            "post_v99_strict_synthetic",
            "v107_strict_synthetic",
            "post_v74_local_qualification",
            "standing_local_qualification",
        },
        "unexpected packet status",
    )

    coordinate = data.get("coordinate", {})
    for key in ("version", "program", "stage", "workpack", "checkpoint"):
        require(isinstance(coordinate.get(key), str) and coordinate[key], f"missing coordinate.{key}")

    authority = data.get("authority", {})
    for key in ("executionControl", "prd", "stageGate", "workflow", "rebaseline", "checkpoint"):
        value = authority.get(key)
        require(isinstance(value, str) and value, f"missing authority.{key}")
        require((ROOT / value).is_file(), f"missing authority file: {value}")

    for key, _, scope, _ in (*module.V108_OFFLINE_PROFILES, *module.V109_OFFLINE_PROFILES):
        if key in data or data.get("correctionScope") == scope["path"]:
            control = read_standing_projection(ROOT / authority["executionControl"], "execution control")
            gate = control.get("nextClaudeCodeGate", {})
            require(key in control,
                    "packet offline registration key is not bound by the execution control")
            require(data.get("correctionScope") == scope["path"]
                    and authority["executionControl"] == "docs/active/project/design/v3-execution-control.json",
                    "post-V108 packet registration requires the canonical control and correction scope")
            if gate.get("status") == "offline_scoped_correction":
                require(data.get("status") == "offline_scoped_correction"
                        and data.get("correctionScope") == scope["path"],
                        "post-V108 packet registration requires the exact offline correction gate")
            else:
                require(data.get("status") == gate.get("status"),
                        "packet registration must mirror the execution control gate status")
    real_refs = module.ORDER6_REAL_ALL_REFS.intersection(data)
    if data.get("status") == module.ORDER6_REAL_STATUS or real_refs:
        require(data.get("status") == module.ORDER6_REAL_STATUS
                and authority["executionControl"] == "docs/active/project/design/v3-execution-control.json",
                "order-6 real diagnostic packet requires the exact execution control")
        control = read_standing_projection(ROOT / authority["executionControl"], "execution control")
        validate_execution_control(control)
        validate_order6_real_projection(data, control)
    order6_profiles = module.ORDER6_QUALIFICATION_REFS
    order6_keys = {key for keys in order6_profiles.values() for key in keys}
    order6_packet_keys = order6_keys.intersection(data)
    if order6_packet_keys:
        require(data.get("status") == "offline_qualification"
                and authority["executionControl"] == "docs/active/project/design/v3-execution-control.json",
                "order-6 local qualification packet requires the exact offline gate")

    if data.get("status") == "authorized_awaiting_claudecode":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        execution_state = execution_control.get("coordinate", {}).get("state")
        require(
            execution_state in {
                "authorized_awaiting_claudecode",
                "preauthorization_offline_corrective_awaiting_claudecode",
            },
            "authorized packet disagrees with execution control",
        )
        authorization = execution_control.get("currentAuthorization", {})
        require(authorization.get("consumed") is False, "authorized packet points to a consumed authorization")
        require(authorization.get("runId") is None, "authorized packet points to an already-bound run")
    if data.get("status") == "offline_corrective_required":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        require(
            execution_control.get("coordinate", {}).get("state")
            in {
                "offline_corrective_awaiting_claudecode",
                "preauthorization_offline_corrective_awaiting_claudecode",
            },
            "offline corrective packet disagrees with execution control",
        )
    if data.get("status") == "awaiting_independent_review":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        require(
            execution_control.get("coordinate", {}).get("state") == "awaiting_independent_review",
            "independent review packet disagrees with execution control",
        )
        authorization = execution_control.get("currentAuthorization", {})
        require(authorization.get("consumed") is True, "independent review packet points to an unspent candidate")
        require(isinstance(authorization.get("runId"), str) and authorization["runId"], "independent review packet lacks its run id")
    if data.get("status") == "blocked_until_explicit_authorization":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        require(execution_control.get("coordinate", {}).get("state") == data.get("status")
                and execution_control.get("coordinate") == data.get("coordinate"),
                "blocked packet coordinate disagrees with execution control")
        authorization = execution_control.get("currentAuthorization", {})
        require(authorization.get("consumed") is True
                and isinstance(authorization.get("runId"), str) and authorization["runId"],
                "blocked packet must retain the consumed operation identity")
        require(data.get("implementationAllowed") is False
                and data.get("visibleActionAllowed") is False
                and data.get("fullGatesAllowed") is False
                and data.get("contractPolicy") == "none",
                "blocked packet must forbid implementation, live action, full gates and contract changes")
        budget = data.get("previewOperationBudget")
        require(isinstance(budget, dict) and budget
                and all(type(value) is int and value == 0 for value in budget.values()),
                "blocked packet must expose a zero preview-operation budget")

    if data.get("status") == "offline_qualification":
        control_path = ROOT / authority["executionControl"]
        execution_control = (read_standing_projection(control_path, "execution control")
                             if order6_packet_keys
                             else json.loads(control_path.read_text(encoding="utf-8")))
        validate_execution_control(execution_control)
        gate = execution_control["nextClaudeCodeGate"]
        require(execution_control["coordinate"] == data["coordinate"], "qualification packet coordinate disagrees")
        require(data.get("implementationAllowed") is False and data.get("visibleActionAllowed") is False
                and data.get("fullGatesAllowed") is gate.get("fullGatesAllowed") and data.get("contractPolicy") == "none",
                "qualification packet permissions invalid")
        require(data.get("qualificationExecutor", "Codex") == gate.get("qualificationExecutor", "Codex"),
                "qualification packet executor disagrees")
        refs = order6_profiles.get(gate.get("id"))
        if refs is not None or order6_packet_keys:
            module = execution_control_module()
            effects = module.V99_B_EFFECT_KEYS
            budget = data.get("previewOperationBudget")
            require(refs is not None and order6_packet_keys == set(refs)
                    and authority["executionControl"] == "docs/active/project/design/v3-execution-control.json"
                    and all(data[key] == gate.get(key) for key in refs)
                    and data.get("v108PreviewCloseout") == execution_control.get("v108PreviewCloseout")
                    and (gate.get("id") != module.ORDER6_READONLY_GATE_ID
                         or data.get(module.ORDER6_LOCAL_PREDECESSOR_KEY)
                         == execution_control.get(module.ORDER6_LOCAL_PREDECESSOR_KEY))
                    and (gate.get("id") != module.ORDER6_RUNTIME_READY_GATE_ID
                         or all(data.get(key) == execution_control.get(key)
                                for key in module.ORDER6_RUNTIME_READY_HISTORY_KEYS))
                    and all(data.get(key) == gate.get(key) for key in ("consumedOperation", "spentOperationPlanSha256"))
                    and isinstance(budget, dict) and set(budget) == set(effects)
                    and all(type(budget[key]) is int and budget[key] == gate[key] for key in effects)
                    and all(data.get(key) is False for key in (
                        "productSourceChangesAllowed", "harnessSourceChangesAllowed", "testFixtureChangesAllowed",
                        "localSyntheticTestsAllowed", "semanticReviewAllowed", "privateToolImplementationAllowed",
                        "installationAllowed", "claudeDispatchAllowed", "automaticTakeoverAllowed"))
                    and not any(key in data for key in module.V108_OFFLINE_ACTIVE_FIELDS),
                    "order-6 local qualification packet plan, budget or spent identity disagrees")
        else:
            require(data.get("qualificationManifestSha256") == gate.get("qualificationManifestSha256"),
                    "qualification packet scope identity disagrees")

    if data.get("status") == "bounded_preview_admission":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        validate_preview_admission_binding(data, execution_control)

    if data.get("status") == "offline_preview_binding_correction":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        validate_preview_binding_correction_binding(data, execution_control)

    if data.get("status") == "offline_scoped_correction":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        validate_scoped_correction_binding(data, execution_control)

    if data.get("status") == "standing_local_qualification":
        execution_control = read_standing_projection(ROOT / authority["executionControl"], "execution control")
        validate_standing_local_qualification_binding(data, execution_control)

    if data.get("status") == "post_v74_local_qualification":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        validate_execution_control(execution_control)
        gate = execution_control["nextClaudeCodeGate"]
        limits = ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
                  "syntheticHeadlessBrowserMaximum", "runtimeMaximum", "userMediaTasksMaximum", "downloadsMaximum",
                  "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget",
                  "publicMetadataRequestsMaximum")
        require(data.get("coordinate") == execution_control["coordinate"] and gate.get("status") == data["status"]
                and data.get("postV74LocalQualificationAdmission") == gate["postV74LocalQualificationAdmission"]
                and type(data.get("standingRunStartsUsed")) is int
                and data["standingRunStartsUsed"] == gate.get("standingRunStartsUsed")
                and data["standingRunStartsUsed"] in (15, 16)
                and data.get("previewOperationBudget") == {key: gate[key] for key in limits}
                and all(type(value) is int for value in data["previewOperationBudget"].values())
                and all(data.get(field) is False for field in ("implementationAllowed", "visibleActionAllowed", "fullGatesAllowed")),
                "post-V74 local qualification packet disagrees")

    if data.get("status") == V68_NEUTRAL_DIAGNOSTIC:
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        validate_neutral_diagnostic_binding(data, execution_control)
    if data.get("status") in ("post_v99_strict_synthetic", "v107_strict_synthetic"):
        v107 = data["status"] == "v107_strict_synthetic"
        snapshot = v107_synthetic_execution_control if v107 else v99_synthetic_execution_control
        admission_key = "v107SyntheticAdmission" if v107 else "v99SyntheticAdmission"
        execution_control = (snapshot if snapshot is not None
                             else read_standing_projection(ROOT / authority["executionControl"], "execution control"))
        validate_execution_control(execution_control)
        gate = execution_control["nextClaudeCodeGate"]
        require(data["coordinate"] == execution_control["coordinate"] and gate["status"] == data["status"]
                and data.get(admission_key) == gate.get(admission_key)
                and data.get("previewOperationBudget") == {key: gate[key]
                    for key in execution_control_module().V99_B_EFFECT_KEYS}
                and all(type(value) is int for value in data["previewOperationBudget"].values())
                and all(data.get(key) is False for key in ("implementationAllowed", "visibleActionAllowed",
                                                           "fullGatesAllowed")),
                "strict synthetic packet authority or effect mismatch")

    if data.get("status") == "offline_design_required":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        validate_execution_control(execution_control)
        require(execution_control["coordinate"]["state"] == "offline_design_required"
                and data.get("coordinate") == execution_control["coordinate"],
                "design packet coordinate disagrees with execution control")
        require(data.get("implementationAllowed") is False, "design packet must forbid implementation")
        require(data.get("visibleActionAllowed") is False and data.get("fullGatesAllowed") is False,
                "design packet must forbid visible actions and full gates")
        require(data.get("contractPolicy") == "none", "design packet cannot change contracts")
        require(isinstance(data.get("previewOperationBudget"), dict)
                and all(value == 0 for value in data["previewOperationBudget"].values()),
                "design packet must expose zero active operation budget")
        gate = execution_control["nextClaudeCodeGate"]
        if gate.get("id") == module.ORDER6_IDENTITY_CLOSEOUT_GATE_ID:
            budget = data["previewOperationBudget"]
            require(data.get(module.ORDER6_IDENTITY_CLOSEOUT_KEY)
                    == execution_control.get(module.ORDER6_IDENTITY_CLOSEOUT_KEY)
                    and budget.keys() == set(module.V99_B_EFFECT_KEYS)
                    and all(type(value) is int and value == 0 for value in budget.values()),
                    "order-6 public identity packet closeout or zero budget disagrees")
        closeouts = {
            module.ORDER6_PROJECTION_CLOSEOUT_GATE_ID: module.ORDER6_PROJECTION_CLOSEOUT_KEY,
            module.ORDER6_SUPPLEMENT_CLOSEOUT_GATE_ID: module.ORDER6_SUPPLEMENT_CLOSEOUT_KEY,
            module.ORDER6_WORKSPACE_CLOSEOUT_GATE_ID: module.ORDER6_WORKSPACE_CLOSEOUT_KEY,
            module.ORDER6_TREE_CLOSEOUT_GATE_ID: module.ORDER6_TREE_CLOSEOUT_KEY,
        }
        if gate.get("id") in closeouts:
            budget = data["previewOperationBudget"]
            key = closeouts[gate["id"]]
            require(data.get(key) == execution_control.get(key)
                    and budget.keys() == set(module.V99_B_EFFECT_KEYS)
                    and all(type(value) is int and value == 0 for value in budget.values()),
                    "order-6 projection packet closeout or zero budget disagrees")
        if gate.get("consumedOperation", {}).get("runId") == execution_control_module().V104_RUN and any(
                key in row for row in (data, execution_control)
                for key in ("postV104AdmissionApproval", "postV104QualificationOfflineResult")):
            require(all(key in execution_control and data.get(key) == execution_control[key] for key in (
                "v104PreviewCloseout", "postV104QualificationOfflineResult", "postV104AdmissionApproval",
                "v99StrictQualification"))
                and data.get("v104SnapshotPinProof") == execution_control.get("v104SnapshotPinProof")
                and data.get("consumedOperation") == gate["consumedOperation"]
                and not any(key in data for key in ("previewStandingAuthority", "standingLocalQualificationAdmission",
                                                    "previewOperationBinding", "strictGraphRouting", "diagnosticAdmission")),
                "post-V104 offline design packet projection disagrees")
        control = execution_control_module()
        post_v105_keys = control.V105_CONTROL_KEYS[len(control.V104_CONTROL_KEYS):]
        if any(key in row for key in post_v105_keys for row in (data, execution_control)):
            require(all(data.get(key) == execution_control.get(key) for key in control.V105_CONTROL_KEYS)
                    and data.get("postV105AdmissionApproval") == control.V105_SCOPE
                    and data.get("v105LocalOnlyCloseout") == control.V105_CLOSEOUT
                    and data.get("consumedOperation") == gate.get("consumedOperation")
                    and not any(key in data for key in ("previewStandingAuthority", "standingLocalQualificationAdmission",
                                                        "previewOperationBinding", "strictGraphRouting", "diagnosticAdmission")),
                    "post-V105 offline design packet projection disagrees")

    if data.get("status") == "offline_implementation_awaiting_claudecode":
        execution_control = json.loads((ROOT / authority["executionControl"]).read_text(encoding="utf-8"))
        validate_execution_control(execution_control)
        require(execution_control["coordinate"]["state"] == data["status"], "implementation packet disagrees with execution control")
        require(data.get("implementationAllowed") is True, "implementation packet permission is missing")
        require(data.get("visibleActionAllowed") is False, "implementation packet must forbid visible actions")
        gate = execution_control["nextClaudeCodeGate"]
        if gate.get("implementationProfile") in {"stage_c_web_source_return_v1", "stage_c_media_preview_integration_v1"}:
            require(data.get("contractPolicy") == "none", "web source-return cannot change contracts")
            require(data.get("implementationScopeManifestSha256") == gate.get("implementationScopeManifestSha256"),
                    "web source-return packet scope identity disagrees")
        else:
            require(data.get("contractPolicy") == "explicit_versioned_product_and_acceptance_changes", "implementation packet contract delta is missing")
            require(data.get("contractManifestSha256") == gate.get("contractManifestSha256"),
                    "implementation packet contract identity disagrees")

    if data.get("status") in {"offline_package_implementation", "bounded_preview_operation", "bounded_webpage_operation"}:
        execution_control = read_standing_projection(ROOT / authority["executionControl"], "execution control")
        validate_execution_control(execution_control)
        require(data["coordinate"] == execution_control["coordinate"], "delivery packet coordinate disagrees")
        require(execution_control["coordinate"]["state"] == data["status"], "delivery packet state disagrees")
        gate = execution_control["nextClaudeCodeGate"]
        require(data.get("implementationAllowed") is gate.get("implementationAllowed"),
                "delivery packet implementation permission disagrees")
        require(data.get("visibleActionAllowed") is gate.get("visibleActionAllowed"),
                "delivery packet phase permissions disagree; cannot grant different live actions")
        require(data.get("contractRoot") == gate.get("contractRoot")
                and data.get("contractManifestSha256") == gate.get("contractManifestSha256"),
                "delivery packet contract binding disagrees")
        if data.get("status") == "bounded_preview_operation" and gate.get("operationProfile") == "risk_v1":
            validate_bounded_preview_operation_binding(data, execution_control)

    denominator = data.get("denominator", [])
    require(len(denominator) == 6, "Stage B closeout denominator must contain six sources")
    require([row.get("order") for row in denominator] == [1, 2, 3, 4, 5, 6], "invalid source order")
    require(len({row.get("bvid") for row in denominator}) == 6, "source identities must be unique")

    workpacks = data.get("workpacks", [])
    require([row.get("id") for row in workpacks] == ["GC-B6B", "B6-HOST-REVIEW", "B7"], "invalid workpack order")
    for workpack in workpacks:
        for key in ("owner", "authorizationClass", "entry", "exit", "oracle"):
            require(workpack.get(key) not in (None, "", []), f"{workpack.get('id')} missing {key}")

    candidate = workpacks[0]
    require(candidate.get("entry") == "scripts/stage_b_b5_3/prepare_candidate.mjs", "candidate must use the sealed entrypoint")
    require(candidate.get("authorizationClass") == "visible_private_external", "candidate authorization class is wrong")
    require(candidate.get("requiresExplicitUserAuthorization") is True, "candidate must require explicit authorization")
    require(workpacks[1].get("owner") == "independent_host_evaluator", "positive review owner is not independent")
    require(workpacks[2].get("owner") == "independent_codex_reviewer", "B-7 owner is not independent")

    forbidden = set(data.get("forbiddenEntrypoints", []))
    require({"scripts/stage_b_b5_3/sequencer.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs"} <= forbidden, "direct runner entrypoints are not forbidden")

    budget = data.get("externalActionBudget", {})
    require(budget.get("candidateRuns") == 1, "candidate run budget must be one")
    require(budget.get("retries") == 0, "retry budget must be zero")
    require(budget.get("reserveSources") == 0, "reserve budget must be zero")
    require(budget.get("primarySources") == 6, "primary source budget must be six")

    branches = data.get("branchPolicy", {})
    require(branches.get("machineNegative", {}).get("reviewAllowed") is False, "negative machine gate must forbid review")
    require(branches.get("machinePositive", {}).get("reviewOwner") == "independent_host_evaluator", "positive review owner is not independent")

    stops = set(data.get("hardStops", []))
    required_stops = {
        "authority_or_source_drift",
        "fatal_or_major",
        "public_contract_or_security_change",
        "cleanup_or_owned_process_failure",
        "machine_negative_before_review",
        "independent_review_boundary",
        "stage_boundary",
    }
    require(required_stops <= stops, "packet is missing a hard stop")

    command_text = "\n".join(data.get("commands", {}).values())
    require("prepare_candidate.mjs" in command_text, "sealed candidate command is missing")
    require("sequencer.mjs" not in command_text and "run_one_bvid.mjs" not in command_text, "commands bypass the sealed entrypoint")
    require(not re.search(r"<[^>]+>|\b(?:TODO|TBD)\b", command_text), "commands contain a placeholder")

    for name in REQUIRED_FILES:
        text = (packet / name).read_text(encoding="utf-8")
        require(not re.search(r"\b(?:TODO|TBD)\b", text), f"unresolved placeholder in {name}")


def validate_v99_synthetic_authority_snapshot(packet: Path, execution_path: Path):
    module = execution_control_module()
    stage_path = packet / "stage-control.json"
    execution_bytes, stage_bytes = execution_path.read_bytes(), stage_path.read_bytes()
    execution = module.parse_standing_json(execution_bytes, "post-V99 execution control")
    stage = module.parse_standing_json(stage_bytes, "post-V99 stage packet")
    require(execution["nextClaudeCodeGate"]["status"] == module.V99_B_SYNTHETIC_GATE
            and stage["status"] == module.V99_B_SYNTHETIC_GATE, "post-V99 synthetic authority inactive")
    validate_manifest(packet, stage_control_bytes=stage_bytes)
    validate_control(stage, packet, v99_synthetic_execution_control=execution)
    gate = execution["nextClaudeCodeGate"]
    plan = module.validate_v99_synthetic_admission(execution, gate, ROOT)
    require(execution_path.read_bytes() == execution_bytes and stage_path.read_bytes() == stage_bytes,
            "post-V99 synthetic authority changed during snapshot validation")
    return gate["v99SyntheticAdmission"], plan


def validate_v107_synthetic_authority_snapshot(packet: Path, design: Path):
    module = execution_control_module()
    stage_path = packet / "stage-control.json"
    execution_bytes, stage_bytes = design.read_bytes(), stage_path.read_bytes()
    execution = module.parse_standing_json(execution_bytes, "V107 execution control")
    stage = module.parse_standing_json(stage_bytes, "V107 stage packet")
    gate = execution["nextClaudeCodeGate"]
    require(gate["status"] == stage["status"] == module.V107_SYNTHETIC_GATE,
            "V107 synthetic authority inactive")
    validate_manifest(packet, stage_control_bytes=stage_bytes)
    validate_control(stage, packet, v107_synthetic_execution_control=execution)
    plan = module.validate_v107_synthetic_admission(execution, gate, ROOT)
    require(design.read_bytes() == execution_bytes and stage_path.read_bytes() == stage_bytes,
            "V107 synthetic authority changed during snapshot validation")
    return gate["v107SyntheticAdmission"], plan


def validate(packet: Path) -> None:
    require(packet.is_dir(), f"missing stage packet: {packet}")
    for name in REQUIRED_FILES:
        require((packet / name).is_file(), f"missing packet payload: {name}")
    data = read_standing_projection(packet / "stage-control.json", "stage packet")
    validate_control(data, packet)
    validate_manifest(packet)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("packet", nargs="?", type=Path, default=DEFAULT_PACKET)
    args = parser.parse_args()
    packet = args.packet.resolve()
    try:
        validate(packet)
    except (OSError, json.JSONDecodeError, ValueError) as error:
        raise SystemExit(str(error)) from error
    control = read_standing_projection(packet / "stage-control.json", "stage packet")
    print(f"V3 stage packet OK: {len(control['workpacks'])} workpacks, status={control['status']}")


if __name__ == "__main__":
    main()
