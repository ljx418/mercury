import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { secondaryQualification, assertSecondaryQualification, projectSecondaryQualification,
  projectSecondaryProducerRefusal } from "../lib/secondary_qualification.mjs";
import { SOURCE_PRODUCER_STAGES, sourceProducerStageRefusalAllowed } from "../lib/source_producer_stages.mjs";
import { readPreviewCloseout } from "../lib/preview_closeout.mjs";

const runId = "synthetic-secondary-qualification", taskId = "media_task_" + "6".repeat(32);
const valid = () => ({ schemaVersion: "navia-media-source-producer-diagnostic/v6",
  binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
  observation: { descriptorState: "ready", lastObservationPhase: "complete", exceptionFamily: "none",
    causeClass: "none", enteredCount: 1, completedCount: 1,
    transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null } },
  stages: Object.fromEntries(SOURCE_PRODUCER_STAGES.map(stage => [stage, { outcome: "reached", refusal: "none" }])) });

test("current qualified diagnostic is retained without extra fields", () => {
  const diagnostic = valid(); diagnostic.secret = "forbidden-value";
  const receipt = secondaryQualification({ runId, taskId, diagnostic });
  assert.equal(receipt.qualified, true); assert.equal(receipt.failureCode, null);
  assert.equal(receipt.schemaVersion, "navia-secondary-source-qualification/v2");
  assert.equal(receipt.observationAvailability, "valid");
  assert.equal(JSON.stringify(receipt).includes("forbidden-value"), false);
});

test("only a current mapping stage projects either added refusal, without granting qualification", () => {
  for (const refusal of ["mapping_artifact_unavailable", "mapping_cache_binding_failed"]) {
    assert.equal(sourceProducerStageRefusalAllowed("mapping_finalization", refusal), false);
    assert.equal(sourceProducerStageRefusalAllowed("callback_dispatch", refusal, { current: true }), false);
    const diagnostic = valid();
    diagnostic.stages.mapping_finalization = { outcome: "refused", refusal, text: "private synthetic detail" };
    const result = secondaryQualification({ runId, taskId, diagnostic });
    assert.equal(result.qualified, false);
    assert.deepEqual(result.diagnostic.stages.mapping_finalization, { outcome: "refused", refusal });
    diagnostic.schemaVersion = "navia-media-source-producer-diagnostic/v5";
    assert.equal(secondaryQualification({ runId, taskId, diagnostic }).diagnostic, null);
  }
  assert.equal(sourceProducerStageRefusalAllowed("mapping_finalization", "mapping_proof_failed"), true);
});

test("new admission refuses missing or malformed observation without hiding the stage facts", () => {
  const diagnostic = valid(); delete diagnostic.observation;
  diagnostic.stages.qualification = { outcome: "refused", refusal: "qualification_mapping_receipt_rejected" };
  const missing = secondaryQualification({ runId, taskId, diagnostic });
  assert.equal(missing.observationAvailability, "missing"); assert.equal(missing.qualified, false);
  assert.deepEqual(projectSecondaryQualification(missing, { runId }), missing);
  assert.equal(projectSecondaryProducerRefusal(missing), null);
  diagnostic.observation = { ...valid().observation, secret: "forbidden" };
  const invalid = secondaryQualification({ runId, taskId, diagnostic });
  assert.equal(invalid.observationAvailability, "invalid"); assert.equal(invalid.qualified, false);
  assert.equal(invalid.diagnostic.observation, null);
  assert.deepEqual(projectSecondaryQualification(invalid, { runId }), invalid);
  assert.equal(projectSecondaryProducerRefusal(invalid), null);
  assert.equal(JSON.stringify(invalid).includes("forbidden"), false);
});

test("historical v1 keeps original stage-only projection without invented observation", () => {
  const diagnostic = valid(); delete diagnostic.observation;
  const value = { schemaVersion: "navia-secondary-source-qualification/v1", runId, taskId,
    order: "6", bvid: "BV1qM9fB8Eb2", availability: "valid", qualified: true,
    failureCode: null, diagnostic };
  assert.deepEqual(projectSecondaryQualification(value, { runId }), value);
  assert.equal("observationAvailability" in projectSecondaryQualification(value, { runId }), false);
  const refused = structuredClone(value);
  refused.qualified = false;
  refused.failureCode = "B6_DISPLAY_SOURCE_UNAVAILABLE";
  refused.diagnostic.stages.qualification = { outcome: "refused", refusal: "qualification_mapping_receipt_rejected" };
  assert.deepEqual(projectSecondaryQualification(refused, { runId }), refused);
  assert.equal(projectSecondaryProducerRefusal(refused), null);
});

test("refusal is durably passed to writer before its exception escapes", () => {
  const diagnostic = valid(); diagnostic.stages.qualification = { outcome: "refused", refusal: "qualification_mapping_receipt_rejected" };
  let receipt = null;
  assert.throws(() => assertSecondaryQualification({ runId, taskId, diagnostic, persist: value => { receipt = value; } }),
    error => error.code === "B6_DISPLAY_SOURCE_UNAVAILABLE" && error.previewClass === "source_unavailable");
  assert.equal(receipt.availability, "valid"); assert.equal(receipt.qualified, false);
  assert.equal(receipt.diagnostic.stages.qualification.refusal, "qualification_mapping_receipt_rejected");
});

test("missing diagnostic is unavailable, not qualified or a guessed cause", () => {
  const result = secondaryQualification({ runId, taskId, diagnostic: null });
  assert.equal(result.availability, "unavailable"); assert.equal(result.qualified, false);
  assert.equal(result.diagnostic, null);
});

test("foreign binding and unallowlisted stage text are unavailable", () => {
  const foreign = valid(); foreign.binding.sourceIdentityMatched = false;
  assert.equal(secondaryQualification({ runId, taskId, diagnostic: foreign }).availability, "unavailable");
  const text = valid(); text.stages.qualification.refusal = "secret-private-response";
  const result = secondaryQualification({ runId, taskId, diagnostic: text });
  assert.equal(result.availability, "unavailable"); assert.equal(JSON.stringify(result).includes("secret-private-response"), false);
});

test("secondary producer controls preserve the qualification verdict and distinguish closed stage facts", async t => {
  const notYetRun = valid();
  notYetRun.stages.qualification = { outcome: "unreached", refusal: "none" };
  notYetRun.stages.write_completion = { outcome: "unreached", refusal: "none" };
  const refusal = "qualification_mapping_receipt_rejected";
  const refused = valid();
  refused.stages.qualification = { outcome: "refused", refusal };
  refused.stages.write_completion = { outcome: "unreached", refusal: "none" };
  const cases = [
    { name: "exact valid", diagnostic: valid(), qualified: true, observation: "valid", stageFact: null },
    { name: "missing", diagnostic: null, qualified: false, observation: "unavailable", stageFact: null },
    { name: "not yet run", diagnostic: notYetRun, qualified: false, observation: "valid",
      stageFact: { stage: "qualification", outcome: "unreached", refusal: null } },
    { name: "explicitly refused", diagnostic: refused, qualified: false, observation: "valid",
      stageFact: { stage: "qualification", outcome: "refused", refusal } },
    ...Object.keys(refused.binding).map(key => ({
      name: `mismatched producer binding: ${key}`,
      diagnostic: { ...refused, binding: { ...refused.binding, [key]: false } },
      qualified: false, observation: "unavailable", stageFact: null,
    })),
  ];

  for (const { name, diagnostic, qualified, observation, stageFact } of cases) {
    await t.test(name, () => {
      const persisted = [];
      const qualify = () => assertSecondaryQualification({ runId, taskId, diagnostic,
        persist: receipt => persisted.push(JSON.stringify(receipt)) });
      if (qualified) {
        assert.equal(qualify().qualified, true);
      } else {
        assert.throws(qualify, { code: "B6_DISPLAY_SOURCE_UNAVAILABLE", previewClass: "source_unavailable" });
      }
      assert.equal(persisted.length, 1);
      const receipt = JSON.parse(persisted[0]);
      const projected = projectSecondaryQualification(receipt, { runId });
      assert.deepEqual(projected, receipt);
      assert.equal(projected.qualified, qualified);
      assert.equal(projected.failureCode, qualified ? null : "B6_DISPLAY_SOURCE_UNAVAILABLE");
      assert.equal(projected.observationAvailability, observation);
      assert.equal(projected.availability, observation === "valid" ? "valid" : "unavailable");
      assert.deepEqual(projected.diagnostic, observation === "valid" ? diagnostic : null);
      assert.deepEqual(projectSecondaryProducerRefusal(projected), stageFact);
    });
  }
});

test("terminal rejects a foreign run or inconsistent claimed qualification", () => {
  const receipt = secondaryQualification({ runId, taskId, diagnostic: valid() });
  assert.equal(projectSecondaryQualification(receipt, { runId: "foreign" }), null);
  assert.equal(projectSecondaryQualification({ ...receipt, qualified: false }, { runId }), null);
});

test("failed persistence cannot admit later synthesis", () => {
  assert.throws(() => assertSecondaryQualification({ runId, taskId, diagnostic: valid(), persist: () => { throw new Error("write failed"); } }), /write failed/);
});

test("real closeout reads secondary refusal independently of unavailable primary", () => {
  const root = makeTempRoot("navia-secondary-closeout-"); fs.mkdirSync(path.join(root, "private"));
  const diagnostic = valid(); diagnostic.stages.pending_proof = { outcome: "refused", refusal: "pending_proof_lineage_absent" };
  const receipt = secondaryQualification({ runId, taskId, diagnostic });
  fs.writeFileSync(path.join(root, "private/secondary-source-qualification.json"), JSON.stringify(receipt));
  try {
    const result = readPreviewCloseout({ root, runId });
    assert.equal(result.diagnosticAvailability.machine, "missing");
    assert.equal(result.secondaryQualification.qualified, false);
    assert.equal(result.secondaryQualification.diagnostic.stages.pending_proof.refusal, "pending_proof_lineage_absent");
    assert.equal(result.diagnosticAvailability.secondaryQualification, "valid");
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("runner wiring persists the exact callback result, never diagnostic response text", () => {
  const source = fs.readFileSync(new URL("../run_one_bvid.mjs", import.meta.url), "utf8");
  const callback = source.slice(source.indexOf("qualifyAdditionalSource: async (binding)"), source.indexOf("additionalTaskCreated:"));
  assert.match(callback, /readSourceProducerDiagnostic/);
  assert.match(callback, /assertSecondaryQualification/);
  assert.match(callback, /taskId: binding.taskId/);
  assert.match(callback, /secondary-source-qualification.json/);
  assert.match(callback, /flag: "wx"/);
});

test("actual C4 terminal composition retains refusal with missing primary and distinguishes missing from not-entered", () => {
  const root = makeTempRoot("navia-secondary-composition-"); fs.mkdirSync(path.join(root, "private"));
  const diagnostic = valid(); diagnostic.stages.write_completion = { outcome: "refused", refusal: "write_mapping_failed" };
  const receipt = secondaryQualification({ runId, taskId, diagnostic });
  const file = path.join(root, "private/secondary-source-qualification.json");
  const integration = JSON.parse(fs.readFileSync(new URL(
    "../../../docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-closeout-c4-integration.json", import.meta.url)));
  const source = `const root=${JSON.stringify(root)},op={runId:${JSON.stringify(runId)}},state={};
    ${integration.machineSection}
    console.log(JSON.stringify({secondaryQualification:state.secondaryQualification,diagnosticAvailability:state.diagnosticAvailability,projectionFailed:receiptCloseout.projectionFailed}));`;
  const read = () => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", source], { encoding: "utf8" }));
  try {
    assert.equal(read().diagnosticAvailability.secondaryQualification, "missing");
    fs.writeFileSync(file, JSON.stringify(receipt));
    assert.equal(read().secondaryQualification.diagnostic.stages.write_completion.refusal, "write_mapping_failed");
    assert.equal(read().diagnosticAvailability.machine, "missing");
    fs.writeFileSync(file, "{");
    assert.equal(read().diagnosticAvailability.secondaryQualification, "invalid");
    assert.equal(read().projectionFailed, true);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
