#!/usr/bin/env python3

from __future__ import annotations

import copy
import hashlib
import json
import unittest
from unittest.mock import patch

from verify_v3_execution_control import CONTROL, ROOT, validate
from verify_v3_stage_packet import DEFAULT_PACKET, validate_control as validate_packet_control


class V3ExecutionControlTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.control = json.loads(CONTROL.read_text(encoding="utf-8"))

    def test_current_control_is_valid(self) -> None:
        validate(copy.deepcopy(self.control))

    def external_gate(self) -> dict:
        candidate = copy.deepcopy(self.control)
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
        candidate = copy.deepcopy(self.control)
        candidate["coordinate"]["state"] = "offline_corrective_awaiting_claudecode"
        candidate["nextClaudeCodeGate"].update({
            "kind": "offline_harness_corrective",
            "status": "offline_corrective_awaiting_claudecode",
            "requiresExplicitUserAuthorization": False,
        })
        candidate["currentAuthorization"]["consumed"] = True
        if not candidate["currentAuthorization"].get("runId"):
            candidate["currentAuthorization"]["runId"] = "spent-visible-run"
        return candidate

    def preauthorization_offline_gate(self) -> dict:
        candidate = copy.deepcopy(self.control)
        candidate["coordinate"]["state"] = "preauthorization_offline_corrective_awaiting_claudecode"
        candidate["nextClaudeCodeGate"].update({
            "kind": "offline_harness_corrective",
            "status": "preauthorization_offline_corrective_awaiting_claudecode",
            "requiresExplicitUserAuthorization": False,
        })
        candidate["currentAuthorization"]["consumed"] = False
        candidate["currentAuthorization"]["runId"] = None
        return candidate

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
        candidate = copy.deepcopy(self.control)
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
        })
        return candidate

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
        validate(self.temporary_codex_gate())

    def test_temporary_codex_requires_every_live_authority_flag(self) -> None:
        for field, value in (
            ("approvedBy", "agent"), ("owner", "ClaudeCode"), ("active", False),
            ("revoked", True), ("quotaRestoredByUser", True),
            ("originalCLIIdle", False), ("claudeDispatchAllowed", True),
            ("independentAcceptanceRequired", False), ("scope", "Stage C"),
            ("expiresOn", "never"), ("authority", "AGENTS.md"),
            ("authoritySha256", "0" * 64), ("sourceScopeManifestSha256", "0" * 64),
        ):
            for missing in (False, True):
                candidate = self.temporary_codex_gate()
                takeover = candidate["temporaryImplementationTakeover"]
                if missing:
                    takeover.pop(field)
                else:
                    takeover[field] = value
                with self.subTest(field=field, missing=missing), self.assertRaises(ValueError):
                    validate(candidate)
        candidate = self.temporary_codex_gate()
        candidate.pop("temporaryImplementationTakeover")
        with self.assertRaises(ValueError):
            validate(candidate)

    def test_temporary_codex_rejects_scope_owner_and_byte_mismatches(self) -> None:
        for field, value in (
            ("temporaryCodexTakeoverActivated", False), ("owner", "other"),
            ("implementationScopeManifest", "AGENTS.md"),
            ("implementationScopeManifestSha256", "0" * 64),
            ("allowedFiles", ["services/local-runtime/navia_runtime/app.py"]),
            ("id", "GC-B6B-PROVIDER-SOURCE-CAUSAL-CLOSURE"),
        ):
            candidate = self.temporary_codex_gate()
            candidate["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(candidate)

        candidate = self.temporary_codex_gate()
        candidate["coordinate"]["stage"] = "Stage C"
        with self.assertRaises(ValueError):
            validate(candidate)
        candidate = self.temporary_codex_gate()
        with patch("verify_v3_execution_control.hashlib.sha256") as digest:
            digest.return_value.hexdigest.return_value = "0" * 64
            with self.assertRaisesRegex(ValueError, "binding bytes drifted"):
                validate(candidate)

    def test_historical_scope_cannot_reactivate_a_product_writer(self) -> None:
        candidate = self.temporary_codex_gate()
        old_path = "docs/active/project/design/gc-b6b-provider-source-causal-closure-2026-11-12/37-correction-before.json"
        old = json.loads((ROOT / old_path).read_text(encoding="utf-8"))
        old_sha = hashlib.sha256((ROOT / old_path).read_bytes()).hexdigest()
        candidate["nextClaudeCodeGate"].update({
            "id": old["gateId"], "implementationScopeManifest": old_path,
            "implementationScopeManifestSha256": old_sha,
            "allowedFiles": [row["file"] for row in old["productFiles"]],
        })
        candidate["temporaryImplementationTakeover"]["sourceScopeManifestSha256"] = old_sha
        with self.assertRaisesRegex(ValueError, "source-scope binding"):
            validate(candidate)

    def test_diagnostic_scope_rejects_missing_extra_duplicate_or_reordered_files(self) -> None:
        for mutation in ("missing", "extra", "duplicate", "reordered"):
            candidate = self.temporary_codex_gate()
            files = candidate["nextClaudeCodeGate"]["allowedFiles"]
            if mutation == "missing":
                files.pop()
            elif mutation == "extra":
                files.append("services/local-runtime/navia_runtime/app.py")
            elif mutation == "duplicate":
                files.append(files[0])
            else:
                files.reverse()
            with self.subTest(mutation=mutation), self.assertRaisesRegex(ValueError, "allowed files"):
                validate(candidate)

    def test_temporary_codex_cannot_weaken_existing_product_safety(self) -> None:
        for field, value in (
            ("implementationAllowed", False), ("localSyntheticTestsAllowed", False),
            ("visibleActionAllowed", True), ("semanticReviewAllowed", True),
            ("contractManifestSha256", "0" * 64),
        ):
            candidate = self.temporary_codex_gate()
            candidate["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(candidate)
        candidate = self.temporary_codex_gate()
        candidate["currentAuthorization"]["consumed"] = False
        with self.assertRaisesRegex(ValueError, "unconsumed child"):
            validate(candidate)

    def test_active_codex_cannot_be_hidden_by_legacy_owner_relabeling(self) -> None:
        for active in (True, None, 0, "false"):
            candidate = self.temporary_codex_gate()
            candidate["temporaryImplementationTakeover"]["active"] = active
            candidate["nextClaudeCodeGate"].update({
                "owner": "ClaudeCode", "temporaryCodexTakeoverActivated": False,
                "allowedFiles": ["services/local-runtime/navia_runtime/app.py"],
            })
            with self.subTest(active=active), self.assertRaisesRegex(ValueError, "cannot be relabeled"):
                validate(candidate)

    def test_implementation_gate_requires_exact_permissions(self) -> None:
        for field, value in (("implementationAllowed", False), ("localSyntheticTestsAllowed", None),
                             ("visibleActionAllowed", True), ("semanticReviewAllowed", True),
                             ("owner", "Codex"), ("kind", "offline_harness_corrective")):
            candidate = self.implementation_gate()
            candidate["nextClaudeCodeGate"][field] = value
            with self.subTest(field=field), self.assertRaises(ValueError):
                validate(candidate)

    def test_implementation_gate_requires_frozen_contract_not_just_flag(self) -> None:
        candidate = self.implementation_gate()
        candidate["nextClaudeCodeGate"].pop("contractRoot", None)
        candidate["nextClaudeCodeGate"].pop("contractManifestSha256", None)
        with self.assertRaisesRegex(ValueError, "contract root"):
            validate(candidate)
        with patch("verify_v3_execution_control.validate_product_contract_gate") as check:
            validate(self.implementation_gate())
            check.assert_called_once()

    def test_implementation_gate_cannot_reuse_unspent_child(self) -> None:
        candidate = self.implementation_gate()
        candidate["currentAuthorization"]["consumed"] = False
        with self.assertRaisesRegex(ValueError, "unconsumed child"):
            validate(candidate)

    def test_implementation_packet_preserves_no_visible_and_contract_binding(self) -> None:
        execution = self.implementation_gate()
        execution["nextClaudeCodeGate"]["contractManifestSha256"] = "a" * 64
        packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
        packet.update({"status": "offline_implementation_awaiting_claudecode", "implementationAllowed": True,
                       "visibleActionAllowed": False, "contractManifestSha256": "a" * 64,
                       "contractPolicy": "explicit_versioned_product_and_acceptance_changes"})
        with patch("verify_v3_stage_packet.json.loads", return_value=execution), \
             patch("verify_v3_execution_control.validate_product_contract_gate"):
            validate_packet_control(packet, DEFAULT_PACKET)
            for field, value in (("visibleActionAllowed", True), ("implementationAllowed", False),
                                 ("contractManifestSha256", "b" * 64), ("contractPolicy", "none")):
                bad = copy.deepcopy(packet)
                bad[field] = value
                with self.subTest(field=field), self.assertRaises(ValueError):
                    validate_packet_control(bad, DEFAULT_PACKET)

    def test_design_packet_checks_execution_authority_and_action_flags(self) -> None:
        packet = json.loads((DEFAULT_PACKET / "stage-control.json").read_text(encoding="utf-8"))
        packet.update({
            "status": "offline_design_required",
            "implementationAllowed": False,
            "visibleActionAllowed": False,
        })
        with patch("verify_v3_stage_packet.json.loads", return_value=self.design_gate()):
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
        with patch("verify_v3_stage_packet.json.loads", return_value=self.offline_gate()):
            with self.assertRaisesRegex(ValueError, "design packet disagrees"):
                validate_packet_control(packet, DEFAULT_PACKET)


if __name__ == "__main__":
    unittest.main()
