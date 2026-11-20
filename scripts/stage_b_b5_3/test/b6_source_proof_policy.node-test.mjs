// GC-B6B P1/P2 — the SOURCE-PROOF POLICY package and its closure data
// declarations.
//
// The approved source-proof policy package is a RUNTIME-LOADED data
// dependency of the product (the sealed policy loader) and of the harness
// (the policy checker).  The import graph cannot discover it, so the
// execution closure has to DECLARE every payload of the approved package.
//
// Every case reads the REAL repository bytes.  It performs no network
// request, no product work and no external action.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { EXECUTION_CLOSURE_FILES } from "../lib/execution_closure.mjs";

const repositoryRoot = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
const policyRoot = path.join(repositoryRoot, "docs/active/project/contracts/gc-b6b-source-proof");
const FROZEN_MANIFEST_SHA256 =
  "0f0ca0345717fe5f93a1e6b7d0934be4f76e6eecf426cba1347e43dccbb1964b";

function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

function readJson(relative) {
  return JSON.parse(fs.readFileSync(path.join(policyRoot, relative), "utf8"));
}

test("the approved policy package is sealed by its frozen manifest", () => {
  const manifest = fs.readFileSync(path.join(policyRoot, "PAYLOAD_MANIFEST.sha256"));
  assert.equal(sha256(manifest), FROZEN_MANIFEST_SHA256);
  const entries = manifest
    .toString("utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => {
      const [digest, ...rest] = line.trim().split(/\s+/);
      return { digest, name: rest.join(" ").replace(/^\*/, "") };
    });
  assert.ok(entries.length >= 9, "the approved package has at least nine payloads");
  for (const entry of entries) {
    const payload = fs.readFileSync(path.join(policyRoot, entry.name));
    assert.equal(sha256(payload), entry.digest, `${entry.name} matches its frozen digest`);
  }
});

test("the freeze and the independent review are the approved ones", () => {
  const freeze = readJson("freeze.json");
  assert.equal(freeze.status, "approved");
  assert.equal(freeze.contractChange, "explicit_versioned_product_security_policy");
  assert.equal(freeze.policyId, "navia-media-source-proof/v1");
  assert.equal(freeze.consentPolicyRevision, 2);
  assert.equal(freeze.externalActionAllowed, false);
  assert.equal(freeze.candidateAuthorized, false);
  assert.equal(freeze.productBehaviorProven, false);
  assert.deepEqual(freeze.userDecisions, ["P1", "P2"]);

  const review = readJson("independent-review.json");
  assert.equal(review.independent, true);
  assert.equal(review.result, "bounded_pass");
  assert.equal(review.blockingFindings, 0);
  assert.equal(review.majorFindings, 0);
  assert.equal(review.productBehaviorProven, false);
  assert.equal(review.candidateAuthorized, false);
});

test("the policy keeps the frozen limits and the compatibility rules", () => {
  const policy = readJson("policy.json");
  assert.equal(policy.policyId, "navia-media-source-proof/v1");
  assert.equal(policy.consentPolicyRevision, 2);
  assert.equal(policy.activation, "approved_freeze_and_explicit_composition");
  assert.equal(policy.compatibility.oldGrantAutoUpgrade, false);
  assert.equal(policy.compatibility.oldD1Unchanged, true);
  assert.equal(policy.compatibility.publicDtoShapeChanged, false);
  assert.equal(policy.compatibility.expiredLeaseRevokeBehaviorAmended, true);
  assert.equal(policy.inputSelection.firstSuccessfulRouteAuthoritative, true);
  assert.equal(policy.inputSelection.auxiliaryTextPublished, false);
  assert.equal(policy.inputSelection.auxiliaryCountsAsPrimaryAsr, false);
  assert.equal(policy.auxiliaryAsr.maximumAttemptsPerAcquisition, 1);
  assert.equal(policy.auxiliaryAsr.freshObservationsRequiredForNewProof, true);
  assert.equal(policy.auxiliaryAsr.publicTranscriptTaskCreated, false);
  assert.equal(policy.auxiliaryAsr.waitingConsumesNativeBudget, true);
  assert.deepEqual(policy.auxiliaryAsr.cleanupBeforeConsumptionPublication, [
    "provider",
    "staging",
    "input_wav",
  ]);
  assert.equal(policy.handoff.credentialAuthoritySwitchAllowed, false);
  assert.equal(policy.handoff.leaseRenewalAllowed, false);
  assert.equal(policy.handoff.rawLifetimeExtensionAllowed, false);
  assert.equal(policy.handoff.automaticProcessingResumeAfterRestart, false);
  assert.equal(policy.handoff.metadataIsAuthorization, false);
  assert.equal(policy.revocation.revocationTokenDigestPersistenceAllowed, false);
  assert.equal(policy.revocation.unusedLeaseReleaseCancelsOtherTask, false);
  assert.equal(policy.hardLimits.primarySources, 6);
  assert.equal(policy.hardLimits.candidateRetries, 0);
  assert.equal(policy.hardLimits.reserveSources, 0);
  assert.equal(policy.hardLimits.providerRequestsPerAdapter, 8);
  assert.equal(policy.hardLimits.newRawVideoCopies, 0);
  assert.equal(policy.hardLimits.cleanupFailureMaySucceed, false);
  assert.equal(policy.consentScopeIds.length, 5);
});

test("the handoff schema and the processing owner message schema are the frozen ones", () => {
  const handoff = readJson("local-processing-handoff.schema.json");
  assert.equal(handoff.$id, "https://navia.local/contracts/gc-b6b-source-proof/local-processing-handoff/v1");
  assert.equal(handoff.additionalProperties, false);
  assert.equal(handoff.properties.consentPolicyRevision.const, 2);
  assert.equal(handoff.properties.credentialMaterialReleased.const, true);
  assert.equal(handoff.properties.verifiedLocalInput.const, true);
  assert.equal(handoff.properties.inputKind.const, "verified_portal_full_video");
  assert.equal(handoff.properties.credentialMode.enum.length, 2);
  assert.ok(handoff.required.includes("runtimeOwnerEpoch"));
  assert.ok(handoff.required.includes("authorityEpoch"));
  assert.ok(handoff.required.includes("originalSourceExpiresAtUtc"));

  const owner = readJson("processing-owner-message.schema.json");
  assert.equal(owner.$id, "https://navia.local/contracts/gc-b6b-source-proof/processing-owner-message/v1");
  assert.equal(owner.oneOf.length, 2);
  const register = owner.oneOf.find((entry) => entry.properties.command.const === "register");
  const complete = owner.oneOf.find((entry) => entry.properties.command.const === "complete");
  assert.ok(register && complete);
  assert.equal(register.properties.type.const, "navia.mediaProcessingOwner/v1");
  assert.deepEqual(register.required.sort(), ["command", "sourceIdentity", "tabId", "taskId", "type"]);
  assert.deepEqual(complete.required.sort(), ["command", "taskId", "type"]);
});

test("the execution closure declares EVERY loader input of the approved package", () => {
  const prefix = "docs/active/project/contracts/gc-b6b-source-proof/";
  const manifest = fs
    .readFileSync(path.join(policyRoot, "PAYLOAD_MANIFEST.sha256"), "utf8")
    .split("\n")
    .filter((line) => line.trim().length > 0)
    .map((line) => line.trim().split(/\s+/).slice(1).join(" ").replace(/^\*/, ""));
  const declared = new Set(
    EXECUTION_CLOSURE_FILES
      .filter((entry) => entry.relative.startsWith(prefix))
      .map((entry) => entry.relative.slice(prefix.length))
  );
  // The loader reads the MANIFEST itself and every payload it lists.
  for (const name of manifest) {
    assert.ok(declared.has(name), `${name} is declared as a closure data declaration`);
  }
  assert.ok(
    declared.has("PAYLOAD_MANIFEST.sha256"),
    "the loader's own manifest is declared as a closure data declaration"
  );
  // The declared set is EXACTLY the loader input set: nothing extra.
  assert.deepEqual(
    [...declared].sort(),
    [...manifest, "PAYLOAD_MANIFEST.sha256"].sort(),
    "the declared source-proof inputs are exactly the loader inputs"
  );
});
