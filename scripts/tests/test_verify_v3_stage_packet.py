from __future__ import annotations

import hashlib
import importlib
import json
import shutil
from pathlib import Path

import pytest
from unittest.mock import patch

from scripts.verify_v3_stage_packet import (
    DEFAULT_PACKET,
    REQUIRED_FILES,
    ROOT,
    validate,
    validate_control,
    validate_bounded_preview_operation_binding,
    validate_preview_admission_binding,
    validate_preview_binding_correction_binding,
    validate_scoped_correction_binding,
    validate_standing_local_qualification_binding,
    validate_neutral_diagnostic_binding,
    V68_NEUTRAL_DIAGNOSTIC,
)
from scripts.verify_v3_execution_control import (
    V76_STANDING_BASIS_SHA256, V79_PREVIOUS, V80_PREVIOUS, V81_PREVIOUS, V82_PREVIOUS, V82_STANDING_DIRECTION,
    V83_PREVIOUS, V84_PREVIOUS, V85_PREVIOUS, V86_PREVIOUS, V87_PREVIOUS, V88_PREVIOUS, V89_PREVIOUS, V90_PREVIOUS,
    V91_PREVIOUS, V92_PREVIOUS, V93_PREVIOUS, V94_PREVIOUS, V95_PREVIOUS, V96_PREVIOUS,
)


def rewrite_manifest(packet: Path) -> None:
    rows = []
    for name in REQUIRED_FILES:
        digest = hashlib.sha256((packet / name).read_bytes()).hexdigest()
        rows.append(f"{digest}  {name}")
    (packet / "PAYLOAD_MANIFEST.sha256").write_text("\n".join(rows) + "\n", encoding="utf-8")


SUCCESSOR_OFFLINE_REGISTRATION_KEY = "postV108DualPreviewSuccessorOfflineRegistration"
OPERATOR_ROLE_MIGRATION_KEY = "postV108OperatorRoleMigration"
LEGACY_GATE_ID = "LEGACY-PRE-SUCCESSOR-SCOPE-PROJECTION"
SUCCESSOR_GATE_ID = "STAGE-C-HPREVIEW-POST-V108-SUCCESSOR"
SUCCESSOR_SCOPE_PATH = ("docs/active/project/design/gc-stage-c-visual-workspace/"
                        "242-hpreview-post-v108-combined-admission-request.md")


def legacy_control(control: dict) -> dict:
    """Project the live control onto a gate that precedes the post-V108 successor.

    The post-V108 successor package owns the successor scope registration and
    the operator role migration, and the live control carries both only while
    its own gate is the next gate. A synthetic control parked at an older scope
    therefore keeps neither, and keeps that scope's historical operator role.
    """
    candidate = json.loads(json.dumps(control))
    candidate.pop(SUCCESSOR_OFFLINE_REGISTRATION_KEY, None)
    candidate.pop(OPERATOR_ROLE_MIGRATION_KEY, None)
    gate = candidate["nextClaudeCodeGate"]
    gate["owner"] = "Codex"
    gate["id"] = LEGACY_GATE_ID
    for key in ("correctionScope", "correctionScopeSha256", "userDecisionPath", "userDecisionSha256"):
        gate.pop(key, None)
    return candidate


def test_post_v80_packet_entry_rejects_duplicate_fields_before_projecting(tmp_path):
    packet = tmp_path / "packet"
    shutil.copytree(DEFAULT_PACKET, packet)
    path = packet / "stage-control.json"
    path.write_text(path.read_text().replace("{", '{"status":"bounded_preview_operation",', 1))
    rewrite_manifest(packet)
    with pytest.raises(ValueError, match="duplicate standing stage packet field"):
        validate(packet)


def test_v78_second_dual_packet_rejects_delta_and_material_drift():
    coordinate = {"state": "bounded_preview_operation"}
    material = {"path": "material.json", "sha256": "1" * 64}
    delta = {"path": "qualification-delta.json", "sha256": "2" * 64}
    standing = {"approval": {"path": "approval.json", "sha256": "3" * 64}}
    attempt = {"ordinal": 15, "changeEvidence": material}
    gate = {"kind": "bounded_user_preview", "operationProfile": "risk_v1", "standingAttempt": attempt,
            "graphDelegation": {"profile": "route_a_v76_standing_successor_v1"}, "routeAProposalSha256": "4" * 64,
            "browserQualification": {}, "browserQualificationDelta": delta}
    binding = {key: gate.get(key) for key in ("operationProfile", "operationPlanPath", "operationPlanSha256",
        "operationReviewPath", "operationReviewSha256", "operationRunId", "operationAuthorizationId")}
    budget = dict.fromkeys(("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
        "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum",
        "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget", "publicMetadataRequestsMaximum"))
    packet = {**gate, "status": coordinate["state"], "coordinate": coordinate, "implementationAllowed": False,
              "visibleActionAllowed": True, "fullGatesAllowed": False, "contractPolicy": "none",
              "previewOperationBinding": binding, "previewStandingAuthority": standing, "previewOperationBudget": budget}
    control = {"coordinate": coordinate, "nextClaudeCodeGate": gate, "previewStandingAuthority": standing,
               "v79MappingMaterial": material}
    with patch("scripts.verify_v3_stage_packet.validate_execution_control"):
        validate_bounded_preview_operation_binding(packet, control)
        for changed_packet, changed_control in (({**packet, "browserQualificationDelta": {}}, control),
                                                (packet, {**control, "v79MappingMaterial": None})):
            with pytest.raises(ValueError, match="standing packet decision or predecessor disagrees"):
                validate_bounded_preview_operation_binding(changed_packet, changed_control)


def verify_v81_closeout_projection_rejections(validate, packet, control):
    key = "v81DualPreviewCloseout"
    for changed_packet, changed_control in (
        ({k: v for k, v in packet.items() if k != key}, control),
        ({**packet, key: {**packet[key], "providerCallsRecorded": False}}, control),
        (packet, {k: v for k, v in control.items() if k != key}),
    ):
        with pytest.raises(ValueError, match="post-V81 packet closeout projection disagrees"):
            validate(changed_packet, changed_control)


V82_PROJECTION = {"v82LocalOnlyPreviewCloseout": V82_PREVIOUS["controller"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V83_PROJECTION = {"v83PreviewCloseout": V83_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V84_PROJECTION = {"v84PreviewCloseout": V84_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V85_PROJECTION = {"v85PreviewCloseout": V85_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V86_PROJECTION = {"v86PreviewCloseout": V86_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V87_PROJECTION = {"v87PreviewCloseout": V87_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V88_PROJECTION = {"v88PreviewCloseout": V88_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V89_PROJECTION = {"v89PreviewCloseout": V89_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V90_PROJECTION = {"v90PreviewCloseout": V90_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V91_PROJECTION = {"v91PreviewCloseout": V91_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V92_PROJECTION = {"v92PreviewCloseout": V92_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V93_PROJECTION = {"v93PreviewCloseout": V93_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V94_PROJECTION = {"v94PreviewCloseout": V94_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V95_PROJECTION = {"v95PreviewCloseout": V95_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}
V96_PROJECTION = {"v96PreviewCloseout": V96_PREVIOUS["closeout"],
                  "hpreviewStandingUserDirection": V82_STANDING_DIRECTION}


def verify_successor_projection_rejections(validate, packet, control, projection, version):
    for key, reference in projection.items():
        wrong = {**reference, "sha256": "0" * 64}
        for changed_packet, changed_control in (
            ({k: v for k, v in packet.items() if k != key}, control),
            ({**packet, key: wrong}, control),
            (packet, {k: v for k, v in control.items() if k != key}),
            ({**packet, key: wrong}, {**control, key: wrong}),
        ):
            with pytest.raises(ValueError, match=f"post-{version} packet {key} projection disagrees"):
                validate(changed_packet, changed_control)


@pytest.mark.parametrize("ordinal,previous", [
    (16, V79_PREVIOUS), (17, V80_PREVIOUS), (18, V81_PREVIOUS), (19, V82_PREVIOUS), (20, V83_PREVIOUS),
    (21, V84_PREVIOUS), (22, V85_PREVIOUS), (23, V86_PREVIOUS), (24, V87_PREVIOUS), (25, V88_PREVIOUS),
    (26, V89_PREVIOUS), (27, V90_PREVIOUS), (28, V91_PREVIOUS), (29, V92_PREVIOUS), (30, V93_PREVIOUS),
    (31, V94_PREVIOUS), (32, V95_PREVIOUS), (33, V96_PREVIOUS),
])
def test_post_v79_dual_packet_requires_exact_admission_and_rejects_old_delta(ordinal, previous):
    coordinate = {"state": "bounded_preview_operation"}
    admission = {"path": "synthetic-intent.json", "sha256": "a" * 64}
    authority = {"envelope": {"path": "envelope.json", "sha256": "b" * 64},
                 "approval": {"path": "approval.json", "sha256": "c" * 64}}
    attempt = {"ordinal": ordinal, "previous": previous, "changeEvidence": admission}
    binding = {"operationProfile": "risk_v1", "operationPlanPath": "plan.json", "operationPlanSha256": "1" * 64,
               "operationReviewPath": "review.json", "operationReviewSha256": "2" * 64,
               "operationRunId": "gc-b6b-20261208T100600Z", "operationAuthorizationId": "authorization-hpreview-c3b-20261208T100600Z"}
    budget = dict.fromkeys(("syntheticHeadlessBrowserMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                            "retryBudget", "reserveBudget"), 0)
    budget.update(providerRequestsMaximum=16, graphRequestsMaximum=1, cookieReadsMaximum=1, browserMaximum=1,
                  userMediaTasksMaximum=2, downloadsMaximum=2, publicMetadataRequestsMaximum=2)
    common = {"standingAttempt": attempt, "postV79Admission": admission, "routeAProposalSha256": V76_STANDING_BASIS_SHA256,
              "graphDelegation": {"profile": "route_a_v76_standing_successor_v1"},
              "browserQualification": {"receipt": {"path": "qualification.json", "sha256": "9" * 64}}}
    gate = {**binding, **budget, **common, "kind": "bounded_user_preview"}
    control = {"coordinate": coordinate, "nextClaudeCodeGate": gate, "previewStandingAuthority": authority}
    packet = {**common, "coordinate": coordinate, "status": coordinate["state"], "visibleActionAllowed": True,
              "implementationAllowed": False, "fullGatesAllowed": False, "contractPolicy": "none",
              "previewStandingAuthority": authority, "previewOperationBinding": binding, "previewOperationBudget": budget}
    if ordinal == 18:
        control["v81DualPreviewCloseout"] = {"plan": V81_PREVIOUS["plan"], "providerCallsRecorded": 0}
        packet["v81DualPreviewCloseout"] = dict(control["v81DualPreviewCloseout"])
    if ordinal == 19:
        control.update(V82_PROJECTION)
        packet.update(V82_PROJECTION)
    if ordinal == 20:
        control.update(V83_PROJECTION)
        packet.update(V83_PROJECTION)
    if ordinal == 21:
        control.update(V84_PROJECTION)
        packet.update(V84_PROJECTION)
    if ordinal == 22:
        control.update(V85_PROJECTION)
        packet.update(V85_PROJECTION)
    if ordinal == 23:
        control.update(V86_PROJECTION)
        packet.update(V86_PROJECTION)
    if ordinal == 24:
        control.update(V87_PROJECTION)
        packet.update(V87_PROJECTION)
    if ordinal == 25:
        control.update(V88_PROJECTION)
        packet.update(V88_PROJECTION)
    if ordinal == 26:
        control.update(V89_PROJECTION)
        packet.update(V89_PROJECTION)
    if ordinal == 27:
        control.update(V90_PROJECTION)
        packet.update(V90_PROJECTION)
    if ordinal == 28:
        control.update(V91_PROJECTION)
        packet.update(V91_PROJECTION)
    if ordinal == 29:
        control.update(V92_PROJECTION)
        packet.update(V92_PROJECTION)
    if ordinal == 30:
        control.update(V93_PROJECTION)
        packet.update(V93_PROJECTION)
    if ordinal == 31:
        control.update(V94_PROJECTION)
        packet.update(V94_PROJECTION)
    if ordinal == 32:
        control.update(V95_PROJECTION)
        packet.update(V95_PROJECTION)
    if ordinal == 33:
        control.update(V96_PROJECTION)
        packet.update(V96_PROJECTION)
    with patch("scripts.verify_v3_stage_packet.validate_execution_control"):
        validate_bounded_preview_operation_binding(packet, control)
        for changed_packet in ({**packet, "postV79Admission": None}, {**packet, "browserQualificationDelta": None}):
            with pytest.raises(ValueError, match="post-V79 dual packet admission disagrees"):
                validate_bounded_preview_operation_binding(changed_packet, control)
        if ordinal == 18:
            verify_v81_closeout_projection_rejections(validate_bounded_preview_operation_binding, packet, control)
        if ordinal == 19:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V82_PROJECTION, "V82")
        if ordinal == 20:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V83_PROJECTION, "V83")
        if ordinal == 21:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V84_PROJECTION, "V84")
        if ordinal == 22:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V85_PROJECTION, "V85")
        if ordinal == 23:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V86_PROJECTION, "V86")
        if ordinal == 24:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V87_PROJECTION, "V87")
        if ordinal == 25:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V88_PROJECTION, "V88")
        if ordinal == 26:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V89_PROJECTION, "V89")
        if ordinal == 27:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V90_PROJECTION, "V90")
        if ordinal == 28:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V91_PROJECTION, "V91")
        if ordinal == 29:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V92_PROJECTION, "V92")
        if ordinal == 30:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V93_PROJECTION, "V93")
        if ordinal == 31:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V94_PROJECTION, "V94")
        if ordinal == 32:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V95_PROJECTION, "V95")
        if ordinal == 33:
            verify_successor_projection_rejections(validate_bounded_preview_operation_binding, packet, control,
                                                   V96_PROJECTION, "V96")
        if ordinal in range(18, 34):
            wrong_attempt = {**attempt, "previous": V80_PREVIOUS}
            with pytest.raises(ValueError, match="post-V79 dual packet admission disagrees"):
                validate_bounded_preview_operation_binding(
                    {**packet, "standingAttempt": wrong_attempt},
                    {**control, "nextClaudeCodeGate": {**gate, "standingAttempt": wrong_attempt}})
        with pytest.raises(ValueError, match="post-V79 dual packet budget is not exact"):
            validate_bounded_preview_operation_binding(
                {**packet, "previewOperationBudget": {**budget, "cookieReadsMaximum": True}}, control)


@pytest.mark.parametrize("previous", [
    V79_PREVIOUS, V80_PREVIOUS, V81_PREVIOUS, V82_PREVIOUS, V83_PREVIOUS, V84_PREVIOUS, V85_PREVIOUS, V86_PREVIOUS,
    V87_PREVIOUS, V88_PREVIOUS, V89_PREVIOUS, V90_PREVIOUS, V91_PREVIOUS, V92_PREVIOUS, V93_PREVIOUS, V94_PREVIOUS,
    V95_PREVIOUS, V96_PREVIOUS,
])
def test_post_v79_local_packet_mirrors_build_admission_without_external_budget_drift(previous):
    coordinate = {"state": "standing_local_qualification"}
    authority = {"envelope": {"path": "envelope.json", "sha256": "1" * 64},
                 "approval": {"path": "approval.json", "sha256": "2" * 64}}
    admission = {"previousPlan": previous["plan"], "plan": {"path": "local-plan.json", "sha256": "3" * 64},
                 "review": {"path": "local-review.json", "sha256": "4" * 64},
                 "postV79Admission": {"path": "intent.json", "sha256": "5" * 64}}
    budget = dict.fromkeys(("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "runtimeMaximum",
                            "userMediaTasksMaximum", "publicMetadataRequestsMaximum", "downloadsMaximum", "importsMaximum",
                            "audioOutputMaximum", "tabCaptureMaximum", "syntheticHeadlessBrowserMaximum", "retryBudget", "reserveBudget"), 0)
    budget["browserMaximum"] = 1
    gate = {**budget, "status": coordinate["state"], "contractPolicy": "none", "standingLocalQualificationAdmission": admission}
    control = {"coordinate": coordinate, "previewStandingAuthority": authority, "nextClaudeCodeGate": gate}
    packet = {"coordinate": coordinate, "status": coordinate["state"], "previewOperationBudget": budget,
              "standingLocalQualificationAdmission": admission, "previewStandingAuthority": authority, "contractPolicy": "none",
              "implementationAllowed": False, "visibleActionAllowed": False, "fullGatesAllowed": False}
    if previous == V81_PREVIOUS:
        control["v81DualPreviewCloseout"] = {"plan": V81_PREVIOUS["plan"], "providerCallsRecorded": 0}
        packet["v81DualPreviewCloseout"] = dict(control["v81DualPreviewCloseout"])
    if previous == V82_PREVIOUS:
        control.update(V82_PROJECTION)
        packet.update(V82_PROJECTION)
    if previous == V83_PREVIOUS:
        control.update(V83_PROJECTION)
        packet.update(V83_PROJECTION)
    if previous == V84_PREVIOUS:
        control.update(V84_PROJECTION)
        packet.update(V84_PROJECTION)
    if previous == V85_PREVIOUS:
        control.update(V85_PROJECTION)
        packet.update(V85_PROJECTION)
    if previous == V86_PREVIOUS:
        control.update(V86_PROJECTION)
        packet.update(V86_PROJECTION)
    if previous == V87_PREVIOUS:
        control.update(V87_PROJECTION)
        packet.update(V87_PROJECTION)
    if previous == V88_PREVIOUS:
        control.update(V88_PROJECTION)
        packet.update(V88_PROJECTION)
    if previous == V89_PREVIOUS:
        control.update(V89_PROJECTION)
        packet.update(V89_PROJECTION)
    if previous == V90_PREVIOUS:
        control.update(V90_PROJECTION)
        packet.update(V90_PROJECTION)
    if previous == V91_PREVIOUS:
        control.update(V91_PROJECTION)
        packet.update(V91_PROJECTION)
    if previous == V92_PREVIOUS:
        control.update(V92_PROJECTION)
        packet.update(V92_PROJECTION)
    if previous == V93_PREVIOUS:
        control.update(V93_PROJECTION)
        packet.update(V93_PROJECTION)
    if previous == V94_PREVIOUS:
        control.update(V94_PROJECTION)
        packet.update(V94_PROJECTION)
    if previous == V95_PREVIOUS:
        control.update(V95_PROJECTION)
        packet.update(V95_PROJECTION)
    if previous == V96_PREVIOUS:
        control.update(V96_PROJECTION)
        packet.update(V96_PROJECTION)
    with patch("scripts.verify_v3_stage_packet.validate_execution_control"):
        validate_standing_local_qualification_binding(packet, control)
        if previous == V81_PREVIOUS:
            verify_v81_closeout_projection_rejections(validate_standing_local_qualification_binding, packet, control)
        if previous == V82_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V82_PROJECTION, "V82")
        if previous == V83_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V83_PROJECTION, "V83")
        if previous == V84_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V84_PROJECTION, "V84")
        if previous == V85_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V85_PROJECTION, "V85")
        if previous == V86_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V86_PROJECTION, "V86")
        if previous == V87_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V87_PROJECTION, "V87")
        if previous == V88_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V88_PROJECTION, "V88")
        if previous == V89_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V89_PROJECTION, "V89")
        if previous == V90_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V90_PROJECTION, "V90")
        if previous == V91_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V91_PROJECTION, "V91")
        if previous == V92_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V92_PROJECTION, "V92")
        if previous == V93_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V93_PROJECTION, "V93")
        if previous == V94_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V94_PROJECTION, "V94")
        if previous == V95_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V95_PROJECTION, "V95")
        if previous == V96_PREVIOUS:
            verify_successor_projection_rejections(validate_standing_local_qualification_binding, packet, control,
                                                   V96_PROJECTION, "V96")
        for changed_packet in (
            {**packet, "standingLocalQualificationAdmission": {**admission, "postV79Admission": None}},
            {**packet, "previewOperationBudget": {**budget, "cookieReadsMaximum": 1}},
        ):
            with pytest.raises(ValueError, match="standing local qualification packet disagrees"):
                validate_standing_local_qualification_binding(changed_packet, control)
        with pytest.raises(ValueError, match="cannot change contracts"):
            validate_standing_local_qualification_binding({**packet, "contractPolicy": "override"}, control)


def test_v68_packet_mirrors_exact_offline_review_paths_and_zero_budget():
    proposal = ROOT / "docs/active/project/design/stage-c-route-a-v68-preparation-scope-proposal.json"
    scope = json.loads(proposal.read_bytes())
    window = dict(scope["standingWindow"])
    starts = window.pop("actualStartsUsed")
    gate = {"kind": "codex_scoped_offline_correction", "owner": "Codex",
            "correctionScope": str(proposal.relative_to(ROOT)),
            "correctionScopeSha256": hashlib.sha256(proposal.read_bytes()).hexdigest(),
            "allowedHarnessFiles": list(scope["proposedHarnessBaselinePins"])
            + scope["proposedDiagnosticFilesRequiredAbsentAtBaseline"],
            "allowedProductFiles": [], "allowedGovernanceFiles": list(scope["proposedGovernanceBaselinePins"]),
            "standingWindow": window, "standingRunStartsUsed": starts,
            "scopeReviewPath": "review", "scopeReviewSha256": "0" * 64,
            "harnessSourceChangesAllowed": True, "productSourceChangesAllowed": False,
            "testFixtureChangesAllowed": True, "localSyntheticTestsAllowed": True,
            "claudeDispatchAllowed": False, "privateToolImplementationAllowed": False, "installationAllowed": False}
    budget = {**scope["offlineBudget"], **dict.fromkeys(("syntheticHeadlessBrowserMaximum", "downloadsMaximum",
                                                         "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum"), 0)}
    packet = {**gate, "status": "offline_scoped_correction", "coordinate": {"state": "offline_scoped_correction"},
              "implementationAllowed": True, "visibleActionAllowed": False, "fullGatesAllowed": False,
              "contractPolicy": "none", "previewOperationBudget": budget}
    execution = {"coordinate": packet["coordinate"], "nextClaudeCodeGate": gate}
    with patch("scripts.verify_v3_stage_packet.validate_execution_control"):
        validate_scoped_correction_binding(packet, execution)
        for changed in ({"diagnosticAdmission": {}}, {"scopeReviewSha256": "1" * 64},
                        {"allowedHarnessFiles": []}, {"standingRunStartsUsed": starts - 1}):
            with pytest.raises(ValueError, match="offline packet scope or review disagrees"):
                validate_scoped_correction_binding({**packet, **changed}, execution)
        with pytest.raises(ValueError, match="complete zero external budgets"):
            validate_scoped_correction_binding(
                {**packet, "previewOperationBudget": {**budget, "runtimeMaximum": 1}}, execution)


def test_v68_live_diagnostic_packet_refuses_plan_or_claim_store_drift():
    binding = {key: f"approved-{key}" for key in
               ("diagnosticId", "authorizationId", "planPath", "planSha256", "reviewPath", "reviewSha256")}
    budget = {"providerRequestsMaximum": 1, "browserMaximum": 0}
    coordinate = {"stage": "Stage C", "state": V68_NEUTRAL_DIAGNOSTIC}
    store = {"dev": 1, "ino": 2, "uid": 1000}
    execution = {"coordinate": coordinate, "activeDiagnosticAuthorization": binding,
        "nextClaudeCodeGate": {"status": V68_NEUTRAL_DIAGNOSTIC, "diagnosticBudget": budget,
                               "claimStoreIdentity": store}}
    packet = {"status": V68_NEUTRAL_DIAGNOSTIC, "coordinate": coordinate, "diagnosticBinding": binding,
        "diagnosticBudget": budget, "diagnosticClaimStoreIdentity": store, "visibleActionAllowed": False,
        "implementationAllowed": False, "semanticReviewAllowed": False, "fullGatesAllowed": False}
    with patch("scripts.verify_v3_stage_packet.validate_execution_control"):
        validate_neutral_diagnostic_binding(packet, execution)
        for changed in ({"diagnosticBinding": {**binding, "planSha256": "drift"}},
                        {"diagnosticBudget": {**budget, "browserMaximum": False}},
                        {"diagnosticClaimStoreIdentity": {**store, "ino": 502}}, {"visibleActionAllowed": True}):
            with pytest.raises(ValueError, match="diagnostic packet identity or budget disagrees"):
                validate_neutral_diagnostic_binding({**packet, **changed}, execution)


@pytest.mark.parametrize("scope_name", [
    "250-hpreview-offline-delivery-scope-proposal.json",
    "255-hpreview-owned-prelaunch-offline-scope.json",
    "259-hpreview-launcher-custody-offline-scope.json",
    "263-hpreview-single-cookie-read-offline-scope.json",
    "270-hpreview-preflight-handoff-offline-scope.json",
])
def test_delivery_packet_cannot_claim_nonzero_runtime_or_claude_dispatch(scope_name):
    scope_path = ROOT / "docs/active/project/design/gc-stage-c-visual-workspace" / scope_name
    scope = json.loads(scope_path.read_bytes())
    control = json.loads((DEFAULT_PACKET / "stage-control.json").read_bytes())
    control["status"] = "offline_scoped_correction"
    control["coordinate"]["state"] = control["status"]
    gate = {**scope["proposedGate"], "correctionScope": str(scope_path.relative_to(ROOT)),
            "correctionScopeSha256": hashlib.sha256(scope_path.read_bytes()).hexdigest(),
            "scopeReviewPath": "review", "scopeReviewSha256": "9" * 64}
    control.update(gate, previewOperationBudget=scope["externalBudgets"].copy())
    execution = {"coordinate": control["coordinate"], "nextClaudeCodeGate": gate}
    with patch("scripts.verify_v3_stage_packet.validate_execution_control"):
        validate_scoped_correction_binding(control, execution)
        control["previewOperationBudget"]["runtimeMaximum"] = 1
        with pytest.raises(ValueError, match="complete zero external budgets"):
            validate_scoped_correction_binding(control, execution)
        control["previewOperationBudget"]["runtimeMaximum"] = 0
        control["claudeDispatchAllowed"] = True
        with pytest.raises(ValueError, match="flags disagree"):
            validate_scoped_correction_binding(control, execution)


def copy_packet(tmp_path: Path) -> Path:
    target = tmp_path / "packet"
    shutil.copytree(DEFAULT_PACKET, target)
    control = target / "stage-control.json"
    data = json.loads(control.read_text(encoding="utf-8"))
    execution = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text(encoding="utf-8"))
    gate = execution["nextClaudeCodeGate"]
    if gate["status"] == "bounded_preview_operation" and gate.get("operationProfile") == "risk_v1":
        data.update({
            "status": gate["status"],
            "coordinate": execution["coordinate"],
            "implementationAllowed": False,
            "visibleActionAllowed": True,
            "fullGatesAllowed": False,
            "contractPolicy": "none",
            "contractRoot": gate["contractRoot"],
            "contractManifestSha256": gate["contractManifestSha256"],
            "previewOperationBinding": {key: gate.get(key) for key in (
                "operationProfile", "operationPlanPath", "operationPlanSha256",
                "operationReviewPath", "operationReviewSha256", "operationRunId",
                "operationAuthorizationId")},
            "previewOperationBudget": {key: gate.get(key) for key in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                "retryBudget", "reserveBudget")},
        })
    elif gate["status"] == "blocked_until_explicit_authorization":
        data.update({
            "status": gate["status"],
            "coordinate": execution["coordinate"],
            "implementationAllowed": False,
            "visibleActionAllowed": False,
            "fullGatesAllowed": False,
            "contractPolicy": "none",
            "previewOperationBudget": {key: 0 for key in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                "retryBudget", "reserveBudget",
            )},
        })
    elif gate["status"] == "offline_scoped_correction":
        data.update({
            "status": gate["status"],
            "coordinate": execution["coordinate"],
            "implementationAllowed": True,
            "visibleActionAllowed": False,
            "fullGatesAllowed": False,
            "contractPolicy": "none",
            "correctionScope": gate["correctionScope"],
            "correctionScopeSha256": gate["correctionScopeSha256"],
        })
        if gate["correctionScope"].endswith("242-bounded-preview-operation-correction-2026-12-02.json"):
            keys = (
                "operationProfile", "operationPlanPath", "operationPlanSha256",
                "operationReviewPath", "operationReviewSha256", "operationRunId",
                "operationAuthorizationId",
            )
            data["previewOperationBinding"] = {key: gate[key] for key in keys}
    elif gate["status"] == "bounded_preview_admission":
        data.update({
            "status": gate["status"],
            "coordinate": execution["coordinate"],
            "implementationAllowed": False,
            "visibleActionAllowed": False,
            "fullGatesAllowed": False,
            "contractPolicy": "none",
            "riskAdmissionRecordSha256": gate["riskAdmissionRecordSha256"],
        })
    elif gate["status"] == "offline_preview_binding_correction":
        data.update({
            "status": gate["status"],
            "coordinate": execution["coordinate"],
            "implementationAllowed": True,
            "productSourceChangesAllowed": False,
            "visibleActionAllowed": False,
            "semanticReviewAllowed": False,
            "fullGatesAllowed": False,
            "testFixtureChangesAllowed": True,
            "contractPolicy": "none",
            "correctionScope": gate["correctionScope"],
            "correctionScopeSha256": gate["correctionScopeSha256"],
            "previewOperationBudget": {key: 0 for key in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                "retryBudget", "reserveBudget",
            )},
        })
    elif gate["status"] == "offline_design_required":
        data.update({
            "status": gate["status"],
            "coordinate": execution["coordinate"],
            "implementationAllowed": False,
            "visibleActionAllowed": False,
            "fullGatesAllowed": False,
            "contractPolicy": "none",
        })
    else:
        data.update({
            "status": "offline_qualification",
            "coordinate": execution["coordinate"],
            "implementationAllowed": False,
            "visibleActionAllowed": False,
            "fullGatesAllowed": gate["fullGatesAllowed"],
            "contractPolicy": "none",
            "qualificationManifestSha256": gate["qualificationManifestSha256"],
            "qualificationExecutor": gate["qualificationExecutor"],
        })
    control.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rewrite_manifest(target)
    return target


def test_canonical_stage_packet_passes() -> None:
    validate(DEFAULT_PACKET)


def test_preview_binding_correction_packet_rejects_all_live_expansion() -> None:
    execution = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text())
    scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-v48-governance-binding-correction-scope.json"
    scope_sha = hashlib.sha256((ROOT / scope_path).read_bytes()).hexdigest()
    execution["coordinate"].update({
        "workpack": "H-PREVIEW / exact offline preview-binding governance correction",
        "checkpoint": "Governance-only correction; external budgets remain zero.",
        "state": "offline_preview_binding_correction",
        "actualExecutionStatus": "OFFLINE_GOVERNANCE_CORRECTION_ZERO_EXTERNAL_BUDGET",
    })
    gate = execution["nextClaudeCodeGate"]
    gate.update({
        "kind": "offline_preview_binding_correction", "status": "offline_preview_binding_correction",
        "owner": "Codex", "correctionScope": scope_path, "correctionScopeSha256": scope_sha,
        "requiresExplicitUserAuthorization": False, "requiresNewUserAuthorization": False,
        "implementationAllowed": True, "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True, "visibleActionAllowed": False,
        "semanticReviewAllowed": False, "fullGatesAllowed": False,
        "claudeDispatchAllowed": False, "automaticTakeoverAllowed": False,
        "localSyntheticTestsAllowed": True, "installationAllowed": False,
        "contractPolicy": "none",
        **{key: 0 for key in (
            "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
            "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
            "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
            "retryBudget", "reserveBudget",
        )},
    })
    packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text())
    packet.update({
        "status": "offline_preview_binding_correction", "coordinate": execution["coordinate"],
        "implementationAllowed": True, "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True, "visibleActionAllowed": False,
        "semanticReviewAllowed": False, "fullGatesAllowed": False,
        "contractPolicy": "none", "correctionScope": scope_path,
        "correctionScopeSha256": scope_sha,
        "previewOperationBudget": {key: 0 for key in (
            "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
            "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
            "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
            "retryBudget", "reserveBudget",
        )},
    })
    with patch("scripts.verify_v3_execution_control.validate"):
        validate_preview_binding_correction_binding(packet, execution)
        for field, value in (("implementationAllowed", False), ("productSourceChangesAllowed", True),
                             ("testFixtureChangesAllowed", False), ("visibleActionAllowed", True),
                             ("semanticReviewAllowed", True), ("fullGatesAllowed", True),
                             ("correctionScopeSha256", "0" * 64)):
            altered = dict(packet)
            altered[field] = value
            with pytest.raises(ValueError):
                validate_preview_binding_correction_binding(altered, execution)
        for budget_name in (
            "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
            "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
            "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
            "retryBudget", "reserveBudget",
        ):
            altered = dict(packet)
            altered["previewOperationBudget"] = dict(packet["previewOperationBudget"])
            altered["previewOperationBudget"][budget_name] = 1
            with pytest.raises(ValueError):
                validate_preview_binding_correction_binding(altered, execution)


def test_scoped_correction_binding_rejects_permission_and_scope_drift() -> None:
    packet, execution = scoped_correction_fixture()
    validator_module = importlib.import_module("scripts.verify_v3_execution_control")
    with patch.dict("sys.modules", {"verify_v3_execution_control": validator_module}):
        validate_scoped_correction_binding(packet, execution)
    for field, value in (("visibleActionAllowed", True), ("fullGatesAllowed", True),
                         ("correctionScopeSha256", "0" * 64)):
        altered = dict(packet)
        altered[field] = value
        with patch.dict("sys.modules", {"verify_v3_execution_control": validator_module}):
            with pytest.raises(ValueError):
                validate_scoped_correction_binding(altered, execution)


def test_hpreview_finalization_scope_binds_offline_packet_without_live_permission() -> None:
    execution = legacy_control(json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text()))
    scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-finalization-correction-2026-12-03.json"
    scope_digest = hashlib.sha256((ROOT / scope_path).read_bytes()).hexdigest()
    execution["coordinate"]["state"] = "offline_scoped_correction"
    execution["coordinate"]["workpack"] = "H-PREVIEW / final offline operation correction"
    execution["nextClaudeCodeGate"].update({
        "id": "242-HPREVIEW-FINALIZATION-CORRECTION",
        "kind": "codex_scoped_offline_correction",
        "owner": "Codex",
        "status": "offline_scoped_correction",
        "requiresExplicitUserAuthorization": False,
        "requiresNewUserAuthorization": False,
        "implementationAllowed": True,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": False,
        "localSyntheticTestsAllowed": True,
        "contractPolicy": "none",
        "previewOperationBudget": {key: 0 for key in (
            "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
            "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
            "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
            "retryBudget", "reserveBudget",
        )},
        "providerRequestsMaximum": 0,
        "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0,
        "browserMaximum": 0,
        "userMediaTasksMaximum": 0,
        "downloadsMaximum": 0,
        "correctionScope": scope_path,
        "correctionScopeSha256": scope_digest,
        "consumedOperation": {
            "runId": execution["currentAuthorization"]["runId"],
            "authorizationId": execution["currentAuthorization"]["authorizationId"],
            "retryAllowed": False,
        },
    })
    packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text())
    packet.update({
        "status": "offline_scoped_correction",
        "coordinate": execution["coordinate"],
        "implementationAllowed": True,
        "visibleActionAllowed": False,
        "fullGatesAllowed": False,
        "contractPolicy": "none",
        "previewOperationBudget": {key: 0 for key in (
            "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
            "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
            "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
            "retryBudget", "reserveBudget",
        )},
        "correctionScope": scope_path,
        "correctionScopeSha256": scope_digest,
    })
    validate_scoped_correction_binding(packet, execution)


def test_current_gate_records_consumed_preview_no_go_and_allows_only_offline_design() -> None:
    packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
    execution = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text(encoding="utf-8"))
    gate = execution["nextClaudeCodeGate"]
    validate(DEFAULT_PACKET)
    assert packet["status"] == gate["status"]
    if gate.get("id") in {"STAGE-C-ROUTE-A-OFFLINE-PREFLIGHT", "STAGE-C-ROUTE-A-APPROVED-OFFLINE"}:
        validate_scoped_correction_binding(packet, execution)
        assert execution["currentAuthorization"]["consumed"] is True
        for bad in (False, 1, None):
            altered = {**packet, "previewOperationBudget": dict(
                packet["previewOperationBudget"], publicMetadataRequestsMaximum=bad)}
            with pytest.raises(ValueError, match="zero external budgets"):
                validate_scoped_correction_binding(altered, execution)
        for field in ("allowedGovernanceFiles", "allowedHarnessFiles"):
            with pytest.raises(ValueError, match="writable scope"):
                validate_scoped_correction_binding({**packet, field: []}, execution)
        return
    if gate.get("id") == SUCCESSOR_GATE_ID:
        validate_scoped_correction_binding(packet, execution)
        assert packet["status"] == "offline_scoped_correction"
        assert packet["implementationAllowed"] is True
        assert packet["visibleActionAllowed"] is False
        assert packet["fullGatesAllowed"] is False
        assert packet["productSourceChangesAllowed"] is False
        assert packet["testFixtureChangesAllowed"] is True
        assert execution["currentAuthorization"]["consumed"] is True
        for field in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                      "browserMaximum", "retryBudget", "reserveBudget"):
            altered = {**packet, "previewOperationBudget": dict(
                packet["previewOperationBudget"], **{field: 1})}
            with pytest.raises(ValueError, match="zero external budgets"):
                validate_scoped_correction_binding(altered, execution)
        for field in ("allowedGovernanceFiles", "allowedHarnessFiles"):
            with pytest.raises(ValueError, match="post-V108 successor offline packet"):
                validate_scoped_correction_binding({**packet, field: []}, execution)
        return
    assert packet["status"] == "offline_design_required"
    assert packet["implementationAllowed"] is False
    assert packet["visibleActionAllowed"] is False
    assert packet["fullGatesAllowed"] is False
    assert packet["productSourceChangesAllowed"] is False
    assert packet["testFixtureChangesAllowed"] is False
    assert execution["currentAuthorization"]["consumed"] is True
    assert {field: gate[field] for field in (
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
        "browserMaximum", "userMediaTasksMaximum", "downloadsMaximum",
        "retryBudget", "reserveBudget",
    )} == {
        "providerRequestsMaximum": 0, "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0, "browserMaximum": 0,
        "userMediaTasksMaximum": 0, "downloadsMaximum": 0,
        "retryBudget": 0, "reserveBudget": 0,
    }


def scoped_correction_fixture() -> tuple[dict, dict]:
    execution = legacy_control(json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text()))
    scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-snapshot-predicate-correction-2026-12-02.json"
    scope_digest = hashlib.sha256((ROOT / scope_path).read_bytes()).hexdigest()
    execution["coordinate"]["state"] = "offline_scoped_correction"
    execution["coordinate"]["workpack"] = "H-PREVIEW / scoped offline correction"
    execution["nextClaudeCodeGate"].update({
        "id": "242-SNAPSHOT-PREDICATE-CORRECTION",
        "kind": "codex_scoped_offline_correction",
        "owner": "Codex",
        "status": "offline_scoped_correction",
        "requiresExplicitUserAuthorization": False,
        "requiresNewUserAuthorization": False,
        "implementationAllowed": True,
        "productSourceChangesAllowed": True,
        "testFixtureChangesAllowed": True,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": False,
        "localSyntheticTestsAllowed": True,
        "contractPolicy": "none",
        "providerRequestsMaximum": 0,
        "graphRequestsMaximum": 0,
        "cookieReadsMaximum": 0,
        "browserMaximum": 0,
        "userMediaTasksMaximum": 0,
        "correctionScope": scope_path,
        "correctionScopeSha256": scope_digest,
        "consumedOperation": {
            "runId": execution["currentAuthorization"]["runId"],
            "authorizationId": execution["currentAuthorization"]["authorizationId"],
            "retryAllowed": False,
        },
    })
    packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text())
    packet.update({
        "status": "offline_scoped_correction",
        "coordinate": execution["coordinate"],
        "implementationAllowed": True,
        "visibleActionAllowed": False,
        "fullGatesAllowed": False,
        "contractPolicy": "none",
        "correctionScope": scope_path,
        "correctionScopeSha256": scope_digest,
        "previewOperationBudget": {key: 0 for key in (
            "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
            "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
            "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
            "retryBudget", "reserveBudget",
        )},
    })
    return packet, execution


def test_current_packet_exposes_consumed_no_go_and_zero_live_budget_during_offline_design() -> None:
    control = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
    route_a = control.get("correctionScope") in {
        "docs/active/project/design/stage-c-route-a-offline-scope-proposal.json",
        "docs/active/project/design/stage-c-route-a-once-admission-proposal.json",
    }
    scoped = route_a or control.get("correctionScope") == SUCCESSOR_SCOPE_PATH
    assert control["status"] == ("offline_scoped_correction" if scoped else "offline_design_required")
    assert control["implementationAllowed"] is scoped
    assert control["visibleActionAllowed"] is False
    assert control["fullGatesAllowed"] is False
    assert control["contractPolicy"] == "none"
    execution = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text(encoding="utf-8"))
    # The consumed preview operation is the run the execution control consumed,
    # and the standing preview result is a no-go with unknown request totals
    # that never entered order 6.
    assert control["consumedPreviewOperationBinding"]["operationRunId"] == execution["currentAuthorization"]["runId"]
    assert control["latestPreviewOperationResult"]["result"] == "PREVIEW_NO_GO"
    assert control["latestPreviewOperationResult"]["requestTotalsKnown"] is False
    assert control["latestPreviewOperationResult"]["order6Entered"] is False
    assert control["latestPreviewOperationResult"]["stagePass"] is False
    assert control["latestPreviewOperationResult"]["retryUnchangedAllowed"] is False
    assert control["previousConsumedPreviewOperationBinding"]["operationRunId"] == "gc-b6b-20261204T054336Z"
    assert control["previousPreviewOperationResult"]["failureCode"] == "B6_EXECUTION_CLOSURE_INVALID"
    assert control["previewOperationBudget"]["providerRequestsMaximum"] == 0
    assert control["previewOperationBudget"]["graphRequestsMaximum"] == 0
    assert control["previewOperationBudget"]["retryBudget"] == 0


def test_current_offline_design_gate_cannot_be_expanded_to_source_or_live_scope() -> None:
    execution = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text())
    gate = execution["nextClaudeCodeGate"]
    validate(DEFAULT_PACKET)
    route_a = gate.get("id") in {"STAGE-C-ROUTE-A-OFFLINE-PREFLIGHT", "STAGE-C-ROUTE-A-APPROVED-OFFLINE"}
    scoped = route_a or gate.get("id") == SUCCESSOR_GATE_ID
    assert gate["status"] == ("offline_scoped_correction" if scoped else "offline_design_required")
    assert gate["implementationAllowed"] is scoped
    assert execution["currentAuthorization"]["consumed"] is True
    for field, value in (("visibleActionAllowed", True), ("fullGatesAllowed", True),
                         ("implementationAllowed", not scoped), ("productSourceChangesAllowed", True), ("providerRequestsMaximum", 1),
                         ("cookieReadsMaximum", 1), ("retryBudget", 1)):
        altered = json.loads(json.dumps(execution))
        altered["nextClaudeCodeGate"][field] = value
        with pytest.raises(ValueError):
            from scripts.verify_v3_execution_control import validate as validate_execution_control
            validate_execution_control(altered)


def test_permission_diagnostic_scoped_gate_binds_exact_scope_review_and_zero_budget() -> None:
    execution = legacy_control(json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text()))
    scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/244-v52-permission-diagnostic-scope-2026-12-04.json"
    review_path = "docs/active/project/design/gc-stage-c-visual-workspace/245-v52-permission-diagnostic-independent-review-2026-12-04.json"
    scope = json.loads((ROOT / scope_path).read_text())
    identity = scope["gateBinding"]["consumedOperation"]
    execution["currentAuthorization"].update(
        runId=identity["runId"], authorizationId=identity["authorizationId"], consumed=True)
    gate = execution["nextClaudeCodeGate"]
    execution["coordinate"].update({
        "workpack": "H-PREVIEW / permission-state offline diagnostic correction",
        "state": "offline_scoped_correction",
        "actualExecutionStatus": "V52_CONSUMED_NO_GO_OFFLINE_DIAGNOSTIC_ONLY",
    })
    gate.update({
        "id": "243-V52-PERMISSION-DIAGNOSTIC",
        "kind": "codex_scoped_offline_correction",
        "owner": "Codex",
        "status": "offline_scoped_correction",
        "entrypoint": scope["workcard"],
        "requiresExplicitUserAuthorization": False,
        "requiresNewUserAuthorization": False,
        "implementationAllowed": True,
        "harnessSourceChangesAllowed": True,
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True,
        "visibleActionAllowed": False,
        "semanticReviewAllowed": False,
        "fullGatesAllowed": False,
        "claudeDispatchAllowed": False,
        "localSyntheticTestsAllowed": True,
        "contractPolicy": "none",
        "installationAllowed": False,
        "correctionScope": scope_path,
        "correctionScopeSha256": hashlib.sha256((ROOT / scope_path).read_bytes()).hexdigest(),
        "scopeReviewPath": review_path,
        "scopeReviewSha256": hashlib.sha256((ROOT / review_path).read_bytes()).hexdigest(),
        "consumedOperation": scope["gateBinding"]["consumedOperation"],
    })
    budget_keys = (
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
        "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
        "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
        "retryBudget", "reserveBudget",
    )
    gate.update({key: 0 for key in budget_keys})
    packet = {
        "status": "offline_scoped_correction",
        "coordinate": execution["coordinate"],
        "implementationAllowed": True,
        "visibleActionAllowed": False,
        "fullGatesAllowed": False,
        "contractPolicy": "none",
        "correctionScope": scope_path,
        "correctionScopeSha256": gate["correctionScopeSha256"],
        "productSourceChangesAllowed": False,
        "testFixtureChangesAllowed": True,
        "semanticReviewAllowed": False,
        "scopeReviewPath": gate["scopeReviewPath"],
        "scopeReviewSha256": gate["scopeReviewSha256"],
        "previewOperationBudget": {key: 0 for key in budget_keys},
    }
    validator_module = importlib.import_module("scripts.verify_v3_execution_control")
    with patch.dict("sys.modules", {"verify_v3_execution_control": validator_module}):
        validate_scoped_correction_binding(packet, execution)
    for mutate in (
        lambda value: value.update(correctionScopeSha256="0" * 64),
        lambda value: value.update(visibleActionAllowed=True),
        lambda value: value["previewOperationBudget"].update(providerRequestsMaximum=1),
        lambda value: value.update(coordinate={**value["coordinate"], "state": "bounded_preview_operation"}),
    ):
        altered = json.loads(json.dumps(packet))
        mutate(altered)
        with patch.dict("sys.modules", {"verify_v3_execution_control": validator_module}):
            with pytest.raises(ValueError):
                validate_scoped_correction_binding(altered, execution)


def test_manifest_drift_is_rejected(tmp_path: Path) -> None:
    packet = copy_packet(tmp_path)
    with (packet / "00-coordinate.md").open("a", encoding="utf-8") as handle:
        handle.write("drift\n")
    with pytest.raises(ValueError, match="manifest drift"):
        validate(packet)


@pytest.mark.parametrize(
    ("mutation", "message"),
    [
        (lambda data: data.update(status="ready"), "unexpected packet status"),
        (lambda data: data["externalActionBudget"].update(retries=1), "retry budget"),
        (lambda data: data["branchPolicy"]["machineNegative"].update(reviewAllowed=True), "must forbid review"),
        (lambda data: data["workpacks"][0].update(entry="scripts/stage_b_b5_3/sequencer.mjs"), "sealed entrypoint"),
        (lambda data: data["workpacks"][1].update(owner="ClaudeCode"), "positive review owner"),
        (lambda data: data["coordinate"].update(state="bounded_preview_operation"), "coordinate disagrees"),
        (lambda data: data.update(fullGatesAllowed=True), "design packet must forbid visible actions|correction packet permissions invalid"),
        (lambda data: data.update(implementationAllowed=not data.get("implementationAllowed")), "design packet must forbid implementation|correction packet permissions invalid"),
        (lambda data: data["previewOperationBudget"].update(retryBudget=1), "design packet must expose zero active operation budget|correction packet must bind complete zero external budgets"),
    ],
)
def test_control_false_green_is_rejected(tmp_path: Path, mutation, message: str) -> None:
    packet = copy_packet(tmp_path)
    control = packet / "stage-control.json"
    data = json.loads(control.read_text(encoding="utf-8"))
    mutation(data)
    control.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rewrite_manifest(packet)
    with pytest.raises(ValueError, match=message):
        validate(packet)


@pytest.mark.parametrize(
    ("field", "value", "message"),
    [
        ("implementationAllowed", False, "correction packet permissions invalid"),
        ("visibleActionAllowed", True, "correction packet permissions invalid"),
        ("fullGatesAllowed", True, "correction packet permissions invalid"),
        ("contractPolicy", "versioned", "correction packet permissions invalid"),
        ("correctionScopeSha256", "0" * 64, "correction packet scope binding disagrees"),
        ("correctionScope", "AGENTS.md", "correction packet scope binding disagrees"),
    ],
)
def test_scoped_correction_packet_rejects_permission_or_scope_drift(field, value, message) -> None:
    data, execution = scoped_correction_fixture()
    data[field] = value
    with pytest.raises(ValueError, match=message):
        validate_scoped_correction_binding(data, execution)


def test_placeholder_command_is_rejected(tmp_path: Path) -> None:
    packet = copy_packet(tmp_path)
    control = packet / "stage-control.json"
    data = json.loads(control.read_text(encoding="utf-8"))
    data["commands"]["candidate"] += " --private-root=<private-root>"
    control.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    rewrite_manifest(packet)
    with pytest.raises(ValueError, match="placeholder"):
        validate(packet)


def test_post_v108_successor_packet_mirrors_the_control_and_refuses_drift() -> None:
    packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
    execution = json.loads((ROOT / "docs/active/project/design/v3-execution-control.json").read_text(encoding="utf-8"))
    gate = execution["nextClaudeCodeGate"]
    # The successor registration is carried only while its own offline gate is
    # the next gate. Once the gate advances, the packet mirrors the advanced
    # gate instead, so this offline projection no longer applies.
    if gate.get("id") != "STAGE-C-HPREVIEW-POST-V108-SUCCESSOR":
        return
    successor_keys = ("v108PreviewCloseout", "postV108AdmissionApproval", "postV108OperatorRoleMigration",
                      "postV108OperatorRoleMigrationReview", "v108StrictQualification", "v108SnapshotPinProof",
                      "postV108DualPreviewSuccessorOfflineRegistration")
    # The packet is the checked projection of the control, so every successor
    # record is mirrored byte for byte and every external budget is zero.
    for key in successor_keys:
        assert packet[key] == execution[key], key
    assert packet["status"] == "offline_scoped_correction"
    assert packet["coordinate"] == execution["coordinate"]
    assert packet["consumedOperation"]["retryAllowed"] is False
    assert packet["previewOperationBudget"] == {key: 0 for key in (
        "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
        "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum", "downloadsMaximum", "importsMaximum",
        "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget", "runtimeMaximum",
        "publicMetadataRequestsMaximum")}
    assert "postV108StaticAdmission" not in packet
    validate_scoped_correction_binding(packet, execution)
    # A successor record that drifts in the packet is refused.
    for key in successor_keys:
        with pytest.raises(ValueError, match="post-V108 successor offline packet"):
            validate_scoped_correction_binding(
                {**packet, key: {**execution[key], "sha256": "0" * 64}}, execution)
    # A projection field that drifts in the packet is refused.
    for key, value in (
        ("allowedHarnessFiles", ["scripts/stage_b_b5_3/other.mjs"]),
        ("allowedTestFiles", ["scripts/stage_b_b5_3/test/other.mjs"]),
        ("allowedProductFiles", ["apps/chrome-extension/entrypoints/sidepanel/main.tsx"]),
        ("allowedGovernanceFiles", []),
        ("harnessSourceChangesAllowed", False),
        ("productSourceChangesAllowed", True),
        ("testFixtureChangesAllowed", False),
        ("localSyntheticTestsAllowed", False),
        ("semanticReviewAllowed", True),
        ("privateToolImplementationAllowed", True),
        ("installationAllowed", True),
        ("claudeDispatchAllowed", True),
        ("automaticTakeoverAllowed", True),
        ("correctionScopeSha256", "0" * 64),
        ("userDecisionSha256", "0" * 64),
        ("spentOperationPlanSha256", "0" * 64),
        ("consumedOperation", {"runId": "gc-b6b-20261213T010101Z", "authorizationId": "authorization-hpreview-c3b-20261213T010101Z", "retryAllowed": True}),
    ):
        with pytest.raises(ValueError, match="post-V108 successor offline packet"):
            validate_scoped_correction_binding({**packet, key: value}, execution)
    # The static admission is never part of the offline packet.
    with pytest.raises(ValueError, match="post-V108 successor offline packet"):
        validate_scoped_correction_binding(
            {**packet, "postV108StaticAdmission": {"path": "elsewhere.json", "sha256": "0" * 64}}, execution)
    # One non-zero external budget is refused.
    with pytest.raises(ValueError, match="zero external budgets"):
        validate_scoped_correction_binding(
            {**packet, "previewOperationBudget": dict(packet["previewOperationBudget"], runtimeMaximum=1)}, execution)


def test_packet_offline_registration_key_must_be_bound_by_the_execution_control(monkeypatch) -> None:
    """The packet is a checked projection of the control.

    The offline registration key it carries must exist in the execution control
    itself, and the packet status must mirror the control gate status, so the
    packet can never advertise a gate the control does not carry.
    """
    data = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
    control = json.loads(
        (ROOT / "docs/active/project/design/v3-execution-control.json").read_text(encoding="utf-8"))
    # The offline registration key exists only while its own gate is the next
    # gate; after the gate advances neither control nor packet carries it.
    if SUCCESSOR_OFFLINE_REGISTRATION_KEY not in control:
        return
    assert data.get(SUCCESSOR_OFFLINE_REGISTRATION_KEY) is not None
    assert SUCCESSOR_OFFLINE_REGISTRATION_KEY in control

    def without_key(path, label):
        projected = json.loads(json.dumps(control))
        projected.pop(SUCCESSOR_OFFLINE_REGISTRATION_KEY, None)
        return projected

    monkeypatch.setattr("scripts.verify_v3_stage_packet.read_standing_projection", without_key)
    with pytest.raises(ValueError, match="packet offline registration key is not bound"):
        validate_control(data, DEFAULT_PACKET)

    def with_other_gate(path, label):
        projected = json.loads(json.dumps(control))
        projected["nextClaudeCodeGate"]["status"] = "offline_design_required"
        return projected

    monkeypatch.setattr("scripts.verify_v3_stage_packet.read_standing_projection", with_other_gate)
    with pytest.raises(ValueError, match="packet registration must mirror the execution control gate status"):
        validate_control(data, DEFAULT_PACKET)


def test_packet_registration_requires_the_canonical_control_and_correction_scope(monkeypatch) -> None:
    """The registration scope is fixed in both gate states.

    A packet that carries the offline registration key may only point at the
    canonical execution control and at the scope the registration was made
    under. A gate that is no longer the offline correction gate does not relax
    either requirement.
    """
    data = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
    control = json.loads(
        (ROOT / "docs/active/project/design/v3-execution-control.json").read_text(encoding="utf-8"))
    if SUCCESSOR_OFFLINE_REGISTRATION_KEY not in control:
        return
    drifted = {**data, "correctionScope": "docs/active/project/design/elsewhere.md"}
    with pytest.raises(ValueError, match="canonical control and correction scope"):
        validate_control(drifted, DEFAULT_PACKET)

    def with_live_gate(path, label):
        projected = json.loads(json.dumps(control))
        projected["nextClaudeCodeGate"]["status"] = "offline_design_required"
        return projected

    monkeypatch.setattr("scripts.verify_v3_stage_packet.read_standing_projection", with_live_gate)
    live = {**data, "status": "offline_design_required"}
    live["correctionScope"] = "docs/active/project/design/elsewhere.md"
    with pytest.raises(ValueError, match="canonical control and correction scope"):
        validate_control(live, DEFAULT_PACKET)
