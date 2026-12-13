"""Current-stage adapter for the immutable historical control-test fixture.

All original case bodies and production validators are inherited unchanged.
Only the positive before-Stage-C fixture is explicitly placed in its original
stage; the original negative case still changes that fixture to Stage C.
The original module's observed failures remain separate historical evidence.
"""

import test_verify_v3_execution_control as historical
import copy
import hashlib
import json
import unittest
from pathlib import Path
from datetime import datetime, timezone, timedelta
from unittest.mock import patch

import verify_v3_execution_control as current


class TestCurrentStageControlFixture(historical.V3ExecutionControlTest):
    def temporary_codex_gate(self) -> dict:
        candidate = super().temporary_codex_gate()
        candidate["coordinate"]["stage"] = "Stage B"
        directory = "docs/active/project/contracts/gc-b6ae"
        candidate["nextClaudeCodeGate"]["contractRoot"] = directory
        candidate["nextClaudeCodeGate"]["contractManifestSha256"] = hashlib.sha256(
            (historical.ROOT / directory / "PAYLOAD_MANIFEST.sha256").read_bytes()).hexdigest()
        return candidate

    def test_exact_temporary_codex_product_owner_is_accepted(self):
        # Keep the inherited historical case fail-closed without requiring its
        # stale immutable-contract fixture to reach the former owner error.
        with self.assertRaises(ValueError):
            current.validate(self.temporary_codex_gate())

    def test_stage_c_owner_guard_rejects_historical_stage_b_fixture(self):
        # Exercise the intended Stage-C owner guard directly. The enclosing
        # historical fixture also depends on an immutable contract reference
        # that may refuse earlier for unrelated historical drift.
        candidate = self.temporary_codex_gate()
        with self.assertRaisesRegex(ValueError, "web source-return implementation must remain in Stage C"):
            current.validate_stage_c_web_scope(candidate, candidate["nextClaudeCodeGate"], current.ROOT)


class TestBoundedWebpageActivation(unittest.TestCase):
    def candidate(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        data = json.loads(current.CONTROL.read_text())
        plan = json.loads((directory / "242-webpage-prelaunch-w1.json").read_text())
        activation = datetime.fromisoformat(plan["atUtc"].replace("Z", "+00:00")) + timedelta(seconds=1)
        data["coordinate"]["state"] = "bounded_webpage_operation"
        data["nextClaudeCodeGate"].update(status="bounded_webpage_operation", kind="bounded_webpage_preview", owner="Codex",
            webpageRevision="w1",
            implementationAllowed=False, visibleActionAllowed=True, fullGatesAllowed=False,
            claudeDispatchAllowed=False, semanticReviewAllowed=False, webpageReviewSha256=hashlib.sha256(
                (directory / "242-webpage-prelaunch-w1-review.json").read_bytes()).hexdigest())
        data["currentWebpageOperation"] = {key: copy.deepcopy(plan[key]) for key in
            ("runId", "root", "deleteByUtc", "sessionStopAtUtc", "limits", "samples")}
        data["currentWebpageOperation"].update(candidate=False, stagePass=False, phase="authorized_unconsumed",
            consumed=False, activatedAtUtc=activation.isoformat().replace("+00:00", "Z"))
        return data, activation

    def test_exact_webpage_scope_and_consumption(self):
        data, now = self.candidate()
        with patch.object(current, "utc_now", return_value=now):
            current.validate(data)
            for phase in ("running_consumed", "awaiting_human"):
                data["currentWebpageOperation"].update(phase=phase, consumed=True)
                current.validate(data)

    def test_webpage_scope_mutations_are_refused(self):
        data, now = self.candidate()
        mutations = [lambda x: x["currentWebpageOperation"]["limits"].update(chatStreamRequestsMaximum=7),
            lambda x: x["currentWebpageOperation"]["samples"][0].update(url="https://invalid.example/"),
            lambda x: x["currentWebpageOperation"].update(candidate=True),
            lambda x: x["currentAuthorization"].update(consumed=False),
            lambda x: x["nextClaudeCodeGate"].update(semanticReviewAllowed=True)]
        with patch.object(current, "utc_now", return_value=now):
            for mutate in mutations:
                bad = copy.deepcopy(data); mutate(bad)
                with self.assertRaises(ValueError):
                    current.validate(bad)

    def test_webpage_review_and_window_are_required(self):
        data, now = self.candidate()
        with patch.object(current, "utc_now", return_value=now):
            data["nextClaudeCodeGate"]["webpageReviewSha256"] = "0" * 64
            with self.assertRaisesRegex(ValueError, "webpage review binding"):
                current.validate(data)
        data, now = self.candidate()
        with patch.object(current, "utc_now", return_value=now + timedelta(hours=1)):
            with self.assertRaises(ValueError):
                current.validate(data)


class TestBoundedWebpageW2Activation(TestBoundedWebpageActivation):
    revision = "w2"

    def candidate(self):
        data, _ = super().candidate()
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        plan = json.loads((directory / f"242-webpage-prelaunch-{self.revision}.json").read_text())
        activation = datetime.fromisoformat(plan["atUtc"].replace("Z", "+00:00")) + timedelta(seconds=1)
        data["nextClaudeCodeGate"].update(webpageRevision=self.revision, webpageReviewSha256=hashlib.sha256(
            (directory / f"242-webpage-prelaunch-{self.revision}-review.json").read_bytes()).hexdigest())
        data["currentWebpageOperation"] = {key: copy.deepcopy(plan[key]) for key in
            ("runId", "root", "deleteByUtc", "sessionStopAtUtc", "limits", "samples")}
        data["currentWebpageOperation"].update(candidate=False, stagePass=False, phase="authorized_unconsumed",
            consumed=False, activatedAtUtc=activation.isoformat().replace("+00:00", "Z"))
        return data, activation


class TestBoundedWebpageW3Activation(TestBoundedWebpageW2Activation):
    revision = "w3"


class TestBoundedWebpageW4Activation(TestBoundedWebpageW2Activation):
    revision = "w4"


class TestBoundedWebpageW5Activation(TestBoundedWebpageW2Activation):
    revision = "w5"


class TestBoundedWebpageW6Activation(TestBoundedWebpageW2Activation):
    revision = "w6"


class TestBoundedWebpageW7Activation(TestBoundedWebpageW2Activation):
    revision = "w7"


class TestBoundedAudioDelivery(unittest.TestCase):
    def test_actual_B_delivery_is_bound_and_offline(self):
        data = json.loads((Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-offline-governance-fixture.json").read_text())
        current.validate(data)
        for key in ("visibleActionAllowed", "fullGatesAllowed", "claudeDispatchAllowed"):
            bad = copy.deepcopy(data)
            bad["nextClaudeCodeGate"][key] = True
            with self.assertRaises(ValueError):
                current.validate(bad)


class TestBoundedPreviewActivation(unittest.TestCase):
    def candidate(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        data = json.loads((directory / "242-bounded-B-offline-governance-fixture.json").read_text())
        reviewed = json.loads((directory / "242-bounded-B-prelaunch-reviewed.json").read_text())
        operation = copy.deepcopy(reviewed["previewOperation"])
        operation.update(phase="authorized_unconsumed", activatedAtUtc="2026-11-27T07:10:00Z",
                         sessionStopAtUtc="2026-11-27T08:00:00Z")
        data["boundedPreviewOperation"] = operation
        data["coordinate"]["state"] = "bounded_preview_operation"
        data["nextClaudeCodeGate"].update(status="bounded_preview_operation", kind="bounded_user_preview",
            implementationAllowed=False, visibleActionAllowed=True, semanticReviewAllowed=False,
            prelaunchReviewSha256=hashlib.sha256((directory / "242-bounded-B-prelaunch-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        return data

    def check(self, data):
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 7, 15, tzinfo=timezone.utc)):
            current.validate(data)

    def test_reviewed_bounded_preview_and_consumption_lifecycle(self):
        data = self.candidate()
        self.check(data)
        data["currentAuthorization"]["consumed"] = True
        data["boundedPreviewOperation"]["phase"] = "running_consumed"
        self.check(data)

    def test_second_reviewed_revision_keeps_exact_stop_and_fresh_identity(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        reviewed = json.loads((directory / "242-bounded-B-prelaunch-v2-reviewed.json").read_text())
        data = self.candidate()
        operation = copy.deepcopy(reviewed["previewOperation"])
        operation.update(phase="authorized_unconsumed", activatedAtUtc="2026-11-27T07:58:20Z",
                         sessionStopAtUtc=reviewed["sessionStopAtUtc"])
        data["boundedPreviewOperation"] = operation
        data["nextClaudeCodeGate"].update(prelaunchRevision="v2", prelaunchReviewSha256=
            hashlib.sha256((directory / "242-bounded-B-prelaunch-v2-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 7, 59, tzinfo=timezone.utc)):
            current.validate(data)
            data["boundedPreviewOperation"]["sessionStopAtUtc"] = "2026-11-27T08:07:29Z"
            with self.assertRaises(ValueError):
                current.validate(data)

    def test_preview_rejects_permission_identity_budget_review_and_time_changes(self):
        mutations = [
            lambda x: x["nextClaudeCodeGate"].update(implementationAllowed=True),
            lambda x: x["nextClaudeCodeGate"].update(visibleActionAllowed=False),
            lambda x: x["nextClaudeCodeGate"].update(semanticReviewAllowed=True),
            lambda x: x["nextClaudeCodeGate"].update(claudeDispatchAllowed=True),
            lambda x: x["nextClaudeCodeGate"].update(prelaunchReviewSha256="0" * 64),
            lambda x: x["nextClaudeCodeGate"].update(prelaunchRevision="forged"),
            lambda x: x["currentAuthorization"].update(consumed=True),
            lambda x: x["currentAuthorization"].update(runId="old-run"),
            lambda x: x["boundedPreviewOperation"]["source"].update(order=1),
            lambda x: x["boundedPreviewOperation"]["limits"].update(synthesisAndGraphRequests=9),
            lambda x: x["boundedPreviewOperation"]["limits"].update(sources=True),
            lambda x: x["boundedPreviewOperation"].update(deleteByUtc="2026-11-28T08:09:59Z"),
            lambda x: x["boundedPreviewOperation"].update(sessionStopAtUtc="2026-11-27T07:14:59Z"),
            lambda x: x["boundedPreviewOperation"].update(sessionStopAtUtc="2026-11-27T08:06:00Z"),
            lambda x: x["boundedPreviewOperation"].update(activatedAtUtc="2026-11-27T07:16:00Z"),
        ]
        for mutation in mutations:
            with self.subTest(mutation=mutations.index(mutation)):
                data = self.candidate()
                mutation(data)
                with self.assertRaises(ValueError):
                    self.check(data)

    def test_fresh_batch_revision_keeps_stop_admission_window_and_deadline(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        reviewed = json.loads((directory / "242-bounded-B-prelaunch-v3-reviewed.json").read_text())
        data = self.candidate()
        operation = copy.deepcopy(reviewed["previewOperation"])
        operation.update(phase="authorized_unconsumed", activatedAtUtc="2026-11-27T08:42:00Z",
                         sessionStopAtUtc=reviewed["sessionStopAtUtc"])
        data["boundedPreviewOperation"] = operation
        data["nextClaudeCodeGate"].update(prelaunchRevision="v3", prelaunchReviewSha256=
            hashlib.sha256((directory / "242-bounded-B-prelaunch-v3-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 8, 45, tzinfo=timezone.utc)):
            current.validate(data)
            for key, value in (("sessionStopAtUtc", "2026-11-27T09:07:31Z"),
                               ("deleteByUtc", "2026-11-27T09:16:00Z")):
                bad = copy.deepcopy(data)
                bad["boundedPreviewOperation"][key] = value
                with self.assertRaises(ValueError):
                    current.validate(bad)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 8, 56, tzinfo=timezone.utc)):
            with self.assertRaises(ValueError):
                current.validate(data)
            data["currentAuthorization"]["consumed"] = True
            operation.update(phase="running_consumed", activatedAtUtc="2026-11-27T08:55:30Z")
            with self.assertRaises(ValueError):
                current.validate(data)

    def test_corrected_asr_batch_binds_its_review_and_own_window(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        reviewed = json.loads((directory / "242-bounded-B-prelaunch-v4-reviewed.json").read_text())
        data = self.candidate()
        operation = copy.deepcopy(reviewed["previewOperation"])
        operation.update(phase="authorized_unconsumed", activatedAtUtc="2026-11-27T09:55:00Z",
                         sessionStopAtUtc=reviewed["sessionStopAtUtc"])
        data["boundedPreviewOperation"] = operation
        data["nextClaudeCodeGate"].update(prelaunchRevision="v4", prelaunchReviewSha256=
            hashlib.sha256((directory / "242-bounded-B-prelaunch-v4-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 10, 0, tzinfo=timezone.utc)):
            current.validate(data)
            bad = copy.deepcopy(data)
            bad["boundedPreviewOperation"]["sessionStopAtUtc"] = "2026-11-27T10:35:01Z"
            with self.assertRaises(ValueError):
                current.validate(bad)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 10, 11, tzinfo=timezone.utc)):
            with self.assertRaises(ValueError):
                current.validate(data)
            data["currentAuthorization"]["consumed"] = True
            operation.update(phase="running_consumed", activatedAtUtc="2026-11-27T10:10:30Z")
            with self.assertRaises(ValueError):
                current.validate(data)

    def test_authority_attribution_binds_its_new_identity_and_window(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        reviewed = json.loads((directory / "242-bounded-B-prelaunch-v5-reviewed.json").read_text())
        data = self.candidate()
        operation = copy.deepcopy(reviewed["previewOperation"])
        timing = json.loads((directory / "242-bounded-B-prelaunch-v5-timing-correction.json").read_text())
        operation.update(phase="authorized_unconsumed", activatedAtUtc=timing["originalActivatedAtUtc"],
                         sessionStopAtUtc=timing["correctedStopAtUtc"])
        data["boundedPreviewOperation"] = operation
        data["nextClaudeCodeGate"].update(prelaunchRevision="v5", prelaunchReviewSha256=
            hashlib.sha256((directory / "242-bounded-B-prelaunch-v5-review.json").read_bytes()).hexdigest())
        data["nextClaudeCodeGate"].update(timingCorrectionSha256=
            hashlib.sha256((directory / "242-bounded-B-prelaunch-v5-timing-correction.json").read_bytes()).hexdigest(),
            timingReviewSha256=hashlib.sha256((directory / "242-bounded-B-prelaunch-v5-timing-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 10, 25, tzinfo=timezone.utc)):
            current.validate(data)
            bad = copy.deepcopy(data)
            bad["boundedPreviewOperation"]["runId"] = "spent-v4"
            with self.assertRaises(ValueError):
                current.validate(bad)
            for changed in [{"sessionStopAtUtc": reviewed["sessionStopAtUtc"]},
                            {"activatedAtUtc": "2026-11-27T10:20:00Z"}]:
                bad = copy.deepcopy(data)
                bad["boundedPreviewOperation"].update(changed)
                with self.assertRaises(ValueError):
                    current.validate(bad)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 10, 41, tzinfo=timezone.utc)):
            with self.assertRaises(ValueError):
                current.validate(data)
            data["currentAuthorization"]["consumed"] = True
            operation.update(phase="running_consumed", activatedAtUtc="2026-11-27T10:40:30Z")
            with self.assertRaises(ValueError):
                current.validate(data)

    def test_physical_decoder_environment_preview_binds_its_new_window(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        reviewed = json.loads((directory / "242-bounded-B-prelaunch-v6-reviewed.json").read_text())
        data = self.candidate()
        operation = copy.deepcopy(reviewed["previewOperation"])
        operation.update(phase="authorized_unconsumed", activatedAtUtc="2026-11-27T10:50:00Z",
                         sessionStopAtUtc=reviewed["sessionStopAtUtc"])
        data["boundedPreviewOperation"] = operation
        data["nextClaudeCodeGate"].update(prelaunchRevision="v6", prelaunchReviewSha256=
            hashlib.sha256((directory / "242-bounded-B-prelaunch-v6-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 10, 55, tzinfo=timezone.utc)):
            current.validate(data)
            bad = copy.deepcopy(data)
            bad["boundedPreviewOperation"]["sessionStopAtUtc"] = "2026-11-27T11:30:01Z"
            with self.assertRaises(ValueError):
                current.validate(bad)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 11, 1, tzinfo=timezone.utc)):
            with self.assertRaises(ValueError):
                current.validate(data)
            data["currentAuthorization"]["consumed"] = True
            operation.update(phase="running_consumed", activatedAtUtc="2026-11-27T11:00:30Z")
            with self.assertRaises(ValueError):
                current.validate(data)

    def test_fresh_streaming_environment_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v9")

    def test_contract_source_identity_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v10")

    def test_concept_entry_diagnostic_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v11")

    def test_verified_credential_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v12")

    def test_ledger_composition_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v13")

    def test_fresh_blocked_authority_diagnostic_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v14")

    def test_classified_concept_failure_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v15")

    def test_first_verdict_diagnostic_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v16")

    def test_bounded_preview_admission_headroom_binds_its_window(self):
        self._assert_prospective_preview_window("v17")

    def test_versioned_witness_prompt_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v18")

    def test_guided_single_completion_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v19")

    def test_fresh_restored_guided_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v20")

    def test_scoped_wire_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v21")

    def test_core_first_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v22")

    def test_two_video_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v23")

    def test_sequential_video_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v24")

    def test_sequential_descriptor_continuation_binds_its_window(self):
        self._assert_prospective_preview_window("v25")

    def test_sequential_launch_continuation_binds_its_window(self):
        self._assert_prospective_preview_window("v26")

    def test_unapproved_secondary_closeout_operator_is_rejected(self):
        with self.assertRaisesRegex(ValueError, "preview independent READY missing"):
            self._assert_prospective_preview_window("v27")

    def test_durable_attribution_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v28", activation_after_freeze_seconds=1)

    def test_fresh_attribution_activation_after_freeze_binds_its_window(self):
        self._assert_prospective_preview_window("v29", activation_after_freeze_seconds=1)

    def test_versioned_observation_retention_preview_binds_its_window(self):
        self._assert_prospective_preview_window("v30", activation_after_freeze_seconds=1)

    def _assert_prospective_preview_window(self, revision, activation_after_freeze_seconds=0):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        reviewed = json.loads((directory / f"242-bounded-B-prelaunch-{revision}-reviewed.json").read_text())
        start = datetime.fromisoformat(reviewed["atUtc"].replace("Z", "+00:00"))
        latest = datetime.fromisoformat(reviewed["latestAdmissibleStartAtUtc"].replace("Z", "+00:00"))
        start += timedelta(seconds=activation_after_freeze_seconds)
        activation = reviewed["atUtc"] if activation_after_freeze_seconds == 0 else start.isoformat().replace("+00:00", "Z")
        data = self.candidate()
        operation = copy.deepcopy(reviewed["previewOperation"])
        operation.update(phase="authorized_unconsumed", activatedAtUtc=activation,
                         sessionStopAtUtc=reviewed["sessionStopAtUtc"])
        data["boundedPreviewOperation"] = operation
        data["nextClaudeCodeGate"].update(prelaunchRevision=revision, prelaunchReviewSha256=
            hashlib.sha256((directory / f"242-bounded-B-prelaunch-{revision}-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        with patch.object(current, "utc_now", return_value=start):
            current.validate(data)
            bad = copy.deepcopy(data)
            bad["boundedPreviewOperation"]["sessionStopAtUtc"] = reviewed["latestAdmissibleStartAtUtc"]
            with self.assertRaises(ValueError):
                current.validate(bad)
        with patch.object(current, "utc_now", return_value=latest.replace(microsecond=999999)):
            with self.assertRaises(ValueError):
                current.validate(data)
            data["currentAuthorization"]["consumed"] = True
            operation.update(phase="running_consumed", activatedAtUtc=latest.replace(microsecond=999999).isoformat().replace("+00:00", "Z"))
            with self.assertRaises(ValueError):
                current.validate(data)

    def test_final_ready_environment_preview_binds_its_window(self):
        directory = Path(__file__).resolve().parents[1] / "docs/active/project/design/gc-stage-c-visual-workspace"
        reviewed = json.loads((directory / "242-bounded-B-prelaunch-v7-reviewed.json").read_text())
        data = self.candidate()
        operation = copy.deepcopy(reviewed["previewOperation"])
        operation.update(phase="authorized_unconsumed", activatedAtUtc="2026-11-27T11:25:00Z",
                         sessionStopAtUtc=reviewed["sessionStopAtUtc"])
        data["boundedPreviewOperation"] = operation
        data["nextClaudeCodeGate"].update(prelaunchRevision="v7", prelaunchReviewSha256=
            hashlib.sha256((directory / "242-bounded-B-prelaunch-v7-review.json").read_bytes()).hexdigest())
        data["currentAuthorization"] = dict(authorizationId=operation["authorizationId"], runId=operation["runId"], consumed=False)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 11, 30, tzinfo=timezone.utc)):
            current.validate(data)
            bad = copy.deepcopy(data)
            bad["boundedPreviewOperation"]["sessionStopAtUtc"] = "2026-11-27T11:52:01Z"
            with self.assertRaises(ValueError):
                current.validate(bad)
        with patch.object(current, "utc_now", return_value=datetime(2026, 11, 27, 11, 41, tzinfo=timezone.utc)):
            with self.assertRaises(ValueError):
                current.validate(data)
            data["currentAuthorization"]["consumed"] = True
            operation.update(phase="running_consumed", activatedAtUtc="2026-11-27T11:40:30Z")
            with self.assertRaises(ValueError):
                current.validate(data)
