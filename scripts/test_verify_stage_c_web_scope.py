"""The offline webpage scope cannot authorize a live or contract-changing run."""

import copy
import hashlib
import json
import tempfile
import unittest
from pathlib import Path

import verify_v3_execution_control as control


class WebSourceReturnScopeTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(control.CONTROL.read_text())
        self.gate = copy.deepcopy(self.data["nextClaudeCodeGate"])
        relative = "docs/active/project/design/gc-stage-c-visual-workspace/242-full-media-offline-scope.json"
        self.gate.update(implementationProfile="stage_c_media_preview_integration_v1",
                         implementationScopeManifest=relative,
                         implementationScopeManifestSha256=hashlib.sha256((control.ROOT / relative).read_bytes()).hexdigest(),
                         fullGatesAllowed=False, claudeDispatchAllowed=False)

    def test_current_offline_gate_is_accepted(self):
        control.validate(self.data)

    def test_dispatch_hold_preserves_exact_bounded_preview_budget(self):
        self.data["nextClaudeCodeGate"]["claudeDispatchAllowed"] = False
        control.validate(self.data)
        self.data["nextClaudeCodeGate"]["providerRequestsMaximum"] += 1
        with self.assertRaisesRegex(ValueError, "scoped correction external-action or contract boundary invalid"):
            control.validate(self.data)

    def test_scope_digest_mismatch_is_refused(self):
        self.gate["implementationScopeManifestSha256"] = "0" * 64
        with self.assertRaisesRegex(ValueError, "scope drift"):
            control.validate_stage_c_web_scope(self.data, self.gate, control.ROOT)

    def test_stage_expansion_is_refused(self):
        self.data["coordinate"]["stage"] = "Stage D"
        with self.assertRaisesRegex(ValueError, "remain in Stage C"):
            control.validate_stage_c_web_scope(self.data, self.gate, control.ROOT)

    def test_media_profile_cannot_consume_web_scope(self):
        self.gate["implementationProfile"] = "stage_c_media_preview_integration_v1"
        self.gate["implementationScopeManifest"] = "docs/active/project/design/gc-stage-c-visual-workspace/242-web-source-return-offline-scope.json"
        with self.assertRaisesRegex(ValueError, "scope is missing"):
            control.validate_stage_c_web_scope(self.data, self.gate, control.ROOT)

    def test_full_gates_are_refused(self):
        self.gate["fullGatesAllowed"] = True
        with self.assertRaisesRegex(ValueError, "permissions invalid"):
            control.validate_stage_c_web_scope(self.data, self.gate, control.ROOT)

    def test_rehashed_live_contract_or_budget_expansion_is_refused(self):
        relative = self.gate["implementationScopeManifest"]
        original = json.loads((control.ROOT / relative).read_text())
        for field, value in (("liveAllowed", True), ("contractChangeAllowed", True),
                             ("providerRequestsMaximum", 1), ("graphRequestsMaximum", 1),
                             ("cookieReadsMaximum", 1), ("mediaTasksMaximum", 1),
                             ("providerRequestsMaximum", False)):
            with self.subTest(field=field, value=value), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                scope = copy.deepcopy(original)
                scope[field] = value
                destination = root / relative
                destination.parent.mkdir(parents=True)
                destination.write_text(json.dumps(scope))
                self.gate["implementationScopeManifestSha256"] = hashlib.sha256(destination.read_bytes()).hexdigest()
                with self.assertRaisesRegex(ValueError, "scope .* invalid"):
                    control.validate_stage_c_web_scope(self.data, self.gate, root)


class OfflineQualificationScopeTest(unittest.TestCase):
    def setUp(self):
        self.data = json.loads(control.CONTROL.read_text())
        relative = "docs/active/project/design/gc-stage-c-visual-workspace/242-consolidated-offline-qualification.json"
        self.gate = dict(kind="offline_qualification", owner="Codex", implementationAllowed=False,
                         productSourceChangesAllowed=False, testFixtureChangesAllowed=False,
                         visibleActionAllowed=False, semanticReviewAllowed=False, claudeDispatchAllowed=False,
                         fullGatesAllowed=True, qualificationManifest=relative,
                         qualificationManifestSha256=hashlib.sha256((control.ROOT / relative).read_bytes()).hexdigest())

    def test_qualification_preserves_frozen_sources_and_spent_authorization(self):
        control.validate_stage_c_offline_qualification(self.data, self.gate, control.ROOT)
        self.data["currentAuthorization"]["consumed"] = False
        with self.assertRaisesRegex(ValueError, "revive"):
            control.validate_stage_c_offline_qualification(self.data, self.gate, control.ROOT)

    def test_qualification_never_grants_implementation_or_visible_actions(self):
        for field in ("implementationAllowed", "visibleActionAllowed", "semanticReviewAllowed", "claudeDispatchAllowed"):
            gate = {**self.gate, field: True}
            with self.subTest(field=field), self.assertRaisesRegex(ValueError, "must forbid"):
                control.validate_stage_c_offline_qualification(self.data, gate, control.ROOT)

    def test_rehashed_external_budget_is_refused(self):
        relative = self.gate["qualificationManifest"]
        original = json.loads((control.ROOT / relative).read_text())
        for field in ("providerRequestsMaximum", "cookieReadsMaximum", "userMediaTasksMaximum", "graphRequestsMaximum"):
            with self.subTest(field=field), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                value = {**original, field: 1}
                destination = root / relative
                destination.parent.mkdir(parents=True)
                destination.write_text(json.dumps(value))
                gate = {**self.gate, "qualificationManifestSha256": hashlib.sha256(destination.read_bytes()).hexdigest()}
                with self.assertRaisesRegex(ValueError, "qualification scope .* invalid"):
                    control.validate_stage_c_offline_qualification(self.data, gate, root)

    def test_exact_test_correction_holds_full_gate_without_granting_product_writes(self):
        relative = "docs/active/project/design/gc-stage-c-visual-workspace/242-qualification-test-isolation-correction.json"
        gate = {**self.gate, "testCorrectionScope": relative,
                "testCorrectionScopeSha256": hashlib.sha256((control.ROOT / relative).read_bytes()).hexdigest(),
                "testFixtureChangesAllowed": True, "productSourceChangesAllowed": False,
                "fullGatesAllowed": False, "qualificationExecutor": "Codex", "claudeDispatchAllowed": False}
        control.validate_stage_c_offline_qualification(self.data, gate, control.ROOT)
        for field in ("fullGatesAllowed", "productSourceChangesAllowed", "visibleActionAllowed"):
            with self.subTest(field=field), self.assertRaises(ValueError):
                control.validate_stage_c_offline_qualification(self.data, {**gate, field: True}, control.ROOT)

    def test_unknown_test_correction_scope_is_refused(self):
        gate = {**self.gate, "fullGatesAllowed": False, "testCorrectionScope": "other.json"}
        with self.assertRaisesRegex(ValueError, "test correction scope invalid"):
            control.validate_stage_c_offline_qualification(self.data, gate, control.ROOT)

    def test_qualification_executor_is_explicit_and_not_a_source_writer(self):
        gate = {**self.gate, "qualificationExecutor": "unknown"}
        with self.assertRaisesRegex(ValueError, "executor invalid"):
            control.validate_stage_c_offline_qualification(self.data, gate, control.ROOT)
        with self.assertRaisesRegex(ValueError, "source and fixture changes"):
            control.validate_stage_c_offline_qualification(self.data, {**self.gate, "testFixtureChangesAllowed": True}, control.ROOT)


if __name__ == "__main__":
    unittest.main()
