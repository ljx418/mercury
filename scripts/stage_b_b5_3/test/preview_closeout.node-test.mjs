import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { ACTIVE_REGISTRY_SHA256 } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { readPreviewCloseout, projectPreviewMachine, projectPreviewMetadata, latchToolIdentityDiagnostics,
  projectNegativeAuthorityAcquisition } from "../lib/preview_closeout.mjs";
import { NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA_V2, observeBlockedAcquisition, projectBlockedAuthorityObservation,
  projectNegativeAuthorityAcquisitionObservation,
  validateNegativeAuthorityAcquisitionObservation, newStageADiagnostic, STAGE_A_CODE } from "../lib/stage_a_diagnostics.mjs";
import { mergeMachineReceipt } from "../lib/audit_finalizer.mjs";
import { SOURCE_PRODUCER_STAGES } from "../lib/source_producer_stages.mjs";
import { createGraphAdmission, projectCombinationRecord, writePreviewGraphRefusalAuthority } from "../lib/human_preview.mjs";
import { privateDirectoryIdentity } from "../lib/preview_operation_custody.mjs";

const runId = "synthetic-sequential-closeout", taskId = "media_task_" + "5".repeat(32);
const machine = () => ({ schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, order: 5,
  bvid: "BV1HTbi6LERi", registrySha256: ACTIVE_REGISTRY_SHA256, taskId,
  sourceIdentity: "portal:bilibili:BV1HTbi6LERi:unit:1", disposition: "failed",
  stageADiagnostic: { permissionFieldDiagnostics: [
    { field: "permissionNamed", outcome: "match" },
    { field: "permissionHost", outcome: "mismatch" },
  ] },
  failureCode: "B6_RUNNER_UNEXPECTED_FAILURE", provider: { attempted: { attemptCount: 1, requestCount: 3 } },
  chapterDiagnostic: { schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v2", stages: [{
    providerOutboundHttpAttempts: 3, providerTransport: { schemaVersion: "navia-private-provider-transport/v1",
      attemptCountKnown: true, attempts: [200, 200, 200].map(upstreamHttpStatus => ({ upstreamHttpStatus, errorFamily: "none" })) },
  }] } });
const preview = () => ({ schemaVersion: "navia-human-preview/v2", previewMode: "core", runId,
  bvid: "BV1HTbi6LERi", taskId, coreReady: false, coreEverReady: false, fullReady: false, everReady: false,
  requestedViews: 2, allRequestedViewsReady: false, graphRequestMaximum: 0, graphPostsAdmitted: 0,
  additionalViewFailure: "source_unavailable", views: [{ order: "5", bvid: "BV1HTbi6LERi", taskId,
    coreReady: true, seekLocated: true }] });

const sourceDiagnostic = () => ({ schemaVersion: "navia-media-source-producer-diagnostic/v6",
  binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
  observation: { descriptorState: "ready", lastObservationPhase: "complete", exceptionFamily: "none",
    causeClass: "none", enteredCount: 1, completedCount: 1,
    transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null } },
  stages: Object.fromEntries(SOURCE_PRODUCER_STAGES.map(stage => [stage, { outcome: "reached", refusal: "none" }])) });

test("primary machine retains the same closed diagnostic as secondary without raw fields", () => {
  const value = machine(); value.sourceProducerDiagnostic = sourceDiagnostic();
  value.sourceProducerDiagnostic.rawException = "forbidden-private-value";
  const projected = projectPreviewMachine(value, { runId });
  assert.equal(projected.sourceObservationAvailability, "valid");
  assert.deepEqual(projected.sourceProducerDiagnostic, sourceDiagnostic());
  assert.equal(JSON.stringify(projected).includes("forbidden-private-value"), false);
});

test("primary missing, invalid and foreign diagnostics remain explicitly unavailable", () => {
  const value = machine();
  assert.equal(projectPreviewMachine(value, { runId }).sourceObservationAvailability, "unavailable");
  value.sourceProducerDiagnostic = sourceDiagnostic(); delete value.sourceProducerDiagnostic.observation;
  assert.equal(projectPreviewMachine(value, { runId }).sourceObservationAvailability, "missing");
  value.sourceProducerDiagnostic.observation = { ...sourceDiagnostic().observation, secret: "forbidden" };
  assert.equal(projectPreviewMachine(value, { runId }).sourceObservationAvailability, "invalid");
  value.sourceProducerDiagnostic.binding.taskIdMatched = false;
  assert.equal(projectPreviewMachine(value, { runId }).sourceProducerDiagnostic, null);
});

test("tool identity diagnostics project only unique allowlisted fields and outcome enums", () => {
  const value = machine();
  value.executionClosure = { toolIdentityDiagnostics: [
    { field: "node", outcome: "mismatch" },
    { field: "python", outcome: "match" },
  ] };
  const projected = projectPreviewMachine(value, { runId });
  assert.deepEqual(projected.toolIdentityDiagnostics, [
    { field: "node", outcome: "mismatch" }, { field: "python", outcome: "match" },
  ]);
  assert.equal(JSON.stringify(projected).includes("/private/tool"), false);
  for (const facts of [
    [{ field: "unknown", outcome: "mismatch" }],
    [{ field: "node", outcome: "secret" }],
    [{ field: "node", outcome: "match" }, { field: "node", outcome: "mismatch" }],
    [{ field: "node", outcome: "mismatch", observed: "/private/tool" }],
    "not-an-array",
  ]) {
    value.executionClosure.toolIdentityDiagnostics = facts;
    assert.equal(projectPreviewMachine(value, { runId }), null);
  }
});

test("permission field facts are projected as exact enums and malformed values fail closed", () => {
  const value = machine();
  const projected = projectPreviewMachine(value, { runId });
  assert.deepEqual(projected.permissionFieldDiagnostics, [
    { field: "permissionNamed", outcome: "match" },
    { field: "permissionHost", outcome: "mismatch" },
  ]);
  assert.equal(JSON.stringify(projected).includes("rawValue"), false);
  value.stageADiagnostic.permissionFieldDiagnostics[1].rawValue = "private";
  assert.equal(projectPreviewMachine(value, { runId }), null);
  delete value.stageADiagnostic.permissionFieldDiagnostics;
  assert.deepEqual(projectPreviewMachine(value, { runId }).permissionFieldDiagnostics, [
    { field: "permissionNamed", outcome: "unavailable" },
    { field: "permissionHost", outcome: "unavailable" },
  ]);
});

test("preview task terminal projection excludes malformed and raw facts", () => {
  const value = machine();
  assert.equal(Object.hasOwn(projectPreviewMachine(value, { runId }), "mediaTaskTerminal"), false);
  value.mediaTaskTerminal = { state: "failed", reason: "recovery_uncertain" };
  assert.deepEqual(projectPreviewMachine(value, { runId }).mediaTaskTerminal, value.mediaTaskTerminal);
  value.mediaTaskTerminal.rawCode = "do-not-publish-me";
  assert.equal(projectPreviewMachine(value, { runId }).mediaTaskTerminal, null);
});

test("tool identity refusal remains latched across later matching observations", () => {
  const initial = [{ field: "node", outcome: "mismatch" }, { field: "python", outcome: "match" }];
  const recovered = [{ field: "node", outcome: "match" }, { field: "python", outcome: "match" }];
  assert.deepEqual(latchToolIdentityDiagnostics([], initial), initial);
  assert.deepEqual(latchToolIdentityDiagnostics(initial, recovered), initial);
  assert.deepEqual(latchToolIdentityDiagnostics([], [{ field: "node", outcome: "unavailable" }]),
    [{ field: "node", outcome: "unavailable" }]);
  assert.deepEqual(latchToolIdentityDiagnostics([{ field: "node", outcome: "match" }], initial), initial);
  assert.equal(latchToolIdentityDiagnostics([], [{ field: "node", outcome: "mismatch", value: "secret" }]), null);
});

function ownedFixture(run) {
  const root = makeTempRoot("navia-preview-closeout-");
  fs.mkdirSync(path.join(root, "evidence/bvid-5-BV1HTbi6LERi"), { recursive: true });
  fs.mkdirSync(path.join(root, "private"));
  const receipt = path.join(root, "evidence/bvid-5-BV1HTbi6LERi/b5-source-receipt.json");
  const state = path.join(root, "private/human-preview.json");
  fs.writeFileSync(receipt, JSON.stringify(machine()));
  fs.writeFileSync(state, JSON.stringify(preview()));
  try { return run({ root, receipt, state }); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test("actual receipt reader retains partial A without declaring pair ready", () => ownedFixture(({ root }) => {
  const result = readPreviewCloseout({ root, runId });
  assert.equal(result.projectionFailed, false);
  assert.equal(result.machine.attempted.requestCount, 3);
  assert.equal(result.machine.providerTransport.attempts.length, 3);
  assert.equal(result.preview.views[0].lastObservedCoreReady, true);
  assert.equal(result.preview.allRequestedViewsReady, false);
  assert.equal(result.preview.coreEverReady, false);
  assert.equal(result.preview.fullReady, false);
}));

for (const field of ["runId", "registrySha256", "sourceIdentity"]) {
  test(`machine refuses foreign ${field}`, () => {
    const value = machine(); value[field] = "foreign";
    assert.equal(projectPreviewMachine(value, { runId }), null);
  });
}

test("failure detail is not a public failure code", () => {
  const value = machine(); value.failureCode = "Bearer private-value";
  assert.equal(projectPreviewMachine(value, { runId }), null);
});

test("missing machine stays missing and cannot self-anchor preview", () => ownedFixture(({ root, receipt }) => {
  fs.unlinkSync(receipt);
  const result = readPreviewCloseout({ root, runId });
  assert.equal(result.projectionFailed, true);
  assert.equal(result.diagnosticAvailability.machine, "missing");
  assert.equal(result.diagnosticAvailability.preview, "unanchored");
  assert.equal(result.preview, null);
}));

test("malformed machine is distinguished from missing", () => ownedFixture(({ root, receipt }) => {
  fs.writeFileSync(receipt, "{");
  assert.equal(readPreviewCloseout({ root, runId }).diagnosticAvailability.machine, "invalid");
}));

test("safe tool identity facts survive an unrelated machine identity refusal", () => ownedFixture(({ root, receipt }) => {
  const facts = [{ field: "node", outcome: "mismatch" }];
  fs.writeFileSync(receipt, JSON.stringify({ ...machine(), registrySha256: "foreign",
    executionClosure: { toolIdentityDiagnostics: facts } }));
  const result = readPreviewCloseout({ root, runId });
  assert.equal(result.machine, null);
  assert.equal(result.diagnosticAvailability.machine, "invalid");
  assert.equal(result.toolIdentityDiagnosticStatus, "valid");
  assert.deepEqual(result.toolIdentityDiagnostics, facts);
  assert.equal(result.projectionFailed, true);
}));

test("malformed tool identity facts fail closed independently of machine identity", () => ownedFixture(({ root, receipt }) => {
  fs.writeFileSync(receipt, JSON.stringify({ ...machine(), registrySha256: "foreign",
    executionClosure: { toolIdentityDiagnostics: [{ field: "node", outcome: "mismatch", path: "/private/tool" }] } }));
  const result = readPreviewCloseout({ root, runId });
  assert.equal(result.machine, null);
  assert.equal(result.toolIdentityDiagnosticStatus, "invalid");
  assert.deepEqual(result.toolIdentityDiagnostics, []);
  assert.equal(result.projectionFailed, true);
  assert.equal(JSON.stringify(result).includes("/private/tool"), false);
}));

test("foreign preview task is rejected against the independent machine", () => {
  const value = preview(); value.taskId = "media_task_" + "6".repeat(32);
  assert.equal(projectPreviewMetadata(value, { runId, machine: projectPreviewMachine(machine(), { runId }) }), null);
});

test("second view cannot reuse the primary task", () => {
  const value = preview(); value.views.push({ ...value.views[0], order: "6", bvid: "BV1qM9fB8Eb2" });
  assert.equal(projectPreviewMetadata(value, { runId, machine: projectPreviewMachine(machine(), { runId }) }), null);
});

test("extra text, paths and Provider identity are never projected", () => ownedFixture(({ root, state }) => {
  const value = preview(); value.secret = "private-plain-text"; value.views[0].providerId = "forbidden-provider-value-729";
  value.views[0].workspaceUrl = "/synthetic/private/root";
  fs.writeFileSync(state, JSON.stringify(value));
  const out = JSON.stringify(readPreviewCloseout({ root, runId }));
  for (const text of ["private-plain-text", "forbidden-provider-value-729", "/synthetic/private/root"]) assert.equal(out.includes(text), false);
}));

test("both-ready requires A-B-A proof, not two stale ready flags", () => {
  const value = preview(); value.views.push({ order: "6", bvid: "BV1qM9fB8Eb2",
    taskId: "media_task_" + "6".repeat(32), coreReady: true, seekLocated: true });
  value.allRequestedViewsReady = true;
  const projectedMachine = projectPreviewMachine(machine(), { runId });
  assert.equal(projectPreviewMetadata(value, { runId, machine: projectedMachine }), null);
  value.switchVerification = [0, 1, 0].map(index => ({ order: value.views[index].order,
    bvid: value.views[index].bvid, taskId: value.views[index].taskId, shellTaskIdMatched: true,
    workspaceCurrent: true, workspaceCommitted: true, seekLocated: true, playerSourceMatched: true }));
  assert.equal(projectPreviewMetadata(value, { runId, machine: projectedMachine }), null);
  value.views[1].publication = { artifactBound: true, artifactSha256: "6".repeat(64),
    displayCleanupKnown: true, displayAccountingKnown: true, requestCount: 2, taskRevision: 1,
    qualityStatus: "complete" };
  assert.equal(projectPreviewMetadata(value, { runId, machine: projectedMachine }).sequentialSwitchChecks.length, 3);
  value.views[1].publication.requestCount = 0;
  assert.equal(projectPreviewMetadata(value, { runId, machine: projectedMachine }), null);
});

test("receipt symlink is refused", () => ownedFixture(({ root, receipt }) => {
  const target = path.join(root, "other.json"); fs.renameSync(receipt, target); fs.symlinkSync(target, receipt);
  assert.equal(readPreviewCloseout({ root, runId }).diagnosticAvailability.machine, "invalid");
}));

test("module owns registry in real ESM scope, not an injected test parameter", () => ownedFixture(({ root }) => {
  const owner = new URL("../lib/preview_closeout.mjs", import.meta.url).href;
  const registry = new URL("../lib/registry.mjs", import.meta.url).href;
  const source = `{ const { ACTIVE_REGISTRY_SHA256 } = await import(${JSON.stringify(registry)}); }
    const { readPreviewCloseout } = await import(${JSON.stringify(owner)});
    const result = readPreviewCloseout({ root: ${JSON.stringify(root)}, runId: ${JSON.stringify(runId)} });
    if (result.machine === null || result.projectionFailed) process.exitCode = 1;
    console.log(JSON.stringify({ valid: result.machine !== null, available: result.diagnosticAvailability }));`;
  const result = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", source], { encoding: "utf8" }));
  assert.equal(result.valid, true);
}));

test("future controller uses the actual scoped closeout composition", () => ownedFixture(({ root }) => {
  const correction = JSON.parse(fs.readFileSync(new URL(
    "../../../docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-closeout-correction.json", import.meta.url)));
  const source = `import fs from "node:fs"; import crypto from "node:crypto";
    const root=${JSON.stringify(root)},op={runId:${JSON.stringify(runId)}},state={};
    { const { ACTIVE_REGISTRY_SHA256 }=await import("./scripts/stage_b_b5_3/lib/registry.mjs"); }
    ${correction.integration.machineSection}
    ${correction.integration.bindSection}
    const report={diagnosticAvailability:receiptCloseout.diagnosticAvailability,projectionFailed:receiptCloseout.projectionFailed};
    if (!machine || machine.attempted.requestCount!==3 || !state.previewOutcome || report.projectionFailed) process.exitCode=1;
    console.log(JSON.stringify(report));`;
  const report = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", source], { encoding: "utf8" }));
  assert.equal(report.diagnosticAvailability.machine, "valid");
  assert.equal(report.projectionFailed, false);
}));

test("artifact proof and machine come from the same single read", () => ownedFixture(({ root, receipt }) => {
  const raw = machine(); raw.taskRevision = 2;
  const bytes = Buffer.from(JSON.stringify({ binding: { taskId, sourceIdentity: raw.sourceIdentity, taskRevision: 2 },
    quality: { status: "complete" }, receipt: { requestCount: 3 } }));
  raw.derivativeSha256 = createHash("sha256").update(bytes).digest("hex");
  fs.writeFileSync(receipt, JSON.stringify(raw));
  fs.writeFileSync(path.join(path.dirname(receipt), "derivative-v2.1.json"), bytes);
  const result = readPreviewCloseout({ root, runId });
  assert.equal(result.primaryProof.artifactBound, true);
  assert.equal(result.primaryProof.taskRevision, 2);
  fs.appendFileSync(path.join(path.dirname(receipt), "derivative-v2.1.json"), " ");
  assert.equal(readPreviewCloseout({ root, runId }).primaryProof.artifactBound, false);
}));

test("actual controller rejects invalid machine without retaining old artifact proof", () => ownedFixture(({ root, receipt }) => {
  fs.writeFileSync(receipt, JSON.stringify({ ...machine(), registrySha256: "foreign" }));
  const correction = JSON.parse(fs.readFileSync(new URL(
    "../../../docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-closeout-correction.json", import.meta.url)));
  const source = `const root=${JSON.stringify(root)},op={runId:${JSON.stringify(runId)}},state={};
    ${correction.integration.machineSection}
    ${correction.integration.bindSection}
    if(machine!==null || primaryProof!==null || receiptCloseout.projectionFailed!==true) process.exitCode=1;
    console.log(JSON.stringify({failed:receiptCloseout.projectionFailed}));`;
  assert.equal(JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", source], { encoding: "utf8" })).failed, true);
}));

// The COMBINATION profile: its own private v3 record and its own strict
// projection.  The historical v2 "core" record keeps its own meaning.
const secondaryTaskId = "media_task_" + "6".repeat(32);
const combination = () => {
  const views = [
    { order: "5", bvid: "BV1HTbi6LERi", taskId, taskRevision: 2,
      sourceIdentity: "portal:bilibili:BV1HTbi6LERi:unit:1", coreReady: true, seekLocated: true,
      switchVerified: true, publication: null },
    { order: "6", bvid: "BV1qM9fB8Eb2", taskId: secondaryTaskId, taskRevision: 2,
      sourceIdentity: "portal:bilibili:BV1qM9fB8Eb2:unit:1", coreReady: true, seekLocated: true,
      switchVerified: true, publication: { artifactBound: true, artifactSha256: "6".repeat(64),
        displayCleanupKnown: true, displayAccountingKnown: true, requestCount: 3, taskRevision: 2,
        qualityStatus: "complete" } },
  ];
  return { schemaVersion: "navia-human-preview/v3", previewMode: "full_primary_core_secondary", runId,
    candidate: false, stagePass: false, semanticReviewPerformed: false,
    bvid: "BV1HTbi6LERi", taskId,
    graphRequestMaximum: 1, graphPostsAdmitted: 1, graphPostsBlocked: 0, foreignGraphPostsBlocked: 0,
    graphOperationId: "synthetic-operation", graphTerminal: "published", graphFailureCode: null,
    graphCleanupState: "complete", graphCleanupKnown: true,
    layoutDragged: true, layoutReopened: true, seekLocated: true,
    requestedViews: 2, allRequestedViewsReady: true,
    primaryCoreReady: true, primaryFullReady: true, secondaryCoreReady: true, pairReady: true,
    completeMediaFeedbackReady: true,
    primaryCoreEverReady: true, primaryFullEverReady: true, secondaryCoreEverReady: true,
    pairEverReady: true, completeMediaFeedbackEverReady: true,
    additionalViewFailure: null, views,
    switchVerification: [0, 1, 0].map(index => ({ order: views[index].order, bvid: views[index].bvid,
      taskId: views[index].taskId, taskRevision: views[index].taskRevision,
      sourceIdentity: views[index].sourceIdentity, shellTaskIdMatched: true, workspaceCurrent: true,
      workspaceCommitted: true, seekLocated: true, playerSourceMatched: true })) };
};
const projectedMachine = () => projectPreviewMachine(machine(), { runId });
const primaryProof = () => ({ artifactBound: true, sourceQualified: true });

test("the combination projection keeps the separated readiness of its own v3 record", () => {
  const projected = projectPreviewMetadata(combination(),
    { runId, machine: projectedMachine(), primaryProof: primaryProof() });
  assert.equal(projected.previewMode, "full_primary_core_secondary");
  assert.equal(projected.primaryCoreEverReady, true);
  assert.equal(projected.primaryFullEverReady, true);
  assert.equal(projected.secondaryCoreEverReady, true);
  assert.equal(projected.pairEverReady, true);
  assert.equal(projected.completeMediaFeedbackEverReady, true);
  assert.equal(projected.sequentialSwitchChecks.length, 3);
  assert.equal(projected.views.length, 2);
  assert.equal(projected.views[1].publication.artifactBound, true);
  assert.equal(projected.graphPostsAdmitted, 1);
  assert.equal(projected.graphTerminal, "published");
  assert.equal(projected.graphFailureCode, null);
  assert.equal(projected.graphCleanupState, "complete");
});

test("the combination projection preserves only closed graph terminal facts", () => {
  const machine = projectedMachine();
  const failed = { ...combination(), graphTerminal: "failed", graphFailureCode: "CONCEPT_GRAPH_INVALID",
    graphCleanupKnown: false, graphCleanupState: "complete", primaryFullReady: false,
    primaryFullEverReady: false, completeMediaFeedbackReady: false,
    completeMediaFeedbackEverReady: false };
  const projected = projectPreviewMetadata(failed, { runId, machine, primaryProof: primaryProof() });
  assert.equal(projected.graphTerminal, "failed");
  assert.equal(projected.graphFailureCode, "CONCEPT_GRAPH_INVALID");
  for (const change of [{ graphFailureCode: "Bearer /private/path" }, { graphCleanupState: "secret" }]) {
    assert.equal(projectPreviewMetadata({ ...failed, ...change }, { runId, machine, primaryProof: primaryProof() }), null);
  }
  const contradictory = { ...combination(), graphFailureCode: "CONCEPT_GRAPH_INVALID" };
  assert.equal(projectPreviewMetadata(contradictory, { runId, machine, primaryProof: primaryProof() }), null);
  for (const change of [{ graphTerminal: "failed", graphFailureCode: null },
    { graphTerminal: "cancelled", graphFailureCode: "CONCEPT_GRAPH_INVALID" }]) {
    assert.equal(projectPreviewMetadata({ ...combination(), ...change },
      { runId, machine, primaryProof: primaryProof() }), null);
  }
});

test("the combination projection refuses a missing identity or a foreign task", () => {
  const machine = projectedMachine();
  for (const change of [{ runId: "foreign" }, { taskId: "media_task_" + "7".repeat(32) },
    { bvid: "BV1qM9fB8Eb2" }, { previewMode: "core" }, { schemaVersion: "navia-human-preview/v2" },
    { candidate: true }, { stagePass: true }]) {
    assert.equal(projectPreviewMetadata({ ...combination(), ...change },
      { runId, machine, primaryProof: primaryProof() }), null, JSON.stringify(change));
  }
});

test("the combination projection refuses a graph overrun and a foreign graph request", () => {
  const machine = projectedMachine();
  for (const change of [{ graphRequestMaximum: 2 }, { graphPostsAdmitted: 2 }, { graphPostsAdmitted: 0 },
    { graphPostsBlocked: -1 }, { foreignGraphPostsBlocked: -1 }]) {
    assert.equal(projectPreviewMetadata({ ...combination(), ...change },
      { runId, machine, primaryProof: primaryProof() }), null, JSON.stringify(change));
  }
});

test("the combination projection refuses a duplicate task and a wrong revision", () => {
  const machine = projectedMachine();
  const duplicate = combination();
  duplicate.views[1].taskId = taskId;
  assert.equal(projectPreviewMetadata(duplicate, { runId, machine, primaryProof: primaryProof() }), null);
  const wrongRevision = combination();
  wrongRevision.views[1].taskRevision = 0;
  assert.equal(projectPreviewMetadata(wrongRevision, { runId, machine, primaryProof: primaryProof() }), null);
  const foreignSource = combination();
  foreignSource.views[1].sourceIdentity = "portal:bilibili:foreign:unit:1";
  assert.equal(projectPreviewMetadata(foreignSource, { runId, machine, primaryProof: primaryProof() }), null);
});

test("the combination projection refuses a missing A-B-A and an unbound secondary publication", () => {
  const machine = projectedMachine();
  const withoutSwitch = combination();
  delete withoutSwitch.switchVerification;
  assert.equal(projectPreviewMetadata(withoutSwitch, { runId, machine, primaryProof: primaryProof() }), null);
  const withoutPublication = combination();
  withoutPublication.views[1].publication = null;
  assert.equal(projectPreviewMetadata(withoutPublication, { runId, machine, primaryProof: primaryProof() }), null);
});

test("the combination projection refuses a window without the primary artifact binding", () => {
  const value = combination();
  assert.equal(projectPreviewMetadata(value,
    { runId, machine: projectedMachine(), primaryProof: { artifactBound: false } }), null);
  assert.equal(projectPreviewMetadata(value,
    { runId, machine: projectedMachine(), primaryProof: null }), null);
});

test("an honest negative combination record is projected and never becomes ready", () => {
  const value = combination();
  value.secondaryCoreEverReady = false; value.pairEverReady = false;
  value.completeMediaFeedbackEverReady = false; value.completeMediaFeedbackReady = false;
  value.pairReady = false; value.secondaryCoreReady = false;
  value.views = [value.views[0]];
  value.allRequestedViewsReady = false;
  delete value.switchVerification;
  const projected = projectPreviewMetadata(value, { runId, machine: projectedMachine(), primaryProof: primaryProof() });
  assert.equal(projected.completeMediaFeedbackEverReady, false);
  assert.equal(projected.pairEverReady, false);
  assert.equal(projected.secondaryCoreEverReady, false);
  assert.equal(projected.views.length, 1);
});

test("owned graph refusal survives a missing normal preview projection without leaking raw content", () => ownedFixture(({ root, receipt, state }) => {
  const raw = machine();
  raw.taskRevision = 2;
  raw.disposition = "complete";
  raw.sourceProducerDiagnostic = sourceDiagnostic();
  const bytes = Buffer.from(JSON.stringify({ binding: { taskId, sourceIdentity: raw.sourceIdentity, taskRevision: 2 },
    quality: { status: "complete" }, receipt: { requestCount: 3 } }));
  raw.derivativeSha256 = createHash("sha256").update(bytes).digest("hex");
  fs.writeFileSync(receipt, JSON.stringify(raw));
  fs.writeFileSync(path.join(path.dirname(receipt), "derivative-v2.1.json"), bytes);
  const operationId = "11111111-1111-4111-8111-111111111111";
  const idempotencyKey = "33333333-3333-4333-8333-333333333333";
  const privateRoot = path.dirname(state);
  fs.chmodSync(privateRoot, 0o700);
  const spentFile = path.join(privateRoot, "human-preview-graph-spent.json");
  const admission = createGraphAdmission({ taskId, persist: spent => fs.writeFileSync(spentFile, JSON.stringify(spent)) });
  admission.claim({ taskId, idempotencyKey });
  const authority = { operationId, taskId, idempotencyKey, state: "failed", failureCode: "CONCEPT_GRAPH_INVALID" };
  assert.equal(writePreviewGraphRefusalAuthority(privateRoot, {
    runId, operation: { ...authority, idempotencyKey: operationId }, admission,
  }), false);
  assert.equal(writePreviewGraphRefusalAuthority(privateRoot, { runId, operation: authority, admission }), true);
  const written = projectCombinationRecord({ ...combination(), graphTerminal: "failed", graphFailureCode: "CONCEPT_GRAPH_INVALID",
    primaryFullReady: false, primaryFullEverReady: false, secondaryCoreReady: false, secondaryCoreEverReady: false,
    pairReady: false, pairEverReady: false, completeMediaFeedbackReady: false, completeMediaFeedbackEverReady: false,
    layoutDragged: false, layoutReopened: false, allRequestedViewsReady: false,
    graphOperationId: operationId, graphPostsAdmitted: 1, graphFailureBinding: { taskId, operationId },
    graphFailureDiagnostic: { validationStage: "response_unpack", failureClass: "choice_count",
      nodeCount: null, edgeCount: null, violations: [], raw: "/private/fixture-secret" } });
  assert.equal(JSON.stringify(written).includes("fixture-secret"), false);
  const value = { ...written, views: null };
  const graphCustody = { privateIdentity: privateDirectoryIdentity(privateRoot), beforeCutoff: () => true };
  const read = (fields, custody = graphCustody) => {
    fs.writeFileSync(state, JSON.stringify({ ...value, ...fields }));
    return readPreviewCloseout({ root, runId, graphCustody: custody });
  };
  const result = read({});
  assert.equal(result.preview, null);
  assert.deepEqual(result.graphRefusal, { validationStage: "response_unpack", failureClass: "choice_count",
    bindingSha256: createHash("sha256").update(JSON.stringify([runId, taskId, operationId])).digest("hex") });
  assert.equal(JSON.stringify(result).includes("fixture-secret"), false);
  fs.writeFileSync(receipt, JSON.stringify({ ...raw, disposition: "failed" }));
  const failed = read({});
  assert.equal(failed.machine.disposition, "failed");
  assert.equal(failed.preview, null);
  assert.deepEqual(failed.graphRefusal, result.graphRefusal);
  for (const contradiction of [{ primaryFullEverReady: true }, { secondaryCoreEverReady: true },
    { pairReady: true }, { layoutReopened: true }, { graphOutboundRequests: 1 }]) {
    assert.equal(read(contradiction).graphRefusal, null);
  }
  for (const disposition of ["limited", "blocked"]) {
    fs.writeFileSync(receipt, JSON.stringify({ ...raw, disposition }));
    assert.equal(read({}).graphRefusal, null);
  }
  const artifactPath = path.join(path.dirname(receipt), "derivative-v2.1.json");
  for (const [quality, requestCount] of [["rejected", 3], ["complete", null]]) {
    const candidate = JSON.parse(bytes);
    candidate.quality.status = quality;
    candidate.receipt.requestCount = requestCount;
    const changedBytes = JSON.stringify(candidate);
    fs.writeFileSync(artifactPath, changedBytes);
    fs.writeFileSync(receipt, JSON.stringify({ ...raw, disposition: "failed",
      derivativeSha256: createHash("sha256").update(changedBytes).digest("hex"),
      provider: { attempted: { attemptCount: 1, requestCount } } }));
    const refused = read({});
    assert.equal(refused.primaryProof.artifactBound, true);
    assert.equal(refused.graphRefusal, null);
  }
  fs.writeFileSync(artifactPath, bytes);
  fs.writeFileSync(receipt, JSON.stringify(raw));
  const foreign = "22222222-2222-4222-8222-222222222222";
  for (const mutation of [{ runId: "other" }, { taskId: "other" },
    { graphFailureBinding: { taskId, operationId: foreign } },
    { graphFailureBinding: { taskId, operationId: foreign }, graphOperationId: foreign },
    { graphPostsAdmitted: 0 }, { graphTerminal: "published" }, { graphFailureCode: "unknown" },
    { graphFailureDiagnostic: { ...value.graphFailureDiagnostic, validationStage: "private-text" } }]) {
    assert.equal(read(mutation).graphRefusal, null);
  }
  for (const custody of [null, { ...graphCustody, beforeCutoff: () => false },
    { ...graphCustody, privateIdentity: { ...graphCustody.privateIdentity, ino: 0 } }]) {
    assert.equal(read({}, custody).graphRefusal, null);
  }
  fs.writeFileSync(spentFile, JSON.stringify({ taskId, idempotencyKey: foreign }));
  assert.equal(read({}).graphRefusal, null);
  fs.writeFileSync(spentFile, JSON.stringify({ taskId, idempotencyKey }));
  fs.unlinkSync(path.join(path.dirname(receipt), "derivative-v2.1.json"));
  assert.equal(read({}).graphRefusal, null);
}));

test("the historical v2 core record keeps its own projection next to the v3 one", () => {
  const projected = projectPreviewMetadata(preview(), { runId, machine: projectedMachine() });
  assert.equal(projected.previewMode, "core");
  assert.equal(projected.fullReady, false);
  assert.equal(projected.everReady, false);
  // A v2 record never becomes a combination projection.
  assert.equal(projectPreviewMetadata(preview(), { runId, machine: projectedMachine() }).primaryCoreEverReady, undefined);
});

test("the combination record never projects private text, a path or a Provider identity", () => {
  const value = combination();
  value.secret = "private-plain-text";
  value.views[0].workspaceUrl = "/synthetic/private/root";
  value.views[0].providerId = "forbidden-provider-value-729";
  const projected = projectPreviewMetadata(value, { runId, machine: projectedMachine(), primaryProof: primaryProof() });
  const out = JSON.stringify(projected);
  for (const text of ["private-plain-text", "/synthetic/private/root", "forbidden-provider-value-729"]) {
    assert.equal(out.includes(text), false);
  }
});


test("the current readiness is proved by the current facts and never by a boolean", () => {
  const machine = projectedMachine();
  // A current readiness without the proof of its own view is a refusal.
  const withoutPrimaryProof = combination();
  withoutPrimaryProof.primaryCoreReady = true;
  withoutPrimaryProof.views[0].coreReady = false;
  assert.equal(projectPreviewMetadata(withoutPrimaryProof, { runId, machine, primaryProof: primaryProof() }), null);
  const withoutSecondaryPublication = combination();
  withoutSecondaryPublication.secondaryCoreReady = true;
  withoutSecondaryPublication.views[1].publication = null;
  assert.equal(projectPreviewMetadata(withoutSecondaryPublication, { runId, machine, primaryProof: primaryProof() }), null);
  const withoutSwitch = combination();
  withoutSwitch.pairReady = true;
  withoutSwitch.allRequestedViewsReady = true;
  delete withoutSwitch.switchVerification;
  assert.equal(projectPreviewMetadata(withoutSwitch, { runId, machine, primaryProof: primaryProof() }), null);
  const withoutLayout = combination();
  withoutLayout.primaryFullReady = true;
  withoutLayout.layoutDragged = false;
  assert.equal(projectPreviewMetadata(withoutLayout, { runId, machine, primaryProof: primaryProof() }), null);
});

test("the current facts never contradict the historical ones", () => {
  const machine = projectedMachine();
  for (const field of ["primaryCoreReady", "primaryFullReady", "secondaryCoreReady", "pairReady",
    "completeMediaFeedbackReady"]) {
    const value = combination();
    value[field] = true;
    value[field.replace("Ready", "EverReady")] = false;
    assert.equal(projectPreviewMetadata(value, { runId, machine, primaryProof: primaryProof() }), null, field);
  }
});

test("a normal close keeps the proven historical facts and drops the current ones", () => {
  const machine = projectedMachine();
  const value = combination();
  value.primaryCoreReady = false; value.primaryFullReady = false; value.secondaryCoreReady = false;
  value.pairReady = false; value.completeMediaFeedbackReady = false;
  value.allRequestedViewsReady = false;
  const projected = projectPreviewMetadata(value, { runId, machine, primaryProof: primaryProof() });
  assert.equal(projected.completeMediaFeedbackEverReady, true);
  assert.equal(projected.completeMediaFeedbackReady, false);
  assert.equal(projected.pairEverReady, true);
});

test("a run that failed before its graph is an honest negative and not a refusal", () => {
  const machine = projectedMachine();
  const value = combination();
  value.graphPostsAdmitted = 0;
  value.graphTerminal = null;
  value.layoutDragged = false; value.layoutReopened = false;
  value.primaryFullEverReady = false; value.completeMediaFeedbackEverReady = false;
  value.primaryFullReady = false; value.completeMediaFeedbackReady = false;
  const projected = projectPreviewMetadata(value, { runId, machine, primaryProof: primaryProof() });
  assert.equal(projected.graphPostsAdmitted, 0);
  assert.equal(projected.completeMediaFeedbackEverReady, false);
  // A full readiness without EXACTLY ONE admitted graph is a refusal.
  const overrun = combination();
  overrun.graphPostsAdmitted = 0;
  assert.equal(projectPreviewMetadata(overrun, { runId, machine, primaryProof: primaryProof() }), null);
});

test("the registered revision is bound to the publication of that view and to the switching", () => {
  const machine = projectedMachine();
  const wrongPublication = combination();
  wrongPublication.views[1].publication.taskRevision = 3;
  assert.equal(projectPreviewMetadata(wrongPublication, { runId, machine, primaryProof: primaryProof() }), null);
  const wrongSwitchRevision = combination();
  wrongSwitchRevision.switchVerification[1].taskRevision = 7;
  assert.equal(projectPreviewMetadata(wrongSwitchRevision, { runId, machine, primaryProof: primaryProof() }), null);
  const wrongSwitchSource = combination();
  wrongSwitchSource.switchVerification[1].sourceIdentity = "portal:bilibili:foreign:unit:1";
  assert.equal(projectPreviewMetadata(wrongSwitchSource, { runId, machine, primaryProof: primaryProof() }), null);
});


test("a closed view keeps its proven history and never becomes a current pair", () => {
  const machine = projectedMachine();
  const value = combination();
  // The REAL refresh helper moved the closed view to not-ready.
  value.views[1].coreReady = false;
  value.secondaryCoreReady = false;
  value.pairReady = false;
  value.completeMediaFeedbackReady = false;
  value.allRequestedViewsReady = false;
  const projected = projectPreviewMetadata(value, { runId, machine, primaryProof: primaryProof() });
  assert.notEqual(projected, null);
  assert.equal(projected.pairEverReady, true);
  assert.equal(projected.secondaryCoreEverReady, true);
  assert.equal(projected.completeMediaFeedbackEverReady, true);
  // The history never promises a current experience.
  assert.equal(projected.pairReady, false);
  assert.equal(projected.secondaryCoreReady, false);
  assert.equal(projected.allRequestedViewsReady, false);
});

test("a current pair without the current readiness of both views is refused", () => {
  const machine = projectedMachine();
  const value = combination();
  value.views[1].coreReady = false;
  value.secondaryCoreReady = false;
  value.pairReady = true;
  assert.equal(projectPreviewMetadata(value, { runId, machine, primaryProof: primaryProof() }), null);
  // The same history without the current pair claim is a legitimate record.
  value.pairReady = false;
  value.completeMediaFeedbackReady = false;
  assert.notEqual(projectPreviewMetadata(value, { runId, machine, primaryProof: primaryProof() }), null);
});

// ---- the NEGATIVE-ONLY early authority acquisition observation -------------
//
// The public machine row is refused when the NORMAL media task identity is
// absent. The negative observation is the strictly bound substitute of that
// refused row: it is never a machine row, never a source qualification, never
// a proof and never a PASS.

const negativeObservation = () => projectNegativeAuthorityAcquisitionObservation({
  httpStatus: 200, identityMatched: true, state: "blocked", failureCode: null,
});

// The typed generated runner receipt of an EARLY authority outcome: no media
// task was ever created, so the normal machine identity does not exist. The
// parent receipt itself is a BLOCKED AUTHORITY outcome: its stable
// disposition, its stable failure code and its own Stage A diagnostic carry
// that same phase.
const blockedAuthorityDiagnostic = (overrides = {}) => ({
  ...newStageADiagnostic(), code: STAGE_A_CODE.AUTHORITY_BLOCKED, phase: "authority-blocked", ...overrides,
});

const earlyAuthorityReceipt = (overrides = {}) => ({
  ...machine(), taskId: null, taskRevision: null, sourceIdentity: null,
  disposition: "blocked", failureCode: "B6_STAGE_A_AUTHORITY_BLOCKED",
  stageADiagnostic: blockedAuthorityDiagnostic(),
  provider: { attempted: { attemptCount: 0, requestCount: null } },
  authorityAcquisitionObservation: negativeObservation(), ...overrides,
});

function earlyAuthorityFixture(run) {
  const root = makeTempRoot("navia-preview-early-authority-");
  fs.mkdirSync(path.join(root, "evidence/bvid-5-BV1HTbi6LERi"), { recursive: true });
  fs.mkdirSync(path.join(root, "private"));
  const receipt = path.join(root, "evidence/bvid-5-BV1HTbi6LERi/b5-source-receipt.json");
  fs.writeFileSync(receipt, JSON.stringify(earlyAuthorityReceipt()));
  try { return run({ root, receipt }); }
  finally { fs.rmSync(root, { recursive: true, force: true }); }
}

test("an early authority receipt keeps the negative observation when the machine row is refused", () => {
  const receipt = earlyAuthorityReceipt();
  assert.equal(projectPreviewMachine(receipt, { runId }), null);
  const value = projectNegativeAuthorityAcquisition(receipt, { runId });
  assert.deepEqual(value, negativeObservation());
  assert.equal(value.taskIdentityBound, false);
  assert.equal(value.sourceQualified, false);
});

test("the closeout reader preserves the negative observation without repairing the machine row", () => earlyAuthorityFixture(({ root }) => {
  const result = readPreviewCloseout({ root, runId });
  // The machine row stays refused and the projection stays failed: a
  // diagnostic never repairs a refusal and it never authorizes anything.
  assert.equal(result.machine, null);
  assert.equal(result.diagnosticAvailability.machine, "invalid");
  assert.equal(result.projectionFailed, true);
  assert.deepEqual(result.negativeAuthorityAcquisition, negativeObservation());
}));

test("the negative observation never carries a task identity, a source identity or a digest", () => earlyAuthorityFixture(({ root }) => {
  const text = JSON.stringify(readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition);
  assert.equal(text.includes(taskId), false);
  assert.equal(text.includes("portal:bilibili"), false);
  assert.equal(/[0-9a-f]{64}/.test(text), false);
  assert.equal(text.includes("httpStatus"), false);
}));

test("the negative observation is refused when a normal media task identity exists", () => {
  // The two rows can never coexist: a source that HAS a machine identity is
  // never described by a negative early-authority observation.
  assert.equal(projectNegativeAuthorityAcquisition(machine(), { runId }), null);
  assert.equal(projectNegativeAuthorityAcquisition(
    earlyAuthorityReceipt({ taskId: "media_task_" + "b".repeat(32) }), { runId }), null);
  // A malformed task id value is not an ABSENT identity either.
  assert.equal(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt({ taskId: "unknown" }), { runId }), null);
});

test("the negative observation is refused for a foreign run, order, bvid or registry", () => {
  for (const [field, value] of [["runId", "foreign-run"], ["order", 6], ["bvid", "BV1qM9fB8Eb2"],
    ["registrySha256", "foreign-registry"], ["schemaVersion", "v3-5.10-b5-3-source-receipt/v2"]]) {
    assert.equal(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt({ [field]: value }), { runId }), null, field);
  }
  assert.equal(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt(), { runId: "foreign-run" }), null);
  assert.equal(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt(), { runId: "" }), null);
});

test("an absent or a malformed negative observation stays absent", () => earlyAuthorityFixture(({ root, receipt }) => {
  const without = earlyAuthorityReceipt(); delete without.authorityAcquisitionObservation;
  fs.writeFileSync(receipt, JSON.stringify(without));
  assert.equal(readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition, null);
  fs.writeFileSync(receipt, JSON.stringify(earlyAuthorityReceipt({ authorityAcquisitionObservation: null })));
  assert.equal(readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition, null);
  fs.writeFileSync(receipt, JSON.stringify(earlyAuthorityReceipt({
    authorityAcquisitionObservation: { ...negativeObservation(), rawBody: "private-value" } })));
  assert.equal(readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition, null);
  fs.writeFileSync(receipt, JSON.stringify(earlyAuthorityReceipt({
    authorityAcquisitionObservation: { ...negativeObservation(), sourceQualified: true } })));
  assert.equal(readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition, null);
}));

test("a normal machine receipt keeps no negative observation at all", () => ownedFixture(({ root }) => {
  const result = readPreviewCloseout({ root, runId });
  assert.equal(result.machine !== null, true);
  assert.equal(result.projectionFailed, false);
  assert.equal(result.negativeAuthorityAcquisition, null);
}));

test("the validator and the projection agree on the exact observation", () => {
  const value = negativeObservation();
  assert.equal(validateNegativeAuthorityAcquisitionObservation(value).ok, true);
  assert.deepEqual(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt(), { runId }), value);
});

// ---- the negative interpretation is bound to the blocked authority phase --
//
// A negative observation is never interpreted on its own: the parent receipt
// must really BE a blocked authority outcome. No unrelated parent, no foreign
// observation and no contradictory HTTP/identity pair ever receives it.

test("the negative interpretation requires the blocked authority disposition and failure code", () => {
  for (const [label, overrides] of [
    ["a failed disposition", { disposition: "failed" }],
    ["a complete disposition", { disposition: "complete" }],
    ["a limited disposition", { disposition: "limited" }],
    ["an unknown disposition", { disposition: "unknown" }],
    ["a missing disposition", { disposition: undefined }],
    ["an unrelated failure code", { failureCode: "B6_RUNNER_UNEXPECTED_FAILURE" }],
    ["a media task failure code", { failureCode: "B6_STAGE_A_MEDIA_TASK_BLOCKED" }],
    ["a timeout failure code", { failureCode: "B6_STAGE_A_AUTHORITY_TIMEOUT" }],
    ["a missing failure code", { failureCode: null }],
  ]) {
    assert.equal(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt(overrides), { runId }), null, label);
  }
});

test("the negative interpretation requires the exact blocked authority Stage A diagnostic", () => {
  for (const [label, overrides] of [
    ["an absent diagnostic", { stageADiagnostic: null }],
    ["a missing diagnostic", { stageADiagnostic: undefined }],
    ["a malformed diagnostic", { stageADiagnostic: { code: STAGE_A_CODE.AUTHORITY_BLOCKED, phase: "authority-blocked" } }],
    ["a diagnostic with an extra key", { stageADiagnostic: { ...blockedAuthorityDiagnostic(), rawBody: "private" } }],
    ["a diagnostic with a missing key", { stageADiagnostic: (() => {
      const value = blockedAuthorityDiagnostic(); delete value.elapsedBucket; return value; })() }],
    ["an authority timeout diagnostic", { stageADiagnostic: blockedAuthorityDiagnostic({
      code: STAGE_A_CODE.AUTHORITY_TIMEOUT, phase: "authority-timeout" }) }],
    ["a media task diagnostic", { stageADiagnostic: blockedAuthorityDiagnostic({
      code: STAGE_A_CODE.MEDIA_TASK_BLOCKED, phase: "media-task-blocked" }) }],
    ["a product terminal diagnostic", { stageADiagnostic: blockedAuthorityDiagnostic({
      code: STAGE_A_CODE.PRODUCT_DENIED, phase: "product-terminal" }) }],
    ["a blocked authority code under another phase", { stageADiagnostic: blockedAuthorityDiagnostic({
      phase: "authority-unexpected" }) }],
    ["an unrelated phase under the blocked authority code", { stageADiagnostic: blockedAuthorityDiagnostic({
      phase: "outline-create-failed" }) }],
    ["a null code", { stageADiagnostic: blockedAuthorityDiagnostic({ code: null }) }],
  ]) {
    assert.equal(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt(overrides), { runId }), null, label);
  }
  // The single consistent parent keeps the observation.
  assert.deepEqual(projectNegativeAuthorityAcquisition(earlyAuthorityReceipt(), { runId }), negativeObservation());
});

test("a fake unrelated parent never receives the negative interpretation", () => earlyAuthorityFixture(({ root, receipt }) => {
  const accepted = readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition;
  assert.deepEqual(accepted, negativeObservation());
  for (const overrides of [
    { disposition: "failed", failureCode: "B6_RUNNER_UNEXPECTED_FAILURE" },
    { disposition: "blocked", failureCode: "B6_STAGE_A_MEDIA_TASK_BLOCKED",
      stageADiagnostic: blockedAuthorityDiagnostic({ code: STAGE_A_CODE.MEDIA_TASK_BLOCKED, phase: "media-task-blocked" }) },
    { disposition: "blocked", failureCode: STAGE_A_CODE.AUTHORITY_BLOCKED, stageADiagnostic: null },
    { disposition: "blocked", failureCode: STAGE_A_CODE.AUTHORITY_BLOCKED,
      stageADiagnostic: blockedAuthorityDiagnostic({ code: STAGE_A_CODE.AUTHORITY_TIMEOUT, phase: "authority-timeout" }) },
  ]) {
    fs.writeFileSync(receipt, JSON.stringify(earlyAuthorityReceipt(overrides)));
    const result = readPreviewCloseout({ root, runId });
    assert.equal(result.negativeAuthorityAcquisition, null, JSON.stringify(overrides.disposition));
    // The machine row stays refused and the projection stays failed: the
    // refusal of a diagnostic never repairs anything.
    assert.equal(result.machine, null);
    assert.equal(result.projectionFailed, true);
  }
}));

test("a foreign or unavailable observation never reaches the closeout reader", () => earlyAuthorityFixture(({ root, receipt }) => {
  const base = negativeObservation();
  for (const [label, observation] of [
    ["absent", undefined],
    ["null", null],
    ["a non-object", "observation"],
    ["an array", []],
    ["an extra key", { ...base, rawBody: "private-value" }],
    ["a missing key", (() => { const value = { ...base }; delete value.acquisitionState; return value; })()],
    ["a bound identity claim", { ...base, taskIdentityBound: true }],
    ["a qualification claim", { ...base, sourceQualified: true }],
    ["a foreign class", { ...base, observationClass: "positive" }],
    ["a foreign schema", { ...base, schemaVersion: "other/v1" }],
    // The owner can never produce these combinations.
    ["a matched identity with the unavailable state", { ...base, acquisitionState: "unavailable" }],
    ["a matched identity with a non-success class", { ...base, observationStatusClass: "5xx" }],
    ["an unmatched identity with a known state", { ...base, identityMatched: false, acquisitionState: "blocked" }],
    ["an unmatched identity with a known cause",
      { ...base, identityMatched: false, acquisitionState: "unavailable", acquisitionFailureCode: "unknown" }],
    ["an acquired state", { ...base, acquisitionState: "succeeded" }],
    ["a raw status instead of a class", { ...base, observationStatusClass: "200" }],
    ["a non-boolean identity", { ...base, identityMatched: "true" }],
  ]) {
    const receiptValue = earlyAuthorityReceipt();
    if (observation === undefined) delete receiptValue.authorityAcquisitionObservation;
    else receiptValue.authorityAcquisitionObservation = observation;
    fs.writeFileSync(receipt, JSON.stringify(receiptValue));
    assert.equal(readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition, null, label);
  }
}));

test("the unavailable observation of a real unmatched read is preserved", () => earlyAuthorityFixture(({ root, receipt }) => {
  // The owner returns this exact shape when the authenticated read did not
  // reach the bound task: an unmatched identity, no known state, no cause.
  const unavailable = projectNegativeAuthorityAcquisitionObservation({
    httpStatus: 503, identityMatched: false, state: "unavailable", failureCode: null,
  });
  assert.equal(validateNegativeAuthorityAcquisitionObservation(unavailable).ok, true);
  fs.writeFileSync(receipt, JSON.stringify(earlyAuthorityReceipt({ authorityAcquisitionObservation: unavailable })));
  const result = readPreviewCloseout({ root, runId });
  assert.deepEqual(result.negativeAuthorityAcquisition, unavailable);
  assert.equal(result.negativeAuthorityAcquisition.identityMatched, false);
  assert.equal(result.negativeAuthorityAcquisition.acquisitionState, "unavailable");
  assert.equal(result.negativeAuthorityAcquisition.acquisitionFailureCode, null);
  assert.equal(result.negativeAuthorityAcquisition.taskIdentityBound, false);
  assert.equal(result.negativeAuthorityAcquisition.sourceQualified, false);
}));

const selectedAuthority = (state = "cancelled") => ({
  phase: "authority-blocked", taskId, sourceIdentity: machine().sourceIdentity, state,
});
const syntheticAcquisitionRead = (row, overrides = {}) => async () => ({
  status: 200,
  json: async () => ({ data: { task: { schemaVersion: "media-acquisition-task/v1",
    taskId: row.taskId, sourceIdentity: row.sourceIdentity, state: "failed", failureCode: null, ...overrides } } }),
});
const observeSelectedAcquisition = (row, read) => observeBlockedAcquisition({
  ...row, bvid: machine().bvid, read, version: 2,
});
const projectSelectedAuthority = (authorityResult, acquisition) => projectBlockedAuthorityObservation({
  authorityResult, acquisition, bvid: machine().bvid,
});
const selectedAuthorityReceipt = (row, observation) => earlyAuthorityReceipt({
  sourceIdentity: row.sourceIdentity,
  stageADiagnostic: blockedAuthorityDiagnostic({
    authorityStateClass: "blocked", authorityRowCount: 1, exactIdentityMatchCount: 1,
  }),
  authorityAcquisitionObservation: observation,
});

test("v2 keeps selected authority and acquisition distinct through receipt merge and closeout", async () => {
  for (const [authorityState, acquisitionState] of [["cancelled", "failed"], ["failed", "cancelled"]]) {
    const row = selectedAuthority(authorityState);
    const read = syntheticAcquisitionRead(row, { state: acquisitionState });
    const observation = projectSelectedAuthority(row, await observeSelectedAcquisition(row, read));
    assert.equal(observation.schemaVersion, NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA_V2);
    assert.equal(observation.authorityState, authorityState);
    assert.equal(observation.acquisitionState, acquisitionState);
    assert.equal(observation.observationStatusClass, "2xx");
    assert.equal(observation.identityMatched, true);
    assert.equal(observation.taskIdentityBound, false);
    assert.equal(observation.sourceQualified, false);
    assert.doesNotMatch(JSON.stringify(observation), /media_task_|portal:bilibili|httpStatus/);
    earlyAuthorityFixture(({ root, receipt }) => {
      const diagnosticValidators = { authorityAcquisitionObservation: validateNegativeAuthorityAcquisitionObservation };
      const merged = mergeMachineReceipt({ next: selectedAuthorityReceipt(row, observation), diagnosticValidators });
      fs.writeFileSync(receipt, JSON.stringify(merged));
      const result = readPreviewCloseout({ root, runId });
      assert.deepEqual(result.negativeAuthorityAcquisition, observation);
      assert.equal(result.machine, null);
      assert.equal(result.projectionFailed, true);
    });
  }
});

test("v2 retains the selected row without deriving acquisition facts from an unbound or unavailable GET", async () => {
  const row = selectedAuthority();
  const readCases = [
    [null, "absent"],
    [async () => { throw new Error("fixture unavailable"); }, "absent"],
    [async () => ({ status: 503 }), "5xx"],
    [syntheticAcquisitionRead(row, { taskId: "media_task_" + "6".repeat(32) }), "2xx"],
    [syntheticAcquisitionRead(row, { sourceIdentity: row.sourceIdentity + ":foreign" }), "2xx"],
    [syntheticAcquisitionRead(row, { schemaVersion: "media-acquisition-task/v2" }), "2xx"],
    [syntheticAcquisitionRead(row, { state: [] }), "2xx"],
    [syntheticAcquisitionRead(row, { failureCode: 42 }), "2xx"],
  ];
  for (const [read, statusClass] of readCases) {
    const observation = projectSelectedAuthority(row, read ? await observeSelectedAcquisition(row, read) : undefined);
    assert.equal(observation.authorityState, "cancelled");
    assert.equal(observation.identityMatched, false);
    assert.equal(observation.acquisitionState, "unavailable");
    assert.equal(observation.acquisitionFailureCode, null);
    assert.equal(observation.observationStatusClass, statusClass);
    assert.deepEqual(projectNegativeAuthorityAcquisition(selectedAuthorityReceipt(row, observation), { runId }), observation);
  }
});

test("v2 does not invent an authority row from a blocked response or successful GET", async () => {
  const row = selectedAuthority();
  const responseOnly = { phase: "authority-blocked-response" };
  const observation = projectSelectedAuthority(responseOnly);
  assert.equal(observation.authorityState, "unknown");
  assert.equal(observation.acquisitionState, "unavailable");
  assert.deepEqual(projectNegativeAuthorityAcquisition(
    earlyAuthorityReceipt({ authorityAcquisitionObservation: observation }), { runId }), observation);
  const acquisition = await observeSelectedAcquisition(row, syntheticAcquisitionRead(row));
  assert.equal(projectSelectedAuthority(responseOnly, acquisition), null);
  assert.equal(projectSelectedAuthority({ ...row, phase: "authority-other" }, acquisition), null);
  assert.equal(projectSelectedAuthority({ ...row, taskId: "invalid" }, acquisition), null);
  assert.equal(projectSelectedAuthority({ ...row, sourceIdentity: "portal:other:BV1HTbi6LERi:unit:1" }, acquisition), null);
  assert.equal(projectSelectedAuthority({ ...row, state: "published" }, acquisition), null);
  for (const state of ["succeeded", "acquiring", "created", "degraded"]) {
    assert.equal(projectSelectedAuthority(row,
      await observeSelectedAcquisition(row, syntheticAcquisitionRead(row, { state }))), null, state);
  }
});

test("v2 requires a canonical five-part source identity at production and closeout boundaries", async () => {
  const row = selectedAuthority();
  const observation = projectSelectedAuthority(row);
  const bound = selectedAuthorityReceipt(row, observation);
  assert.ok(observation);
  assert.deepEqual(projectNegativeAuthorityAcquisition(bound, { runId }), observation);
  const malformedSources = [
    "portal:bilibili:BV1HTbi6LERi:unit",
    "portal:bilibili:BV1HTbi6LERi:unit:",
    "portal:bilibili:BV1HTbi6LERi::1",
    "portal:bilibili:BV1HTbi6LERi:unit:1:extra",
  ];
  const legacy = negativeObservation();
  for (const sourceIdentity of malformedSources) {
    const malformed = { ...row, sourceIdentity };
    const acquisition = await observeSelectedAcquisition(malformed, syntheticAcquisitionRead(malformed));
    assert.equal(acquisition.identityMatched, true, "an exact GET match does not canonicalize the selected row");
    assert.equal(projectSelectedAuthority(malformed, acquisition), null, sourceIdentity);
    assert.equal(projectNegativeAuthorityAcquisition({ ...bound, sourceIdentity }, { runId }), null, sourceIdentity);
    assert.deepEqual(projectNegativeAuthorityAcquisition(
      { ...bound, sourceIdentity, authorityAcquisitionObservation: legacy }, { runId }), legacy);
  }
});

test("v2 closeout refuses foreign bindings and malformed or positive observations", () => earlyAuthorityFixture(({ root, receipt }) => {
  const row = selectedAuthority();
  const observation = projectSelectedAuthority(row);
  const bound = selectedAuthorityReceipt(row, observation);
  const withObservation = edits => ({ authorityAcquisitionObservation: { ...observation, ...edits } });
  for (const edits of [
    { runId: "foreign-run" }, { order: 6 }, { bvid: "BV1qM9fB8Eb2" }, { registrySha256: "foreign" },
    { taskId: row.taskId }, { taskRevision: 1 }, { sourceIdentity: null },
    { sourceIdentity: "portal:bilibili:BV1qM9fB8Eb2:unit:1" },
    { stageADiagnostic: blockedAuthorityDiagnostic() },
    withObservation({ authorityState: "published" }), withObservation({ authorityState: false }),
    withObservation({ authorityState: "unknown" }), withObservation({ authorityState: undefined }),
    withObservation({ identityMatched: true, acquisitionState: "succeeded", observationStatusClass: "2xx" }),
    withObservation({ identityMatched: false, acquisitionState: "cancelled", observationStatusClass: "2xx" }),
    withObservation({ acquisitionFailureCode: "raw error" }), withObservation({ observationStatusClass: 200 }),
    withObservation({ taskIdentityBound: true }), withObservation({ sourceQualified: true }),
    withObservation({ authorityEpoch: 1 }), withObservation({ sourceIdentity: row.sourceIdentity }),
  ]) {
    fs.writeFileSync(receipt, JSON.stringify({ ...bound, ...edits }));
    assert.equal(readPreviewCloseout({ root, runId }).negativeAuthorityAcquisition, null, JSON.stringify(edits));
  }
}));
