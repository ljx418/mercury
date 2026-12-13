import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { secondaryQualification, projectSecondaryQualification } from "../lib/secondary_qualification.mjs";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const runtime = path.join(root, "services/local-runtime");
const fixture = fileURLToPath(new URL("./_fixtures/source_observation_causal.py", import.meta.url));
const resultsByKind = new Map();
const execute = kind => {
  if (!resultsByKind.has(kind)) resultsByKind.set(kind, JSON.parse(execFileSync(
    path.join(runtime, ".venv/bin/python"), [fixture, kind], {
      cwd: runtime, timeout: 20000, encoding: "utf8",
      env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1", PYTHONPATH: runtime },
    })));
  return resultsByKind.get(kind);
};
const binding = result => ({ runId: "synthetic-offline-causal", taskId: "media_task_" + "6".repeat(32), diagnostic: {
    schemaVersion: "navia-media-source-producer-diagnostic/v6",
    binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
    stages: result.stages, observation: result.observation,
  } });
const project = result => projectSecondaryQualification({ ...binding(result),
  schemaVersion: "navia-secondary-source-qualification/v1", order: "6", bvid: "BV1qM9fB8Eb2",
  availability: "valid", qualified: false, failureCode: "B6_DISPLAY_SOURCE_UNAVAILABLE" },
{ runId: "synthetic-offline-causal" });

test("different real-owner observation failures collapse to the same retained C4 stage signature", () => {
  const results = ["os", "value", "attribute", "unknown", "timeline", "wrapper"].map(execute);
  for (const result of results) {
    assert.equal(result.downloads, 1);
    assert.equal(result.cacheEntryPresent, true);
    assert.equal(result.pendingProofBeforeFinalization, false);
    assert.equal(result.pendingProofPresent, false);
    assert.equal(result.recorderCalls, 0);
    assert.equal(result.ownedRootRemoved, true);
    assert.deepEqual(result.stages.pending_proof, { outcome: "refused", refusal: "pending_proof_observation_absent" });
    assert.deepEqual(result.stages.callback_dispatch, { outcome: "refused", refusal: "callback_no_cache_provenance" });
    assert.equal(result.stages.mapping_finalization.outcome, "unreached");
    assert.deepEqual(project(result), project(results[0]));
    assert.equal("observation" in project(result).diagnostic, false);
  }
  assert.equal(new Set(results.map(row => row.observation.exceptionFamily)).size, 5);
  const wrapper = results.at(-1);
  assert.equal(wrapper.observations, 0);
  assert.equal(wrapper.observation.lastObservationPhase, "transport_read");
  assert.equal(wrapper.observation.transport.payloadClass, "failure_envelope");
  assert.equal(wrapper.observation.transport.wrapperFailure.predicateCode, "t107");
  assert.equal(results[0].observation.lastObservationPhase, "video_observation");
  const retained = results.map(row => secondaryQualification(binding(row)));
  assert.equal(new Set(retained.map(row => JSON.stringify(row.diagnostic.observation))).size, 6);
  for (const row of retained) {
    assert.equal(row.observationAvailability, "valid"); assert.equal(row.qualified, false);
    assert.deepEqual(projectSecondaryQualification(row, { runId: row.runId }), row);
  }
});

for (const [kind, refusal] of [
  ["time", "pending_proof_observation_budget_exhausted"],
  ["size", "pending_proof_observation_budget_exhausted"],
  ["invalid", "pending_proof_observation_invalid"],
  ["cache_hit", "pending_proof_lineage_absent"],
]) test(`${kind} has a distinct initiating signature, despite the same downstream callback refusal`, () => {
  const result = execute(kind);
  assert.equal(result.stages.pending_proof.refusal, refusal);
  assert.equal(result.stages.callback_dispatch.refusal, "callback_no_cache_provenance");
  assert.equal(result.cacheEntryPresent, true);
  assert.equal(result.pendingProofBeforeFinalization, false);
  assert.equal(result.recorderCalls, 0);
  assert.equal(result.ownedRootRemoved, true);
  assert.equal(result.downloads, kind === "cache_hit" ? 0 : 1);
  assert.equal(project(result).qualified, false);
});

for (const [kind, refusal, payloadClass, causeClass] of [
  ["wrapper_time", "budget_exhausted", "failure_envelope", "time_exhausted"],
  ["wrapper_size", "budget_exhausted", "failure_envelope", "size_exhausted"],
  ["wrapper_invalid", "invalid", "failure_envelope", "invalid"],
  ["wrapper", "absent", "failure_envelope", "untagged"],
  ["wrapper_null", "invalid", "invalid_envelope", null],
  ["wrapper_wrong_invocation", "invalid", "invalid_envelope", null],
  ["wrapper_empty", "transform_unproved", "not_checked", null],
]) test(`${kind} records ${refusal} without qualifying the source`, () => {
  const result = execute(kind);
  assert.equal(result.downloads, 1);
  assert.equal(result.observations, 0);
  assert.equal(result.cacheEntryPresent, true);
  assert.equal(result.legacyDownloadBytesPreserved, true);
  assert.equal(result.stages.callback_dispatch.refusal, "callback_no_cache_provenance");
  assert.equal(result.recorderCalls, 0);
  assert.equal(result.stages.mapping_finalization.outcome, "unreached");
  assert.equal(result.mappingProduced, false);
  assert.equal(result.observation.lastObservationPhase, "transport_read");
  assert.equal(result.observation.transport.payloadClass, payloadClass);
  if (causeClass === null) assert.equal(result.observation.transport.wrapperFailure, null);
  else assert.equal(result.observation.transport.wrapperFailure.causeClass, causeClass);
  assert.equal(result.pendingProofBeforeFinalization, false);
  assert.equal(result.pendingProofPresent, false);
  const current = secondaryQualification(binding(result));
  assert.equal(current.observationAvailability, "valid");
  assert.equal(current.qualified, false);
  assert.equal(current.failureCode, "B6_DISPLAY_SOURCE_UNAVAILABLE");
  assert.deepEqual(current.diagnostic.observation.transport, result.observation.transport);
  const historical = project(result);
  assert.equal(historical.qualified, false);
  assert.equal("observation" in historical.diagnostic, false);
  assert.equal(result.ownedRootRemoved, true);
  const pendingProof = { outcome: "refused", refusal: `pending_proof_observation_${refusal}` };
  assert.deepEqual(result.stages.pending_proof, pendingProof);
  assert.deepEqual(current.diagnostic.stages.pending_proof, pendingProof);
});
