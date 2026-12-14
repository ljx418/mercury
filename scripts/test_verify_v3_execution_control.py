#!/usr/bin/env python3

from __future__ import annotations

import copy
import hashlib
import inspect
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch

import verify_v3_execution_control as execution_control
import verify_v3_stage_packet as stage_packet
from verify_v3_execution_control import (
    CONTROL,
    ROOT,
    STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE,
    HPREVIEW_DELIVERY_SCOPE,
    HPREVIEW_DELIVERY_REVIEW,
    HPREVIEW_PRELAUNCH_SCOPE,
    HPREVIEW_PRELAUNCH_REVIEW,
    HPREVIEW_BRIDGE_SCOPE,
    HPREVIEW_BRIDGE_REVIEW,
    HPREVIEW_COOKIE_SCOPE,
    HPREVIEW_COOKIE_REVIEW,
    HPREVIEW_HANDOFF_SCOPE,
    HPREVIEW_HANDOFF_REVIEW,
    HPREVIEW_ASYNC_SCOPE,
    HPREVIEW_ASYNC_APPROVAL,
    HPREVIEW_ASYNC_SHA256,
    ROUTE_A_V68_OFFLINE_SCOPE,
    ROUTE_A_V68_OFFLINE_SCOPE_SHA256,
    ROUTE_A_V68_OFFLINE_REVIEW,
    ROUTE_A_V68_OFFLINE_REVIEW_SHA256,
    ROUTE_A_V68_NEUTRAL_BUDGET,
    ROUTE_A_V68_NEUTRAL_GATE,
    V67_PROVIDER_REFUSAL,
    ROUTE_A_CANCELLATION_SUCCESSOR,
    ROUTE_A_CANCELLATION_SUCCESSOR_APPROVAL,
    ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE,
    ROUTE_A_CANCELLATION_SUCCESSOR_SHA256,
    ROUTE_A_SUPERVISION_SUCCESSOR,
    ROUTE_A_SUPERVISION_SUCCESSOR_APPROVAL,
    ROUTE_A_SUPERVISION_SUCCESSOR_PROFILE,
    ROUTE_A_SUPERVISION_SUCCESSOR_SHA256,
    ROUTE_A_V72_PREVIOUS,
    validate_cancellation_successor_binding,
    validate_supervision_source_pins,
    validate_supervision_successor_binding,
    v66_effective_runner_pin,
    validate_bounded_synthesis_neutral_diagnostic,
    validate_v68_recipient_recovery,
    validate_stage_c_scoped_correction,
    TEMPORARY_CODEX_AUTHORITY,
    TEMPORARY_CODEX_SCOPE,
    validate,
    validate_prepared_preview_binding,
    validate_v76_standing_successor,
    validate_standing_local_gate,
    validate_v79_dual_binding,
    read_v79_successor,
    read_v79_record,
    V79_LOCAL_PINS,
    V79_MAPPING_MATERIAL,
    V79_PREVIOUS,
    V80_PREVIOUS,
    V80_SCOPE,
    V81_PREVIOUS,
    V81_SCOPE,
    V82_PREVIOUS,
    V82_SCOPE,
    V82_STANDING_DIRECTION,
    V83_PREVIOUS,
    V83_SCOPE,
    V84_PREVIOUS,
    V84_SCOPE,
    V85_PREVIOUS,
    V85_SCOPE,
    V86_PREVIOUS,
    V86_SCOPE,
    V87_PREVIOUS,
    V87_SCOPE,
    V88_PREVIOUS,
    V88_SCOPE,
    V89_PREVIOUS,
    V89_SCOPE,
    V90_PREVIOUS,
    V90_SCOPE,
    V91_PREVIOUS,
    V91_SCOPE,
    V92_PREVIOUS,
    V92_SCOPE,
    V93_PREVIOUS,
    V93_SCOPE,
    V94_PREVIOUS,
    V94_SCOPE,
    V95_PREVIOUS,
    V95_SCOPE,
    V96_PROVIDER_RECOVERY,
    V96_NODE_ROWS_OFFLINE_CLOSEOUT,
    V96_PREVIOUS,
    V96_SCOPE,
    V79_SCOPE,
    V79_SUCCESSOR_OWNER,
    V76_STANDING_BASIS_SHA256,
    valid_preview_source_pin_count,
    validate_pending_preview_plan_binding,
    validate_prepared_preview_time_window,
    validate_stage_c_correction_scope,
    validate_stage_c_preview_binding_correction,
    validate_stage_c_preview_operation_scope,
    validate_stage_c_hpreview_finalization_scope,
    validate_stage_c_hpreview_permission_diagnostic_scope,
    is_preview_source_review_path,
    preview_operation_identity_in_window,
    ROUTE_A_BUNDLE_MANIFEST_DRIFT,
    ROUTE_A_DISPLAY_SCOPE,
    ROUTE_A_DISPLAY_SCOPE_SHA256,
    ROUTE_A_STANDING_CAUSAL_OWNERS,
    ROUTE_A_STANDING_EXTERNAL_CONDITION,
    ROUTE_A_V63_RUN_ID,
    ROUTE_A_V64_CAUSAL_OWNER,
    ROUTE_A_V64_MAPPING_SCOPE,
    ROUTE_A_V64_MAPPING_SCOPE_SHA256,
    ROUTE_A_V64_MEDIA_TASK_BLOCKED,
    ROUTE_A_V64_RUN_ID,
    read_repository_source_digest,
    restore_route_a_before_pins,
    restore_route_a_v64_proof_context_pin,
    standing_predecessor_refusal,
    validate_standing_external_condition,
    validate_standing_source_delta,
)
from verify_v3_stage_packet import DEFAULT_PACKET, validate_control as validate_packet_control


SUCCESSOR_OFFLINE_REGISTRATION_KEY = "postV108DualPreviewSuccessorOfflineRegistration"
OPERATOR_ROLE_MIGRATION_KEY = "postV108OperatorRoleMigration"
LEGACY_GATE_ID = "LEGACY-PRE-SUCCESSOR-SCOPE-PROJECTION"


def legacy_control(control: dict) -> dict:
    """Project the live control onto a gate that precedes the post-V108 successor.

    The post-V108 successor package owns the successor scope registration and the
    operator role migration, and the live control carries both only while its own
    gate is the next gate. A synthetic control parked at an older scope therefore
    keeps neither, and keeps that scope's historical operator role.
    """
    candidate = copy.deepcopy(control)
    candidate.pop(SUCCESSOR_OFFLINE_REGISTRATION_KEY, None)
    candidate.pop(OPERATOR_ROLE_MIGRATION_KEY, None)
    gate = candidate["nextClaudeCodeGate"]
    gate["owner"] = "Codex"
    gate["id"] = LEGACY_GATE_ID
    for key in ("correctionScope", "correctionScopeSha256", "userDecisionPath", "userDecisionSha256"):
        gate.pop(key, None)
    return candidate


class PostV79Fixture:
    def __init__(self, ordinal=16):
        self.ordinal = ordinal
        self.previous, self.scope_ref, self.version, self.day, self.hour = {
            16: (V79_PREVIOUS, V79_SCOPE, "v79", 8, 10),
            17: (V80_PREVIOUS, V80_SCOPE, "v80", 8, 15),
            18: (V81_PREVIOUS, V81_SCOPE, "v81", 9, 1),
            19: (V82_PREVIOUS, V82_SCOPE, "v82", 9, 6),
            20: (V83_PREVIOUS, V83_SCOPE, "v83", 9, 7),
            21: (V84_PREVIOUS, V84_SCOPE, "v84", 9, 8),
            22: (V85_PREVIOUS, V85_SCOPE, "v85", 9, 9),
            23: (V86_PREVIOUS, V86_SCOPE, "v86", 9, 10),
            24: (V87_PREVIOUS, V87_SCOPE, "v87", 9, 11),
            25: (V88_PREVIOUS, V88_SCOPE, "v88", 9, 12),
            26: (V89_PREVIOUS, V89_SCOPE, "v89", 9, 13),
            27: (V90_PREVIOUS, V90_SCOPE, "v90", 9, 14),
            28: (V91_PREVIOUS, V91_SCOPE, "v91", 9, 15),
            29: (V92_PREVIOUS, V92_SCOPE, "v92", 9, 16),
            30: (V93_PREVIOUS, V93_SCOPE, "v93", 9, 16),
            31: (V94_PREVIOUS, V94_SCOPE, "v94", 9, 16),
            32: (V95_PREVIOUS, V95_SCOPE, "v95", 9, 16),
            33: (V96_PREVIOUS, V96_SCOPE, "v96", 9, 16),
        }[ordinal]
        self.data = json.loads(CONTROL.read_bytes())
        self.plan = json.loads((ROOT / self.previous.get("previousDualPlan", self.previous["plan"])["path"]).read_bytes())
        self.prior = copy.deepcopy(self.plan["previewOperation"])
        self.files = {}
        self.now = datetime(2026, 12, self.day, self.hour, 7, tzinfo=timezone.utc)
        self.build = {
            "extensionFileCount": 100, "extensionManifestSha256": "a" * 64, "backgroundJsSha256": "b" * 64,
            "buildMount": copy.deepcopy(self.prior["sourceBuildBinding"]["buildMount"]),
        }
        self.build["buildMount"]["directoryIdentity"]["ino"] += 1
        scope = json.loads((ROOT / self.scope_ref["path"]).read_bytes())
        pins = scope["lanes"]["productContinuity"]["baselinePins"] if ordinal == 16 else scope["proposedBaselinePins"]
        self.files.update({path: (ROOT / path).read_bytes() for path in pins.keys() | V79_LOCAL_PINS})
        self.build_review = {"schemaVersion": f"navia-hpreview-{self.version}-build-review/v1", "scope": self.scope_ref,
                             "independent": True, "reviewerAgentId": "synthetic", "result": "OFFLINE_BUILD_READY",
                             "liveActions": False, "build": self.build, "sourcePins": {
                                 path: hashlib.sha256(self.files[path]).hexdigest()
                                 for path in pins}}
        self.spec = {"schemaVersion": f"navia-hpreview-{self.version}-successor-intent/v1", "previous": self.previous,
                     "local": self.target(f"{self.hour:02}0000", "02", "03", "04", "05", self.hour, self.day),
                     "dual": self.target(f"{self.hour:02}0600", "08", "28", "29", "30", self.hour, self.day)}
        self.bind_intent()
        local_pins = set(V79_LOCAL_PINS)
        if ordinal in (28, 29, 30, 31, 32, 33):
            local_pins.add("scripts/stage_b_b5_3/lib/candidate_flow.mjs")
        if ordinal in (29, 30, 31, 32, 33):
            local_pins.add("scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs")
        if ordinal in (30, 31, 32, 33):
            local_pins.add("scripts/stage_b_b5_3/lib/preview_closeout.mjs")
        if ordinal in (31, 32, 33):
            local_pins.update({
                "scripts/stage_b_b5_3/lib/execution_closure.mjs",
                "services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph_contracts.py",
            })
        self.local = {**self.spec["local"], "schemaVersion": "navia-hpreview-standing-local-plan/v1",
                      "authority": self.data["previewStandingAuthority"], "previousCloseoutSha256": self.previous["controller"]["sha256"],
                      "slot": 1, "effectSlot": 1, "browserIdentity": self.prior["browserIdentity"],
                      "mountBinding": self.build["buildMount"], "extensionManifestSha256": self.build["extensionManifestSha256"],
                      "backgroundJsSha256": self.build["backgroundJsSha256"],
                      "sourcePins": {path: hashlib.sha256(self.files[path]).hexdigest() for path in local_pins},
                      "limits": {"browserStarts": 1, "realSiteVisits": 0, "cookieReads": 0, "providerRequests": 0,
                                 "runtimeStarts": 0, "mediaTasks": 0, "retries": 0}}
        self.bind_dual()

    @staticmethod
    def target(identity, latest, session, cleanup, dispose, hour=10, day=8):
        run = f"gc-b6b-202612{day:02}T{identity}Z"
        base = f"2026-12-{day:02}T{hour:02}"
        root_digest = hashlib.sha256(b"navia-post-v79-owned-root/v1\x00" + run.encode()).hexdigest()
        return {"runId": run, "authorizationId": run.replace("gc-b6b-", "authorization-hpreview-c3b-", 1),
                "rootBasename": f"nhp-{root_digest[:16]}", "latestStartUtc": f"{base}:{latest}:00Z",
                "sessionStopUtc": f"{base}:{session}:00Z", "cleanupByUtc": f"{base}:{cleanup}:00Z",
                "deleteByUtc": f"{base}:{dispose}:00Z"}

    def put(self, path, record):
        raw = record if isinstance(record, bytes) else json.dumps(record).encode()
        self.files[path] = raw
        return {"path": path, "sha256": hashlib.sha256(raw).hexdigest()}

    def bind_intent(self, **overrides):
        self.spec["buildReview"] = self.put("synthetic-build-review.json", self.build_review)
        self.admission = self.put("synthetic-intent.json", self.spec)
        old_envelope = self.prior["authoritySpend"]["envelope"]
        old = json.loads(self.read(old_envelope["path"], old_envelope["sha256"], "old envelope"))
        decision = {"decisionId": f"decision_{self.admission['sha256'][:32]}", "purpose": old["purpose"],
                    "allowedEffects": old["allowedEffects"], "notBeforeUtc": f"2026-12-{self.day:02}T{self.hour-1:02}:59:00Z",
                    "expiresAtUtc": f"2026-12-{self.day:02}T{self.hour:02}:30:00Z",
                    "maximumStarts": {"total": 2, "localQualification": 1, "dualPreview": 1}, **overrides}
        approval = self.put("synthetic-approval.json", {**decision, "decision": "approved",
                            "schemaVersion": "navia-preview-standing-user-decision/v1"})
        envelope = self.put("synthetic-envelope.json", {**decision, "approvalSha256": approval["sha256"],
                             "schemaVersion": "navia-preview-authority-envelope/v1"})
        self.data["previewStandingAuthority"] = {"approval": approval, "envelope": envelope}

    def bind_dual(self):
        authority = self.data["previewStandingAuthority"]
        local_ref = self.put("synthetic-local.json", self.local)
        local_review = self.put("synthetic-local-review.json", {"schemaVersion": "navia-hpreview-standing-local-review/v1",
                               "planSha256": local_ref["sha256"], "result": "IMPLEMENTATION_REVIEW_PASS",
                               "independent": True, "reviewerAgentId": "synthetic", "liveActions": False})
        run = self.local["runId"]
        receipt_dir = f"docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-{run}"
        self.receipt = {"schemaVersion": "navia-hpreview-standing-local-receipt/v1", "runId": run,
                        "planSha256": local_ref["sha256"], "envelopeSha256": authority["envelope"]["sha256"],
                        "previousCloseoutSha256": self.previous["controller"]["sha256"], "exitCode": 0, "launchAttempts": 1,
                        "browserExecutableSha256": self.local["browserIdentity"]["executableSha256"],
                        "extensionManifestSha256": self.local["extensionManifestSha256"],
                        "backgroundJsSha256": self.local["backgroundJsSha256"],
                        "startedAtUtc": f"2026-12-{self.day:02}T{self.hour:02}:01:00.000Z",
                        "finishedAtUtc": f"2026-12-{self.day:02}T{self.hour:02}:03:10.000Z",
                        **dict.fromkeys(("namespaceExited", "exitObserved", "browserClosed", "ownedRootRemoved", "scratchRemoved",
                                         "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"), True)}
        proof = {"plan": local_ref, "review": local_review}
        self.receipt_path = f"{receipt_dir}/qualification.json"
        self.proof = proof
        self.bind_receipt()
        self.plan["atUtc"] = f"2026-12-{self.day:02}T{self.hour:02}:06:00Z"
        dual = self.spec["dual"]
        self.op = self.plan["previewOperation"]
        attempt = {"ordinal": self.ordinal, "previous": self.previous, "changeEvidence": self.admission}
        self.op.update(runId=dual["runId"], authorizationId=dual["authorizationId"], deleteByUtc=dual["deleteByUtc"],
                       postV79Admission=self.admission, standingAttempt=attempt, browserQualification=proof,
                       authoritySpend={**authority, "slot": 2, "effectSlot": 1})
        self.op["rootBinding"]["basename"] = dual["rootBasename"]
        self.op["sourceBuildBinding"].update(copy.deepcopy(self.build))
        if self.ordinal in (24, 25, 26, 27, 28, 29, 30, 31, 32, 33):
            self.bind_browser_observer()
        self.op["limits"].update(latestAdmissibleStartAtUtc=dual["latestStartUtc"], sessionStopAtUtc=dual["sessionStopUtc"],
                                 parentCleanupDeadlineUtc=dual["cleanupByUtc"])
        self.gate = {"routeAProposalSha256": V76_STANDING_BASIS_SHA256, "postV79Admission": self.admission,
                     "standingAttempt": attempt, "browserQualification": proof}
        self.review = {"reviewedStandingAttempt": attempt, "reviewedPostV79Admission": self.admission}

    def bind_receipt(self):
        receipt = self.proof["receipt"] = self.put(self.receipt_path, self.receipt)
        self.put(str(Path(self.receipt_path).with_name("PAYLOAD_MANIFEST.sha256")),
                 f"{receipt['sha256']}  qualification.json\n".encode())

    def bind_observer_freeze(self, refresh):
        record = {"refreshBasis": refresh}
        if self.ordinal == 32:
            source = self.prior["sourceBuildBinding"]
            historical = json.loads(self.read(source["sourceReview"], source["sourceReviewSha256"], "old freeze"))
            record["sourcePins"] = {path: digest for path, digest in historical["sourcePins"].items()
                                    if "/gc-c3-concept-graph-scoped-v" in path}
        if self.ordinal == 33:
            offline = json.loads(self.read(V96_NODE_ROWS_OFFLINE_CLOSEOUT["path"],
                                           V96_NODE_ROWS_OFFLINE_CLOSEOUT["sha256"], "offline closeout"))
            record["sourcePins"] = {path: digest for path, digest in offline["reviewedSourcePins"].items()
                                    if not path.startswith("services/local-runtime/tests/")}
        freeze = self.put("synthetic-source-freeze.json", record)
        self.op["sourceBuildBinding"].update(sourceReview=freeze["path"], sourceReviewSha256=freeze["sha256"])

    def bind_browser_observer(self, **overrides):
        report_path = Path(self.receipt_path).with_name("browser-observer.json")
        self.observer_manifest_path = str(report_path.with_name("BROWSER_OBSERVER.sha256"))
        self.observer_ref = self.put(str(report_path), {
            "schemaVersion": "navia-hpreview-local-browser-observer/v1", "runId": self.local["runId"],
            "planSha256": self.proof["plan"]["sha256"], "phase": "complete", "outcome": "verified",
            "failureCode": None, "rootAbsent": True, "exitObserved": True, **overrides,
        })
        self.put(self.observer_manifest_path, f"{self.observer_ref['sha256']}  browser-observer.json\n".encode())
        self.bind_observer_freeze({"browserObserver": self.observer_ref})

    def raw(self, root, relative):
        return self.files[relative] if relative in self.files else (root / relative).read_bytes()

    def read(self, path, expected, label):
        raw = self.raw(ROOT, path)
        if hashlib.sha256(raw).hexdigest() != expected:
            raise ValueError(f"{label} digest drift")
        return raw

    def verify_dual(self):
        return validate_v79_dual_binding(self.data, self.gate, self.plan, self.review, self.read, self.now)


class PostV80AdmissionTest(unittest.TestCase):
    def test_post_v80_control_cli_rejects_duplicate_fields(self):
        with tempfile.TemporaryDirectory(prefix="navia-v80-control-") as root:
            control = Path(root) / "control.json"
            control.write_text(CONTROL.read_text().replace("{", '{"coordinate":{},', 1))
            run = subprocess.run(
                [sys.executable, str(ROOT / "scripts/verify_v3_execution_control.py"), str(control)],
                capture_output=True, text=True, check=False,
            )
            self.assertNotEqual(run.returncode, 0)
            self.assertIn("duplicate standing execution control field", run.stderr)

    def test_post_v80_dual_prefers_exact_closed_predecessor_and_new_local_receipt(self):
        fixture = PostV79Fixture(ordinal=17)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for field in ("hostMountAbsent", "localDebit", "dualDebit"):
            fixture.data["v80DualPreviewCloseout"][field] = False
            with self.assertRaisesRegex(ValueError, "post-V80 predecessor closeout invalid"):
                fixture.verify_dual()
            fixture.data["v80DualPreviewCloseout"][field] = True
        fixture.op["standingAttempt"]["previous"] = V79_PREVIOUS
        with self.assertRaisesRegex(ValueError, "dual plan, gate or review binding invalid"):
            fixture.verify_dual()
        fixture.op["standingAttempt"]["previous"] = V80_PREVIOUS
        fixture.receipt["ownedRootRemoved"] = False
        fixture.bind_receipt()
        with self.assertRaises(ValueError):
            fixture.verify_dual()


class PostV81AdmissionTest(unittest.TestCase):
    def test_post_v81_dual_requires_ordinal_18_exact_timeout_and_new_mount(self):
        fixture = PostV79Fixture(ordinal=18)
        for key in ("extensionFileCount", "extensionManifestSha256", "backgroundJsSha256"):
            fixture.build[key] = fixture.prior["sourceBuildBinding"][key]
            if key in fixture.local:
                fixture.local[key] = fixture.build[key]
        fixture.bind_intent()
        fixture.local["authority"] = fixture.data["previewStandingAuthority"]
        fixture.bind_dual()
        self.assertEqual(fixture.verify_dual(), fixture.local)

        with patch.dict(fixture.op["standingAttempt"], ordinal=17, previous=V80_PREVIOUS):
            with self.assertRaisesRegex(ValueError, "fresh intent or authority invalid"):
                fixture.verify_dual()
        with patch.dict(fixture.op["standingAttempt"], previous=V80_PREVIOUS):
            with self.assertRaisesRegex(ValueError, "dual plan, gate or review binding invalid"):
                fixture.verify_dual()
        for field, value in (("localDebit", False), ("dualDebit", False), ("stagedBuildRemoved", False),
                             ("preflightFailure", V80_PREVIOUS["preflight"])):
            with self.subTest(field=field), patch.dict(fixture.data["v81DualPreviewCloseout"], {field: value}):
                with self.assertRaisesRegex(ValueError, "post-V81 predecessor closeout invalid"):
                    fixture.verify_dual()
        with patch.dict(fixture.build, buildMount=fixture.prior["sourceBuildBinding"]["buildMount"]):
            fixture.bind_intent()
            with self.assertRaisesRegex(ValueError, "replacement build mount invalid"):
                read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=18)

    def test_post_v81_local_gate_rejects_old_scope_and_stale_targets(self):
        for ordinal in range(18, 34):
            with self.subTest(ordinal=ordinal):
                self.check_mounted_local_gate(ordinal)

    def check_mounted_local_gate(self, ordinal):
        fixture = PostV79Fixture(ordinal=ordinal)
        if ordinal in range(24, 34):
            for path in (fixture.receipt_path, fixture.observer_ref["path"], fixture.observer_manifest_path):
                del fixture.files[path]
        status = "standing_local_qualification"
        fixture.data["coordinate"] = {"stage": "Stage C", "state": status}
        admission = {**{key: fixture.proof[key] for key in ("plan", "review")},
                     "previousPlan": fixture.previous["plan"], "postV79Admission": fixture.admission}
        gate = {"status": status, "kind": status, "owner": "Codex", "contractPolicy": "none", "browserMaximum": 1,
                "standingLocalQualificationAdmission": admission,
                **dict.fromkeys(("implementationAllowed", "visibleActionAllowed", "claudeDispatchAllowed",
                                "semanticReviewAllowed", "fullGatesAllowed", "productSourceChangesAllowed",
                                "installationAllowed"), False),
                **dict.fromkeys(("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                                "runtimeMaximum", "userMediaTasksMaximum", "publicMetadataRequestsMaximum",
                                "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                                "syntheticHeadlessBrowserMaximum", "retryBudget", "reserveBudget"), 0)}
        with patch("verify_v3_execution_control.read_repository_source_bytes", side_effect=fixture.raw), \
             patch("verify_v3_execution_control.utc_now", return_value=fixture.now.replace(minute=1)):
            validate_standing_local_gate(fixture.data, gate, ROOT)
            with patch.dict(admission, previousPlan=V80_PREVIOUS["plan"]):
                with self.assertRaisesRegex(ValueError, "fresh intent or authority invalid"):
                    validate_standing_local_gate(fixture.data, gate, ROOT)
            with patch.dict(fixture.build_review, scope=V80_SCOPE):
                fixture.bind_intent()
                with self.assertRaisesRegex(ValueError, "build review invalid"):
                    read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=ordinal)
        fixture.bind_intent()
        with patch.dict(fixture.spec["local"], rootBasename=fixture.prior["rootBinding"]["basename"]):
            fixture.bind_intent()
            with self.assertRaisesRegex(ValueError, "target is not fresh"):
                read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=ordinal)
        early_dual = fixture.target(f"{fixture.hour:02}0300", "08", "28", "29", "30", fixture.hour, fixture.day)
        with patch.dict(fixture.spec, dual=early_dual):
            fixture.bind_intent()
            with self.assertRaisesRegex(ValueError, "dual identity must follow local cleanup deadline"):
                read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=ordinal)
        fixture.bind_intent()
        fixture.now = fixture.now.replace(minute=8)
        fixture.local["authority"] = fixture.data["previewStandingAuthority"]
        fixture.bind_dual()
        with self.assertRaisesRegex(ValueError, "dual target, effects or identity invalid"):
            fixture.verify_dual()


class PostV82AdmissionTest(unittest.TestCase):
    def test_post_v82_dual_uses_closed_local_only_predecessor(self):
        fixture = PostV79Fixture(ordinal=19)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        with patch.dict(fixture.data, v82LocalOnlyPreviewCloseout=V81_PREVIOUS["controller"]):
            with self.assertRaisesRegex(ValueError, "post-V82 predecessor closeout reference invalid"):
                fixture.verify_dual()
        with patch.dict(fixture.op["standingAttempt"], previous=V81_PREVIOUS):
            with self.assertRaisesRegex(ValueError, "dual plan, gate or review binding invalid"):
                fixture.verify_dual()
        for ref in (V82_PREVIOUS["controller"], V82_PREVIOUS["localQualification"]):
            with self.subTest(ref=ref["path"]), patch.dict(fixture.files, {ref["path"]: b"{}"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()

    def test_post_v82_requires_direction_and_envelope_containment(self):
        fixture = PostV79Fixture(ordinal=19)

        def validate_successor():
            return read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=19)

        self.assertEqual(validate_successor()[3], fixture.build)
        with patch.dict(fixture.data, hpreviewStandingUserDirection=V82_PREVIOUS["controller"]):
            with self.assertRaisesRegex(ValueError, "standing user direction reference invalid"):
                validate_successor()
        for bounds in ({"notBeforeUtc": "2026-12-09T05:11:02Z"}, {"expiresAtUtc": "2026-12-09T17:11:04Z"}):
            with self.subTest(bounds=bounds):
                fixture.bind_intent(**bounds)
                with self.assertRaisesRegex(ValueError, "outside the standing user direction window"):
                    validate_successor()
        fixture.bind_intent(notBeforeUtc="2026-12-09T05:11:03Z", expiresAtUtc="2026-12-09T17:11:03Z")
        self.assertEqual(validate_successor()[3], fixture.build)
        with patch.dict(fixture.files, {V82_STANDING_DIRECTION["path"]: b"{}"}):
            with self.assertRaisesRegex(ValueError, "standing user direction digest drift"):
                validate_successor()
        equal_cleanup = fixture.target("060400", "08", "28", "29", "30", fixture.hour, fixture.day)
        with patch.dict(fixture.spec, dual=equal_cleanup):
            fixture.bind_intent()
            with self.assertRaisesRegex(ValueError, "post-V82 dual identity must follow local cleanup deadline"):
                validate_successor()


class V3ExecutionControlTest(unittest.TestCase):
    def test_post_v96_binds_node_shape_refusal_and_nonactivating_offline_approval(self):
        fixture = PostV79Fixture(ordinal=33)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for ref in (V96_PREVIOUS["graphManifest"], V96_NODE_ROWS_OFFLINE_CLOSEOUT):
            with self.subTest(ref=ref), patch.dict(fixture.files, {ref["path"]: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()
        for ref, fields, value, message in (
            (V96_PREVIOUS["closeout"], ("trueProviderSynthesisCompleted",), False,
             "predecessor synthesis, display or freeze binding invalid"),
            (V96_PREVIOUS["closeout"], ("dualDebit",), False, "predecessor closeout invalid"),
            (V96_PREVIOUS["terminal"], ("resourceFacts", "sigkillSent"), True, "predecessor terminal, stop or custody invalid"),
            (V96_PREVIOUS["graphRefusal"], ("diagnostic", "wireViolations"), [], "predecessor graph refusal invalid"),
            (V96_SCOPE, ("approval",), V96_PROVIDER_RECOVERY, "offline node-row approval reference invalid"),
            (V96_NODE_ROWS_OFFLINE_CLOSEOUT, ("actual", "realOperationActivated"), True,
             "not an exact nonactivating offline closeout"),
        ):
            def changed_record(current, label, read_bound_file):
                row = read_v79_record(current, label, read_bound_file)
                if current == ref:
                    target = row if len(fields) == 1 else row[fields[0]]
                    target[fields[-1]] = value
                return row

            with (self.subTest(ref=ref, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v96_keeps_v7_effect_scope_but_requires_v8_runtime_pins_and_fresh_observer(self):
        fixture = PostV79Fixture(ordinal=33)
        source = fixture.op["sourceBuildBinding"]
        with patch.dict(source, approvedContracts=[]):
            with self.assertRaisesRegex(ValueError, "v7 effect scope or v8 Runtime source review binding invalid"):
                fixture.verify_dual()
        for suffix in ("/gc-c3-concept-graph-scoped-v8/PAYLOAD_MANIFEST.sha256", "/comprehension/concept_graph.py"):
            new_freeze = json.loads(fixture.files[source["sourceReview"]])
            path = next(path for path in new_freeze["sourcePins"] if path.endswith(suffix))
            new_freeze["sourcePins"].pop(path)
            changed = fixture.put("wrong-runtime-freeze.json", new_freeze)
            with self.subTest(path=path), patch.dict(source, sourceReview=changed["path"], sourceReviewSha256=changed["sha256"]):
                with self.assertRaisesRegex(ValueError, "v7 effect scope or v8 Runtime source review binding invalid"):
                    fixture.verify_dual()
        fixture.bind_observer_freeze({"browserObserver": V96_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V96 source freeze browser observer reference invalid"):
            fixture.verify_dual()

    def test_post_v95_binds_429_before_graph_and_exact_nonactivating_recovery(self):
        fixture = PostV79Fixture(ordinal=32)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for ref in (V95_PREVIOUS["terminalManifest"], V96_PROVIDER_RECOVERY):
            with self.subTest(ref=ref), patch.dict(fixture.files, {ref["path"]: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()
        for ref, fields, value, message in (
            (V95_PREVIOUS["terminal"], ("primarySynthesisRefusal", "upstreamHttpStatus"), 429.0,
             "predecessor 429 terminal or custody invalid"),
            (V95_PREVIOUS["terminal"], ("primarySynthesisRefusal", "errorFamily"), "timeout",
             "predecessor 429 terminal or custody invalid"),
            (V95_PREVIOUS["terminal"], ("graphOutcome", "terminal"), "failed",
             "predecessor 429 terminal or custody invalid"),
            (V95_PREVIOUS["closeout"], ("dualDebit",), False, "predecessor closeout invalid"),
            (V95_PREVIOUS["closeout"], ("stagedBuildAbsentVerifiedAtUtc",), fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
            (V95_SCOPE, ("approval",), V94_SCOPE, "recovery report reference invalid"),
            (V96_PROVIDER_RECOVERY, ("sameLockedProvider",), False, "not an exact nonactivating user report"),
            (V96_PROVIDER_RECOVERY, ("activatesLiveOperation",), True, "not an exact nonactivating user report"),
        ):
            def changed_record(current, label, read_bound_file):
                row = read_v79_record(current, label, read_bound_file)
                if current == ref:
                    target = row if len(fields) == 1 else row[fields[0]]
                    target[fields[-1]] = value
                return row

            with (self.subTest(ref=ref, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v95_needs_same_paired_contracts_and_new_positive_dual_observer(self):
        fixture = PostV79Fixture(ordinal=32)
        source = fixture.op["sourceBuildBinding"]
        with patch.dict(source, approvedContracts=[]):
            with self.assertRaisesRegex(ValueError, "paired v6/v7 contract binding changed"):
                fixture.verify_dual()
        new_freeze = json.loads(fixture.files[source["sourceReview"]])
        policy = next(path for path in new_freeze["sourcePins"] if "/gc-c3-concept-graph-scoped-v6/policy.json" in path)
        new_freeze["sourcePins"].pop(policy)
        changed = fixture.put(source["sourceReview"], new_freeze)
        with patch.dict(source, sourceReviewSha256=changed["sha256"]):
            with self.assertRaisesRegex(ValueError, "paired v6/v7 contract binding changed"):
                fixture.verify_dual()
        fixture.bind_observer_freeze({"browserObserver": V95_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V95 source freeze browser observer reference invalid"):
            fixture.verify_dual()

    def test_post_v94_binds_exact_wire_structure_and_normal_exit(self):
        fixture = PostV79Fixture(ordinal=31)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for key in ("terminalManifest", "graphManifest"):
            with self.subTest(key=key), patch.dict(fixture.files, {V94_PREVIOUS[key]["path"]: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "manifest digest drift"):
                    fixture.verify_dual()
        for role, fields, value, message in (
            ("closeout", ("exactMissingFieldsOrExtraKeys",), "seekMs", "predecessor closeout invalid"),
            ("closeout", ("runnerStopObservationAbsent",), False, "predecessor closeout invalid"),
            ("closeout", ("stop",), V93_PREVIOUS["stop"], "predecessor closeout invalid"),
            ("graphRefusal", ("schemaVersion",), "navia-hpreview-graph-refusal/v1", "predecessor graph refusal invalid"),
            ("graphRefusal", ("diagnostic", "wireViolations"),
             [{"keyword": "required", "location": ["assertions", "item"]}], "predecessor graph refusal invalid"),
            ("terminal", ("resourceFacts", "sigtermSent"), True, "predecessor terminal, stop or custody invalid"),
            ("closeout", ("stagedBuildCleanup", "finishedAtUtc"), fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
        ):
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V94_PREVIOUS[role]:
                    target = row if len(fields) == 1 else row[fields[0]]
                    target[fields[-1]] = value
                return row

            with (self.subTest(role=role, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v94_requires_new_review_pins_local_pins_window_and_dual_observer(self):
        fixture = PostV79Fixture(ordinal=31)
        for path in ("scripts/stage_b_b5_3/lib/execution_closure.mjs",
                     "services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph_contracts.py"):
            with self.subTest(path=path), patch.dict(fixture.local["sourcePins"]):
                del fixture.local["sourcePins"][path]
                fixture.bind_dual()
                with self.assertRaisesRegex(ValueError, "local qualification does not bind"):
                    fixture.verify_dual()
        with patch.dict(fixture.build_review["sourcePins"]):
            del fixture.build_review["sourcePins"]["scripts/stage_b_b5_3/lib/execution_closure.mjs"]
            fixture.bind_intent()
            with self.assertRaisesRegex(ValueError, "build review invalid"):
                read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=31)
        fixture.bind_intent(notBeforeUtc="2026-12-09T08:56:01Z")
        with self.assertRaisesRegex(ValueError, "fresh intent or authority invalid"):
            read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=31)
        fixture = PostV79Fixture(ordinal=31)
        fixture.bind_observer_freeze({"browserObserver": V94_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V94 source freeze browser observer reference invalid"):
            fixture.verify_dual()

    def test_post_v93_pins_legacy_graph_refusal_and_independent_stop(self):
        fixture = PostV79Fixture(ordinal=30)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for key in ("terminalManifest", "graphManifest", "stopManifest"):
            with self.subTest(key=key), patch.dict(fixture.files, {V93_PREVIOUS[key]["path"]: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "manifest digest drift"):
                    fixture.verify_dual()
        for role, fields, value, message in (
            ("closeout", ("graphSchemaSubcause",), "type", "predecessor closeout invalid"),
            ("closeout", ("stopVsGraphChronology",), "graph-first", "predecessor closeout invalid"),
            ("graphRefusal", ("schemaVersion",), "navia-hpreview-graph-refusal/v2", "predecessor graph refusal invalid"),
            ("graphRefusal", ("diagnostic", "wireViolations"), [], "predecessor graph refusal invalid"),
            ("stop", ("terminalSha256",), V92_PREVIOUS["controller"]["sha256"],
             "predecessor terminal, stop or custody invalid"),
            ("closeout", ("stagedBuildCleanup", "finishedAtUtc"), fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
        ):
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V93_PREVIOUS[role]:
                    target = row if len(fields) == 1 else row[fields[0]]
                    target[fields[-1]] = value
                return row

            with (self.subTest(role=role, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v93_requires_new_source_pins_window_and_dual_observer(self):
        fixture = PostV79Fixture(ordinal=30)
        for path in ("scripts/stage_b_b5_3/lib/preview_closeout.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs"):
            with self.subTest(path=path), patch.dict(fixture.local["sourcePins"]):
                del fixture.local["sourcePins"][path]
                fixture.bind_dual()
                with self.assertRaisesRegex(ValueError, "local qualification does not bind"):
                    fixture.verify_dual()
        fixture.bind_intent(notBeforeUtc="2026-12-09T08:28:30Z")
        with self.assertRaisesRegex(ValueError, "fresh intent or authority invalid"):
            read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=30)
        fixture.bind_intent(expiresAtUtc="2026-12-09T17:11:04Z")
        with self.assertRaisesRegex(ValueError, "outside the standing user direction window"):
            read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=30)
        fixture = PostV79Fixture(ordinal=30)
        fixture.bind_observer_freeze({"browserObserver": V93_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V93 source freeze browser observer reference invalid"):
            fixture.verify_dual()

    def test_post_v92_binds_before_claim_custody_and_signed_local_proofs(self):
        fixture = PostV79Fixture(ordinal=29)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        with patch.dict(fixture.data, v92PreviewCloseout=V91_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V92 predecessor closeout reference invalid"):
                fixture.verify_dual()
        for role in ("localQualification", "browserObserver"):
            manifest = "PAYLOAD_MANIFEST.sha256" if role == "localQualification" else "BROWSER_OBSERVER.sha256"
            path = str(Path(V92_PREVIOUS[role]["path"]).with_name(manifest))
            with self.subTest(role=role), patch.dict(fixture.files, {path: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "manifest digest drift"):
                    fixture.verify_dual()
        for ref, key, value, message in (
            (V92_PREVIOUS["closeout"], "dualDebit", True, "predecessor closeout invalid"),
            (V92_PREVIOUS["closeout"], "preflightStarted", True, "predecessor closeout invalid"),
            (V92_PREVIOUS["closeout"], "disposedAtUtc", fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
            (V92_PREVIOUS["controller"], "lastPhase", "attempt_reserved", "predecessor controller or custody invalid"),
            (V92_PREVIOUS["controller"], "lastPhase", None, "predecessor controller or custody invalid"),
            (V92_PREVIOUS["controller"], "rootAbsent", False, "predecessor controller or custody invalid"),
            (fixture.prior["browserQualification"]["plan"], "previousCloseoutSha256", V90_PREVIOUS["controller"]["sha256"],
             "predecessor local proof binding invalid"),
        ):
            def changed_record(current, label, read_bound_file):
                row = read_v79_record(current, label, read_bound_file)
                if current == ref:
                    if value is None:
                        del row[key]
                    else:
                        row[key] = value
                return row

            with (self.subTest(ref=ref, key=key, value=value),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v92_requires_fresh_runtime_pins_window_and_dual_observer(self):
        for path in ("scripts/stage_b_b5_3/lib/candidate_flow.mjs", "scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs"):
            fixture = PostV79Fixture(ordinal=29)
            del fixture.local["sourcePins"][path]
            fixture.bind_dual()
            with self.subTest(path=path), self.assertRaisesRegex(ValueError, "local qualification does not bind"):
                fixture.verify_dual()
        fixture = PostV79Fixture(ordinal=29)
        for overrides, message in (
            ({"notBeforeUtc": "2026-12-09T08:12:06Z"}, "fresh intent or authority invalid"),
            ({"expiresAtUtc": "2026-12-09T17:11:04Z"}, "outside the standing user direction window"),
        ):
            fixture.bind_intent(**overrides)
            with self.subTest(overrides=overrides), self.assertRaisesRegex(ValueError, message):
                read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=29)
        fixture = PostV79Fixture(ordinal=29)
        fixture.bind_observer_freeze({"browserObserver": V92_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V92 source freeze browser observer reference invalid"):
            fixture.verify_dual()

    def test_post_v91_binds_exact_deadline_closeout_and_ordinal_27_local_proof(self):
        fixture = PostV79Fixture(ordinal=28)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        with patch.dict(fixture.data, v91PreviewCloseout=V89_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V91 predecessor closeout reference invalid"):
                fixture.verify_dual()
        for path in (
            V91_PREVIOUS["preflightManifest"]["path"],
            str(Path(V91_PREVIOUS["browserObserver"]["path"]).with_name("BROWSER_OBSERVER.sha256")),
        ):
            with self.subTest(path=path), patch.dict(fixture.files, {path: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "manifest digest drift"):
                    fixture.verify_dual()
        local_ref = fixture.prior["browserQualification"]["plan"]
        for ref, fields, value, message in (
            (V91_PREVIOUS["plan"], ("previewOperation", "standingAttempt", "ordinal"), 25,
             "predecessor plan or review binding invalid"),
            (local_ref, ("previousCloseoutSha256",), V88_PREVIOUS["controller"]["sha256"],
             "predecessor local proof binding invalid"),
            (V91_PREVIOUS["preflight"], ("diagnostic", "failedCheckIds"),
             ["preflight.factsReceiverTimeout", "preflight.factsSenderSendFailed"], "predecessor preflight or custody invalid"),
            (V91_PREVIOUS["browserObserver"], ("rootAbsent",), False,
             "predecessor browser observer is not a verified local closeout"),
            (V91_PREVIOUS["closeout"], ("stagedBuildCleanup", "finishedAtUtc"), fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
        ):
            def changed_record(current, label, read_bound_file):
                row = read_v79_record(current, label, read_bound_file)
                if current == ref:
                    target = row
                    for key in fields[:-1]:
                        target = target[key]
                    target[fields[-1]] = value
                return row

            with (self.subTest(ref=ref, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v91_distinguishes_runtime_source_and_proposal_test_pins(self):
        fixture = PostV79Fixture(ordinal=28)
        runtime = "scripts/stage_b_b5_3/lib/candidate_flow.mjs"
        test = "scripts/stage_b_b5_3/test/real_branches.node-test.mjs"
        self.assertIn(runtime, fixture.local["sourcePins"])
        self.assertNotIn(test, fixture.local["sourcePins"])
        self.assertIn(test, fixture.build_review["sourcePins"])
        for path in (runtime, test):
            with self.subTest(path=path), patch.dict(fixture.files, {path: b"drift"}):
                with self.assertRaisesRegex(ValueError, "reviewed build digest drift"):
                    fixture.verify_dual()
        fixture.local["sourcePins"].pop(runtime)
        fixture.bind_dual()
        with self.assertRaisesRegex(ValueError, "local qualification does not bind"):
            fixture.verify_dual()

    def test_post_v91_needs_v82_window_and_new_positive_dual_observer(self):
        fixture = PostV79Fixture(ordinal=28)
        for overrides, message in (
            ({"notBeforeUtc": "2026-12-09T07:46:59.634Z"}, "fresh intent or authority invalid"),
            ({"expiresAtUtc": "2026-12-09T17:11:04Z"}, "outside the standing user direction window"),
        ):
            fixture.bind_intent(**overrides)
            with self.subTest(overrides=overrides), self.assertRaisesRegex(ValueError, message):
                read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=28)
        fixture = PostV79Fixture(ordinal=28)
        fixture.bind_observer_freeze({"browserObserver": V91_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V91 source freeze browser observer reference invalid"):
            fixture.verify_dual()

    def test_post_v90_binds_three_manifests_and_separate_cancellation_and_browser_stop(self):
        fixture = PostV79Fixture(ordinal=27)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for key in ("terminalManifest", "stopManifest", "cancellationManifest"):
            with self.subTest(key=key), patch.dict(fixture.files, {V90_PREVIOUS[key]["path"]: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "manifest digest drift"):
                    fixture.verify_dual()
        for role, fields, value, message in (
            ("closeout", ("cancellationTriggerField",), "source-identity", "predecessor closeout invalid"),
            ("cancellationObservation", ("triggerField",), "unknown", "predecessor cancellation observation invalid"),
            ("cancellationObservation", ("observedRequests",),
             [{"route": "projection", "actor": "worker", "http2xxObserved": False}],
             "predecessor cancellation observation invalid"),
            ("stop", ("reason",), "source-changed", "predecessor terminal, stop or custody invalid"),
            ("terminal", ("primarySourceAttribution", "qualified"), False,
             "predecessor terminal, stop or custody invalid"),
            ("terminal", ("ownedRootRemoved",), False, "predecessor terminal, stop or custody invalid"),
            ("closeout", ("stagedBuildCleanup", "finishedAtUtc"), fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
        ):
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V90_PREVIOUS[role]:
                    target = row if len(fields) == 1 else row[fields[0]]
                    target[fields[-1]] = value
                return row

            with (self.subTest(role=role, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v90_requires_shared_window_and_fresh_same_run_browser_observer(self):
        fixture = PostV79Fixture(ordinal=27)
        for overrides, message in (
            ({"notBeforeUtc": "2026-12-09T07:30:32.518Z"}, "fresh intent or authority invalid"),
            ({"expiresAtUtc": "2026-12-09T17:11:04Z"}, "outside the standing user direction window"),
        ):
            with self.subTest(overrides=overrides):
                fixture.bind_intent(**overrides)
                with self.assertRaisesRegex(ValueError, message):
                    read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=27)

        fixture = PostV79Fixture(ordinal=27)
        fixture.bind_observer_freeze({"browserObserver": V90_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V90 source freeze browser observer reference invalid"):
            fixture.verify_dual()
        fixture.bind_browser_observer(runId=fixture.op["runId"])
        with self.assertRaisesRegex(ValueError, "post-V90 browser observer is not a verified local closeout"):
            fixture.verify_dual()

    def test_post_v89_pins_deadline_no_go_cleanup_and_prior_positive_observer(self):
        fixture = PostV79Fixture(ordinal=26)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        prior_observer_manifest = str(Path(V89_PREVIOUS["browserObserver"]["path"]).with_name("BROWSER_OBSERVER.sha256"))
        for path in (V89_PREVIOUS["preflightManifest"]["path"], prior_observer_manifest):
            with self.subTest(path=path), patch.dict(fixture.files, {path: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "manifest digest drift"):
                    fixture.verify_dual()
        for role, fields, value, message in (
            ("closeout", ("order5Started",), True, "predecessor closeout invalid"),
            ("closeout", ("stagedBuildCleanup", "finishedAtUtc"), fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
            ("preflight", ("diagnostic", "failedCheckIds"),
             ["preflight.factsReceiverTimeout", "preflight.factsSenderSendFailed"], "predecessor preflight or custody invalid"),
            ("preflight", ("diagnostic", "scopeHandshake", "child"), "refused", "predecessor preflight or custody invalid"),
            ("controller", ("lastPhase",), "runner_child_owned", "predecessor preflight or custody invalid"),
            ("browserObserver", ("planSha256",), V88_PREVIOUS["plan"]["sha256"],
             "predecessor browser observer is not a verified local closeout"),
        ):
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V89_PREVIOUS[role]:
                    target = row
                    for key in fields[:-1]:
                        target = target[key]
                    target[fields[-1]] = value
                return row

            with (self.subTest(role=role, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v89_needs_fresh_schedule_and_new_positive_dual_observer(self):
        fixture = PostV79Fixture(ordinal=26)
        for overrides, message in (
            ({"notBeforeUtc": "2026-12-09T07:08:18.364Z"}, "fresh intent or authority invalid"),
            ({"expiresAtUtc": "2026-12-09T17:11:04Z"}, "outside the standing user direction window"),
        ):
            with self.subTest(overrides=overrides):
                fixture.bind_intent(**overrides)
                with self.assertRaisesRegex(ValueError, message):
                    read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=26)
        fixture.spec["local"] = fixture.target("071700", "18", "19", "20", "21", 7, 9)
        fixture.bind_intent(notBeforeUtc="2026-12-09T07:09:00Z")
        with self.assertRaisesRegex(ValueError, "targets overlap or are out of order"):
            read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=26)

        fixture = PostV79Fixture(ordinal=26)
        fixture.bind_observer_freeze({"browserObserver": V89_PREVIOUS["browserObserver"]})
        with self.assertRaisesRegex(ValueError, "post-V89 source freeze browser observer reference invalid"):
            fixture.verify_dual()
        fixture.bind_browser_observer(exitObserved=False)
        with self.assertRaisesRegex(ValueError, "post-V89 browser observer is not a verified local closeout"):
            fixture.verify_dual()

    def test_post_v88_binds_both_local_no_go_ancestors_and_sealed_v86(self):
        fixture = PostV79Fixture(ordinal=25)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for ref in (V88_PREVIOUS["observerManifest"], V87_PREVIOUS["observerManifest"], V86_PREVIOUS["stopManifest"]):
            with self.subTest(ref=ref), patch.dict(fixture.files, {ref["path"]: b"tampered"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()
        for ref, key, value, message in (
            (V88_PREVIOUS["closeout"], "previousV87", V86_PREVIOUS["closeout"], "post-V88 predecessor closeout invalid"),
            (V88_PREVIOUS["closeout"], "dualDebit", True, "post-V88 predecessor closeout invalid"),
            (V87_PREVIOUS["closeout"], "dualDebit", True, "post-V87 predecessor closeout invalid"),
            (V88_PREVIOUS["controller"], "failureCode", "multiple_main_candidates", "post-V88 predecessor observer invalid"),
            (V88_PREVIOUS["terminal"], "exitCode", 0, "post-V88 predecessor no-go receipt or disposal invalid"),
        ):
            def changed_record(current, label, read_bound_file):
                row = read_v79_record(current, label, read_bound_file)
                if current == ref:
                    row[key] = value
                return row

            with (self.subTest(ref=ref, key=key),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v88_requires_new_envelope_after_latest_cleanup_and_positive_dual_observer(self):
        fixture = PostV79Fixture(ordinal=25)
        fixture.spec["local"] = fixture.target("065600", "57", "58", "59", "59", 6, 9)
        fixture.spec["local"]["deleteByUtc"] = "2026-12-09T07:00:00Z"
        fixture.bind_intent(notBeforeUtc="2026-12-09T06:55:47Z")
        self.assertEqual(read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=25)[2]["local"],
                         fixture.spec["local"])
        fixture.bind_intent(notBeforeUtc="2026-12-09T06:55:46.969Z")
        with self.assertRaisesRegex(ValueError, "fresh intent or authority invalid"):
            read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=25)

        fixture = PostV79Fixture(ordinal=25)
        fixture.bind_observer_freeze({})
        with self.assertRaisesRegex(ValueError, "post-V88 source freeze browser observer reference invalid"):
            fixture.verify_dual()
        fixture.bind_browser_observer(outcome="refused", failureCode="descendant_launch_args_changed")
        with self.assertRaisesRegex(ValueError, "post-V88 browser observer is not a verified local closeout"):
            fixture.verify_dual()
        fixture.bind_browser_observer()
        with patch.dict(fixture.files, {fixture.observer_manifest_path: b"tampered"}):
            with self.assertRaisesRegex(ValueError, "post-V88 browser observer manifest digest drift"):
                fixture.verify_dual()

    def test_post_v87_conditional_dual_requires_frozen_positive_browser_observer(self):
        fixture = PostV79Fixture(ordinal=24)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        for refresh in ({}, {"browserObserver": V87_PREVIOUS["controller"]}):
            fixture.bind_observer_freeze(refresh)
            with self.assertRaisesRegex(ValueError, "source freeze browser observer reference invalid"):
                fixture.verify_dual()
        for changes in (
            {"phase": "startup", "outcome": "refused", "failureCode": "multiple_main_candidates"},
            {"rootAbsent": False}, {"exitObserved": 1}, {"runId": fixture.op["runId"]},
            {"planSha256": V87_PREVIOUS["plan"]["sha256"]},
        ):
            with self.subTest(changes=changes):
                fixture.bind_browser_observer(**changes)
                with self.assertRaisesRegex(ValueError, "browser observer is not a verified local closeout"):
                    fixture.verify_dual()
        fixture.bind_browser_observer()
        for path in (fixture.observer_ref["path"], fixture.observer_manifest_path):
            with self.subTest(path=path):
                original = fixture.files.pop(path)
                with self.assertRaises(FileNotFoundError):
                    fixture.verify_dual()
                fixture.files[path] = original
                with patch.dict(fixture.files, {path: b"tampered"}):
                    with self.assertRaisesRegex(ValueError, "browser observer.*digest drift"):
                        fixture.verify_dual()

    def test_post_v87_binds_refused_observer_and_nonzero_exit_without_spending_dual(self):
        fixture = PostV79Fixture(ordinal=24)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        with patch.dict(fixture.data, v87PreviewCloseout=V86_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V87 predecessor closeout reference invalid"):
                fixture.verify_dual()
        for key in ("observerManifest", "terminal", "previousDualPlan"):
            with self.subTest(key=key), patch.dict(fixture.files, {V87_PREVIOUS[key]["path"]: b"{}"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()
        for role, key, value, message in (
            ("closeout", "dualDebit", True, "predecessor closeout invalid"),
            ("closeout", "stagedBuildRemoved", False, "predecessor closeout invalid"),
            ("closeout", "previousV86", V85_PREVIOUS["closeout"], "predecessor closeout invalid"),
            ("closeout", "finishedAtUtc", "2026-12-09T06:52:39Z", "no-go receipt or disposal invalid"),
            ("controller", "failureCode", "browser_observation_unavailable", "predecessor observer invalid"),
            ("terminal", "exitCode", 0, "no-go receipt or disposal invalid"),
        ):
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V87_PREVIOUS[role]:
                    row[key] = value
                return row

            with (self.subTest(role=role, key=key),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v87_local_can_precede_unconsumed_dual_but_must_follow_cleanup(self):
        fixture = PostV79Fixture(ordinal=24)
        fixture.spec["local"] = fixture.target("064600", "48", "49", "50", "51", 6, 9)
        fixture.bind_intent(notBeforeUtc="2026-12-09T06:45:00Z")

        def validate():
            return read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=24)

        self.assertEqual(validate()[2]["local"], fixture.spec["local"])
        fixture.bind_intent(notBeforeUtc="2026-12-09T06:44:50.418Z")
        with self.assertRaisesRegex(ValueError, "fresh intent or authority invalid"):
            validate()
        fixture.bind_intent(notBeforeUtc="2026-12-09T06:45:00Z", expiresAtUtc="2026-12-09T17:11:04Z")
        with self.assertRaisesRegex(ValueError, "outside the standing user direction window"):
            validate()
        fixture.spec["local"] = fixture.target("064239", "48", "49", "50", "51", 6, 9)
        fixture.bind_intent(notBeforeUtc="2026-12-09T06:45:00Z")
        with self.assertRaisesRegex(ValueError, "target is not fresh"):
            validate()

    def test_post_v86_binds_both_consumed_debits_manifests_and_effect_free_terminal(self):
        fixture = PostV79Fixture(ordinal=23)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        with patch.dict(fixture.data, v86PreviewCloseout=V85_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V86 predecessor closeout reference invalid"):
                fixture.verify_dual()
        for key in ("terminalManifest", "stopManifest", "localQualification"):
            with self.subTest(key=key), patch.dict(fixture.files, {V86_PREVIOUS[key]["path"]: b"{}"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()
        cases = (
            ("closeout", ("localDebit",), False, "predecessor closeout invalid"),
            ("closeout", ("dualDebit",), False, "predecessor closeout invalid"),
            ("closeout", ("automaticRootRemoval",), False, "predecessor closeout invalid"),
            ("closeout", ("underlyingBrowserIdentityRefusal",), "known", "predecessor closeout invalid"),
            ("closeout", ("stagedBuildCleanup", "finishedAtUtc"), fixture.prior["deleteByUtc"],
             "staged build disposal or original cutoff invalid"),
            *(("terminal", ("actionLedger", key), 1, "predecessor terminal or custody invalid")
              for key in ("runtimeStart", "runtimeSynthesize", "cookieInjection", "providerCall", "mediaTask")),
        )
        for role, fields, value, message in cases:
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V86_PREVIOUS[role]:
                    target = row if len(fields) == 1 else row[fields[0]]
                    target[fields[-1]] = value
                return row

            with (self.subTest(role=role, fields=fields),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()

    def test_post_v86_inherits_standing_window_and_cleanup_before_dual(self):
        fixture = PostV79Fixture(ordinal=23)

        def validate():
            return read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=23)

        with patch.dict(fixture.data, hpreviewStandingUserDirection=V86_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V86 standing user direction reference invalid"):
                validate()
        for overrides, message in (
            ({"notBeforeUtc": "2026-12-09T06:31:20Z"}, "fresh intent or authority invalid"),
            ({"expiresAtUtc": "2026-12-09T17:11:04Z"}, "outside the standing user direction window"),
        ):
            with self.subTest(overrides=overrides):
                fixture.bind_intent(**overrides)
                with self.assertRaisesRegex(ValueError, message):
                    validate()
        fixture.spec["dual"] = fixture.target("100400", "08", "28", "29", "30", 10, 9)
        fixture.bind_intent()
        with self.assertRaisesRegex(ValueError, "post-V86 dual identity must follow local cleanup deadline"):
            validate()

    def test_post_v86_conditional_dual_requires_success_of_the_exact_worker(self):
        fixture = PostV79Fixture(ordinal=23)
        for key, value in (("exitCode", 1), ("exactWorkerVerified", False)):
            with self.subTest(key=key), patch.dict(fixture.receipt, {key: value}):
                fixture.bind_receipt()
                with self.assertRaisesRegex(ValueError, "standing qualification receipt is not a proved closeout"):
                    fixture.verify_dual()

    def test_post_v85_requires_both_manifests_and_separate_supplemental_disposal(self):
        fixture = PostV79Fixture(ordinal=22)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        with patch.dict(fixture.data, v85PreviewCloseout=V84_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V85 predecessor closeout reference invalid"):
                fixture.verify_dual()
        for key in ("terminalManifest", "stopManifest", "supplementalDisposal"):
            ref = V85_PREVIOUS[key]
            with self.subTest(key=key), patch.dict(fixture.files, {ref["path"]: b"{}"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()

    def test_post_v85_preserves_negative_cleanup_and_original_disposal_deadline(self):
        fixture = PostV79Fixture(ordinal=22)
        cases = (
            ("closeout", "automaticRootRemoval", True, "predecessor closeout invalid"),
            ("closeout", "underlyingBrowserExit", "known", "predecessor closeout invalid"),
            ("terminal", "ownedRootRemoved", True, "predecessor terminal or custody invalid"),
            ("supplementalDisposal", "rootRemoved", False, "supplemental disposal or original cutoff invalid"),
            ("supplementalDisposal", "finishedAtUtc", fixture.prior["deleteByUtc"],
             "supplemental disposal or original cutoff invalid"),
        )
        for role, key, value, message in cases:
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V85_PREVIOUS[role]:
                    row[key] = value
                return row

            with (self.subTest(role=role, key=key),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, message):
                    fixture.verify_dual()
        fixture.bind_intent(notBeforeUtc="2026-12-09T06:16:00Z")
        with self.assertRaisesRegex(ValueError, "fresh intent or authority invalid"):
            read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=22)

    def test_post_v84_dual_requires_exact_normal_exit_seek_failure_and_manifest(self):
        fixture = PostV79Fixture(ordinal=21)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        self.assertNotIn("stopManifest", fixture.previous)
        with patch.dict(fixture.op["standingAttempt"], previous=V83_PREVIOUS):
            with self.assertRaisesRegex(ValueError, "dual plan, gate or review binding invalid"):
                fixture.verify_dual()
        with patch.dict(fixture.data, v84PreviewCloseout=V83_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V84 predecessor closeout reference invalid"):
                fixture.verify_dual()
        for key in ("terminal", "controller", "terminalManifest", "localQualification"):
            ref = V84_PREVIOUS[key]
            with self.subTest(key=key), patch.dict(fixture.files, {ref["path"]: b"{}"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()

    def test_post_v84_refuses_misclassified_seek_and_supervisor_exit(self):
        fixture = PostV79Fixture(ordinal=21)
        cases = (
            ("terminal", ("failureCode",), "B6_PREVIEW_SEEK_BLOCKED"),
            ("terminal", ("sources", 0, "failureCode"), "B6_CANDIDATE_SEQUENCER_FAILED"),
            ("terminal", ("resourceFacts", "sigtermSent"), True),
            ("controller", ("reason",), "operator_signaled"),
            ("controller", ("custodyDisposal",), "removed_by_bridge"),
            ("controller", ("rootAbsent",), False),
        )
        for role, keys, value in cases:
            def changed_record(ref, label, read_bound_file):
                row = read_v79_record(ref, label, read_bound_file)
                if ref == V84_PREVIOUS[role]:
                    parent = row
                    for key in keys[:-1]:
                        parent = parent[key]
                    parent[keys[-1]] = value
                return row

            with (self.subTest(role=role, keys=keys),
                  patch("verify_v3_execution_control.read_v79_record", side_effect=changed_record)):
                with self.assertRaisesRegex(ValueError, "post-V84 predecessor terminal or custody invalid"):
                    fixture.verify_dual()

    def test_post_v84_preserves_standing_window_and_cleanup_geometry(self):
        fixture = PostV79Fixture(ordinal=21)

        def validate_successor():
            return read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=21)

        with patch.dict(fixture.data, hpreviewStandingUserDirection=V84_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V84 standing user direction reference invalid"):
                validate_successor()
        fixture.bind_intent(expiresAtUtc="2026-12-09T17:11:04Z")
        with self.assertRaisesRegex(ValueError, "post-V84 envelope is outside"):
            validate_successor()
        equal_cleanup = fixture.target("080400", "08", "28", "29", "30", fixture.hour, fixture.day)
        with patch.dict(fixture.spec, dual=equal_cleanup):
            fixture.bind_intent()
            with self.assertRaisesRegex(ValueError, "post-V84 dual identity must follow local cleanup deadline"):
                validate_successor()

    def test_post_v83_dual_requires_exact_browser_stop_and_both_manifests(self):
        fixture = PostV79Fixture(ordinal=20)
        self.assertEqual(fixture.verify_dual(), fixture.local)
        with patch.dict(fixture.op["standingAttempt"], previous=V82_PREVIOUS):
            with self.assertRaisesRegex(ValueError, "dual plan, gate or review binding invalid"):
                fixture.verify_dual()
        with patch.dict(fixture.data, v83PreviewCloseout=V82_PREVIOUS["controller"]):
            with self.assertRaisesRegex(ValueError, "post-V83 predecessor closeout reference invalid"):
                fixture.verify_dual()
        for key in ("terminal", "stop", "controller", "terminalManifest", "stopManifest"):
            ref = V83_PREVIOUS[key]
            with self.subTest(key=key), patch.dict(fixture.files, {ref["path"]: b"{}"}):
                with self.assertRaisesRegex(ValueError, "digest drift"):
                    fixture.verify_dual()

    def test_post_v83_keeps_original_standing_window_and_strict_cleanup_order(self):
        fixture = PostV79Fixture(ordinal=20)

        def validate_successor():
            return read_v79_successor(fixture.data, fixture.admission, fixture.read, ordinal=20)

        with patch.dict(fixture.data, hpreviewStandingUserDirection=V83_PREVIOUS["closeout"]):
            with self.assertRaisesRegex(ValueError, "post-V83 standing user direction reference invalid"):
                validate_successor()
        fixture.bind_intent(expiresAtUtc="2026-12-09T17:11:04Z")
        with self.assertRaisesRegex(ValueError, "post-V83 envelope is outside"):
            validate_successor()
        equal_cleanup = fixture.target("070400", "08", "28", "29", "30", fixture.hour, fixture.day)
        with patch.dict(fixture.spec, dual=equal_cleanup):
            fixture.bind_intent()
            with self.assertRaisesRegex(ValueError, "post-V83 dual identity must follow local cleanup deadline"):
                validate_successor()

    def test_post_v79_requires_exact_consumed_public_basis_and_fresh_canonical_roots(self) -> None:
        f = PostV79Fixture()
        self.assertEqual(read_v79_successor(f.data, f.admission, f.read)[3], f.build)
        closeout = f.data["v79DualPreviewCloseout"]
        with patch.dict(closeout, hostMountAbsent=False):
            with self.assertRaisesRegex(ValueError, "predecessor closeout"):
                read_v79_successor(f.data, f.admission, f.read)
        for root in (f.prior["rootBinding"]["basename"], "nhp-" + "a" * 16):
            with self.subTest(root=root), patch.dict(f.spec["local"], rootBasename=root):
                f.bind_intent()
                with self.assertRaisesRegex(ValueError, "target is not fresh"):
                    read_v79_successor(f.data, f.admission, f.read)
        with patch.dict(f.spec["dual"], latestStartUtc=f.spec["dual"]["latestStartUtc"].replace("Z", ".000Z")):
            f.bind_intent()
            with self.assertRaisesRegex(ValueError, "whole-second UTC"):
                read_v79_successor(f.data, f.admission, f.read)
        f.bind_intent(maximumStarts={"total": 4, "localQualification": 2, "dualPreview": 2})
        with self.assertRaisesRegex(ValueError, "fresh intent or authority"):
            read_v79_successor(f.data, f.admission, f.read)
        f.bind_intent()
        f.files["synthetic-approval.json"] = b"{}"
        with self.assertRaisesRegex(ValueError, "approval digest drift"):
            read_v79_successor(f.data, f.admission, f.read)

    def test_post_v79_local_gate_requires_exact_build_review_and_source_pins(self) -> None:
        f = PostV79Fixture()
        status = "standing_local_qualification"
        f.data["coordinate"] = {"stage": "Stage C", "state": status}
        gate = {"status": status, "kind": status, "owner": "Codex", "contractPolicy": "none", "browserMaximum": 1,
                **dict.fromkeys(("implementationAllowed", "visibleActionAllowed", "claudeDispatchAllowed", "semanticReviewAllowed",
                                "fullGatesAllowed", "productSourceChangesAllowed", "installationAllowed"), False),
                **dict.fromkeys(("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "runtimeMaximum",
                                "userMediaTasksMaximum", "publicMetadataRequestsMaximum", "downloadsMaximum", "importsMaximum",
                                "audioOutputMaximum", "tabCaptureMaximum", "syntheticHeadlessBrowserMaximum", "retryBudget", "reserveBudget"), 0)}

        def validate_local():
            gate["standingLocalQualificationAdmission"] = {**{key: f.proof[key] for key in ("plan", "review")},
                                                            "previousPlan": V79_PREVIOUS["plan"], "postV79Admission": f.admission}
            validate_standing_local_gate(f.data, gate, ROOT)

        with patch("verify_v3_execution_control.read_repository_source_bytes", side_effect=f.raw), \
             patch("verify_v3_execution_control.utc_now", return_value=datetime(2026, 12, 8, 10, 1, tzinfo=timezone.utc)):
            validate_local()
            with patch.dict(f.local, backgroundJsSha256=f.prior["sourceBuildBinding"]["backgroundJsSha256"]):
                f.bind_dual()
                with self.assertRaisesRegex(ValueError, "reviewed replacement build and target"):
                    validate_local()
            remaining_pins = {key: digest for key, digest in f.local["sourcePins"].items() if key != V79_SUCCESSOR_OWNER}
            with patch.dict(f.local, sourcePins=remaining_pins):
                f.bind_dual()
                with self.assertRaisesRegex(ValueError, "reviewed replacement build and target"):
                    validate_local()
            f.bind_dual()
            relative = next(iter(f.build_review["sourcePins"]))
            f.files[relative] = b"changed source"
            with self.assertRaisesRegex(ValueError, "reviewed build source drift"):
                validate_local()

    def test_post_v79_dual_requires_reviewed_target_exact_budget_and_fresh_qualification(self) -> None:
        f = PostV79Fixture()
        self.assertEqual(f.verify_dual(), f.local)
        with patch.dict(f.review, reviewedPostV79Admission=None):
            with self.assertRaisesRegex(ValueError, "plan, gate or review binding"):
                f.verify_dual()
        with patch.dict(f.op["limits"], totalSynthesisAndGraphRequests=17):
            with self.assertRaisesRegex(ValueError, "machine plan effect scope"):
                f.verify_dual()
        with patch.dict(f.op["order6Admission"], mustFollow=6):
            with self.assertRaisesRegex(ValueError, "target, effects or identity"):
                f.verify_dual()
        with patch.dict(f.op["sourceBuildBinding"], extensionFileCount=99):
            with self.assertRaisesRegex(ValueError, "reviewed replacement"):
                f.verify_dual()
        with patch.dict(f.proof, f.prior["browserQualification"]):
            with self.assertRaisesRegex(ValueError, "reviewed replacement build and target"):
                f.verify_dual()
        f.receipt["finishedAtUtc"] = "2026-12-08T10:06:01.000Z"
        f.bind_receipt()
        with self.assertRaisesRegex(ValueError, "not a proved closeout"):
            f.verify_dual()

    def test_v78_second_dual_checks_exact_closed_basis_and_qualification_delta(self) -> None:
        data = json.loads(CONTROL.read_bytes())
        data["v79MappingMaterial"] = V79_MAPPING_MATERIAL
        closeout = data["v78DualPreviewCloseout"]
        plan = json.loads((ROOT / closeout["plan"]["path"]).read_bytes())
        plan["atUtc"] = "2026-12-08T09:00:00Z"
        op = plan["previewOperation"]
        op.update(runId="gc-b6b-20261208T090000Z", authorizationId="authorization-hpreview-c3b-20261208T090000Z")
        op["rootBinding"]["basename"] = "nhp-1122334455667788"
        op["authoritySpend"].update(slot=3, effectSlot=2)
        op["standingAttempt"] = {"ordinal": 15, "previous": {"plan": closeout["plan"],
            "terminal": closeout["previewTerminal"], "controller": closeout["controllerReceipt"]},
            "changeEvidence": V79_MAPPING_MATERIAL}
        op["mappingMaterialCorrection"] = V79_MAPPING_MATERIAL
        proof = op["browserQualification"]
        local = json.loads((ROOT / proof["plan"]["path"]).read_bytes())
        paths = ("scripts/stage_b_b5_3/bounded_human_preview_operation.mjs", "scripts/verify_v3_execution_control.py",
                 "scripts/verify_v3_stage_packet.py")
        delta = {"schemaVersion": "navia-v78-qualification-source-delta/v1", "independent": True,
                 "result": "BROWSER_BOUNDARY_UNCHANGED", "reviewerAgentId": "test-reviewer",
                 "qualificationReceipt": proof["receipt"], "files": [
                     {"path": file, "qualifiedSha256": local["sourcePins"][file],
                      "currentSha256": hashlib.sha256((ROOT / file).read_bytes()).hexdigest()} for file in paths]}
        delta_path = "test-delta.json"

        def verify(payload):
            delta_bytes = json.dumps(payload).encode()
            ref = {"path": delta_path, "sha256": hashlib.sha256(delta_bytes).hexdigest()}
            op["browserQualificationDelta"] = ref
            gate = {"standingAttempt": op["standingAttempt"], "browserQualification": proof, "browserQualificationDelta": ref}
            review = {"reviewedStandingAttempt": op["standingAttempt"], "reviewedBrowserQualificationDelta": ref}

            def read_bound(path, expected, label):
                raw = delta_bytes if path == delta_path else (ROOT / path).read_bytes()
                if hashlib.sha256(raw).hexdigest() != expected:
                    raise ValueError(f"{label}: digest mismatch")
                return raw

            return validate_v76_standing_successor(data, gate, plan, review, read_bound)

        with self.assertRaisesRegex(ValueError, "qualification delta invalid"):
            verify({**delta, "independent": False})
        with self.assertRaisesRegex(ValueError, "historical standing qualification source pin: digest mismatch"):
            verify(delta)
        data["v78DualPreviewCloseout"]["hostMountAbsent"] = False
        with self.assertRaisesRegex(ValueError, "second dual predecessor invalid"):
            verify(delta)

    def test_supervision_successor_requires_separate_approval_and_timely_local_purge(self) -> None:
        data = json.loads(CONTROL.read_bytes())
        proposal = json.loads((ROOT / ROUTE_A_SUPERVISION_SUCCESSOR).read_bytes())
        old = proposal["predecessor"]
        previous = {key: old[key] for key in ("plan", "terminal", "controller", "localPurge")}
        plan = json.loads((ROOT / previous["plan"]["path"]).read_bytes())
        operation = plan["previewOperation"]
        plan["atUtc"] = "2026-12-08T01:00:00.000Z"
        operation["runId"] = "gc-b6b-20261208T010000Z"
        operation["authorizationId"] = "authorization-hpreview-c3b-20261208T010000Z"
        operation["rootBinding"]["basename"] = "nhp-1234567890abcdef"
        operation["limits"]["latestAdmissibleStartAtUtc"] = "2026-12-08T01:05:00.000Z"
        operation["deleteByUtc"] = "2026-12-08T01:30:00.000Z"
        operation["productConfirmationPolicy"]["delegation"]["profile"] = ROUTE_A_SUPERVISION_SUCCESSOR_PROFILE
        material = {"path": ROUTE_A_SUPERVISION_SUCCESSOR, "sha256": ROUTE_A_SUPERVISION_SUCCESSOR_SHA256}
        operation["sourceBuildBinding"]["supervisionMaterialVerification"] = material
        approval = json.loads((ROOT / ROUTE_A_CANCELLATION_SUCCESSOR_APPROVAL).read_bytes())
        approval.update(
            decision="user_approved_one_full_preview_after_supervision_no_go", runId=operation["runId"],
            authorizationId=operation["authorizationId"], shortRoot=operation["rootBinding"]["basename"],
            ordinal=12, previousSharedStart=14, notBeforeUtc=plan["atUtc"], expiresAtUtc=operation["deleteByUtc"],
            materialVerificationSha256=ROUTE_A_SUPERVISION_SUCCESSOR_SHA256,
        )
        approval_bytes = json.dumps(approval).encode()
        approval_sha = hashlib.sha256(approval_bytes).hexdigest()
        operation["standingAttempt"] = {"ordinal": 12, "previous": copy.deepcopy(previous),
                                        "changeEvidence": {"path": ROUTE_A_SUPERVISION_SUCCESSOR_APPROVAL,
                                                           "sha256": approval_sha}}
        plan_sha = hashlib.sha256(json.dumps(plan).encode()).hexdigest()
        data["nextClaudeCodeGate"].update(operationPlanSha256=plan_sha, standingWindow={
            "startsAtUtc": approval["notBeforeUtc"], "endsAtUtc": approval["expiresAtUtc"],
        })
        data["activePreflightSuccessorAuthorization"] = {
            "schemaVersion": "navia-hpreview-preflight-successor-authority/v1",
            "status": "approved_one_use", "runId": operation["runId"], "authorizationId": operation["authorizationId"],
            "approvalSha256": approval_sha, "planSha256": plan_sha,
        }

        def read_bound(path, digest, label):
            payload = approval_bytes if path == ROUTE_A_SUPERVISION_SUCCESSOR_APPROVAL else (ROOT / path).read_bytes()
            if hashlib.sha256(payload).hexdigest() != digest:
                raise ValueError(f"{label} digest drift")
            return payload

        now = datetime(2026, 12, 8, 1, 1, tzinfo=timezone.utc)
        with patch("verify_v3_execution_control.utc_now", return_value=now):
            validate_supervision_successor_binding(data, plan, read_bound)
            for record, key, value, failure in (
                (operation["standingAttempt"], "changeEvidence", material, "exact new USER approval"),
                (operation["standingAttempt"]["previous"], "localPurge", previous["controller"], "predecessor binding"),
                (data["v73DualPreviewCloseout"], "stopInitiatorKnown", True, "predecessor binding"),
                (data["nextClaudeCodeGate"]["standingWindow"], "endsAtUtc", "2026-12-08T01:31:00.000Z", "gate dates"),
            ):
                with self.subTest(key=key), patch.dict(record, {key: value}), self.assertRaisesRegex(ValueError, failure):
                    validate_supervision_successor_binding(data, plan, read_bound)
            for key, value in (("applicationGraphCleanupKnown", True), ("removedAtUtc", "2026-12-07T11:44:04Z")):
                def wrong_purge(path, digest, label):
                    payload = read_bound(path, digest, label)
                    return json.dumps(json.loads(payload) | {key: value}).encode() if path == previous["localPurge"]["path"] else payload

                with self.subTest(key=key), self.assertRaisesRegex(ValueError, "separate timely V73 local purge"):
                    validate_supervision_successor_binding(data, plan, wrong_purge)

        corrected_ref = proposal["evidence"]["supervisionCorrection"]
        corrected = json.loads(read_bound(corrected_ref["path"], corrected_ref["sha256"], "correction"))["sourcePins"]
        source = operation["sourceBuildBinding"]
        prior_pins = json.loads(read_bound(source["sourceReview"], source["sourceReviewSha256"], "prior"))["sourcePins"]
        operator = "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"
        supporting = {
            "scripts/stage_b_b5_3/lib/human_preview.mjs": "1" * 64,
            "scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs": "2" * 64,
            "scripts/stage_b_b5_3/test/preview_attribution_draft.node-test.mjs": "3" * 64,
        }
        review = {"reviewedImplementationSha256": "4" * 64, "reviewedSupportingFiles": supporting}
        pins = prior_pins | corrected | supporting | {operator: review["reviewedImplementationSha256"]}
        validate_supervision_source_pins(operation, pins, review, read_bound)
        for changed in (*corrected, *supporting, "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs"):
            with self.subTest(path=changed), self.assertRaisesRegex(ValueError, "exact V73 pins"):
                validate_supervision_source_pins(operation, pins | {changed: "0" * 64}, review, read_bound)
        with self.assertRaisesRegex(ValueError, "exact V73 pins"):
            validate_supervision_source_pins(operation, pins | {operator: corrected[operator]}, review, read_bound)
        with self.assertRaisesRegex(ValueError, "exact V73 pins"):
            validate_supervision_source_pins(operation, pins | {"extra.mjs": "0" * 64}, review, read_bound)

    def test_cancellation_successor_binds_v72_and_separate_one_use_approval(self) -> None:
        data = json.loads(CONTROL.read_bytes())
        plan = json.loads((ROOT / ROUTE_A_V72_PREVIOUS["plan"]["path"]).read_bytes())
        operation = plan["previewOperation"]
        plan["atUtc"] = "2026-12-08T01:00:00.000Z"
        operation["runId"] = "gc-b6b-20261208T010000Z"
        operation["authorizationId"] = "authorization-hpreview-c3b-20261208T010000Z"
        operation["rootBinding"]["basename"] = "nhp-1234567890abcdef"
        operation["limits"]["latestAdmissibleStartAtUtc"] = "2026-12-08T01:05:00.000Z"
        operation["deleteByUtc"] = "2026-12-08T01:30:00.000Z"
        operation["productConfirmationPolicy"]["delegation"]["profile"] = ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE
        source = operation["sourceBuildBinding"]
        del source["mappingMaterialVerification"]
        material = {"path": ROUTE_A_CANCELLATION_SUCCESSOR, "sha256": ROUTE_A_CANCELLATION_SUCCESSOR_SHA256}
        source["cancellationMaterialVerification"] = material
        old_approval_path = operation["standingAttempt"]["changeEvidence"]["path"]
        approval = json.loads((ROOT / old_approval_path).read_bytes())
        approval.update(
            decision="user_approved_one_full_preview_after_cancellation_no_go", runId=operation["runId"],
            authorizationId=operation["authorizationId"], shortRoot=operation["rootBinding"]["basename"],
            ordinal=11, previousSharedStart=13, notBeforeUtc=plan["atUtc"], expiresAtUtc=operation["deleteByUtc"],
            materialVerificationSha256=ROUTE_A_CANCELLATION_SUCCESSOR_SHA256,
        )
        approval_bytes = json.dumps(approval).encode()
        approval_sha = hashlib.sha256(approval_bytes).hexdigest()
        operation["standingAttempt"] = {"ordinal": 11, "previous": copy.deepcopy(ROUTE_A_V72_PREVIOUS),
                                        "changeEvidence": {"path": ROUTE_A_CANCELLATION_SUCCESSOR_APPROVAL,
                                                           "sha256": approval_sha}}
        plan_sha = hashlib.sha256(json.dumps(plan).encode()).hexdigest()
        data["nextClaudeCodeGate"].update(operationPlanSha256=plan_sha, standingWindow={
            "startsAtUtc": approval["notBeforeUtc"], "endsAtUtc": approval["expiresAtUtc"],
        })
        data["activePreflightSuccessorAuthorization"] = {
            "schemaVersion": "navia-hpreview-preflight-successor-authority/v1",
            "status": "approved_one_use", "runId": operation["runId"], "authorizationId": operation["authorizationId"],
            "approvalSha256": approval_sha, "planSha256": plan_sha,
        }

        def read_bound(path, digest, label):
            payload = approval_bytes if path == ROUTE_A_CANCELLATION_SUCCESSOR_APPROVAL else (ROOT / path).read_bytes()
            if hashlib.sha256(payload).hexdigest() != digest:
                raise ValueError(f"{label} digest drift")
            return payload

        now = datetime(2026, 12, 8, 1, 1, tzinfo=timezone.utc)
        with patch("verify_v3_execution_control.utc_now", return_value=now):
            validate_cancellation_successor_binding(data, plan, read_bound)
            mutations = (
                (data["nextClaudeCodeGate"]["standingWindow"], "endsAtUtc", "2026-12-08T01:31:00.000Z", "gate dates"),
                (data["activePreflightSuccessorAuthorization"], "status", "completed_budget_spent", "independent execution-control"),
                (operation["standingAttempt"], "changeEvidence", material, "exact new USER approval"),
                (operation["standingAttempt"]["previous"]["terminal"], "sha256", "0" * 64, "predecessor binding"),
                (operation["bridgeInvocation"], "controllerTransport", {"mode": "detached"}, "owned PTY"),
                (source, "cancellationMaterialVerification", {}, "material binding"),
            )
            for record, key, value, failure in mutations:
                with self.subTest(key=key), patch.dict(record, {key: value}):
                    with self.assertRaisesRegex(ValueError, failure):
                        validate_cancellation_successor_binding(data, plan, read_bound)

    def test_cancellation_successor_uses_continuation_runner_and_trace_not_v72_runner(self) -> None:
        plan = json.loads((ROOT / ROUTE_A_V72_PREVIOUS["plan"]["path"]).read_bytes())
        operation = plan["previewOperation"]
        source = operation["sourceBuildBinding"]
        del source["mappingMaterialVerification"]
        source["cancellationMaterialVerification"] = {
            "path": ROUTE_A_CANCELLATION_SUCCESSOR, "sha256": ROUTE_A_CANCELLATION_SUCCESSOR_SHA256,
        }
        operation["standingAttempt"]["ordinal"] = 11
        operation["productConfirmationPolicy"]["delegation"]["profile"] = ROUTE_A_CANCELLATION_SUCCESSOR_PROFILE
        runner = "scripts/stage_b_b5_3/run_one_bvid.mjs"
        trace = "scripts/stage_b_b5_3/lib/stage_a_causal_trace.mjs"
        equivalence = json.loads((ROOT / source["browserRunnerEquivalence"]["path"]).read_bytes())
        qualification = {"sourcePins": {runner: equivalence["runner"]["qualifiedSha256"]}}

        def read_bound(path, digest, label):
            payload = (ROOT / path).read_bytes()
            if hashlib.sha256(payload).hexdigest() != digest:
                raise ValueError(f"{label} digest drift")
            return payload

        self.assertEqual(v66_effective_runner_pin(operation, qualification, read_bound),
                         hashlib.sha256((ROOT / runner).read_bytes()).hexdigest())
        for missing in (runner, trace, "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
                        str(Path(ROUTE_A_CANCELLATION_SUCCESSOR).with_name("242-hpreview-v72-cancellation-offline.sha256"))):
            def drift(path, digest, label):
                return read_bound(path, "0" * 64 if path == missing else digest, label)

            with self.subTest(path=missing), self.assertRaisesRegex(ValueError, "digest drift"):
                v66_effective_runner_pin(operation, qualification, drift)

    @classmethod
    def setUpClass(cls) -> None:
        cls.control = json.loads(CONTROL.read_text(encoding="utf-8"))

    def test_current_control_is_valid(self) -> None:
        validate(copy.deepcopy(self.control))

    def test_v68_exact_registration_cannot_bind_live_diagnostic_or_expand_paths(self) -> None:
        scope = json.loads((ROOT / ROUTE_A_V68_OFFLINE_SCOPE).read_bytes())
        candidate = legacy_control(self.control)
        candidate["coordinate"].update(stage="Stage C", state="offline_scoped_correction")
        consumed = {"runId": scope["consumedRunId"], "authorizationId": scope["consumedAuthorizationId"],
                    "retryAllowed": False}
        candidate["currentAuthorization"] = {**consumed, "consumed": True}
        window = dict(scope["standingWindow"])
        starts = window.pop("actualStartsUsed")
        gate = dict.fromkeys((
            "requiresExplicitUserAuthorization", "requiresNewUserAuthorization", "visibleActionAllowed",
            "semanticReviewAllowed", "fullGatesAllowed", "claudeDispatchAllowed",
            "productSourceChangesAllowed", "privateToolImplementationAllowed", "installationAllowed"), False)
        gate.update(dict.fromkeys(("syntheticHeadlessBrowserMaximum", "downloadsMaximum",
                                  "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum"), 0))
        gate.update(scope["offlineBudget"])
        gate.update(kind="codex_scoped_offline_correction", owner="Codex", status="offline_scoped_correction",
                    implementationAllowed=True, testFixtureChangesAllowed=True, localSyntheticTestsAllowed=True,
                    harnessSourceChangesAllowed=True, contractPolicy="none", consumedOperation=consumed,
                    correctionScope=ROUTE_A_V68_OFFLINE_SCOPE, correctionScopeSha256=ROUTE_A_V68_OFFLINE_SCOPE_SHA256,
                    scopeReviewPath=ROUTE_A_V68_OFFLINE_REVIEW, scopeReviewSha256=ROUTE_A_V68_OFFLINE_REVIEW_SHA256,
                    standingWindow=window, standingRunStartsUsed=starts, allowedProductFiles=[],
                    allowedHarnessFiles=list(scope["proposedHarnessBaselinePins"])
                    + scope["proposedDiagnosticFilesRequiredAbsentAtBaseline"],
                    allowedGovernanceFiles=list(scope["proposedGovernanceBaselinePins"]))
        validate_stage_c_scoped_correction(candidate, gate, ROOT)
        for update in ({"diagnosticAdmission": {}}, {"providerRequestsMaximum": 1},
                       {"runtimeMaximum": False}, {"publicMetadataRequestsMaximum": 1},
                       {"scopeReviewSha256": "0" * 64}, {"standingRunStartsUsed": 6},
                       {"allowedHarnessFiles": [*gate["allowedHarnessFiles"], "unreviewed.js"]}):
            with self.subTest(update=update), self.assertRaises(ValueError):
                validate_stage_c_scoped_correction(candidate, {**gate, **update}, ROOT)
        for suffix in ("242-bounded-B-prelaunch-v67-reviewed.json", "/preview-terminal.json",
                       "/controller-exit.json", "stage-c-route-a-v67-execution-no-go.json"):
            def observed_digest(root, filename):
                return "0" * 64 if filename.endswith(suffix) else read_repository_source_digest(root, filename)
            with self.subTest(suffix=suffix), patch("verify_v3_execution_control.read_repository_source_digest",
                    side_effect=observed_digest), self.assertRaisesRegex(ValueError, "predecessor evidence drift"):
                validate_stage_c_scoped_correction(candidate, gate, ROOT)

    def test_v68_live_neutral_slot_stays_bound_to_reviewed_plan_and_standing_authority(self) -> None:
        diagnostic = "hpreview-synthesis-neutral-20261206T175000Z"
        authorization = f"authorization-{diagnostic}"
        basis = "gc-b6b-20261206T165407Z"
        store = {"dev": 1, "ino": 2, "uid": 1000}
        folder = "docs/active/project/design/gc-stage-c-visual-workspace"
        plan_file = f"{folder}/242-{diagnostic}-plan.json"
        review_file = f"{folder}/242-{diagnostic}-review.json"
        plan = {"schemaVersion": "navia-hpreview-synthesis-neutral-plan/v1", "diagnosticId": diagnostic,
                "authorizationId": authorization, "basisRunId": basis, "claimStoreIdentity": store,
                "recipientConfigSha256": "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc",
                "sharedStartNumber": 8, "requestBudget": 1, "retries": 0,
                "notBeforeUtc": "2026-12-06T17:50:00.000Z", "expiresAtUtc": "2026-12-06T17:55:00.000Z"}
        raw_plan = json.dumps(plan).encode()
        plan_hash = hashlib.sha256(raw_plan).hexdigest()
        review = json.dumps({"schemaVersion": "navia-hpreview-synthesis-neutral-plan-review/v1",
            "result": "READY_FOR_COORDINATOR_ACTIVATION", "independent": True, "singleSendAndCustodyReviewed": True,
            "reviewerAgentId": "independent-fixture", "planSha256": plan_hash, "diagnosticId": diagnostic}).encode()
        gate = {"kind": ROUTE_A_V68_NEUTRAL_GATE, "owner": "Codex", "implementationAllowed": False,
                "visibleActionAllowed": False, "fullGatesAllowed": False, "semanticReviewAllowed": False,
                "standingRunStartsUsed": 7, "diagnosticBudget": ROUTE_A_V68_NEUTRAL_BUDGET, "claimStoreIdentity": store}
        data = {"coordinate": {"stage": "Stage C"},
                "currentAuthorization": {"runId": basis, "consumed": True},
                "inFlightAuthorizedOperation": {"newInvocationsAllowed": False, "mayContinueExistingProcess": False},
                "standingDiagnosticRetryAuthorization": {"status": "active_until_v3_completion_or_user_cancellation",
                    "perOperationRequestBudget": 1, "unboundedRetryAllowed": False},
                "activeDiagnosticAuthorization": {"status": "authorized_unconsumed", "consumed": False,
                    "candidate": False, "requestBudget": 1, "sameLockedProviderRequired": True,
                    "diagnosticId": diagnostic, "authorizationId": authorization, "planPath": plan_file,
                    "planSha256": plan_hash, "reviewPath": review_file, "reviewSha256": hashlib.sha256(review).hexdigest()}}
        with tempfile.TemporaryDirectory() as directory, patch("verify_v3_execution_control.utc_now",
                return_value=datetime(2026, 12, 6, 17, 51, tzinfo=timezone.utc)):
            root = Path(directory)
            (root / folder).mkdir(parents=True)
            (root / plan_file).write_bytes(raw_plan)
            (root / review_file).write_bytes(review)
            validate_bounded_synthesis_neutral_diagnostic(data, gate, root)
            for changed in ({"claimStoreIdentity": {**store, "ino": 3}},
                            {"diagnosticBudget": {**ROUTE_A_V68_NEUTRAL_BUDGET, "browserMaximum": 1}},
                            {"diagnosticBudget": {**ROUTE_A_V68_NEUTRAL_BUDGET, "runtimeMaximum": False}}):
                with self.subTest(changed=changed), self.assertRaises(ValueError):
                    validate_bounded_synthesis_neutral_diagnostic(data, {**gate, **changed}, root)
            (root / review_file).write_bytes(review + b" ")
            with self.assertRaisesRegex(ValueError, "plan or review digest invalid"):
                validate_bounded_synthesis_neutral_diagnostic(data, gate, root)

    def test_v68_successor_requires_consumed_positive_fresh_diagnostic_and_snapshot_hash(self) -> None:
        diagnostic = "hpreview-synthesis-neutral-20261206T175000Z"
        successor = "gc-b6b-20261206T180000Z"
        basis = V67_PROVIDER_REFUSAL["runId"]
        files = {}

        def save(path, payload):
            raw = json.dumps(payload).encode()
            files[path] = raw
            return {"path": path, "sha256": hashlib.sha256(raw).hexdigest()}

        def read_bound(path, digest, _kind):
            raw = files[path]
            if hashlib.sha256(raw).hexdigest() != digest:
                raise ValueError("content drift")
            return raw

        prefix = f"docs/active/project/design/gc-stage-c-visual-workspace/242-{diagnostic}"
        plan = save(prefix + "-plan.json", {"schemaVersion": "navia-hpreview-synthesis-neutral-plan/v1",
            "diagnosticId": diagnostic, "basisRunId": basis, "successorRunId": successor,
            "recipientConfigSha256": V67_PROVIDER_REFUSAL["recipient"], "sharedStartNumber": 8,
            "requestBudget": 1, "retries": 0, "notBeforeUtc": "2026-12-06T17:50:00.000Z",
            "expiresAtUtc": "2026-12-06T17:55:00.000Z"})
        review = save(prefix + "-review.json", {"schemaVersion": "navia-hpreview-synthesis-neutral-plan-review/v1",
            "result": "READY_FOR_COORDINATOR_ACTIVATION", "independent": True, "singleSendAndCustodyReviewed": True,
            "diagnosticId": diagnostic, "planSha256": plan["sha256"]})
        evidence = f"docs/active/project/evidence/v3_media_companion/v3-completion/{diagnostic}.json"
        record = {"schemaVersion": "navia-hpreview-synthesis-neutral-closeout/v1", "diagnosticId": diagnostic,
            "basisRunId": basis, "successorRunId": successor, "planSha256": plan["sha256"], "sharedStartNumber": 8,
            "finishedAtUtc": "2026-12-06T17:51:00.000Z", "providerMetadataSha256": "a" * 64,
            "observed": {"requestCount": 1, "upstreamHttpStatus": 200, "recipientMatched": True,
                         "neutralResponseValid": True, "failureClass": "none"},
            "resource": {"started": True, "exitObserved": True, "exitCode": 0, "signal": None,
                         "processGroupClosed": True, "rootAbsent": True},
            "available": True, "candidate": False, "stagePass": False}
        receipt = save(evidence, record)
        data = {"activeDiagnosticAuthorization": {"status": "completed_available", "consumed": True,
            "diagnosticId": diagnostic, "sharedStartNumber": 8, "planSha256": plan["sha256"],
            "reviewSha256": review["sha256"], "receiptSha256": receipt["sha256"]}}
        change = {"basisRunId": basis, "priorRefusal": "B6_CANDIDATE_SEQUENCER_FAILED",
            "basis": "verified_external_condition_change", "externalCondition": {
                "condition": "grounded_synthesis_recipient_availability", "receipt": receipt,
                "diagnosticPlan": plan, "diagnosticReview": review}}
        finished = datetime(2026, 12, 6, 16, 57, tzinfo=timezone.utc)
        approved = datetime(2026, 12, 6, 18, 0, tzinfo=timezone.utc)
        validate_v68_recipient_recovery(data, change, successor, finished, approved, read_bound)
        with self.assertRaisesRegex(ValueError, "fresh bound"):
            validate_v68_recipient_recovery(data, change, successor, finished,
                datetime(2026, 12, 6, 18, 22, tzinfo=timezone.utc), read_bound)
        for change_to_receipt in ({"providerMetadataSha256": None}, {"available": False},
                                  {"resource": {**record["resource"], "rootAbsent": False}},
                                  {"observed": {**record["observed"], "requestCount": True}}):
            updated = save(evidence, {**record, **change_to_receipt})
            data["activeDiagnosticAuthorization"]["receiptSha256"] = updated["sha256"]
            change["externalCondition"]["receipt"] = updated
            with self.subTest(change_to_receipt=change_to_receipt), self.assertRaisesRegex(ValueError, "fresh bound"):
                validate_v68_recipient_recovery(data, change, successor, finished, approved, read_bound)

    def test_async_capture_scope_is_exact_offline_and_cannot_bind_live_identity(self) -> None:
        candidate = legacy_control(self.control)
        candidate["coordinate"]["state"] = "offline_scoped_correction"
        authorization = candidate["currentAuthorization"]
        gate = dict(candidate["nextClaudeCodeGate"], kind="codex_scoped_offline_correction",
                    status="offline_scoped_correction", implementationAllowed=True, localSyntheticTestsAllowed=True,
                    harnessSourceChangesAllowed=True, testFixtureChangesAllowed=True,
                    correctionScope=HPREVIEW_ASYNC_SCOPE, correctionScopeSha256=HPREVIEW_ASYNC_SHA256,
                    scopeReviewPath=HPREVIEW_ASYNC_APPROVAL,
                    scopeReviewSha256=hashlib.sha256((ROOT / HPREVIEW_ASYNC_APPROVAL).read_bytes()).hexdigest(),
                    consumedOperation={"runId": authorization["runId"],
                                       "authorizationId": authorization["authorizationId"], "retryAllowed": False})
        validate_stage_c_scoped_correction(candidate, gate, ROOT)
        for mutation in ({"browserMaximum": 1}, {"runtimeMaximum": False}, {"runtimeMaximum": 1},
                         {"scopeReviewSha256": "0" * 64}, {"operationRunId": "unexpected"},
                         {"productSourceChangesAllowed": True}, {"implementationAllowed": False}):
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                validate_stage_c_scoped_correction(candidate, {**gate, **mutation}, ROOT)

    def test_delivery_scope_refuses_missing_runtime_nonzero_runtime_and_scope_drift(self) -> None:
        candidate = legacy_control(self.control)
        for scope_path, review in ((HPREVIEW_DELIVERY_SCOPE, HPREVIEW_DELIVERY_REVIEW),
                                   (HPREVIEW_PRELAUNCH_SCOPE, HPREVIEW_PRELAUNCH_REVIEW),
                                   (HPREVIEW_BRIDGE_SCOPE, HPREVIEW_BRIDGE_REVIEW),
                                   (HPREVIEW_COOKIE_SCOPE, HPREVIEW_COOKIE_REVIEW),
                                   (HPREVIEW_HANDOFF_SCOPE, HPREVIEW_HANDOFF_REVIEW)):
            with self.subTest(scope=scope_path):
                self.assert_exact_zero_budget_scope(copy.deepcopy(candidate), scope_path, review)

    def assert_exact_zero_budget_scope(self, candidate: dict, scope_name: str, review_name: str) -> None:
        scope_path = ROOT / scope_name
        review = ROOT / review_name
        scope = json.loads(scope_path.read_bytes())
        identity = scope["consumedOperation"]
        candidate["currentAuthorization"].update(
            runId=identity["runId"], authorizationId=identity["authorizationId"], consumed=True)
        candidate["coordinate"]["state"] = "offline_scoped_correction"
        gate = dict(scope["proposedGate"], **scope["externalBudgets"],
                    requiresExplicitUserAuthorization=False, requiresNewUserAuthorization=False,
                    consumedOperation=scope["consumedOperation"], correctionScope=scope_name,
                    correctionScopeSha256=hashlib.sha256(scope_path.read_bytes()).hexdigest(),
                    scopeReviewPath=review_name,
                    scopeReviewSha256=hashlib.sha256(review.read_bytes()).hexdigest())
        validate_stage_c_scoped_correction(candidate, gate, ROOT)
        for wrong in (1, False, None):
            with self.subTest(runtime=wrong), self.assertRaisesRegex(ValueError, "offline permissions"):
                validate_stage_c_scoped_correction(candidate, {**gate, "runtimeMaximum": wrong}, ROOT)
        with self.assertRaisesRegex(ValueError, "scope review digest"):
            validate_stage_c_scoped_correction(candidate, {**gate, "scopeReviewSha256": "0" * 64}, ROOT)
        with self.assertRaisesRegex(ValueError, "scope.*digest"):
            validate_stage_c_scoped_correction(candidate, {**gate, "correctionScopeSha256": "0" * 64}, ROOT)
        with self.assertRaisesRegex(ValueError, "offline permissions"):
            validate_stage_c_scoped_correction(candidate, {**gate, "operationRunId": "unexpected"}, ROOT)
        with self.assertRaisesRegex(ValueError, "manifest path"):
            validate_stage_c_scoped_correction(candidate, {**gate, "correctionScope": "elsewhere.json"}, ROOT)

    def test_current_preview_admission_remains_zero_budget_after_consumed_no_go(self) -> None:
        validate(copy.deepcopy(self.control))
        gate = self.control["nextClaudeCodeGate"]
        if gate.get("id") == "STAGE-C-HPREVIEW-POST-V108-SUCCESSOR":
            self.assertEqual(gate["status"], "offline_scoped_correction")
            self.assertEqual(gate["owner"], "ClaudeCode")
            self.assertTrue(self.control["currentAuthorization"]["consumed"])
            self.assertIn(SUCCESSOR_OFFLINE_REGISTRATION_KEY, self.control)
            for field in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                          "browserMaximum", "syntheticHeadlessBrowserMaximum", "runtimeMaximum",
                          "publicMetadataRequestsMaximum", "downloadsMaximum", "retryBudget",
                          "reserveBudget"):
                self.assertEqual(gate[field], 0)
            for field, value in (("visibleActionAllowed", True), ("productSourceChangesAllowed", True),
                                 ("semanticReviewAllowed", True), ("fullGatesAllowed", True),
                                 ("providerRequestsMaximum", 1), ("graphRequestsMaximum", 1),
                                 ("cookieReadsMaximum", 1), ("browserMaximum", 1), ("retryBudget", 1)):
                altered = copy.deepcopy(self.control)
                altered["nextClaudeCodeGate"][field] = value
                with self.subTest(field=field), self.assertRaises(ValueError):
                    validate(altered)
            altered = copy.deepcopy(self.control)
            altered["currentAuthorization"]["consumed"] = False
            with self.assertRaisesRegex(ValueError, "spent|consumed|revive"):
                validate(altered)
            return
        if gate.get("status") == "standing_local_qualification":
            # The ordinal-45 local qualification admits exactly one browser
            # start and nothing else; every other external budget stays zero.
            self.assertEqual(gate["kind"], "standing_local_qualification")
            self.assertEqual(gate["browserMaximum"], 1)
            for field in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                          "syntheticHeadlessBrowserMaximum", "runtimeMaximum",
                          "publicMetadataRequestsMaximum", "downloadsMaximum", "retryBudget",
                          "reserveBudget"):
                self.assertEqual(gate[field], 0)
            for field, value in (("visibleActionAllowed", True), ("productSourceChangesAllowed", True),
                                 ("semanticReviewAllowed", True), ("fullGatesAllowed", True),
                                 ("providerRequestsMaximum", 1), ("graphRequestsMaximum", 1),
                                 ("cookieReadsMaximum", 1), ("browserMaximum", 2), ("retryBudget", 1)):
                altered = copy.deepcopy(self.control)
                altered["nextClaudeCodeGate"][field] = value
                with self.subTest(field=field), self.assertRaises(ValueError):
                    validate(altered)
            return
        route_a = gate.get("id") == "STAGE-C-ROUTE-A-APPROVED-OFFLINE"
        if route_a or gate.get("id") == "STAGE-C-ROUTE-A-OFFLINE-PREFLIGHT":
            self.assertEqual(gate["status"], "offline_scoped_correction")
            self.assertTrue(self.control["currentAuthorization"]["consumed"])
            for mutation in (
                {"publicMetadataRequestsMaximum": False}, {"publicMetadataRequestsMaximum": 1},
                {"runtimeMaximum": 1}, {"operationRunId": "unexpected"},
                {("userDecisionSha256" if route_a else "scopeReviewSha256"): "0" * 64},
                {"allowedHarnessFiles": []},
                {"visibleActionAllowed": True}, {"productSourceChangesAllowed": True},
            ):
                with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                    validate_stage_c_scoped_correction(self.control, {**gate, **mutation}, ROOT)
            missing = {key: value for key, value in gate.items() if key != "publicMetadataRequestsMaximum"}
            with self.assertRaises(ValueError):
                validate_stage_c_scoped_correction(self.control, missing, ROOT)
            return
        self.assertEqual(gate["status"], "offline_design_required")
        self.assertFalse(gate["implementationAllowed"])
        self.assertFalse(gate["harnessSourceChangesAllowed"])
        self.assertFalse(gate["testFixtureChangesAllowed"])
        self.assertFalse(gate["productSourceChangesAllowed"])
        self.assertFalse(gate["visibleActionAllowed"])
        self.assertTrue(self.control["currentAuthorization"]["consumed"])
        for field, value in (("visibleActionAllowed", True),
                             ("implementationAllowed", True),
                             ("productSourceChangesAllowed", True), ("fullGatesAllowed", True),
                             ("providerRequestsMaximum", 1), ("graphRequestsMaximum", 1),
                             ("cookieReadsMaximum", 1), ("browserMaximum", 1), ("retryBudget", 1)):
            altered = copy.deepcopy(self.control)
            altered["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(altered)
        altered = copy.deepcopy(self.control)
        altered["currentAuthorization"]["consumed"] = False
        with self.assertRaisesRegex(ValueError, "spent|consumed|revive"):
            validate(altered)

    def test_preview_binding_correction_scope_accepts_only_exact_zero_budget_governance_gate(self) -> None:
        candidate = legacy_control(self.control)
        scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-v48-governance-binding-correction-scope.json"
        scope = json.loads((ROOT / scope_path).read_text(encoding="utf-8"))
        gate = candidate["nextClaudeCodeGate"]
        candidate["coordinate"].update({
            "workpack": "H-PREVIEW / exact offline preview-binding governance correction",
            "checkpoint": "Governance-only correction; external budgets remain zero.",
            "state": "offline_preview_binding_correction",
            "actualExecutionStatus": "OFFLINE_GOVERNANCE_CORRECTION_ZERO_EXTERNAL_BUDGET",
        })
        gate.update({
            "kind": "offline_preview_binding_correction",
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
            "contractPolicy": "none",
            "correctionScope": scope_path,
            "correctionScopeSha256": hashlib.sha256((ROOT / scope_path).read_bytes()).hexdigest(),
            "operationPlanPath": None,
            "operationReviewPath": None,
            "operationRunId": None,
            "operationAuthorizationId": None,
            "liveRunAuthorizationPath": None,
            "liveRunAuthorizationSha256": None,
        })
        for key in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum", "browserMaximum",
                    "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum", "downloadsMaximum",
                    "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum", "retryBudget", "reserveBudget"):
            gate[key] = 0
        validate_stage_c_preview_binding_correction(candidate, gate, ROOT)
        mutations = {
            "requiresExplicitUserAuthorization": True,
            "requiresNewUserAuthorization": True,
            "implementationAllowed": False,
            "productSourceChangesAllowed": True,
            "testFixtureChangesAllowed": False,
            "visibleActionAllowed": True,
            "semanticReviewAllowed": True,
            "fullGatesAllowed": True,
            "claudeDispatchAllowed": True,
            "automaticTakeoverAllowed": True,
            "installationAllowed": True,
            "providerRequestsMaximum": 1,
            "graphRequestsMaximum": 1,
            "cookieReadsMaximum": 1,
            "browserMaximum": 1,
            "syntheticHeadlessBrowserMaximum": 1,
            "userMediaTasksMaximum": 1,
            "downloadsMaximum": 1,
            "importsMaximum": 1,
            "audioOutputMaximum": 1,
            "tabCaptureMaximum": 1,
            "retryBudget": 1,
            "reserveBudget": 1,
            "operationPlanPath": "unreviewed.json",
            "operationReviewPath": "unreviewed-review.json",
            "operationRunId": "unreviewed-run",
            "operationAuthorizationId": "unreviewed-authorization",
            "liveRunAuthorizationPath": "authorization.json",
            "liveRunAuthorizationSha256": "0" * 64,
        }
        for field, value in mutations.items():
            altered = copy.deepcopy(candidate)
            altered_gate = altered["nextClaudeCodeGate"]
            altered_gate[field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate_stage_c_preview_binding_correction(altered, altered_gate, ROOT)

    def test_preview_freeze_path_and_fresh_identity_are_date_agnostic_but_canonical(self) -> None:
        self.assertTrue(is_preview_source_review_path(
            "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-02.json"))
        self.assertTrue(is_preview_source_review_path(
            "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r3.json"))
        for path in (
            "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-99-99.json",
            "docs/active/project/design/gc-stage-c-visual-workspace/../242-preview-package-source-freeze-2026-12-02.json",
            "/tmp/242-preview-package-source-freeze-2026-12-02.json",
            "docs/active/project/design/gc-stage-c-visual-workspace/source-freeze.json",
            "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r0.json",
        ):
            with self.subTest(path=path):
                self.assertFalse(is_preview_source_review_path(path))

        plan = {"atUtc": "2026-12-02T14:00:00Z", "previewOperation": {
            "runId": "gc-b6b-20261202T150000Z",
            "authorizationId": "authorization-hpreview-c3b-20261202T150000Z",
            "limits": {"latestAdmissibleStartAtUtc": "2026-12-02T15:00:00Z"},
        }}
        self.assertTrue(preview_operation_identity_in_window(plan, plan["previewOperation"]))
        plan["previewOperation"]["runId"] = "gc-b6b-20261202T150001Z"
        self.assertFalse(preview_operation_identity_in_window(plan, plan["previewOperation"]))

    def test_offline_preview_correction_binds_pending_review_without_granting_activation(self) -> None:
        candidate = self.preview_operation_correction_gate()
        validate(candidate)
        gate = candidate["nextClaudeCodeGate"]
        validate_pending_preview_plan_binding(gate, candidate, ROOT)
        self.assertFalse(gate["visibleActionAllowed"])
        self.assertEqual(gate["providerRequestsMaximum"], 0)

        gate["visibleActionAllowed"] = True
        with self.assertRaises(ValueError):
            validate(candidate)

    def test_offline_preview_correction_rejects_plan_or_pending_review_drift(self) -> None:
        candidate = self.preview_operation_correction_gate()
        validate_pending_preview_plan_binding(candidate["nextClaudeCodeGate"], candidate, ROOT)
        for field, value in (("operationPlanSha256", "0" * 64), ("operationRunId", "old-run"),
                             ("operationReviewSha256", "f" * 64)):
            altered = copy.deepcopy(candidate)
            altered["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate_pending_preview_plan_binding(altered["nextClaudeCodeGate"], altered, ROOT)

    def test_risk_based_preview_admission_never_grants_live_or_full_gates(self) -> None:
        for field, value in (("visibleActionAllowed", True), ("fullGatesAllowed", True),
                             ("providerRequestsMaximum", 1), ("cookieReadsMaximum", 1),
                             ("browserMaximum", 1), ("downloadsMaximum", 1)):
            with self.subTest(field=field):
                candidate = self.risk_based_admission_gate()
                candidate["nextClaudeCodeGate"][field] = value
                with self.assertRaises(ValueError):
                    validate(candidate)

    def risk_based_admission_gate(self) -> dict:
        candidate = legacy_control(self.control)
        candidate["coordinate"]["state"] = "bounded_preview_admission"
        candidate["coordinate"]["workpack"] = "H-PREVIEW / risk-based admission preparation"
        gate = candidate["nextClaudeCodeGate"]
        gate.update({
            "id": "242-RISK-BASED-HUMAN-PREVIEW-ADMISSION",
            "kind": "risk_based_preview_admission",
            "status": "bounded_preview_admission",
            "implementationAllowed": False,
            "productSourceChangesAllowed": False,
            "testFixtureChangesAllowed": False,
            "visibleActionAllowed": False,
            "localSyntheticTestsAllowed": True,
            "semanticReviewAllowed": False,
            "fullGatesAllowed": False,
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
            "installationAllowed": False,
            "automaticTakeoverAllowed": False,
            "consumedOperation": {
                "runId": "gc-b6b-20261204T054336Z",
                "authorizationId": "authorization-hpreview-c3b-20261204T054336Z",
                "retryAllowed": False,
            },
            "downloadsMaximum": 0,
        })
        for field in ("correctionScope", "correctionScopeSha256"):
            gate.pop(field, None)
        return candidate

    def external_gate(self) -> dict:
        candidate = legacy_control(self.control)
        candidate["coordinate"]["state"] = "authorized_awaiting_claudecode"
        candidate["nextClaudeCodeGate"].update({
            "kind": "visible_private_external_acceptance",
            "status": "authorized_awaiting_claudecode",
            "requiresExplicitUserAuthorization": True,
        })
        candidate["currentAuthorization"]["consumed"] = False
        candidate["currentAuthorization"]["runId"] = None
        return candidate

    def offline_gate(self) -> dict:
        candidate = legacy_control(self.control)
        candidate["coordinate"]["state"] = "offline_corrective_awaiting_claudecode"
        candidate["nextClaudeCodeGate"].update({
            "kind": "offline_harness_corrective",
            "status": "offline_corrective_awaiting_claudecode",
            "requiresExplicitUserAuthorization": False,
        })
        candidate["currentAuthorization"]["consumed"] = True
        if not candidate["currentAuthorization"].get("runId"):
            candidate["currentAuthorization"]["runId"] = "spent-visible-run"
        for field in ("providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                      "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                      "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                      "retryBudget", "reserveBudget"):
            if field in candidate["nextClaudeCodeGate"]:
                candidate["nextClaudeCodeGate"][field] = 0
        return candidate

    def preauthorization_offline_gate(self) -> dict:
        candidate = legacy_control(self.control)
        candidate["coordinate"]["state"] = "preauthorization_offline_corrective_awaiting_claudecode"
        candidate["nextClaudeCodeGate"].update({
            "kind": "offline_harness_corrective",
            "status": "preauthorization_offline_corrective_awaiting_claudecode",
            "requiresExplicitUserAuthorization": False,
        })
        candidate["currentAuthorization"]["consumed"] = False
        candidate["currentAuthorization"]["runId"] = None
        return candidate

    def full_qualification_gate(self) -> dict:
        candidate = legacy_control(self.control)
        candidate["coordinate"]["state"] = "offline_qualification"
        candidate["coordinate"]["workpack"] = "H-PREVIEW / consolidated offline qualification"
        gate = candidate["nextClaudeCodeGate"]
        gate.update({
            "id": "242-CONSOLIDATED-OFFLINE-QUALIFICATION",
            "kind": "offline_qualification",
            "status": "offline_qualification",
            "implementationAllowed": False,
            "productSourceChangesAllowed": False,
            "testFixtureChangesAllowed": False,
            "visibleActionAllowed": False,
            "semanticReviewAllowed": False,
            "implementationAllowed": False,
        })
        for field in ("correctionScope", "correctionScopeSha256"):
            gate.pop(field, None)
        gate.pop("testCorrectionScope", None)
        gate.pop("testCorrectionScopeSha256", None)
        gate.update({
            "fullGatesAllowed": True,
            "testFixtureChangesAllowed": False,
            "productSourceChangesAllowed": False,
            "qualificationExecutor": "ClaudeCode",
            "claudeDispatchAllowed": True,
        })
        fixture = "docs/active/project/design/gc-stage-c-visual-workspace/242-test-isolation-source-ready-corrective-2026-12-01.json"
        gate["qualificationFixtureReview"] = fixture
        gate["qualificationFixtureReviewSha256"] = hashlib.sha256((ROOT / fixture).read_bytes()).hexdigest()
        qualification = "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-offline-qualification.json"
        gate["qualificationManifest"] = qualification
        gate["qualificationManifestSha256"] = hashlib.sha256((ROOT / qualification).read_bytes()).hexdigest()
        prompt = "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-qualification-execution.md"
        gate["qualificationExecutionPrompt"] = prompt
        gate["qualificationExecutionPromptSha256"] = hashlib.sha256((ROOT / prompt).read_bytes()).hexdigest()
        return candidate

    def scoped_correction_gate(self) -> dict:
        candidate = legacy_control(self.control)
        scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-snapshot-predicate-correction-2026-12-02.json"
        scope_bytes = (ROOT / scope_path).read_bytes()
        candidate["coordinate"]["state"] = "offline_scoped_correction"
        candidate["coordinate"]["workpack"] = "H-PREVIEW / scoped offline correction"
        candidate["nextClaudeCodeGate"].update({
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
            "correctionScopeSha256": hashlib.sha256(scope_bytes).hexdigest(),
            "consumedOperation": {
                "runId": candidate["currentAuthorization"]["runId"],
                "authorizationId": candidate["currentAuthorization"]["authorizationId"],
                "retryAllowed": False,
            },
        })
        return candidate

    def test_scoped_offline_correction_accepts_only_the_pinned_stage_c_workpack(self) -> None:
        validate(self.scoped_correction_gate())

    def test_scoped_offline_correction_rejects_permission_and_scope_expansion(self) -> None:
        for field, value in (("visibleActionAllowed", True), ("fullGatesAllowed", True),
                             ("claudeDispatchAllowed", True), ("providerRequestsMaximum", 1),
                             ("contractPolicy", "versioned"), ("correctionScopeSha256", "0" * 64)):
            with self.subTest(field=field):
                candidate = self.scoped_correction_gate()
                candidate["nextClaudeCodeGate"][field] = value
                with self.assertRaises(ValueError):
                    validate(candidate)

    def test_scoped_workpack_rejects_allowlist_permission_or_baseline_pin_drift(self) -> None:
        scope = json.loads((ROOT / "docs/active/project/design/gc-stage-c-visual-workspace/242-snapshot-predicate-correction-2026-12-02.json").read_text())
        mutations = (
            lambda value: value["allowedFiles"].append("services/local-runtime/navia_runtime/app.py"),
            lambda value: value["permissions"].update(browserMaximum=1),
            lambda value: value["sourcePinsBefore"].update({"services/local-runtime/tests/test_v3_b6b_source_producer_closure.py": "0" * 64}),
            lambda value: value["allowedFiles"].remove("services/local-runtime/navia_runtime/modules/media_companion/source_producer_diagnostics.py"),
            lambda value: value["sourcePinsBefore"].update({"services/local-runtime/navia_runtime/modules/media_companion/source_producer_diagnostics.py": "0" * 64}),
        )
        for mutate in mutations:
            candidate = copy.deepcopy(scope)
            mutate(candidate)
            with self.subTest(mutation=mutate), self.assertRaises(ValueError):
                validate_stage_c_correction_scope(candidate, ROOT)

    def preview_operation_correction_gate(self) -> dict:
        candidate = legacy_control(self.control)
        scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-preview-operation-correction-2026-12-02.json"
        scope_bytes = (ROOT / scope_path).read_bytes()
        plan_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v34-reviewed.json"
        review_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v34-independent-review.json"
        plan_bytes = (ROOT / plan_path).read_bytes()
        review_bytes = (ROOT / review_path).read_bytes()
        operation = json.loads(plan_bytes)["previewOperation"]
        candidate["coordinate"]["state"] = "offline_scoped_correction"
        candidate["coordinate"]["workpack"] = "H-PREVIEW / bounded operation offline correction"
        candidate["nextClaudeCodeGate"].update({
            "id": "242-BOUNDED-PREVIEW-OPERATION-CORRECTION",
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
            "providerRequestsMaximum": 0,
            "graphRequestsMaximum": 0,
            "cookieReadsMaximum": 0,
            "browserMaximum": 0,
            "userMediaTasksMaximum": 0,
            "correctionScope": scope_path,
            "correctionScopeSha256": hashlib.sha256(scope_bytes).hexdigest(),
            "operationProfile": "risk_v1",
            "operationPlanPath": plan_path,
            "operationPlanSha256": hashlib.sha256(plan_bytes).hexdigest(),
            "operationReviewPath": review_path,
            "operationReviewSha256": hashlib.sha256(review_bytes).hexdigest(),
            "operationRunId": operation["runId"],
            "operationAuthorizationId": operation["authorizationId"],
            "consumedOperation": {
                "runId": candidate["currentAuthorization"]["runId"],
                "authorizationId": candidate["currentAuthorization"]["authorizationId"],
                "retryAllowed": False,
            },
        })
        return candidate

    def risk_bounded_preview_operation_gate(self) -> dict:
        candidate = self.preview_operation_correction_gate()
        candidate["coordinate"].update({
            "workpack": "H-PREVIEW / fresh bounded order-5 then order-6 operation",
            "checkpoint": "Exact risk-v1 plan and independent review bound; one fresh sequential operation only",
            "state": "bounded_preview_operation",
            "actualExecutionStatus": "BOUNDED_ORDER5_FULL_ORDER6_CORE_AWAITING_EXECUTION",
        })
        gate = candidate["nextClaudeCodeGate"]
        gate.update({
            "id": "242-BOUNDED-C3B-H-PREVIEW",
            "kind": "bounded_user_preview",
            "status": "bounded_preview_operation",
            "implementationAllowed": False,
            "productSourceChangesAllowed": False,
            "testFixtureChangesAllowed": False,
            "localSyntheticTestsAllowed": False,
            "visibleActionAllowed": True,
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
            "automaticTakeoverAllowed": False,
            "sourceReady": True,
            "sourceOwnerBlocked": False,
            "contractRoot": "docs/active/project/contracts/gc-audio-timing-bounded-v3",
            "contractManifestSha256": "72ce50fa4548c8eab0686dfe546cb6df43e9b3a556e068f63bf438a2f44c534f",
            "riskAdmissionRecord": "docs/active/project/design/gc-stage-c-visual-workspace/242-risk-based-human-preview-admission-2026-12-02.md",
            "riskAdmissionRecordSha256": hashlib.sha256((ROOT / "docs/active/project/design/gc-stage-c-visual-workspace/242-risk-based-human-preview-admission-2026-12-02.md").read_bytes()).hexdigest(),
            "previewAcceptancePolicy": "docs/active/project/design/v3-preview-acceptance.spec.md",
            "previewAcceptancePolicySha256": hashlib.sha256((ROOT / "docs/active/project/design/v3-preview-acceptance.spec.md").read_bytes()).hexdigest(),
            "qualificationReceipt": "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-qualification-resume-result-2026-12-02.json",
            "qualificationReceiptSha256": hashlib.sha256((ROOT / "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-qualification-resume-result-2026-12-02.json").read_bytes()).hexdigest(),
        })
        return candidate

    def test_preview_operation_correction_gate_is_offline_only(self) -> None:
        candidate = self.preview_operation_correction_gate()
        validate(candidate)
        for field, value in (("productSourceChangesAllowed", True), ("visibleActionAllowed", True),
                             ("providerRequestsMaximum", 1), ("cookieReadsMaximum", 1),
                             ("correctionScopeSha256", "0" * 64)):
            with self.subTest(field=field):
                altered = copy.deepcopy(candidate)
                altered["nextClaudeCodeGate"][field] = value
                with self.assertRaises(ValueError):
                    validate(altered)

    def hpreview_finalization_gate(self) -> dict:
        candidate = legacy_control(self.control)
        scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-finalization-correction-2026-12-03.json"
        scope_bytes = (ROOT / scope_path).read_bytes()
        candidate["coordinate"].update({
            "workpack": "H-PREVIEW / final offline operation correction",
            "state": "offline_scoped_correction",
        })
        candidate["nextClaudeCodeGate"] = {
            "id": "242-HPREVIEW-FINALIZATION-CORRECTION",
            "kind": "codex_scoped_offline_correction",
            "owner": "Codex",
            "status": "offline_scoped_correction",
            "entrypoint": "docs/active/project/design/v3-next-goal.md",
            "forbiddenEntrypoints": [
                "scripts/stage_b_b5_3/sequencer.mjs",
                "scripts/stage_b_b5_3/run_one_bvid.mjs",
            ],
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
            "installationAllowed": False,
            "consumedOperation": {
                "runId": candidate["currentAuthorization"]["runId"],
                "authorizationId": candidate["currentAuthorization"]["authorizationId"],
                "retryAllowed": False,
            },
            "correctionScope": scope_path,
            "correctionScopeSha256": hashlib.sha256(scope_bytes).hexdigest(),
        }
        return candidate

    def hpreview_permission_diagnostic_gate(self) -> dict:
        candidate = legacy_control(self.control)
        scope_path = STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE
        scope_bytes = (ROOT / scope_path).read_bytes()
        review_path = "docs/active/project/design/gc-stage-c-visual-workspace/245-v52-permission-diagnostic-independent-review-2026-12-04.json"
        review_bytes = (ROOT / review_path).read_bytes()
        scope = json.loads(scope_bytes)
        identity = scope["gateBinding"]["consumedOperation"]
        candidate["currentAuthorization"].update(
            runId=identity["runId"], authorizationId=identity["authorizationId"], consumed=True)
        candidate["coordinate"].update({
            "workpack": "H-PREVIEW / permission-state offline diagnostic correction",
            "state": "offline_scoped_correction",
            "actualExecutionStatus": "V52_CONSUMED_NO_GO_OFFLINE_DIAGNOSTIC_ONLY",
        })
        gate = candidate["nextClaudeCodeGate"]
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
            "correctionScope": scope_path,
            "correctionScopeSha256": hashlib.sha256(scope_bytes).hexdigest(),
            "scopeReviewPath": review_path,
            "scopeReviewSha256": hashlib.sha256(review_bytes).hexdigest(),
            "consumedOperation": scope["gateBinding"]["consumedOperation"],
        })
        return candidate

    def test_hpreview_permission_diagnostic_scope_is_exact_offline_only(self) -> None:
        candidate = self.hpreview_permission_diagnostic_gate()
        validate(candidate)
        scope_path = STAGE_C_HPREVIEW_PERMISSION_DIAGNOSTIC_SCOPE
        scope = json.loads((ROOT / scope_path).read_text(encoding="utf-8"))
        validate_stage_c_hpreview_permission_diagnostic_scope(scope, ROOT)
        for field, value in (
            ("visibleActionAllowed", True), ("semanticReviewAllowed", True),
            ("fullGatesAllowed", True), ("claudeDispatchAllowed", True),
            ("productSourceChangesAllowed", True), ("harnessSourceChangesAllowed", False),
            ("providerRequestsMaximum", 1), ("cookieReadsMaximum", 1),
            ("correctionScopeSha256", "0" * 64), ("scopeReviewSha256", "0" * 64),
        ):
            with self.subTest(field=field):
                altered = copy.deepcopy(candidate)
                altered["nextClaudeCodeGate"][field] = value
                with self.assertRaises(ValueError):
                    validate(altered)
        for mutation in (
            lambda value: value["allowedFiles"].append("services/local-runtime/navia_runtime/app.py"),
            lambda value: value["permissions"].update(productSourceChangesAllowed=True),
            lambda value: value["externalBudgets"].update(browserMaximum=1),
            lambda value: value["diagnosticContract"].update(rawPermissionValuesAllowed=True),
            lambda value: value["gateBinding"]["consumedOperation"].update(retryAllowed=True),
        ):
            altered_scope = copy.deepcopy(scope)
            mutation(altered_scope)
            with self.subTest(mutation=mutation), self.assertRaises(ValueError):
                validate_stage_c_hpreview_permission_diagnostic_scope(altered_scope, ROOT)

    def test_hpreview_permission_diagnostic_scope_restores_to_zero_budget_design_gate(self) -> None:
        candidate = self.hpreview_permission_diagnostic_gate()
        gate = candidate["nextClaudeCodeGate"]
        candidate["coordinate"]["state"] = "offline_design_required"
        candidate["coordinate"]["actualExecutionStatus"] = "V52_CONSUMED_NO_GO_STAGE_A_BLOCKED_OFFLINE_DIAGNOSIS"
        gate.update({
            "id": "242-H-PREVIEW-V52-STAGE-A-BLOCKED-DIAGNOSIS",
            "kind": "offline_product_design",
            "status": "offline_design_required",
            "implementationAllowed": False,
            "harnessSourceChangesAllowed": False,
            "testFixtureChangesAllowed": False,
            "entrypoint": "docs/active/project/design/gc-stage-c-visual-workspace/242-v52-stage-a-blocked-offline-diagnosis-2026-12-04.md",
        })
        for field in ("correctionScope", "correctionScopeSha256", "scopeReviewPath",
                      "scopeReviewSha256", "consumedOperation"):
            gate.pop(field, None)
        validate(candidate)
        self.assertEqual(gate["status"], "offline_design_required")
        self.assertFalse(gate["implementationAllowed"])

    def test_hpreview_finalization_scope_is_exact_and_offline_only(self) -> None:
        candidate = self.hpreview_finalization_gate()
        validate(candidate)
        scope_path = candidate["nextClaudeCodeGate"]["correctionScope"]
        scope = json.loads((ROOT / scope_path).read_text(encoding="utf-8"))
        validate_stage_c_hpreview_finalization_scope(scope, ROOT)
        for field, value in (("visibleActionAllowed", True), ("fullGatesAllowed", True),
                             ("providerRequestsMaximum", 1), ("cookieReadsMaximum", 1),
                             ("productSourceChangesAllowed", True),
                             ("correctionScopeSha256", "0" * 64)):
            altered = copy.deepcopy(candidate)
            altered["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(altered)
        for mutate in (
            lambda value: value["allowedFiles"].append("services/local-runtime/navia_runtime/app.py"),
            lambda value: value["permissions"].update(browserMaximum=1),
            lambda value: value["browserAsset"].update(executableSha256="0" * 64),
            lambda value: value["operationCeiling"].update(retryBudget=1),
            lambda value: value["resourcePolicy"].update(minimumPrelaunchAvailableBytes=0),
        ):
            altered = copy.deepcopy(scope)
            mutate(altered)
            with self.subTest(mutation=mutate), self.assertRaises(ValueError):
                validate_stage_c_hpreview_finalization_scope(altered, ROOT)

    def test_preview_operation_plan_and_review_are_bound_without_opening_live_gate(self) -> None:
        candidate = self.preview_operation_correction_gate()
        gate = candidate["nextClaudeCodeGate"]
        self.assertFalse(gate["visibleActionAllowed"])
        self.assertEqual(gate["providerRequestsMaximum"], 0)
        self.assertEqual(gate["cookieReadsMaximum"], 0)
        validate(candidate)
        for field, value in (("operationPlanSha256", "0" * 64),
                             ("operationReviewSha256", "0" * 64),
                             ("operationRunId", "gc-b6b-20260101T000000Z"),
                             ("operationAuthorizationId", "authorization-spent")):
            with self.subTest(field=field):
                altered = copy.deepcopy(candidate)
                altered["nextClaudeCodeGate"][field] = value
                with self.assertRaises(ValueError):
                    validate(altered)

    def test_preview_source_pin_count_accepts_current_23_pin_freeze_and_rejects_overflow(self) -> None:
        for count in (9, 20, 22, 23):
            with self.subTest(count=count):
                self.assertTrue(valid_preview_source_pin_count(count))
        for count in (8, 24, True):
            with self.subTest(count=count):
                self.assertFalse(valid_preview_source_pin_count(count))

    def test_prepared_preview_binding_rechecks_reviewed_code_tests_and_all_source_pins(self) -> None:
        # The consumed v36 plan is no longer current. Its source pins must
        # fail closed after the reviewed harness source changed.
        control = copy.deepcopy(self.preview_operation_correction_gate())
        gate = control["nextClaudeCodeGate"]
        plan_path = gate["operationPlanPath"]
        review_path = gate["operationReviewPath"]
        review = json.loads((ROOT / review_path).read_text(encoding="utf-8"))
        source_review_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-02.json"
        source_review = json.loads((ROOT / source_review_path).read_text(encoding="utf-8"))
        relatives = {
            plan_path,
            review_path,
            source_review_path,
            review["reviewedImplementation"],
            review["reviewedTests"],
            *review.get("reviewedSupportingFiles", {}).keys(),
            *review.get("reviewedGateCode", {}).keys(),
            *source_review["sourcePins"].keys(),
        }
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            for relative in relatives:
                source = ROOT / relative
                destination = root / relative
                destination.parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(source, destination)

            # This test validates byte-binding mechanics with a synthetic
            # review fixture; it does not claim that the repository review
            # has passed.
            with self.assertRaisesRegex(ValueError, "prepared preview reviewed control facts invalid"):
                validate_prepared_preview_binding(gate, control, root)

    def test_prepared_preview_plan_paths_are_versioned_and_confined(self) -> None:
        candidate = self.preview_operation_correction_gate()
        gate = candidate["nextClaudeCodeGate"]
        gate["operationPlanPath"] = "../242-bounded-B-prelaunch-v35-reviewed.json"
        with self.assertRaisesRegex(ValueError, "plan or review path invalid"):
            validate_prepared_preview_binding(gate, candidate, ROOT)

            implementation = root / review["reviewedImplementation"]
            original_implementation = implementation.read_bytes()
            implementation.write_bytes(original_implementation + b"\n")
            with self.assertRaisesRegex(ValueError, "implementation digest drift"):
                validate_prepared_preview_binding(gate, control, root)
            implementation.write_bytes(original_implementation)

            supporting_path = root / "scripts/stage_b_b5_3/lib/candidate_flow.mjs"
            original_supporting = supporting_path.read_bytes()
            supporting_path.write_bytes(original_supporting + b"\n")
            with self.assertRaisesRegex(ValueError, "supporting implementation or tests digest drift"):
                validate_prepared_preview_binding(gate, control, root)
            supporting_path.write_bytes(original_supporting)

            original_review_bytes = review_file.read_bytes()
            original_review_sha = hashlib.sha256(original_review_bytes).hexdigest()

            for mutate in (
                lambda value: value["reviewedSupportingFiles"].pop("scripts/stage_b_b5_3/lib/candidate_flow.mjs"),
                lambda value: value["reviewedSupportingFiles"].update({"scripts/unknown.mjs": "0" * 64}),
            ):
                altered_review = json.loads(original_review_bytes)
                mutate(altered_review)
                altered_bytes = json.dumps(altered_review, ensure_ascii=False, indent=2).encode() + b"\n"
                review_file.write_bytes(altered_bytes)
                gate["operationReviewSha256"] = hashlib.sha256(altered_bytes).hexdigest()
                with self.assertRaisesRegex(ValueError, "supporting review source set invalid"):
                    validate_prepared_preview_binding(gate, control, root)
            review_file.write_bytes(original_review_bytes)
            gate["operationReviewSha256"] = original_review_sha

            review = json.loads(original_review_bytes)
            review["reviewedControlFacts"]["visibleActionAllowed"] = True
            changed_review = json.dumps(review, ensure_ascii=False, indent=2).encode() + b"\n"
            review_file.write_bytes(changed_review)
            gate["operationReviewSha256"] = hashlib.sha256(changed_review).hexdigest()
            with self.assertRaisesRegex(ValueError, "reviewed control facts invalid"):
                validate_prepared_preview_binding(gate, control, root)
            review_file.write_bytes(original_review_bytes)
            gate["operationReviewSha256"] = original_review_sha

            pinned_path = next(iter(source_review["sourcePins"]))
            pinned_file = root / pinned_path
            pinned_file.write_bytes(pinned_file.read_bytes() + b"\n")
            with self.assertRaisesRegex(ValueError, "source pin digest drift"):
                validate_prepared_preview_binding(gate, control, root)

    def test_prepared_preview_binding_rejects_expired_window(self) -> None:
        plan = json.loads((ROOT / "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v34-reviewed.json").read_text())
        operation = plan["previewOperation"]
        with self.assertRaisesRegex(ValueError, "operation window expired or invalid"):
            validate_prepared_preview_time_window(
                plan, operation, datetime(2026, 12, 2, 9, 1, tzinfo=timezone.utc))

    def test_prepared_preview_time_window_rejects_malformed_or_reordered_bounds(self) -> None:
        plan = {"atUtc": "2026-12-02T07:55:00Z"}
        operation = {
            "limits": {
                "latestAdmissibleStartAtUtc": "2026-12-02T09:00:00Z",
                "sessionStopAtUtc": "2026-12-02T09:50:00Z",
                "parentCleanupDeadlineUtc": "2026-12-02T10:00:00Z",
            },
            "deleteByUtc": "2026-12-02T11:30:00Z",
        }
        now = datetime(2026, 12, 2, 8, 30, tzinfo=timezone.utc)
        validate_prepared_preview_time_window(plan, operation, now)
        mutations = (
            (lambda p, o: p.update(atUtc="2026-99-99T07:55:00Z"), "time window invalid"),
            (lambda p, o: o["limits"].update(latestAdmissibleStartAtUtc="2026-12-02T09:00:00"), "time window invalid"),
            (lambda p, o: o["limits"].update(sessionStopAtUtc="2026-12-02T08:59:00Z"), "window expired or invalid"),
            (lambda p, o: o["limits"].update(parentCleanupDeadlineUtc="2026-12-02T09:49:00Z"), "window expired or invalid"),
            (lambda p, o: o.update(deleteByUtc="2026-12-02T09:59:00Z"), "window expired or invalid"),
            (lambda p, o: p.update(atUtc="2026-12-02T08:31:00Z"), "window expired or invalid"),
        )
        for mutate, message in mutations:
            with self.subTest(message=message):
                candidate_plan = copy.deepcopy(plan)
                candidate_operation = copy.deepcopy(operation)
                mutate(candidate_plan, candidate_operation)
                with self.assertRaisesRegex(ValueError, message):
                    validate_prepared_preview_time_window(candidate_plan, candidate_operation, now)

    def test_preview_operation_scope_rejects_expansion_or_risk_waiver(self) -> None:
        scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-preview-operation-correction-2026-12-02.json"
        original = json.loads((ROOT / scope_path).read_text())
        mutations = (
            lambda value: value["allowedFiles"].append("scripts/stage_b_b5_3/run_one_bvid.mjs"),
            lambda value: value["permissions"].update(productSourceChangesAllowed=True),
            lambda value: value["permissions"].update(providerRequestsMaximum=1),
            lambda value: value["immutableBoundaries"].update(spentAuthorizations=False),
            lambda value: value["riskPolicy"].update(planOrTestPassDoesNotGrantVisibleAction=False),
        )
        for mutate in mutations:
            candidate = copy.deepcopy(original)
            mutate(candidate)
            with self.subTest(mutation=mutate), self.assertRaises(ValueError):
                validate_stage_c_preview_operation_scope(candidate, ROOT)

    def test_external_gate_cannot_drop_explicit_authorization(self) -> None:
        candidate = self.external_gate()
        candidate["nextClaudeCodeGate"]["requiresExplicitUserAuthorization"] = False
        with self.assertRaisesRegex(ValueError, "authorization policy"):
            validate(candidate)

    def test_offline_corrective_cannot_claim_external_authorization(self) -> None:
        candidate = self.offline_gate()
        candidate["nextClaudeCodeGate"]["requiresExplicitUserAuthorization"] = True
        with self.assertRaisesRegex(ValueError, "authorization policy"):
            validate(candidate)

    def test_offline_corrective_requires_spent_run_identity(self) -> None:
        candidate = self.offline_gate()
        candidate["currentAuthorization"]["runId"] = None
        with self.assertRaisesRegex(ValueError, "lacks its run id"):
            validate(candidate)

    def test_authorized_gate_requires_an_unconsumed_receipt(self) -> None:
        candidate = self.external_gate()
        candidate.pop("currentAuthorization", None)
        with self.assertRaisesRegex(ValueError, "missing its authorization receipt"):
            validate(candidate)

    def test_consumed_authorization_cannot_remain_executable(self) -> None:
        candidate = self.external_gate()
        candidate["currentAuthorization"]["consumed"] = True
        with self.assertRaisesRegex(ValueError, "already consumed"):
            validate(candidate)

    def test_preauthorization_corrective_requires_unconsumed_authorization(self) -> None:
        candidate = self.preauthorization_offline_gate()
        candidate["currentAuthorization"]["consumed"] = True
        with self.assertRaisesRegex(ValueError, "retain an unconsumed authorization"):
            validate(candidate)

    def test_preauthorization_corrective_cannot_bind_a_run(self) -> None:
        candidate = self.preauthorization_offline_gate()
        candidate["currentAuthorization"]["runId"] = "premature-run"
        with self.assertRaisesRegex(ValueError, "already bound to a run"):
            validate(candidate)

    def test_independent_review_requires_a_spent_candidate(self) -> None:
        candidate = legacy_control(self.control)
        candidate["coordinate"]["state"] = "awaiting_independent_review"
        candidate["nextClaudeCodeGate"].update({
            "kind": "independent_review",
            "status": "awaiting_independent_review",
            "requiresExplicitUserAuthorization": False,
        })
        candidate["currentAuthorization"]["consumed"] = False
        candidate["currentAuthorization"]["runId"] = None
        with self.assertRaisesRegex(ValueError, "requires a consumed candidate authorization"):
            validate(candidate)

    def test_roadmap_cannot_have_two_current_items(self) -> None:
        candidate = copy.deepcopy(self.control)
        candidate["roadmap"][0]["status"] = "current"
        with self.assertRaisesRegex(ValueError, "one current item"):
            validate(candidate)

    def test_unknown_dependency_is_rejected(self) -> None:
        candidate = copy.deepcopy(self.control)
        candidate["roadmap"][-1]["blockedBy"] = ["missing-stage"]
        with self.assertRaisesRegex(ValueError, "unknown dependency"):
            validate(candidate)

    def test_mandatory_stop_cannot_be_removed(self) -> None:
        candidate = copy.deepcopy(self.control)
        candidate["continuousExecution"]["mandatoryStops"].remove("fatal_or_major")
        with self.assertRaisesRegex(ValueError, "missing mandatory stops"):
            validate(candidate)

    def test_missing_authority_file_is_rejected(self) -> None:
        candidate = copy.deepcopy(self.control)
        candidate["authority"]["prd"] = "docs/active/project/missing-prd.md"
        with self.assertRaisesRegex(ValueError, "missing authority file"):
            validate(candidate)

    def design_gate(self) -> dict:
        candidate = self.offline_gate()
        candidate["coordinate"]["state"] = "offline_design_required"
        candidate["nextClaudeCodeGate"].update({
            "kind": "offline_product_design",
            "owner": "Codex",
            "status": "offline_design_required",
            "visibleActionAllowed": False,
            "implementationAllowed": False,
            "semanticReviewAllowed": False,
            "harnessSourceChangesAllowed": False,
            "testFixtureChangesAllowed": False,
        })
        candidate["nextClaudeCodeGate"].update({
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
        })
        return candidate

    def control_file_loads(self, gate: dict):
        """Patch only the packet's control-file read.

        `verify_v3_stage_packet.json` is the shared json module, so patching its
        `loads` also replaces every record parse inside the execution-control
        validator. Intercept the control file's own text instead and leave every
        other parse to the real loader.
        """
        control_text = (ROOT / "docs/active/project/design/v3-execution-control.json").read_text(encoding="utf-8")
        real_loads = json.loads

        def loads(raw, *args, **kwargs):
            text = raw.decode("utf-8") if isinstance(raw, bytes) else raw
            if text == control_text:
                return gate
            return real_loads(raw, *args, **kwargs)

        return patch("verify_v3_stage_packet.json.loads", side_effect=loads)

    def test_design_gate_accepts_only_bounded_design(self) -> None:
        validate(self.design_gate())

    def test_design_gate_rejects_missing_or_enabled_action_flags(self) -> None:
        for field in ("visibleActionAllowed", "implementationAllowed", "semanticReviewAllowed"):
            for value in (None, True, 0):
                with self.subTest(field=field, value=value):
                    candidate = self.design_gate()
                    if value is None:
                        candidate["nextClaudeCodeGate"].pop(field)
                    else:
                        candidate["nextClaudeCodeGate"][field] = value
                    with self.assertRaisesRegex(ValueError, "design gate must forbid"):
                        validate(candidate)

    def test_design_gate_rejects_other_owner_kind_and_unspent_child(self) -> None:
        for field, value in (("owner", "ClaudeCode"), ("kind", "offline_harness_corrective")):
            with self.subTest(field=field):
                candidate = self.design_gate()
                candidate["nextClaudeCodeGate"][field] = value
                with self.assertRaises(ValueError):
                    validate(candidate)

    def test_bound_independent_pass_opens_only_the_exact_bounded_preview_gate(self) -> None:
        candidate = self.risk_bounded_preview_operation_gate()
        with patch("verify_v3_execution_control.validate_prepared_preview_binding"), \
                patch("verify_v3_execution_control.utc_now",
                      return_value=datetime(2026, 12, 2, 11, 30, tzinfo=timezone.utc)):
            validate(candidate)
        candidate = self.risk_bounded_preview_operation_gate()
        candidate["nextClaudeCodeGate"]["retryBudget"] = 1
        with patch("verify_v3_execution_control.validate_prepared_preview_binding"), \
                patch("verify_v3_execution_control.utc_now",
                      return_value=datetime(2026, 12, 2, 11, 30, tzinfo=timezone.utc)):
            with self.assertRaises(ValueError):
                validate(candidate)
        candidate = self.design_gate()
        candidate["currentAuthorization"]["consumed"] = False
        with self.assertRaisesRegex(ValueError, "unconsumed child"):
            validate(candidate)

    def implementation_gate(self) -> dict:
        candidate = self.design_gate()
        candidate["coordinate"]["state"] = "offline_implementation_awaiting_claudecode"
        candidate["nextClaudeCodeGate"].update({
            "status": "offline_implementation_awaiting_claudecode",
            "kind": "offline_product_implementation",
            "owner": "ClaudeCode",
            "temporaryCodexTakeoverActivated": False,
            "implementationAllowed": True,
            "localSyntheticTestsAllowed": True,
        })
        if isinstance(candidate.get("temporaryImplementationTakeover"), dict):
            candidate["temporaryImplementationTakeover"]["active"] = False
        return candidate

    def temporary_codex_gate(self) -> dict:
        candidate = self.implementation_gate()
        directory = "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/"
        authority = directory + "27-codex-temporary-takeover.md"
        scope_path = directory + "55-premux-diagnostic-before.json"
        scope = json.loads((ROOT / scope_path).read_text(encoding="utf-8"))
        scope_sha = hashlib.sha256((ROOT / scope_path).read_bytes()).hexdigest()
        candidate["nextClaudeCodeGate"].update({
            "id": "GC-B6B-PREMUX-PRIVATE-FAILURE-DIAGNOSTIC",
            "owner": "Codex", "temporaryCodexTakeoverActivated": True,
            "implementationScopeManifest": scope_path,
            "implementationScopeManifestSha256": scope_sha,
            "allowedFiles": [row["file"] for row in scope["productFiles"]],
        })
        candidate["temporaryImplementationTakeover"] = {
            "approvedBy": "user", "owner": "Codex", "active": True,
            "revoked": False, "quotaRestoredByUser": False,
            "scope": "Development and acceptance BEFORE Stage C",
            "expiresOn": "USER notification ClaudeCode quota restored",
            "authority": authority,
            "authoritySha256": hashlib.sha256((ROOT / authority).read_bytes()).hexdigest(),
            "sourceScopeManifestSha256": scope_sha,
            "originalCLIIdle": True, "claudeDispatchAllowed": False,
            "independentAcceptanceRequired": True,
        }
        return candidate

    def test_exact_temporary_codex_product_owner_is_accepted(self) -> None:
        with self.assertRaisesRegex(ValueError, "temporary Codex takeover is outside its before-Stage-C scope"):
            validate(self.temporary_codex_gate())

    def test_temporary_codex_owner_validator_keeps_every_authority_check(self) -> None:
        from verify_v3_execution_control import validate_implementation_owner

        accepted = self.temporary_codex_gate()
        accepted["coordinate"]["stage"] = "Stage B"
        gate = accepted["nextClaudeCodeGate"]
        validate_implementation_owner(accepted, gate, ROOT)
        for field, value in (
            ("approvedBy", "agent"), ("owner", "ClaudeCode"), ("active", False),
            ("revoked", True), ("quotaRestoredByUser", True),
            ("originalCLIIdle", False), ("claudeDispatchAllowed", True),
            ("independentAcceptanceRequired", False), ("scope", "Stage C"),
            ("expiresOn", "never"), ("authority", "AGENTS.md"),
            ("authoritySha256", "0" * 64), ("sourceScopeManifestSha256", "0" * 64),
        ):
            invalid = copy.deepcopy(accepted)
            invalid["temporaryImplementationTakeover"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate_implementation_owner(invalid, invalid["nextClaudeCodeGate"], ROOT)
        invalid = copy.deepcopy(accepted)
        del invalid["temporaryImplementationTakeover"]
        with self.assertRaises(ValueError):
            validate_implementation_owner(invalid, invalid["nextClaudeCodeGate"], ROOT)

    def test_product_contract_validator_keeps_exact_manifest_binding(self) -> None:
        from verify_v3_execution_control import validate_product_contract_gate

        manifest = ROOT / "docs/active/project/contracts/gc-b6ae/PAYLOAD_MANIFEST.sha256"
        gate = {
            "contractRoot": "docs/active/project/contracts/gc-b6ae",
            "contractManifestSha256": hashlib.sha256(manifest.read_bytes()).hexdigest(),
        }
        with patch("verify_gc_b6ae_contracts.verify") as verify_contract:
            validate_product_contract_gate(gate, ROOT)
            verify_contract.assert_called_once_with(manifest.parent)
            for invalid in (
                {"contractManifestSha256": gate["contractManifestSha256"]},
                {**gate, "contractRoot": "docs"},
                {**gate, "contractManifestSha256": "0" * 64},
            ):
                with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                    validate_product_contract_gate(invalid, ROOT)

    def test_full_qualification_requires_frozen_sources_and_fixtures(self) -> None:
        candidate = self.full_qualification_gate()
        validate(candidate)
        gate = candidate["nextClaudeCodeGate"]
        self.assertTrue(gate["fullGatesAllowed"])
        self.assertEqual(gate["qualificationExecutor"], "ClaudeCode")
        self.assertTrue(gate["claudeDispatchAllowed"])
        self.assertFalse(gate["testFixtureChangesAllowed"])
        for field in ("productSourceChangesAllowed", "testFixtureChangesAllowed"):
            invalid = copy.deepcopy(candidate)
            invalid["nextClaudeCodeGate"][field] = True
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "qualification must forbid source and fixture changes"):
                validate(invalid)

    def test_full_qualification_rejects_reopened_correction_scope(self) -> None:
        candidate = self.full_qualification_gate()
        candidate["nextClaudeCodeGate"].update(fullGatesAllowed=False, testCorrectionScope="AGENTS.md")
        with self.assertRaisesRegex(ValueError, "qualification test correction scope invalid"):
            validate(candidate)

    def test_closed_test_correction_scope_remains_exact_and_zero_action(self) -> None:
        scope_path = ROOT / "docs/active/project/design/gc-stage-c-visual-workspace/242-qualification-test-isolation-correction.json"
        scope = json.loads(scope_path.read_text(encoding="utf-8"))
        self.assertEqual(scope["allowedFiles"], [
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
            "docs/active/project/design/gc-stage-c-visual-workspace/242-test-isolation-source-ready-corrective-2026-12-01.json",
        ])
        self.assertTrue(scope_path.is_file())
        self.assertEqual(len(scope["allowedFiles"]), len(set(scope["allowedFiles"])))
        self.assertFalse(scope["productSourceChangesAllowed"])
        self.assertFalse(scope["guardOrConftestChangesAllowed"])
        self.assertFalse(scope["fullGatesAllowed"])
        self.assertEqual(scope["providerRequestsMaximum"], 0)
        self.assertEqual(scope["cookieReadsMaximum"], 0)
        self.assertEqual(scope["browserMaximum"], 0)
        self.assertEqual(scope["mediaTasksMaximum"], 0)
        self.assertIs(scope["sourceFreezeMustRemainUnchanged"], True)

    def test_approved_test_correction_gate_binds_scope_and_stays_offline(self) -> None:
        candidate = self.full_qualification_gate()
        gate = candidate["nextClaudeCodeGate"]
        scope_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-qualification-test-isolation-correction.json"
        gate.update(
            testCorrectionScope=scope_path,
            testCorrectionScopeSha256=hashlib.sha256((ROOT / scope_path).read_bytes()).hexdigest(),
            testFixtureChangesAllowed=True,
            fullGatesAllowed=False,
            qualificationExecutor="Codex",
            claudeDispatchAllowed=False,
        )
        validate(candidate)
        for field, value in (("visibleActionAllowed", True), ("semanticReviewAllowed", True),
                             ("productSourceChangesAllowed", True), ("fullGatesAllowed", True),
                             ("claudeDispatchAllowed", True)):
            invalid = copy.deepcopy(candidate)
            invalid["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(invalid)
        invalid_hash = copy.deepcopy(candidate)
        invalid_hash["nextClaudeCodeGate"]["testCorrectionScopeSha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "qualification test correction scope drift"):
            validate(invalid_hash)

    def test_takeover_scope_rejects_relabel_and_file_set_drift(self) -> None:
        from verify_v3_execution_control import validate_implementation_owner

        accepted = self.temporary_codex_gate()
        accepted["coordinate"]["stage"] = "Stage B"
        validate_implementation_owner(accepted, accepted["nextClaudeCodeGate"], ROOT)

        relabeled = copy.deepcopy(accepted)
        relabeled["nextClaudeCodeGate"]["owner"] = "ClaudeCode"
        relabeled["nextClaudeCodeGate"]["temporaryCodexTakeoverActivated"] = False
        with self.assertRaisesRegex(ValueError, "cannot be relabeled"):
            validate_implementation_owner(relabeled, relabeled["nextClaudeCodeGate"], ROOT)

        changed_files = copy.deepcopy(accepted)
        files = changed_files["nextClaudeCodeGate"]["allowedFiles"]
        mutations = [files[:-1], files + ["AGENTS.md"], files + [files[0]], list(reversed(files))]
        for candidate_files in mutations:
            invalid = copy.deepcopy(changed_files)
            invalid["nextClaudeCodeGate"]["allowedFiles"] = candidate_files
            with self.subTest(candidate_files=candidate_files), self.assertRaisesRegex(ValueError, "allowed files disagree"):
                validate_implementation_owner(invalid, invalid["nextClaudeCodeGate"], ROOT)

        for relative in (TEMPORARY_CODEX_AUTHORITY, TEMPORARY_CODEX_SCOPE):
            with tempfile.TemporaryDirectory(prefix="navia-control-binding-") as temporary:
                isolated_root = Path(temporary)
                for required in (TEMPORARY_CODEX_AUTHORITY, TEMPORARY_CODEX_SCOPE):
                    target = isolated_root / required
                    target.parent.mkdir(parents=True, exist_ok=True)
                    target.write_bytes((ROOT / required).read_bytes())
                target = isolated_root / relative
                target.write_bytes(target.read_bytes() + b"drift")
                with self.subTest(relative=relative), self.assertRaisesRegex(ValueError, "binding bytes drifted"):
                    validate_implementation_owner(accepted, accepted["nextClaudeCodeGate"], isolated_root)

    def test_temporary_codex_cannot_weaken_existing_product_safety(self) -> None:
        for field, value, message in (("visibleActionAllowed", True, "qualification must forbid visibleActionAllowed"),
                                      ("semanticReviewAllowed", True, "qualification must forbid semanticReviewAllowed"),
                                      ("productSourceChangesAllowed", True, "qualification must forbid source and fixture changes")):
            candidate = self.full_qualification_gate()
            candidate["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, message):
                validate(candidate)

    def test_active_claude_executor_cannot_be_mislabeled_with_dispatch(self) -> None:
        candidate = self.full_qualification_gate()
        candidate["nextClaudeCodeGate"]["qualificationExecutor"] = "Codex"
        with self.assertRaisesRegex(ValueError, "qualification must forbid claudeDispatchAllowed without explicit executor"):
            validate(candidate)

    def test_implementation_gate_requires_exact_permissions(self) -> None:
        candidate = self.full_qualification_gate()
        validate(copy.deepcopy(candidate))
        for field, value, message in (("implementationAllowed", True, "qualification must forbid implementationAllowed"),
                                      ("visibleActionAllowed", True, "qualification must forbid visibleActionAllowed"),
                                      ("semanticReviewAllowed", True, "qualification must forbid semanticReviewAllowed")):
            candidate = self.full_qualification_gate()
            candidate["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, message):
                validate(candidate)

    def test_implementation_gate_requires_frozen_contract_not_just_flag(self) -> None:
        candidate = self.full_qualification_gate()
        candidate["nextClaudeCodeGate"]["productSourceChangesAllowed"] = True
        with self.assertRaisesRegex(ValueError, "qualification must forbid source and fixture changes"):
            validate(candidate)

    def test_implementation_gate_cannot_reuse_unspent_child(self) -> None:
        candidate = self.implementation_gate()
        candidate["currentAuthorization"]["consumed"] = False
        with self.assertRaisesRegex(ValueError, "unconsumed child"):
            validate(candidate)

    def test_implementation_packet_preserves_no_visible_and_contract_binding(self) -> None:
        execution = self.full_qualification_gate()
        gate = execution["nextClaudeCodeGate"]
        self.assertFalse(gate["implementationAllowed"])
        self.assertFalse(gate["visibleActionAllowed"])
        self.assertTrue(gate["fullGatesAllowed"])
        self.assertFalse(gate["testFixtureChangesAllowed"])

    def test_implementation_packet_rejects_contract_binding_drift(self) -> None:
        packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
        packet.update({
            "status": "offline_implementation_awaiting_claudecode",
            "implementationAllowed": True,
            "visibleActionAllowed": False,
            "contractPolicy": "explicit_versioned_product_and_acceptance_changes",
        })
        execution = copy.deepcopy(self.control)
        gate = execution["nextClaudeCodeGate"]
        execution["coordinate"]["state"] = "offline_implementation_awaiting_claudecode"
        gate.update({
            "implementationAllowed": True,
            "visibleActionAllowed": False,
            "contractRoot": "docs/active/project/contracts/gc-b6ae",
            "contractManifestSha256": "a" * 64,
        })
        gate["implementationProfile"] = "bounded_implementation"
        gate["status"] = "offline_implementation_awaiting_claudecode"
        packet["coordinate"] = copy.deepcopy(execution["coordinate"])
        with patch("verify_v3_stage_packet.json.loads", return_value=execution), \
             patch("verify_v3_execution_control.validate"):
            with self.assertRaisesRegex(ValueError, "contract identity disagrees"):
                validate_packet_control(packet, DEFAULT_PACKET)

    def test_design_packet_checks_execution_authority_and_action_flags(self) -> None:
        packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
        # A design gate precedes the post-V108 successor, so this projection
        # carries neither the successor registration nor its correction scope:
        # the packet may only advertise a registration the control binds.
        for key, *_ in (*execution_control.V108_OFFLINE_PROFILES, *execution_control.V109_OFFLINE_PROFILES):
            packet.pop(key, None)
        packet.pop("correctionScope", None)
        packet.pop("correctionScopeSha256", None)
        packet["previewOperationBudget"] = {
            field: 0 for field in (
                "providerRequestsMaximum", "graphRequestsMaximum", "cookieReadsMaximum",
                "browserMaximum", "syntheticHeadlessBrowserMaximum", "userMediaTasksMaximum",
                "downloadsMaximum", "importsMaximum", "audioOutputMaximum", "tabCaptureMaximum",
                "retryBudget", "reserveBudget",
            )
        }
        packet.update({
            "status": "offline_design_required",
            "coordinate": self.design_gate()["coordinate"],
            "implementationAllowed": False,
            "visibleActionAllowed": False,
        })
        with self.control_file_loads(self.design_gate()):
            validate_packet_control(packet, DEFAULT_PACKET)
            for field in ("implementationAllowed", "visibleActionAllowed"):
                for value in (None, True):
                    invalid = copy.deepcopy(packet)
                    if value is None:
                        invalid.pop(field)
                    else:
                        invalid[field] = value
                    with self.subTest(field=field, value=value), self.assertRaisesRegex(ValueError, "design packet must forbid"):
                        validate_packet_control(invalid, DEFAULT_PACKET)
        with self.control_file_loads(self.offline_gate()):
            with self.assertRaisesRegex(ValueError, "design packet coordinate disagrees with execution control"):
                validate_packet_control(packet, DEFAULT_PACKET)

    def v63_closeout(self) -> dict:
        return json.loads((ROOT / "docs/active/project/design/stage-c-route-a-v63-execution-no-go.json")
                          .read_text(encoding="utf-8"))

    def test_standing_predecessor_refusal_binds_only_the_proved_v63_facts(self) -> None:
        closeout = self.v63_closeout()
        terminal = json.loads((ROOT / closeout["terminal"]).read_text(encoding="utf-8"))
        self.assertEqual(terminal["failureCode"], "B6_CANDIDATE_SEQUENCER_FAILED")
        self.assertEqual(terminal["graphOutcome"]["failureCode"], None)
        self.assertEqual(standing_predecessor_refusal(terminal), ROUTE_A_BUNDLE_MANIFEST_DRIFT)
        # Every mutation below removes one order-5 fact the consumed public
        # terminal actually proved. None of them may be relabelled as a
        # display-bundle refusal.
        mutations = (
            lambda value: value["primarySourceAttribution"]["diagnostic"]["binding"].update(taskIdMatched=False),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["binding"].update(sourceIdentityMatched=False),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["binding"].update(acquisitionMatched=False),
            lambda value: value["primarySourceAttribution"].update(qualified=False),
            lambda value: value["primarySourceAttribution"].update(observationAvailability="unavailable"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["qualification"].update(outcome="refused"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["write_completion"].update(refusal="write_failed"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"].pop("callback_dispatch"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(descriptorState="absent"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(lastObservationPhase="entered"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(exceptionFamily="transport"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(causeClass="unknown"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(enteredCount=2),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(completedCount=0),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"]["transport"].update(readState="unread"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"]["transport"].update(
                payloadClass="error_envelope"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"]["transport"].update(
                wrapperFailure="wrapped"),
            lambda value: value["previewPredicate"].update(primaryArtifactBound=False),
            lambda value: value["previewPredicate"].update(primaryDisplayCaptured=True),
            lambda value: value["actionLedger"].update(displayOperation=2),
            lambda value: value["actionLedger"].update(decodeAttempt=5),
            lambda value: value["actionLedger"].update(pngPublished=5),
            lambda value: value["sources"][0].update(order=6),
            lambda value: value.update(sources=[row for row in value["sources"] if row["order"] != 5]),
        )
        for index, mutate in enumerate(mutations):
            changed = copy.deepcopy(terminal)
            mutate(changed)
            with self.subTest(index=index):
                self.assertEqual(standing_predecessor_refusal(changed), terminal["failureCode"])
        graph = copy.deepcopy(terminal)
        graph["graphOutcome"]["failureCode"] = "CONCEPT_GRAPH_INVALID"
        self.assertEqual(standing_predecessor_refusal(graph), "CONCEPT_GRAPH_INVALID")

    def test_v63_before_pins_come_only_from_the_bound_display_witness(self) -> None:
        closeout = self.v63_closeout()
        prior_plan = json.loads((ROOT / closeout["planPath"]).read_text(encoding="utf-8"))
        closure = prior_plan["preparationEvidence"]["staticClosure"]
        witness_path = ROOT / ROUTE_A_DISPLAY_SCOPE
        self.assertEqual(hashlib.sha256(witness_path.read_bytes()).hexdigest(), ROUTE_A_DISPLAY_SCOPE_SHA256)
        witness = json.loads(witness_path.read_text(encoding="utf-8"))
        owners = ROUTE_A_STANDING_CAUSAL_OWNERS[ROUTE_A_BUNDLE_MANIFEST_DRIFT]
        self.assertEqual(owners, {"scripts/stage_b_b5_3/lib/display_capture.mjs",
                                  "scripts/stage_b_b5_3/lib/review_bundle.mjs"})
        # The r19 freeze omits both display owners, so their before-pins can
        # only come from the bound offline witness.
        prior_pins = json.loads((ROOT / prior_plan["previewOperation"]["sourceBuildBinding"]["sourceReview"])
                                .read_text(encoding="utf-8"))["sourcePins"]
        self.assertNotIn("scripts/stage_b_b5_3/lib/display_capture.mjs", prior_pins)
        self.assertNotIn("scripts/stage_b_b5_3/lib/review_bundle.mjs", prior_pins)

        before = dict(prior_pins)
        restore_route_a_before_pins(before, witness, closure, ROUTE_A_V63_RUN_ID, owners)
        self.assertEqual(before["scripts/stage_b_b5_3/lib/display_capture.mjs"],
                         "38591074ed3c9ccf51789d1f49d232efabc8a769d4940a28043234591040fdb5")
        self.assertEqual(before["scripts/stage_b_b5_3/lib/review_bundle.mjs"],
                         "dfff005d0d3fc118a7f3d778c369ea15262185370e699d2b0e3862ad3768d3fc")

        for mutate, message in (
            (lambda w, c: w.update(consumedRunId="gc-b6b-20261206T125727Z"),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"].update(same=False),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"].update(sha="0" * 64),
             "did not match the frozen execution closure"),
            (lambda w, c: c.update(filesSha256="0" * 64),
             "did not match the frozen execution closure"),
            (lambda w, c: c.update(unresolvedCount=1),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"].update(entries=[]),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"]["entries"][0].update(
                relative="scripts/stage_b_b5_3/lib/preview_closeout.mjs"), "source pin disagrees"),
        ):
            altered_witness = copy.deepcopy(witness)
            altered_closure = copy.deepcopy(closure)
            mutate(altered_witness, altered_closure)
            with self.subTest(message=message):
                with self.assertRaisesRegex(ValueError, message):
                    restore_route_a_before_pins(dict(prior_pins), altered_witness, altered_closure,
                                                ROUTE_A_V63_RUN_ID, owners)
        # A before-pin that already exists may not contradict the witness.
        contradicted = dict(prior_pins)
        contradicted["scripts/stage_b_b5_3/lib/display_capture.mjs"] = "1" * 64
        with self.assertRaisesRegex(ValueError, "source pin disagrees"):
            restore_route_a_before_pins(contradicted, witness, closure, ROUTE_A_V63_RUN_ID, owners)

    def test_standing_source_delta_must_touch_the_registered_v63_owners(self) -> None:
        capture = "scripts/stage_b_b5_3/lib/display_capture.mjs"
        bundle = "scripts/stage_b_b5_3/lib/review_bundle.mjs"
        operation = "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"
        test_file = "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs"
        before = {capture: "a" * 64, bundle: "b" * 64, operation: "c" * 64, test_file: "d" * 64}
        after = {capture: "e" * 64, bundle: "f" * 64, operation: "9" * 64, test_file: "8" * 64}
        read_bound_file = lambda relative, expected, label: b""

        def row(relative: str) -> dict:
            return {"path": relative, "beforeSha256": before[relative], "afterSha256": after[relative]}

        for relative in (capture, bundle):
            with self.subTest(relative=relative):
                validate_standing_source_delta(before, after, [row(relative)],
                                               ROUTE_A_BUNDLE_MANIFEST_DRIFT, 3, read_bound_file)
        for delta, message in (
            ([row(operation)], "does not touch the previous refusal owner"),
            ([row(capture), row(test_file)], "not present in both closures"),
            ([row(capture), row(capture)], "not present in both closures"),
            ([], "standing source delta missing"),
            ([row(capture)] * 17, "standing source delta missing"),
            ([{"path": capture, "beforeSha256": "a" * 64, "afterSha256": "a" * 64}],
             "not present in both closures"),
            ([{"path": capture, "beforeSha256": "0" * 64, "afterSha256": after[capture]}],
             "not present in both closures"),
            ([{"path": capture, "beforeSha256": before[capture], "afterSha256": "0" * 64}],
             "not present in both closures"),
            ([{"path": capture, "beforeSha256": before[capture]}], "not present in both closures"),
            ([{"path": "docs/active/project/design/v3-next-goal.md", "beforeSha256": "a" * 64,
               "afterSha256": "b" * 64}], "not present in both closures"),
        ):
            with self.subTest(message=message, delta=delta):
                with self.assertRaisesRegex(ValueError, message):
                    validate_standing_source_delta(before, after, delta,
                                                   ROUTE_A_BUNDLE_MANIFEST_DRIFT, 3, read_bound_file)
        # A refusal code with no registered owner cannot admit any delta.
        with self.assertRaisesRegex(ValueError, "does not touch the previous refusal owner"):
            validate_standing_source_delta(before, after, [row(capture)],
                                           "B6_CANDIDATE_SEQUENCER_FAILED", 3, read_bound_file)

    def v64_closeout(self) -> dict:
        return json.loads((ROOT / "docs/active/project/design/stage-c-route-a-v64-execution-no-go.json")
                          .read_text(encoding="utf-8"))

    def test_standing_predecessor_refusal_binds_only_the_proved_v64_facts(self) -> None:
        closeout = self.v64_closeout()
        self.assertEqual(closeout["ordinal"], 3)
        self.assertEqual(closeout["result"], "PREVIEW_NO_GO")
        terminal = json.loads((ROOT / closeout["terminal"]).read_text(encoding="utf-8"))
        self.assertIsNone(terminal["failureCode"])
        self.assertIsNone(terminal["graphOutcome"]["failureCode"])
        self.assertEqual(standing_predecessor_refusal(terminal), ROUTE_A_V64_MEDIA_TASK_BLOCKED)
        # Every mutation below removes one order-5 fact the consumed public
        # terminal actually proved. None of them may be relabelled as a
        # media-task refusal.
        mutations = (
            lambda value: value["primarySourceAttribution"]["diagnostic"]["binding"].update(taskIdMatched=False),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["binding"].update(sourceIdentityMatched=False),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["binding"].update(acquisitionMatched=False),
            lambda value: value["primarySourceAttribution"].update(qualified=True),
            lambda value: value["primarySourceAttribution"].update(observationAvailability="unavailable"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["pending_proof"].update(outcome="refused"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["pending_proof"].update(
                refusal="pending_proof_missing"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["mapping_finalization"].update(
                outcome="reached"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["mapping_finalization"].update(
                refusal="mapping_receipt_not_bound"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["callback_dispatch"].update(
                outcome="unreached"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["callback_dispatch"].update(
                refusal="callback_no_cache_entry"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["qualification"].update(outcome="refused"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"]["write_completion"].update(outcome="reached"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["stages"].pop("callback_dispatch"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(descriptorState="absent"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(
                lastObservationPhase="entered"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(exceptionFamily="transport"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(causeClass="unknown"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(enteredCount=2),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].update(completedCount=0),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"]["transport"].update(
                readState="unread"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"]["transport"].update(
                payloadClass="error_envelope"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"]["transport"].update(
                wrapperFailure="wrapped"),
            lambda value: value["primarySourceAttribution"]["diagnostic"]["observation"].pop("transport"),
            lambda value: value["primarySourceAttribution"]["diagnostic"].pop("observation"),
            lambda value: value["sources"][0].update(disposition="refused"),
            lambda value: value["sources"][1].update(qualified=True),
            lambda value: value["sources"][1].update(artifactBound=True),
            lambda value: value["sources"][1].update(requestCount=1),
            lambda value: value["sources"][1].update(attemptCount=1),
            lambda value: value.update(sources=[row for row in value["sources"] if row["order"] != 6]),
            lambda value: value["graphOutcome"].update(terminal="entered"),
            lambda value: value["previewPredicate"].update(primarySourceQualified=True),
            lambda value: value["previewPredicate"].update(primaryArtifactBound=True),
            lambda value: value["previewPredicate"].update(primaryDisplayCaptured=True),
            lambda value: value["previewPredicate"].update(graphCompletions=0),
            lambda value: value["actionLedger"].update(sourceAttempt=2),
            lambda value: value["actionLedger"].update(mediaTask=2),
            lambda value: value["actionLedger"].update(sourceCompletion=1),
            lambda value: value["actionLedger"].update(runtimeSynthesize=1),
            lambda value: value["actionLedger"].update(providerCall=1),
            lambda value: value["actionLedger"].update(displayOperation=1),
            lambda value: value["actionLedger"].update(decodeAttempt=1),
            lambda value: value["actionLedger"].update(pngPublished=1),
            lambda value: value["sources"][0].update(order=6),
            lambda value: value.update(sources=[row for row in value["sources"] if row["order"] != 5]),
        )
        for index, mutate in enumerate(mutations):
            changed = copy.deepcopy(terminal)
            mutate(changed)
            with self.subTest(index=index):
                self.assertEqual(standing_predecessor_refusal(changed), terminal["failureCode"])
        graph = copy.deepcopy(terminal)
        graph["graphOutcome"]["failureCode"] = "CONCEPT_GRAPH_INVALID"
        self.assertEqual(standing_predecessor_refusal(graph), "CONCEPT_GRAPH_INVALID")

    def test_v64_before_pins_come_only_from_the_bound_mapping_witness(self) -> None:
        closeout = self.v64_closeout()
        prior_plan = json.loads((ROOT / closeout["planPath"]).read_text(encoding="utf-8"))
        closure = prior_plan["preparationEvidence"]["staticClosure"]
        witness_path = ROOT / ROUTE_A_V64_MAPPING_SCOPE
        self.assertEqual(hashlib.sha256(witness_path.read_bytes()).hexdigest(), ROUTE_A_V64_MAPPING_SCOPE_SHA256)
        witness = json.loads(witness_path.read_text(encoding="utf-8"))
        self.assertEqual(ROUTE_A_STANDING_CAUSAL_OWNERS[ROUTE_A_V64_MEDIA_TASK_BLOCKED], {ROUTE_A_V64_CAUSAL_OWNER})
        # The r20 freeze already pins the v64 causal owner at exactly the
        # witness pin, so the witness may not contradict it.
        prior_pins = json.loads((ROOT / prior_plan["previewOperation"]["sourceBuildBinding"]["sourceReview"])
                                .read_text(encoding="utf-8"))["sourcePins"]
        owner = ROUTE_A_V64_CAUSAL_OWNER
        pin = next(row["sha256"] for row in witness["priorExecutionEvidence"]["entries"] if row["relative"] == owner)
        self.assertEqual(pin, "b467e96805194d5025c16480a4fa600e19b992f3b328968257808a14569ea584")
        self.assertEqual(prior_pins[owner], pin)
        timeline = ("services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py")
        self.assertNotIn(timeline, prior_pins)

        row = {"path": owner, "beforeSha256": pin, "afterSha256": "e" * 64}
        changed = lambda digest: (lambda relative: digest)

        before = dict(prior_pins)
        restore_route_a_v64_proof_context_pin(before, witness, closure, ROUTE_A_V64_RUN_ID, [row], changed("a" * 64))
        self.assertEqual(before[owner], pin)
        # Only the causal owner is restored: the other files the witness
        # records stay inadmissible as a change basis.
        self.assertNotIn(timeline, before)

        for mutate, message in (
            (lambda w, c: w.update(consumedRunId="gc-b6b-20261206T131250Z"),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"].update(same=False),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"].update(sha="0" * 64),
             "did not match the frozen execution closure"),
            (lambda w, c: c.update(filesSha256="0" * 64),
             "did not match the frozen execution closure"),
            (lambda w, c: c.update(unresolvedCount=1),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"].update(entries=[]),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"].update(entries="not-a-list"),
             "did not match the frozen execution closure"),
            (lambda w, c: w.update(priorExecutionEvidence=None),
             "did not match the frozen execution closure"),
            (lambda w, c: w["priorExecutionEvidence"]["entries"][1].update(relative=timeline),
             "source pin disagrees"),
            (lambda w, c: w["priorExecutionEvidence"]["entries"][1].update(sha256="not-a-digest"),
             "source pin disagrees"),
        ):
            altered_witness = copy.deepcopy(witness)
            altered_closure = copy.deepcopy(closure)
            mutate(altered_witness, altered_closure)
            with self.subTest(message=message):
                with self.assertRaisesRegex(ValueError, message):
                    restore_route_a_v64_proof_context_pin(dict(prior_pins), altered_witness, altered_closure,
                                                          ROUTE_A_V64_RUN_ID, [row], changed("a" * 64))
        # A before-pin that already exists may not contradict the witness.
        contradicted = dict(prior_pins)
        contradicted[owner] = "1" * 64
        with self.assertRaisesRegex(ValueError, "source pin disagrees"):
            restore_route_a_v64_proof_context_pin(contradicted, witness, closure, ROUTE_A_V64_RUN_ID, [row],
                                                  changed("a" * 64))
        # A different basis run cannot borrow the v64 witness.
        with self.assertRaisesRegex(ValueError, "did not match the frozen execution closure"):
            restore_route_a_v64_proof_context_pin(dict(prior_pins), witness, closure, ROUTE_A_V63_RUN_ID, [row],
                                                  changed("a" * 64))
        # Only exactly the causal owner may stand as the material change.
        for delta, message in (
            ([], "must be exactly the proof-context causal owner"),
            ([row, {"path": timeline, "beforeSha256": "b" * 64, "afterSha256": "f" * 64}],
             "must be exactly the proof-context causal owner"),
            ([{"path": timeline, "beforeSha256": "b" * 64, "afterSha256": "f" * 64}],
             "must be exactly the proof-context causal owner"),
            ([{"path": "docs/active/project/design/stage-c-route-a-v64-mapping-offline-scope.json",
               "beforeSha256": pin, "afterSha256": "f" * 64}],
             "must be exactly the proof-context causal owner"),
            ("not-a-list", "must be exactly the proof-context causal owner"),
        ):
            with self.subTest(message=message, delta=delta):
                with self.assertRaisesRegex(ValueError, message):
                    restore_route_a_v64_proof_context_pin(dict(prior_pins), witness, closure, ROUTE_A_V64_RUN_ID,
                                                          delta, changed("a" * 64))
        # And only once the owner's current bytes actually leave the r20 pin.
        with self.assertRaisesRegex(ValueError, "still carries the pinned bytes"):
            restore_route_a_v64_proof_context_pin(dict(prior_pins), witness, closure, ROUTE_A_V64_RUN_ID, [row],
                                                  changed(pin))

    def test_v64_owner_current_bytes_gate_uses_the_real_repository_file(self) -> None:
        owner = ROUTE_A_V64_CAUSAL_OWNER
        current = read_repository_source_digest(ROOT, owner)
        self.assertEqual(current, hashlib.sha256((ROOT / owner).read_bytes()).hexdigest())
        for relative in ("../outside.py", "/absolute.py", "scripts/../../etc/passwd", ""):
            with self.subTest(relative=relative):
                with self.assertRaisesRegex(ValueError, "v64 proof-context path invalid"):
                    read_repository_source_digest(ROOT, relative)
        with self.assertRaisesRegex(ValueError, "v64 proof-context file is missing"):
            read_repository_source_digest(ROOT, "scripts/stage_b_b5_3/lib/does-not-exist.mjs")

    def test_standing_source_delta_must_touch_the_registered_v64_owner(self) -> None:
        owner = ROUTE_A_V64_CAUSAL_OWNER
        timeline = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py"
        operation = "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"
        before = {owner: "a" * 64, timeline: "b" * 64, operation: "c" * 64}
        after = {owner: "e" * 64, timeline: "f" * 64, operation: "9" * 64}
        read_bound_file = lambda relative, expected, label: b""
        row = {"path": owner, "beforeSha256": before[owner], "afterSha256": after[owner]}
        validate_standing_source_delta(before, after, [row], ROUTE_A_V64_MEDIA_TASK_BLOCKED, 4, read_bound_file)
        for delta in ([{"path": timeline, "beforeSha256": "b" * 64, "afterSha256": "f" * 64}],
                      [{"path": operation, "beforeSha256": "c" * 64, "afterSha256": "9" * 64}]):
            with self.subTest(delta=delta):
                with self.assertRaisesRegex(ValueError, "does not touch the previous refusal owner"):
                    validate_standing_source_delta(before, after, delta, ROUTE_A_V64_MEDIA_TASK_BLOCKED, 4,
                                                   read_bound_file)

    def test_standing_external_condition_requires_a_registered_predecessor_code(self) -> None:
        # The prepared-preview branch must delegate to this validator: an
        # unregistered predecessor code has no condition to compare against, so
        # a null condition may never satisfy the equality check.
        branch = inspect.getsource(validate_prepared_preview_binding)
        self.assertIn("validate_standing_external_condition(", branch)
        self.assertNotIn("ROUTE_A_STANDING_EXTERNAL_CONDITION.get", branch)

        basis_run_id = "gc-b6b-20261206T114418Z"
        finished = datetime(2026, 12, 6, 12, 0, tzinfo=timezone.utc)
        approved = datetime(2026, 12, 6, 12, 30, tzinfo=timezone.utc)
        observed = "2026-12-06T12:15:00Z"
        receipt_path = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-external-condition.json"
        receipt_sha256 = "a" * 64

        def condition(value) -> dict:
            return {"condition": value, "before": "refused", "after": "available",
                    "observedAtUtc": observed,
                    "receipt": {"path": receipt_path, "sha256": receipt_sha256}}

        def reader(value):
            def read_bound_file(relative: str, expected_sha256: str, label: str) -> bytes:
                self.assertEqual((relative, label), (receipt_path, "standing external observation"))
                return json.dumps({"schemaVersion": "navia-hpreview-external-condition/v1",
                                   "basisRunId": basis_run_id, "condition": value, "before": "refused",
                                   "after": "available", "observedAtUtc": observed}).encode()
            return read_bound_file

        # Every registered predecessor code still accepts its exact condition.
        self.assertEqual(ROUTE_A_STANDING_EXTERNAL_CONDITION, {
            "HPREVIEW_OPERATION_DISK_RESERVE_BREACHED": "disk_capacity",
            "HPREVIEW_OPERATION_BROWSER_IDENTITY_INVALID": "browser_host_readiness",
            "CONCEPT_PROVIDER_UNAVAILABLE": "provider_availability",
        })
        for code, registered in ROUTE_A_STANDING_EXTERNAL_CONDITION.items():
            with self.subTest(code=code):
                validate_standing_external_condition(condition(registered), code, basis_run_id,
                                                     finished, approved, reader(registered))

        unregistered = "B6_CANDIDATE_SEQUENCER_FAILED"
        for prior_refusal, value in ((None, None), (unregistered, None), (None, "disk_capacity"),
                                     (unregistered, "disk_capacity"), ({"code": unregistered}, None),
                                     (["B6_CANDIDATE_SEQUENCER_FAILED"], None),
                                     ("HPREVIEW_OPERATION_DISK_RESERVE_BREACHED", None),
                                     ("HPREVIEW_OPERATION_DISK_RESERVE_BREACHED", "provider_availability")):
            with self.subTest(prior_refusal=prior_refusal, condition=value):
                with self.assertRaisesRegex(ValueError, "standing external condition did not change after predecessor"):
                    validate_standing_external_condition(condition(value), prior_refusal, basis_run_id,
                                                         finished, approved, reader(value))

        # The registered path keeps every other predicate of the branch.
        for mutate in (
            lambda value: value.update(before="available"),
            lambda value: value.update(after="refused"),
            lambda value: value.update(observedAtUtc="2026-12-06T11:59:00Z"),
            lambda value: value.update(observedAtUtc="2026-12-06T12:31:00Z"),
            lambda value: value.pop("receipt"),
            lambda value: value.update(unexpected="drift"),
        ):
            changed = condition("disk_capacity")
            mutate(changed)
            with self.subTest(condition=changed):
                with self.assertRaises(ValueError):
                    validate_standing_external_condition(
                        changed, "HPREVIEW_OPERATION_DISK_RESERVE_BREACHED", basis_run_id,
                        finished, approved, reader("disk_capacity"))

        # A bound receipt that disagrees with the claimed observation is refused.
        with self.assertRaisesRegex(ValueError, "standing external observation does not match"):
            validate_standing_external_condition(condition("disk_capacity"),
                                                 "HPREVIEW_OPERATION_DISK_RESERVE_BREACHED",
                                                 basis_run_id, finished, approved, reader("browser_host_readiness"))


class PostV74QualificationTests(unittest.TestCase):
    def test_v76_standing_successor_requires_bound_local_closeout(self):
        import verify_v3_execution_control as contract

        docs = {}

        def bind(name, value):
            raw = value if isinstance(value, bytes) else json.dumps(value).encode()
            docs[name] = raw
            return {"path": name, "sha256": hashlib.sha256(raw).hexdigest()}

        def read(name, digest, _purpose):
            raw = docs[name] if name in docs else (ROOT / name).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), digest)
            return raw

        basis = json.loads((ROOT / contract.V76_STANDING_BASIS_PATH).read_bytes())
        prior = json.loads(read(basis["plan"]["path"], basis["plan"]["sha256"], "basis"))["previewOperation"]
        refs = {}
        for label, suffix in (("envelope", "envelope"), ("approval", "user-decision")):
            name = f"docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-standing-2026-12-08-{suffix}.json"
            refs[label] = bind(name, (ROOT / name).read_bytes())
        source = prior["sourceBuildBinding"]
        local = {"schemaVersion": "navia-hpreview-standing-local-plan/v1", "authority": refs,
                 "slot": 1, "effectSlot": 1, "runId": "gc-b6b-20261208T060000Z",
                 "authorizationId": "authorization-hpreview-c3b-20261208T060000Z",
                 "rootBasename": "nhp-0000000000000001", "sourcePins": {basis["plan"]["path"]: basis["plan"]["sha256"]},
                 "limits": {"browserStarts": 1, "realSiteVisits": 0, "cookieReads": 0, "providerRequests": 0,
                            "runtimeStarts": 0, "mediaTasks": 0, "retries": 0},
                 "previousCloseoutSha256": basis["controller"]["sha256"],
                 "browserIdentity": prior["browserIdentity"], "mountBinding": source["buildMount"],
                 "extensionManifestSha256": source["extensionManifestSha256"],
                 "backgroundJsSha256": source["backgroundJsSha256"], "latestStartUtc": "2026-12-08T06:02:00Z",
                 "sessionStopUtc": "2026-12-08T06:04:00Z", "cleanupByUtc": "2026-12-08T06:05:00Z",
                 "deleteByUtc": "2026-12-08T06:06:00Z"}
        proof = {"plan": bind("local-plan", local)}
        proof["review"] = bind("local-review", {"schemaVersion": "navia-hpreview-standing-local-review/v1",
            "planSha256": proof["plan"]["sha256"], "result": "IMPLEMENTATION_REVIEW_PASS",
            "independent": True, "liveActions": False, "reviewerAgentId": "independent-fixture"})
        receipt = {key: True for key in ("namespaceExited", "exitObserved", "browserClosed", "ownedRootRemoved",
            "scratchRemoved", "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified")}
        receipt.update(schemaVersion="navia-hpreview-standing-local-receipt/v1", runId=local["runId"],
            planSha256=proof["plan"]["sha256"], envelopeSha256=refs["envelope"]["sha256"],
            previousCloseoutSha256=local["previousCloseoutSha256"],
            browserExecutableSha256=local["browserIdentity"]["executableSha256"],
            extensionManifestSha256=local["extensionManifestSha256"], backgroundJsSha256=local["backgroundJsSha256"],
            startedAtUtc="2026-12-08T06:00:00.000Z", finishedAtUtc="2026-12-08T06:03:00.000Z",
            exitCode=0, launchAttempts=1)
        folder = ("docs/active/project/evidence/v3_media_companion/v3-completion/"
                  f"hpreview-standing-local-{local['runId']}")

        def bind_receipt(value):
            proof["receipt"] = bind(f"{folder}/qualification.json", value)
            bind(f"{folder}/PAYLOAD_MANIFEST.sha256", f"{proof['receipt']['sha256']}  qualification.json\n".encode())

        bind_receipt(receipt)
        attempt = {"ordinal": 14, "previous": {key: basis[key] for key in ("plan", "terminal", "controller")},
                   "changeEvidence": refs["approval"]}
        operation = {**prior, "runId": "gc-b6b-20261208T061000Z",
                     "authorizationId": "authorization-hpreview-c3b-20261208T061000Z",
                     "rootBinding": {"basename": "nhp-0000000000000002"},
                     "standingAttempt": attempt, "authoritySpend": {**refs, "slot": 2, "effectSlot": 1},
                     "browserQualification": proof}
        plan = {"atUtc": "2026-12-08T06:10:00Z", "previewOperation": operation}
        control = {"previewStandingAuthority": refs, "v76DualPreviewCloseout": {
            "runId": basis["runId"], "planSha256": basis["plan"]["sha256"], "operationSlotSpent": True,
            "retryAllowed": False, "previewTerminal": basis["terminal"], "controllerReceipt": basis["controller"],
            "runnerStopObservation": basis["stop"]}}
        gate = {"browserQualification": proof, "standingAttempt": attempt}
        review = {"reviewedStandingAttempt": attempt}
        check = lambda: contract.validate_v76_standing_successor(control, gate, plan, review, read)
        self.assertEqual(check(), local)
        for mutation in ({"ownedRootRemoved": False}, {"launchAttempts": 2},
                         {"finishedAtUtc": "2026-12-08T06:05:01.000Z"}, {"unexpected": True}):
            bind_receipt({**receipt, **mutation})
            with self.assertRaisesRegex(ValueError, "not a proved closeout"):
                check()

    def test_post_v74_receipt_requires_same_intent_and_clean_exit(self):
        import verify_v3_execution_control as contract

        at = "2026-12-07T14:00:00.000Z"
        now = contract.post_v74_utc("2026-12-07T14:10:00.000Z")
        expiry = "2026-12-07T14:30:00.000Z"
        docs = {}

        def ref(name, value):
            raw = value if isinstance(value, bytes) else json.dumps(value).encode()
            docs[name] = raw
            return {"path": name, "sha256": hashlib.sha256(raw).hexdigest()}

        def read(name, digest, _purpose):
            self.assertEqual(hashlib.sha256(docs[name]).hexdigest(), digest)
            return docs[name]

        material = (ROOT / contract.POST_V74_SUCCESSOR_MATERIAL).read_bytes()
        build = json.loads(material)["build"]
        ref(contract.POST_V74_SUCCESSOR_MATERIAL, material)
        approval = {"runId": "gc-b6b-20261207T140000Z", "authorizationId": "authorization-hpreview-c3b-20261207T140000Z",
                    "decision": "user_approved_local_qualification_then_one_full_preview", "shortRoot": "nhp-0000000000000001",
                    "materialVerificationSha256": contract.POST_V74_SUCCESSOR_MATERIAL_SHA256,
                    "notBeforeUtc": at, "expiresAtUtc": expiry}
        local = {"schemaVersion": "navia-hpreview-post-v74-qualification-plan/v1",
                 "materialSha256": contract.POST_V74_SUCCESSOR_MATERIAL_SHA256, "rootBasename": "nhp-0000000000000002",
                 "notBeforeUtc": at, "expiresAtUtc": expiry,
                 "browserIdentity": {"source": "local", "transportClass": "linux_playwright", "headless": False,
                                     "playwrightVersion": "1.60.0", "executableBasename": "chrome",
                                     "executableBytes": 1, "executableSha256": "a" * 64},
                 "mountBinding": {"schemaVersion": "navia-hpreview-post-v74-build-mount/v1",
                                  "directoryIdentity": {"dev": 1, "ino": 2, "uid": 1000}},
                 "extensionManifestSha256": build["manifestSha256"], "backgroundJsSha256": build["backgroundJsSha256"],
                 "sourcePins": {name: ref(name, b"pinned")["sha256"] for name in contract.POST_V74_QUALIFICATION_PINS},
                 "limits": contract.POST_V74_LOCAL_LIMITS}
        intent = {"local": dict(local), "runId": approval["runId"], "authorizationId": approval["authorizationId"],
                  "realRootBasename": approval["shortRoot"]}
        local["intentSha256"] = hashlib.sha256(json.dumps(intent, sort_keys=True, separators=(",", ":")).encode()).hexdigest()
        approval["localQualification"] = {"intentSha256": local["intentSha256"], **contract.POST_V74_LOCAL_LIMITS}
        approval_ref = ref(contract.POST_V74_SUCCESSOR_APPROVAL, approval)
        local["approvalSha256"] = approval_ref["sha256"]
        plan_ref = ref(contract.POST_V74_QUALIFICATION_PLAN, local)
        review_ref = ref(contract.POST_V74_QUALIFICATION_REVIEW, {
            "schemaVersion": "navia-hpreview-post-v74-qualification-review/v1", "planSha256": plan_ref["sha256"],
            "result": "READY", "independentNoncontributor": True,
        })
        reservation = ref(contract.POST_V74_LOCAL_RESERVATION, {
            "schemaVersion": "navia-hpreview-post-v74-local-reservation/v1", "localSharedStart": 16,
            "intentSha256": local["intentSha256"], "approvalSha256": approval_ref["sha256"],
            "planSha256": plan_ref["sha256"], "reviewSha256": review_ref["sha256"],
        })
        receipt = {"schemaVersion": "navia-hpreview-post-v74-qualification/v1", "intentSha256": local["intentSha256"],
                   "planSha256": plan_ref["sha256"], "reviewSha256": review_ref["sha256"], "approvalSha256": approval_ref["sha256"],
                   "browserExecutableSha256": local["browserIdentity"]["executableSha256"],
                   "extensionManifestSha256": local["extensionManifestSha256"], "backgroundJsSha256": local["backgroundJsSha256"],
                   "localSharedStart": 16, "reservationSha256": reservation["sha256"],
                   "exitCode": 0, "exitObserved": True, "namespaceExited": True, "browserClosed": True,
                   "scratchRemoved": True, "ownedRootRemoved": True, "hostBuildUnchanged": True,
                   "diagnostic": {"launchAttempts": 1, "muted": True, "localPageVerified": True, "exactWorkerVerified": True},
                   "startedAtUtc": at, "finishedAtUtc": "2026-12-07T14:01:00.000Z"}
        operation = {"standingAttempt": {"changeEvidence": approval_ref}, "browserIdentity": local["browserIdentity"],
                     "deleteByUtc": expiry.replace(".000Z", "Z"),
                     "sourceBuildBinding": {"qualificationIntentSha256": local["intentSha256"],
                                            "buildMount": local["mountBinding"], "extensionFileCount": 99,
                                            "extensionManifestSha256": local["extensionManifestSha256"],
                                            "backgroundJsSha256": local["backgroundJsSha256"]}}
        receipt_path = ("docs/active/project/evidence/v3_media_companion/v3-completion/"
                        f"hpreview-post-v74-chromium-{approval_ref['sha256']}/qualification.json")

        def bind_receipt(value):
            receipt_ref = ref(receipt_path, value)
            ref(receipt_path.rsplit("/", 1)[0] + "/PAYLOAD_MANIFEST.sha256",
                (receipt_ref["sha256"] + "  qualification.json\n").encode())
            operation["browserQualification"] = {"plan": plan_ref, "review": review_ref, "receipt": receipt_ref}

        bind_receipt(receipt)
        with patch.object(contract, "utc_now", return_value=now):
            self.assertEqual(contract.validate_post_v74_qualification_record(operation, read), local)
            with self.assertRaisesRegex(ValueError, "whole-second UTC"):
                contract.validate_post_v74_qualification_record({**operation, "deleteByUtc": expiry}, read)
            for changed in ({"namespaceExited": False}, {"localSharedStart": 15}, {"intentSha256": "b" * 64}):
                with self.subTest(changed=changed), self.assertRaisesRegex(ValueError, "exit or cleanup"):
                    bind_receipt({**receipt, **changed})
                    contract.validate_post_v74_qualification_record(operation, read)


class Order6ReadonlyFixtureAdmissionTests(unittest.TestCase):
    def read_public_record(self, ref, path, maximum):
        self.assertEqual(ref["path"], path)
        raw = (ROOT / path).read_bytes()
        self.assertLessEqual(len(raw), maximum)
        self.assertEqual(hashlib.sha256(raw).hexdigest(), ref["sha256"])
        return execution_control.parse_standing_json(raw, "local qualification")

    def test_successor_keeps_spent_predecessor_and_requires_unused_debit_path(self):
        ec = execution_control
        predecessor = {ec.ORDER6_LOCAL_PREDECESSOR_KEY: copy.deepcopy(ec.ORDER6_LOCAL_PREDECESSOR)}
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            ec.validate_order6_qualification_lineage(predecessor, root, ec.ORDER6_READONLY_GATE_ID,
                                                    self.read_public_record)
            with self.assertRaisesRegex(ValueError, "must preserve the spent predecessor"):
                ec.validate_order6_qualification_lineage({}, root, ec.ORDER6_READONLY_GATE_ID,
                                                        self.read_public_record)
            debit = root / f"{ec.ORDER6_READONLY_PREFIX}-debit.json"
            debit.parent.mkdir(parents=True)
            debit.symlink_to("absent")
            with self.assertRaisesRegex(ValueError, "debit path is already occupied"):
                ec.validate_order6_qualification_lineage(predecessor, root, ec.ORDER6_READONLY_GATE_ID,
                                                        self.read_public_record)
            debit.unlink()
            debit.write_bytes((ROOT / ec.ORDER6_LOCAL_PREDECESSOR["debit"]["path"]).read_bytes())
            with self.assertRaisesRegex(ValueError, "debit path is already occupied"):
                ec.validate_order6_qualification_lineage(predecessor, root, ec.ORDER6_READONLY_GATE_ID,
                                                        self.read_public_record)

    def test_old_gate_refuses_its_closed_run(self):
        ec = execution_control
        with self.assertRaisesRegex(ValueError, "qualification is already closed"):
            ec.validate_order6_qualification_lineage(
                {ec.ORDER6_LOCAL_PREDECESSOR_KEY: ec.ORDER6_LOCAL_PREDECESSOR}, ROOT,
                ec.ORDER6_LOCAL_GATE_ID, self.read_public_record)

    def test_successor_cannot_present_old_ref_keys(self):
        ec = execution_control
        data = json.loads(CONTROL.read_bytes())
        data["coordinate"]["state"] = "offline_qualification"
        gate = data["nextClaudeCodeGate"]
        gate.update(id=ec.ORDER6_READONLY_GATE_ID, kind="offline_qualification",
                    status="offline_qualification")
        for key, name in zip(ec.ORDER6_LOCAL_REF_KEYS, ("plan", "review")):
            gate[key] = ec.ORDER6_LOCAL_PREDECESSOR[name]
        with self.assertRaisesRegex(ValueError, "requires its exact gate"):
            ec.validate(data)

    def test_packet_rejects_old_refs_and_predecessor_drift(self):
        ec = execution_control
        packet = json.loads((stage_packet.DEFAULT_PACKET / "stage-control.json").read_bytes())
        for key, *_ in (*ec.V108_OFFLINE_PROFILES, *ec.V109_OFFLINE_PROFILES):
            packet.pop(key, None)
        packet.pop("correctionScope", None)
        packet["status"] = packet["coordinate"]["state"] = "offline_qualification"
        gate = {"id": ec.ORDER6_READONLY_GATE_ID, "fullGatesAllowed": False}
        for key in ("implementationAllowed", "visibleActionAllowed", "fullGatesAllowed",
                    "productSourceChangesAllowed", "harnessSourceChangesAllowed", "testFixtureChangesAllowed",
                    "localSyntheticTestsAllowed", "semanticReviewAllowed", "privateToolImplementationAllowed",
                    "installationAllowed", "claudeDispatchAllowed", "automaticTakeoverAllowed"):
            packet[key] = False
        for key in ("consumedOperation", "spentOperationPlanSha256"):
            gate[key] = packet[key]
        packet["previewOperationBudget"] = {
            key: int(key == "syntheticHeadlessBrowserMaximum") for key in ec.V99_B_EFFECT_KEYS
        }
        gate.update(packet["previewOperationBudget"])
        for key, suffix in zip(ec.ORDER6_READONLY_REF_KEYS, ("plan", "review")):
            gate[key] = packet[key] = {"path": f"{ec.ORDER6_READONLY_PREFIX}-{suffix}.json", "sha256": "b" * 64}
        control = {"coordinate": packet["coordinate"], "nextClaudeCodeGate": gate,
                   "v108PreviewCloseout": packet["v108PreviewCloseout"],
                   ec.ORDER6_LOCAL_PREDECESSOR_KEY: ec.ORDER6_LOCAL_PREDECESSOR}
        with patch.object(stage_packet, "read_standing_projection", return_value=control), \
             patch.object(stage_packet, "validate_execution_control"):
            stage_packet.validate_control(packet, stage_packet.DEFAULT_PACKET)
            for change in (
                {ec.ORDER6_LOCAL_REF_KEYS[0]: ec.ORDER6_LOCAL_PREDECESSOR["plan"]},
                {ec.ORDER6_READONLY_REF_KEYS[0]: ec.ORDER6_LOCAL_PREDECESSOR["plan"]},
                {ec.ORDER6_LOCAL_PREDECESSOR_KEY: {**ec.ORDER6_LOCAL_PREDECESSOR, "ownedRootRemoved": True}},
            ):
                with self.subTest(change=change), self.assertRaisesRegex(ValueError, "packet plan, budget"):
                    stage_packet.validate_control({**packet, **change}, stage_packet.DEFAULT_PACKET)

    def test_runtime_ready_requires_both_spent_runs_and_offline_result(self):
        ec = execution_control
        predecessors = {
            ec.ORDER6_LOCAL_PREDECESSOR_KEY: ec.ORDER6_LOCAL_PREDECESSOR,
            ec.ORDER6_READONLY_CLOSEOUT_KEY: ec.ORDER6_READONLY_CLOSEOUT,
            ec.ORDER6_RUNTIME_STARTUP_CLOSEOUT_KEY: ec.ORDER6_RUNTIME_STARTUP_CLOSEOUT,
        }
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            prior, evidence = ec.validate_order6_qualification_lineage(
                predecessors, root, ec.ORDER6_RUNTIME_READY_GATE_ID, self.read_public_record)
            self.assertEqual(len(prior["sourcePins"]), 358)
            self.assertEqual(prior["runId"], ec.ORDER6_READONLY_CLOSEOUT["runId"])
            self.assertEqual(evidence["status"], "offline_ready")
            for key in predecessors:
                with self.subTest(key=key), self.assertRaisesRegex(ValueError, "must preserve"):
                    ec.validate_order6_qualification_lineage(
                        {k: row for k, row in predecessors.items() if k != key},
                        root, ec.ORDER6_RUNTIME_READY_GATE_ID, self.read_public_record)
            debit = root / f"{ec.ORDER6_RUNTIME_READY_PREFIX}-debit.json"
            debit.parent.mkdir(parents=True)
            debit.write_bytes((ROOT / ec.ORDER6_READONLY_CLOSEOUT["debit"]["path"]).read_bytes())
            with self.assertRaisesRegex(ValueError, "debit path is already occupied"):
                ec.validate_order6_qualification_lineage(
                    predecessors, root, ec.ORDER6_RUNTIME_READY_GATE_ID, self.read_public_record)

    def test_runtime_ready_rejects_stale_runtime_unreviewed_drift_and_pin_expansion(self):
        ec = execution_control
        prior = self.read_public_record(ec.ORDER6_READONLY_CLOSEOUT["plan"],
                                        f"{ec.ORDER6_READONLY_PREFIX}-plan.json", 256 * 1024)
        result = ec.ORDER6_RUNTIME_STARTUP_CLOSEOUT["result"]
        evidence = self.read_public_record(result, result["path"], 32 * 1024)
        path = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/order6_diagnostic.py"
        pins = {**prior["sourcePins"], path: evidence["review"]["reviewedSha256"][path]}
        ec.validate_runtime_ready_source_pins(pins, (prior, evidence))
        for changes in (
            {path: prior["sourcePins"][path]},
            {"apps/chrome-extension/chrome-mv3-unpacked/manifest.json": "0" * 64},
            {"scripts/test_order6_extra.py": "0" * 64},
        ):
            with self.subTest(changes=changes), self.assertRaisesRegex(ValueError, "approved predecessor delta"):
                ec.validate_runtime_ready_source_pins({**pins, **changes}, (prior, evidence))

    def test_runtime_ready_gate_refuses_both_previous_ref_families(self):
        ec = execution_control
        for old_keys, previous in ((ec.ORDER6_LOCAL_REF_KEYS, ec.ORDER6_LOCAL_PREDECESSOR),
                                   (ec.ORDER6_READONLY_REF_KEYS, ec.ORDER6_READONLY_CLOSEOUT)):
            data = json.loads(CONTROL.read_bytes())
            data["coordinate"]["state"] = "offline_qualification"
            gate = data["nextClaudeCodeGate"]
            gate.update(id=ec.ORDER6_RUNTIME_READY_GATE_ID, kind="offline_qualification",
                        status="offline_qualification")
            for key, name in zip(old_keys, ("plan", "review")):
                gate[key] = previous[name]
            with self.subTest(keys=old_keys), self.assertRaisesRegex(ValueError, "requires its exact gate"):
                ec.validate(data)


class Order6RealDiagnosticAdmissionTests(unittest.TestCase):
    def setUp(self):
        ec = execution_control
        self.control = json.loads(CONTROL.read_bytes())
        for key, *_ in ec.V108_OFFLINE_PROFILES:
            self.control.pop(key, None)
        self.control.pop(ec.V108_SUCCESSOR_OFFLINE_KEY, None)
        self.control.pop(OPERATOR_ROLE_MIGRATION_KEY, None)
        self.control.pop(ec.ORDER6_IDENTITY_CLOSEOUT_KEY, None)
        self.control["coordinate"]["state"] = ec.ORDER6_REAL_STATUS
        previous_gate = self.control["nextClaudeCodeGate"]
        self.gate = {
            "id": ec.ORDER6_REAL_GATE_ID, "kind": ec.ORDER6_REAL_STATUS, "status": ec.ORDER6_REAL_STATUS,
            "entrypoint": ec.ORDER6_LOCAL_SUPERVISOR, "owner": "Codex", "contractPolicy": "none",
            **{key: False for key in ec.ORDER6_REAL_DISABLED_FLAGS},
            **ec.order6_real_effect_budget(),
            **{key: previous_gate[key] for key in ("consumedOperation", "spentOperationPlanSha256")},
        }
        self.control["nextClaudeCodeGate"] = self.gate
        self.registration = json.loads((ROOT / ec.ORDER6_REAL_REGISTRATION["path"]).read_bytes())
        self.prior_plan = json.loads((ROOT / f"{ec.ORDER6_RUNTIME_READY_PREFIX}-plan.json").read_bytes())
        self.plan = {
            **self.prior_plan, "schemaVersion": "navia-order6-real-transport-plan/v1",
            "runId": "order6-real-unit-test", "deadlineUtc": "2030-01-01T00:05:00Z",
            "registration": ec.ORDER6_REAL_REGISTRATION,
            "cookieBinding": copy.deepcopy(self.registration["cookieBinding"]),
            "cookiePathSha256": self.registration["cookieBinding"]["pathSha256"],
            "egressPolicy": self.registration["egressPolicy"],
        }
        self.plan_ref = {"path": f"{ec.ORDER6_REAL_PREFIX}-plan.json", "sha256": "1" * 64}
        self.review_ref = {"path": f"{ec.ORDER6_REAL_PREFIX}-review.json", "sha256": "2" * 64}
        self.gate.update(zip(ec.ORDER6_REAL_REF_KEYS, (self.plan_ref, self.review_ref)))
        self.review = {"schemaVersion": "navia-order6-real-transport-review/v1", "plan": self.plan_ref,
                       "independent": True, "reviewerAgentId": "review-fixture", "result": "READY",
                       "externalActionsMaximum": 0}
        time = patch.object(ec, "utc_now", return_value=datetime(2030, 1, 1, tzinfo=timezone.utc))
        time.start()
        self.addCleanup(time.stop)

    def test_closed_plan_binds_cookie_identity_policy_tools_and_source_closure(self):
        ec = execution_control
        spent = {self.prior_plan["runId"]}
        ec.validate_order6_real_plan(self.plan, self.registration, self.prior_plan, spent)
        for delta in (
            {"cookiePathSha256": "f" * 64},
            {"cookieBinding": {**self.plan["cookieBinding"], "fileIdentity": {}}},
            {"egressPolicy": "different"},
            {"browserPath": "/invalid"},
            {"runId": self.prior_plan["runId"]},
            {"cookiePath": "/not-allowed"},
        ):
            with self.subTest(keys=tuple(delta)), self.assertRaisesRegex(ValueError, "real plan"):
                ec.validate_order6_real_plan({**self.plan, **delta}, self.registration, self.prior_plan, spent)
        with self.assertRaisesRegex(ValueError, "outside the launch window"):
            ec.validate_order6_real_plan({**self.plan, "deadlineUtc": "2030-01-01T00:15:01Z"},
                                         self.registration, self.prior_plan, spent)
        pins = {**self.plan["sourcePins"], "apps/chrome-extension/chrome-mv3-unpacked/manifest.json": "a" * 64}
        with self.assertRaisesRegex(ValueError, "approved predecessor delta"):
            ec.validate_order6_real_plan({**self.plan, "sourcePins": pins}, self.registration, self.prior_plan, spent)

    def test_admission_binds_public_history_and_review_and_denies_open_ui_or_retry(self):
        ec = execution_control
        actual_reader = ec.read_order6_record

        def read_fixture(root, ref, path, maximum):
            if ref == self.plan_ref and path == self.plan_ref["path"]:
                return self.plan
            if ref == self.review_ref and path == self.review_ref["path"]:
                return self.review
            return actual_reader(root, ref, path, maximum)

        with patch.object(ec, "read_order6_record", side_effect=read_fixture), \
             patch.object(ec, "require_unused_order6_debit"), \
             patch.object(ec, "validate_order6_source_closure") as source_closure:
            ec.validate(self.control)
            source_closure.assert_called_once_with(self.plan["sourcePins"], ROOT)
            for field, value in (("visibleActionAllowed", True), ("retryBudget", 1), ("reserveBudget", 1),
                                 ("browserMaximum", True), ("cookieReadsMaximum", 2)):
                with self.subTest(field=field), self.assertRaisesRegex(ValueError, "authority invalid"):
                    ec.validate({**self.control, "nextClaudeCodeGate": {**self.gate, field: value}})
            with self.assertRaisesRegex(ValueError, "exact gate"):
                ec.validate({**self.control, "nextClaudeCodeGate": {
                    **self.gate, ec.ORDER6_LOCAL_REF_KEYS[0]: self.plan_ref}})
            for field in ("order6SharedEgressOfflineCloseout", "order6RuntimeReadyQualificationCloseout"):
                with self.subTest(field=field), self.assertRaisesRegex(ValueError, "lost"):
                    ec.validate({**self.control, field: None})
            self.review["plan"] = self.prior_plan["registration"]
            with self.assertRaisesRegex(ValueError, "independent review invalid"):
                ec.validate(self.control)

    def test_refuses_occupied_debit_or_closed_operation(self):
        ec = execution_control
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            ec.require_unused_order6_debit({}, root, ec.ORDER6_REAL_PREFIX, ec.ORDER6_REAL_CLOSEOUT_KEY)
            with self.assertRaisesRegex(ValueError, "already closed"):
                ec.require_unused_order6_debit({ec.ORDER6_REAL_CLOSEOUT_KEY: {}}, root,
                                               ec.ORDER6_REAL_PREFIX, ec.ORDER6_REAL_CLOSEOUT_KEY)
            debit = root / f"{ec.ORDER6_REAL_PREFIX}-debit.json"
            debit.parent.mkdir(parents=True)
            debit.symlink_to("absent")
            with self.assertRaisesRegex(ValueError, "already occupied"):
                ec.require_unused_order6_debit({}, root, ec.ORDER6_REAL_PREFIX, ec.ORDER6_REAL_CLOSEOUT_KEY)
            debit.unlink()
            debit.write_bytes((ROOT / self.registration["syntheticPredecessorDebit"]["path"]).read_bytes())
            with self.assertRaisesRegex(ValueError, "already occupied"):
                ec.require_unused_order6_debit({}, root, ec.ORDER6_REAL_PREFIX, ec.ORDER6_REAL_CLOSEOUT_KEY)

    def test_packet_must_mirror_exact_refs_and_effect_budget(self):
        ec = execution_control
        packet = json.loads((stage_packet.DEFAULT_PACKET / "stage-control.json").read_bytes())
        for key, *_ in (*ec.V108_OFFLINE_PROFILES, *ec.V109_OFFLINE_PROFILES):
            packet.pop(key, None)
        for key in ("correctionScope", "correctionScopeSha256", "userDecisionPath", "userDecisionSha256",
                    "allowedHarnessFiles", "allowedTestFiles", "allowedProductFiles", "allowedGovernanceFiles",
                    "browserQualificationAdmission"):
            packet.pop(key, None)
        packet.update({
            "status": ec.ORDER6_REAL_STATUS, "coordinate": self.control["coordinate"], "contractPolicy": "none",
            **{key: self.gate[key] for key in (*ec.ORDER6_REAL_DISABLED_FLAGS, *ec.ORDER6_REAL_REF_KEYS,
                                              "consumedOperation", "spentOperationPlanSha256", "entrypoint")},
            **{key: self.control[key] for key in ec.ORDER6_REAL_HISTORY_KEYS},
            "previewOperationBudget": ec.order6_real_effect_budget(),
        })
        with patch.object(stage_packet, "read_standing_projection", return_value=self.control), \
             patch.object(stage_packet, "validate_execution_control"):
            stage_packet.validate_control(packet, stage_packet.DEFAULT_PACKET)
            for delta in (
                {ec.ORDER6_REAL_REF_KEYS[1]: self.plan_ref},
                {"previewOperationBudget": {**packet["previewOperationBudget"], "reserveBudget": 1}},
                {"previewOperationBudget": {**packet["previewOperationBudget"], "browserMaximum": True}},
                {"order6RuntimeReadyQualificationCloseout": None},
                {"visibleActionAllowed": True},
            ):
                with self.subTest(keys=tuple(delta)), self.assertRaisesRegex(ValueError, "packet plan"):
                    stage_packet.validate_control({**packet, **delta}, stage_packet.DEFAULT_PACKET)

    def test_bound_reader_rejects_digest_size_and_duplicate_keys(self):
        ec = execution_control
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            path = f"{ec.ORDER6_REAL_PREFIX}-plan.json"
            file = root / path
            file.parent.mkdir(parents=True)
            raw = b'{"runId":"fixture"}'
            file.write_bytes(raw)
            ref = {"path": path, "sha256": hashlib.sha256(raw).hexdigest()}
            self.assertEqual(ec.read_order6_record(root, ref, path, 4096), {"runId": "fixture"})
            with self.assertRaisesRegex(ValueError, "size or digest"):
                ec.read_order6_record(root, ref, path, len(raw) - 1)
            with self.assertRaisesRegex(ValueError, "size or digest"):
                ec.read_order6_record(root, {**ref, "sha256": "0" * 64}, path, 4096)
            raw = b'{"runId":"fixture","runId":"other"}'
            file.write_bytes(raw)
            with self.assertRaisesRegex(ValueError, "duplicate"):
                ec.read_order6_record(root, {**ref, "sha256": hashlib.sha256(raw).hexdigest()}, path, 4096)

    def test_public_identity_successor_binds_spent_real_history_and_new_refs(self):
        ec = execution_control
        reg_ref = ec.ORDER6_IDENTITY_REGISTRATION
        registration = ec.read_order6_record(ROOT, reg_ref, reg_ref["path"], 16 * 1024)
        prior = registration["realPredecessorCloseout"]
        self.control[ec.ORDER6_REAL_CLOSEOUT_KEY] = prior
        prior_plan = ec.read_order6_record(ROOT, prior["plan"], prior["plan"]["path"], 256 * 1024)
        node = "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"
        self.plan.update(registration=reg_ref, sourcePins={**prior_plan["sourcePins"], node: "8" * 64})
        self.gate["id"] = ec.ORDER6_IDENTITY_GATE_ID
        for key in ec.ORDER6_REAL_REF_KEYS:
            self.gate.pop(key)
        self.plan_ref["path"] = f"{ec.ORDER6_IDENTITY_PREFIX}-plan.json"
        self.review_ref["path"] = f"{ec.ORDER6_IDENTITY_PREFIX}-review.json"
        self.gate.update(zip(ec.ORDER6_IDENTITY_REF_KEYS, (self.plan_ref, self.review_ref)))
        actual_reader = ec.read_order6_record

        def read_fixture(root, ref, path, maximum):
            if ref == self.plan_ref and path == self.plan_ref["path"]:
                return self.plan
            if ref == self.review_ref and path == self.review_ref["path"]:
                return self.review
            return actual_reader(root, ref, path, maximum)

        debit_guard = ec.require_unused_order6_debit
        with tempfile.TemporaryDirectory() as directory, \
             patch.object(ec, "read_order6_record", side_effect=read_fixture), \
             patch.object(ec, "require_unused_order6_debit",
                          side_effect=lambda data, root, prefix, key: debit_guard(data, Path(directory), prefix, key)), \
             patch.object(ec, "validate_order6_source_closure"):
            ec.validate(self.control)
            with self.assertRaisesRegex(ValueError, "lost the spent real closeout"):
                ec.validate({**self.control, ec.ORDER6_REAL_CLOSEOUT_KEY: None})
            with self.assertRaisesRegex(ValueError, "already closed"):
                ec.validate({**self.control, ec.ORDER6_IDENTITY_CLOSEOUT_KEY: ec.ORDER6_IDENTITY_CLOSEOUT})
            with self.assertRaisesRegex(ValueError, "requires its exact gate"):
                ec.validate({**self.control, "nextClaudeCodeGate": {
                    **self.gate, ec.ORDER6_REAL_REF_KEYS[0]: self.plan_ref}})
            with patch.dict(self.plan, runId=prior["runId"]), self.assertRaisesRegex(ValueError, "real plan"):
                ec.validate(self.control)
            with patch.dict(self.plan, sourcePins=prior_plan["sourcePins"]), \
                 self.assertRaisesRegex(ValueError, "unchanged real diagnostic"):
                ec.validate(self.control)
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            debit = root / f"{ec.ORDER6_IDENTITY_PREFIX}-debit.json"
            debit.parent.mkdir(parents=True)
            debit.symlink_to("absent")
            with self.assertRaisesRegex(ValueError, "debit path is already occupied"):
                ec.require_unused_order6_debit({}, root, ec.ORDER6_IDENTITY_PREFIX, ec.ORDER6_IDENTITY_CLOSEOUT_KEY)
        packet = {
            "status": ec.ORDER6_REAL_STATUS, "coordinate": self.control["coordinate"], "contractPolicy": "none",
            **{key: self.gate[key] for key in (*ec.ORDER6_REAL_DISABLED_FLAGS, *ec.ORDER6_IDENTITY_REF_KEYS,
                                              "consumedOperation", "spentOperationPlanSha256", "entrypoint")},
            **{key: self.control[key] for key in (*ec.ORDER6_REAL_HISTORY_KEYS, ec.ORDER6_REAL_CLOSEOUT_KEY)},
            "previewOperationBudget": ec.order6_real_effect_budget(),
        }
        stage_packet.validate_order6_real_projection(packet, self.control)
        for delta in ({ec.ORDER6_REAL_CLOSEOUT_KEY: None}, {ec.ORDER6_REAL_REF_KEYS[0]: self.plan_ref}):
            with self.subTest(keys=tuple(delta)), self.assertRaisesRegex(ValueError, "packet plan"):
                stage_packet.validate_order6_real_projection({**packet, **delta}, self.control)

    def test_public_identity_closeout_pins_history_and_all_zero_effects(self):
        ec = execution_control
        closed = {ec.ORDER6_IDENTITY_CLOSEOUT_KEY: ec.ORDER6_IDENTITY_CLOSEOUT}
        gate = {
            "id": ec.ORDER6_IDENTITY_CLOSEOUT_GATE_ID, "status": "offline_design_required",
            **dict.fromkeys(ec.V99_B_EFFECT_KEYS, 0),
        }
        ec.validate_order6_identity_closeout(closed, gate, ROOT)
        with self.assertRaisesRegex(ValueError, "spent closeout invalid"):
            ec.validate_order6_identity_closeout({}, gate, ROOT)
        with self.assertRaisesRegex(ValueError, "offline with zero effects"):
            ec.validate_order6_identity_closeout(closed, {**gate, "publicMetadataRequestsMaximum": 1}, ROOT)


class PostV108SuccessorOfflineScopeTests(unittest.TestCase):
    """The ordinal-45 successor registration is an offline scope, never an admission."""

    @classmethod
    def setUpClass(cls) -> None:
        cls.control = json.loads(CONTROL.read_text(encoding="utf-8"))

    def assert_refused(self, control=None, gate=None, message=None) -> None:
        candidate = copy.deepcopy(control if control is not None else self.control)
        gate_row = copy.deepcopy(gate if gate is not None else self.control["nextClaudeCodeGate"])
        with self.assertRaises(ValueError) as caught:
            validate_stage_c_scoped_correction(candidate, gate_row, ROOT)
        if message is not None:
            self.assertRegex(str(caught.exception), message)

    def test_successor_scope_accepts_the_live_control_and_binds_the_executable_closure(self) -> None:
        control = copy.deepcopy(self.control)
        gate = control["nextClaudeCodeGate"]
        # The successor registration is carried only while its own offline gate
        # is the next gate; after the gate advances this projection is gone.
        if gate.get("id") != execution_control.V108_SUCCESSOR_GATE_ID:
            return
        validate_stage_c_scoped_correction(control, gate, ROOT)
        self.assertEqual(gate["id"], execution_control.V108_SUCCESSOR_GATE_ID)
        self.assertEqual(gate["owner"], "ClaudeCode")
        self.assertEqual(gate["status"], "offline_scoped_correction")
        self.assertEqual(gate["correctionScope"], execution_control.V108_COMBINED_SCOPE["path"])
        self.assertEqual(control[execution_control.V108_SUCCESSOR_OFFLINE_KEY], execution_control.V108_SUCCESSOR_REGISTRATION)
        self.assertEqual(control["postV108OperatorRoleMigration"], execution_control.V108_OPERATOR_MIGRATION)
        self.assertEqual(control["v108StrictQualification"], execution_control.V108_STRICT_QUALIFICATION)
        self.assertEqual(control["v107StrictQualification"], execution_control.V108_STRICT_QUALIFICATION)
        self.assertIs(control["currentAuthorization"]["consumed"], True)
        for key in execution_control.V99_B_EFFECT_KEYS:
            self.assertEqual(gate[key], 0, key)
        for key in execution_control.V108_OFFLINE_ACTIVE_FIELDS:
            self.assertNotIn(key, gate)
        self.assertNotIn("postV108StaticAdmission", gate)
        self.assertNotIn("postV108StaticAdmission", control)
        registration = json.loads((ROOT / execution_control.V108_SUCCESSOR_REGISTRATION["path"]).read_bytes())
        self.assertEqual(registration["operatorRole"], execution_control.V108_OPERATOR_ROLE)
        self.assertEqual(registration["externalActionsMaximum"], 0)
        self.assertIs(registration["activatesAnyOperation"], False)
        self.assertIs(registration["productSourceChangesAllowed"], False)
        self.assertEqual(registration["allowedHarnessFiles"], list(execution_control.V108_HARNESS_FILES))
        self.assertEqual(registration["allowedTestFiles"], list(execution_control.V108_TEST_FILES))

    def test_successor_scope_refuses_registration_and_predecessor_drift(self) -> None:
        if self.control["nextClaudeCodeGate"].get("id") != execution_control.V108_SUCCESSOR_GATE_ID:
            return
        def drop_registration(control):
            control.pop(execution_control.V108_SUCCESSOR_OFFLINE_KEY)

        def drift_registration(control):
            control[execution_control.V108_SUCCESSOR_OFFLINE_KEY]["sha256"] = "0" * 64

        def drift_closeout(control):
            control["v108PreviewCloseout"] = {**execution_control.V108_CLOSEOUT, "sha256": "0" * 64}

        def drift_migration(control):
            control["postV108OperatorRoleMigration"] = {**execution_control.V108_OPERATOR_MIGRATION, "sha256": "0" * 64}

        def drift_strict_qualification(control):
            control["v108StrictQualification"] = {**execution_control.V108_STRICT_QUALIFICATION, "sha256": "0" * 64}

        def drift_strict_reuse(control):
            control["v107StrictQualification"] = {**execution_control.V108_STRICT_QUALIFICATION, "sha256": "0" * 64}

        def revive_authorization(control):
            control["currentAuthorization"]["consumed"] = False

        def activate_static_admission(control):
            control["postV108StaticAdmission"] = {"path": "elsewhere.json", "sha256": "0" * 64}

        def drift_pin_proof(control):
            control["v108SnapshotPinProof"] = {**control["v108SnapshotPinProof"], "sha256": "0" * 64}

        for label, mutate in (
            ("registration removed", drop_registration),
            ("registration digest drift", drift_registration),
            ("predecessor closeout drift", drift_closeout),
            ("operator migration drift", drift_migration),
            ("strict qualification drift", drift_strict_qualification),
            ("strict qualification reuse drift", drift_strict_reuse),
            ("authorization revived", revive_authorization),
            ("static admission activated", activate_static_admission),
            ("pin proof digest drift", drift_pin_proof),
        ):
            with self.subTest(mutation=label):
                control = copy.deepcopy(self.control)
                mutate(control)
                self.assert_refused(control=control)

    def test_successor_scope_refuses_write_scope_and_effect_boundary_drift(self) -> None:
        for label, field, value in (
            ("owner drift", "owner", "Codex"),
            ("gate id drift", "id", "STAGE-C-OTHER-SCOPE"),
            ("product file added", "allowedProductFiles", ["apps/chrome-extension/entrypoints/sidepanel/main.tsx"]),
            ("product source changes", "productSourceChangesAllowed", True),
            ("harness changes refused", "harnessSourceChangesAllowed", False),
            ("test changes refused", "testFixtureChangesAllowed", False),
            ("scope digest drift", "correctionScopeSha256", "0" * 64),
            ("decision digest drift", "userDecisionSha256", "0" * 64),
            ("entrypoint drift", "entrypoint", "scripts/stage_b_b5_3/run_one_bvid.mjs"),
            ("governance files drift", "allowedGovernanceFiles", []),
            ("provider budget", "providerRequestsMaximum", 1),
            ("graph budget", "graphRequestsMaximum", 1),
            ("cookie budget", "cookieReadsMaximum", 1),
            ("browser budget", "browserMaximum", 1),
            ("runtime budget", "runtimeMaximum", 1),
            ("metadata budget", "publicMetadataRequestsMaximum", 1),
            ("retry budget", "retryBudget", 1),
            ("visible action", "visibleActionAllowed", True),
            ("semantic review", "semanticReviewAllowed", True),
            ("full gates", "fullGatesAllowed", True),
            ("installation", "installationAllowed", True),
            ("private tool", "privateToolImplementationAllowed", True),
            ("automatic takeover", "automaticTakeoverAllowed", True),
            ("dispatch allowed", "claudeDispatchAllowed", True),
        ):
            with self.subTest(mutation=label):
                gate = copy.deepcopy(self.control["nextClaudeCodeGate"])
                gate[field] = value
                self.assert_refused(gate=gate)
        gate = copy.deepcopy(self.control["nextClaudeCodeGate"])
        gate["postV108StaticAdmission"] = {"path": "elsewhere.json", "sha256": "0" * 64}
        self.assert_refused(gate=gate)

    def test_execution_pin_proof_refuses_a_drifted_executable_closure(self) -> None:
        proof = json.loads((ROOT / execution_control.V108_SNAPSHOT_PIN_PROOF_PATH).read_bytes())

        def bound(path, digest, label):
            raw = (ROOT / path).read_bytes()
            self.assertEqual(hashlib.sha256(raw).hexdigest(), digest, label)
            return raw

        def reader(ref, label):
            return read_v79_record(ref, label, bound)

        # The live proof still matches the current executable closure.
        execution_control.validate_v109_successor_pin_proof(copy.deepcopy(self.control), reader, ROOT)
        for label, drifted in (
            ("execution digest drift", {**proof, "executionPinsSha256": "0" * 64}),
            ("source count drift", {**proof, "sourcePinCount": 63}),
            ("live action claimed", {**proof, "liveActions": True}),
            ("closure unresolved", {**proof, "closureUnresolved": 1}),
        ):
            with self.subTest(drift=label):
                def drifted_reader(ref, inner_label, drifted=drifted):
                    if ref["path"] == execution_control.V108_SNAPSHOT_PIN_PROOF_PATH:
                        return drifted
                    return json.loads((ROOT / ref["path"]).read_bytes())

                with self.assertRaises(ValueError):
                    execution_control.validate_v109_successor_pin_proof(copy.deepcopy(self.control), drifted_reader, ROOT)

    def test_execution_pin_proof_binds_this_generation_build_review_and_its_reproduction(self) -> None:
        proof = json.loads((ROOT / execution_control.V108_SNAPSHOT_PIN_PROOF_PATH).read_bytes())
        self.assertIn("buildReview", proof)
        review_ref = proof["buildReview"]
        self.assertEqual(set(review_ref), {"path", "sha256"})
        raw = (ROOT / review_ref["path"]).read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), review_ref["sha256"])
        review = json.loads(raw)
        build = review["build"]
        reproduction = build["rebuildReproduction"]
        self.assertEqual(review["schemaVersion"], "navia-hpreview-v108-build-review/v1")
        self.assertEqual(review["scope"], execution_control.V108_COMBINED_APPROVAL)
        self.assertIs(review["independent"], True)
        self.assertEqual(review["result"], "OFFLINE_BUILD_READY")
        self.assertIs(review["liveActions"], False)
        self.assertIs(reproduction["reproduced"], True)
        self.assertEqual(reproduction["rebuiltFileCount"], build["extensionFileCount"])
        self.assertEqual(reproduction["rebuiltManifestSha256"], build["extensionManifestSha256"])
        self.assertEqual(reproduction["rebuiltBackgroundJsSha256"], build["backgroundJsSha256"])
        self.assertEqual(proof["extensionFileCount"], build["extensionFileCount"])
        self.assertEqual(proof["extensionManifestSha256"], build["extensionManifestSha256"])
        self.assertEqual(proof["backgroundJsSha256"], build["backgroundJsSha256"])
        # The successor binds its own build record, never the frozen V108 one.
        self.assertNotEqual(review_ref, execution_control.V108_BUILD_REVIEW)
        # Every reviewed source is pinned at the bytes it has right now.
        for path, pin in review["sourcePins"].items():
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), pin, path)

    def test_execution_pin_proof_refuses_a_missing_or_unreproduced_build_review(self) -> None:
        proof = json.loads((ROOT / execution_control.V108_SNAPSHOT_PIN_PROOF_PATH).read_bytes())
        review_path = proof["buildReview"]["path"]

        def drifted_proof_reader(drifted):
            def reader(ref, label):
                if ref["path"] == execution_control.V108_SNAPSHOT_PIN_PROOF_PATH:
                    return drifted
                return json.loads((ROOT / ref["path"]).read_bytes())
            return reader

        without = {key: value for key, value in proof.items() if key != "buildReview"}
        malformed = {**proof, "buildReview": {"path": review_path}}
        for label, drifted in (("build review removed", without),
                               ("build review malformed", malformed)):
            with self.subTest(drift=label), self.assertRaises(ValueError):
                execution_control.validate_v109_successor_pin_proof(
                    copy.deepcopy(self.control), drifted_proof_reader(drifted), ROOT)

        # A build review whose reproduction does not reproduce its own build is
        # refused even when its bytes are otherwise well formed.
        broken = json.loads((ROOT / review_path).read_bytes())
        broken["build"]["rebuildReproduction"]["rebuiltManifestSha256"] = "1" * 64

        def broken_reader(ref, label):
            if ref["path"] == review_path:
                return broken
            return json.loads((ROOT / ref["path"]).read_bytes())

        with self.assertRaises(ValueError):
            execution_control.validate_v109_successor_pin_proof(
                copy.deepcopy(self.control), broken_reader, ROOT)

        # A build review whose source pin no longer matches the bytes on disk
        # is refused, and the frozen V108 build review is never this
        # generation's own review.
        drifted = json.loads((ROOT / review_path).read_bytes())
        drifted["sourcePins"][sorted(drifted["sourcePins"])[0]] = "2" * 64

        def drifted_reader(ref, label):
            if ref["path"] == review_path:
                return drifted
            return json.loads((ROOT / ref["path"]).read_bytes())

        with self.assertRaises(ValueError):
            execution_control.validate_v109_successor_pin_proof(
                copy.deepcopy(self.control), drifted_reader, ROOT)

        frozen = {**proof, "buildReview": dict(execution_control.V108_BUILD_REVIEW)}

        def frozen_reader(ref, label):
            if ref["path"] == execution_control.V108_SNAPSHOT_PIN_PROOF_PATH:
                return frozen
            return json.loads((ROOT / ref["path"]).read_bytes())

        with self.assertRaises(ValueError):
            execution_control.validate_v109_successor_pin_proof(
                copy.deepcopy(self.control), frozen_reader, ROOT)

    def test_inherited_order6_sources_keep_their_closed_pin_and_their_current_bytes(self) -> None:
        inherited = json.loads(
            (ROOT / execution_control.V108_INHERITED_SOURCE_PLAN["path"]).read_bytes())["sourcePins"]
        freeze = json.loads(
            (ROOT / execution_control.V108_SOURCE_FREEZE["path"]).read_bytes())["sourcePins"]
        for path in execution_control.V108_INHERITED_SOURCE_PATHS:
            self.assertIn(path, inherited, path)
            self.assertEqual(hashlib.sha256((ROOT / path).read_bytes()).hexdigest(), inherited[path], path)
            # The inherited sources really did move: the frozen V108 closure
            # still pins their previous bytes, which is why the successor
            # scope exempts exactly these two paths.
            self.assertIn(path, freeze, path)
            self.assertNotEqual(freeze[path], inherited[path], path)

    def test_inherited_order6_sources_are_the_only_exemption(self) -> None:
        inherited = json.loads(
            (ROOT / execution_control.V108_INHERITED_SOURCE_PLAN["path"]).read_bytes())["sourcePins"]
        freeze = json.loads(
            (ROOT / execution_control.V108_SOURCE_FREEZE["path"]).read_bytes())["sourcePins"]
        drifted = {path for path, digest in freeze.items()
                   if path in inherited and inherited[path] != digest}
        self.assertEqual(drifted, set(execution_control.V108_INHERITED_SOURCE_PATHS))

    def test_gate_owner_accepts_claude_code_only_while_the_scope_review_is_bound(self) -> None:
        control = copy.deepcopy(self.control)
        gate = control["nextClaudeCodeGate"]
        self.assertEqual(gate["owner"], "ClaudeCode")
        self.assertTrue(execution_control.gate_owner_is_bound(control, gate, ROOT))
        # An unbound scope review drops the migrated owner back to no acceptance.
        drifted = copy.deepcopy(control)
        drifted["postV108OperatorRoleMigrationReview"] = {
            **control["postV108OperatorRoleMigrationReview"], "sha256": "0" * 64}
        self.assertFalse(execution_control.gate_owner_is_bound(drifted, drifted["nextClaudeCodeGate"], ROOT))
        # The legacy owner stays accepted without any migration binding.
        legacy = copy.deepcopy(control)
        legacy["nextClaudeCodeGate"]["owner"] = "Codex"
        self.assertTrue(execution_control.gate_owner_is_bound(legacy, legacy["nextClaudeCodeGate"], ROOT))


class LegacyLineageDriftTests(unittest.TestCase):
    """Classify the eight historical-line failures this suite carries.

    Those failures are one causal class. Each of them re-verifies a frozen
    record's pin against the current tree, and the accepted V3-5.10 line has
    legitimately advanced the files those records name:

    * "cancellation preview closeout digest drift" (3 tests) - the frozen V72
      cancellation manifest pins scripts/stage_b_b5_3/lib/preview_closeout.mjs
      at the bytes it had when the cancellation delta was authored.
    * "qualification fixture source drift" (2 tests) - the frozen 2026-12-01
      independent fixture review pins
      services/local-runtime/tests/binding_acquisition_fixture.py.
    * "post-V96 reviewed v8 Runtime material ... drift" (3 tests) - the frozen
      V96 node-row offline closeout pins concept_graph.py and
      concept_graph_contracts.py.

    The records stay frozen and the governance validator keeps refusing the
    drifted historical pins, which is the expected negative case of the
    successor workcard (section 6, negative case 4: a source pin that no longer
    matches the tree must refuse the plan). The current bytes are witnessed by
    the current generation instead. This test proves that classification so it
    cannot drift unnoticed; it does not turn the eight failures into passes.
    """

    HISTORICAL_PINS = (
        ("scripts/stage_b_b5_3/lib/preview_closeout.mjs",
         "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v72-cancellation-offline.sha256"),
        ("services/local-runtime/tests/binding_acquisition_fixture.py",
         "docs/active/project/design/gc-stage-c-visual-workspace/242-test-isolation-source-ready-corrective-2026-12-01.json"),
        ("services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py",
         "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v96-node-rows-offline-closeout.json"),
        ("services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph_contracts.py",
         "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v96-node-rows-offline-closeout.json"),
    )

    @classmethod
    def setUpClass(cls) -> None:
        cls.control = json.loads(CONTROL.read_text(encoding="utf-8"))

    def read_bound(self, ref: dict) -> dict:
        raw = (ROOT / ref["path"]).read_bytes()
        self.assertEqual(hashlib.sha256(raw).hexdigest(), ref["sha256"], ref["path"])
        return json.loads(raw)

    def historical_pin(self, path: str) -> str:
        manifest = ROOT / ("docs/active/project/design/gc-stage-c-visual-workspace/"
                           "242-hpreview-v72-cancellation-offline.sha256")
        for line in manifest.read_text(encoding="utf-8").splitlines():
            digest, separator, name = line.partition("  ")
            if separator and name == path:
                return digest
        for record in ("242-test-isolation-source-ready-corrective-2026-12-01.json",
                       "242-hpreview-post-v96-node-rows-offline-closeout.json"):
            data = json.loads((ROOT / "docs/active/project/design/gc-stage-c-visual-workspace" / record).read_bytes())
            pins = data.get("fixturePins") or data.get("reviewedSourcePins") or {}
            if path in pins:
                return pins[path]
        raise AssertionError("no frozen historical record names " + path)

    def current_generation_pins(self) -> tuple:
        """The digest-bound chain that witnesses the current bytes.

        execution control -> V108 closeout -> source freeze -> V108 intent ->
        V108 build review.
        """
        closeout = self.read_bound(self.control["v108PreviewCloseout"])
        freeze = self.read_bound(closeout["sourceFreeze"])
        intent = self.read_bound(freeze["refreshBasis"]["postV79Admission"])
        review = self.read_bound(intent["buildReview"])
        return freeze["sourcePins"], review["sourcePins"]

    def test_every_drifted_historical_pin_is_witnessed_by_the_current_generation(self) -> None:
        freeze_pins, review_pins = self.current_generation_pins()
        for path, record in self.HISTORICAL_PINS:
            with self.subTest(path=path, record=record):
                historical = self.historical_pin(path)
                self.assertRegex(historical, r"^[0-9a-f]{64}$")
                current = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()
                if historical == current:
                    continue
                witness = freeze_pins.get(path) or review_pins.get(path)
                self.assertIsNotNone(witness, path + " has no current-generation witness")
                self.assertEqual(witness, current, path + " is not witnessed at its current bytes")

    def test_the_drifted_historical_pins_still_name_the_frozen_records(self) -> None:
        """The frozen records keep naming the historical bytes; only the tree moved."""
        freeze_pins, review_pins = self.current_generation_pins()
        drifted = 0
        for path, _record in self.HISTORICAL_PINS:
            current = hashlib.sha256((ROOT / path).read_bytes()).hexdigest()
            if self.historical_pin(path) != current:
                drifted += 1
        self.assertEqual(drifted, len(self.HISTORICAL_PINS))
        self.assertEqual(
            freeze_pins["scripts/stage_b_b5_3/lib/preview_closeout.mjs"],
            hashlib.sha256((ROOT / "scripts/stage_b_b5_3/lib/preview_closeout.mjs").read_bytes()).hexdigest())
        self.assertEqual(
            review_pins["services/local-runtime/tests/binding_acquisition_fixture.py"],
            hashlib.sha256((ROOT / "services/local-runtime/tests/binding_acquisition_fixture.py").read_bytes()).hexdigest())


if __name__ == "__main__":
    unittest.main()
