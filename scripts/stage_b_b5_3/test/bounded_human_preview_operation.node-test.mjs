import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { projectPreflightFailure, settleChildProcess, spawnProductionPreflight, validPreviewPreflightScope } from "../lib/candidate_flow.mjs";
import { SOURCE_PRODUCER_STAGES } from "../lib/source_producer_stages.mjs";
import { projectPreviewMachine, readPreviewCloseout } from "../lib/preview_closeout.mjs";
import { secondaryQualification } from "../lib/secondary_qualification.mjs";
import { buildNeutralSynthesisCloseout } from "../provider_synthesis_neutral_diagnostic.mjs";
import { projectNegativeAuthorityAcquisitionObservation,
  validateNegativeAuthorityAcquisitionObservation } from "../lib/stage_a_diagnostics.mjs";
import { authorizationDigest, authorizationPaths, childGrantId } from "../lib/authorization.mjs";
import { consumeAuthorization } from "../lib/authorization.mjs";
import { makeTempRoot, removeTempRoot } from "../lib/temp_roots.mjs";
import { createPreviewPhaseTemp, previewPhaseClosureProved, privateDirectoryIdentity } from "../lib/preview_operation_custody.mjs";
import { runRunner, startDouble, TASK_ID } from "./_fixtures/b6_runtime_double.mjs";
import { bootstrapHandoffProviderMetadata } from "./_fixtures/sealed_v2_handoff.mjs";
import { isolatedRuntimeServerArguments, NODE_ROW_RUNTIME_STARTUP_ENV, strictRuntimeOwnsListener, visionProviderHelper } from "../lib/owned_session.mjs";
import { resolveRuntimePython } from "../lib/candidate_dependencies.mjs";
import { appendLedgerEvent, readStageAccounting, LEDGER_SCHEMA_V3 } from "../lib/action_ledger.mjs";
import { HUMAN_PREVIEW_FAILURE_CODES, ROUTE_A_GRAPH_APPROVAL, ROUTE_A_FOLLOWUP_GRAPH_APPROVAL,
  ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL } from "../lib/human_preview.mjs";
import { PREVIEW_STANDING_WINDOW } from "../lib/preview_standing_window.mjs";
import { isV76StandingSuccessor, V76_STANDING_SUCCESSOR_PROFILE } from "../lib/preview_attribution_draft.mjs";
import { checkPreviewAuthorityEnvelope } from "../lib/preview_authority_envelope.mjs";
import { V79_PREVIOUS, V79_SCOPE, V80_PREVIOUS, V80_SCOPE, V81_PREVIOUS, V81_SCOPE, V82_PREVIOUS, V82_SCOPE, V83_PREVIOUS, V83_SCOPE, V84_PREVIOUS, V84_SCOPE, V85_PREVIOUS, V85_SCOPE, V86_PREVIOUS, V86_SCOPE, V87_PREVIOUS, V87_SCOPE, V88_PREVIOUS, V88_SCOPE, V89_PREVIOUS, V89_SCOPE, V90_PREVIOUS, V90_SCOPE, V91_PREVIOUS, V91_SCOPE, V92_PREVIOUS, V92_SCOPE, V93_PREVIOUS, V93_SCOPE, V94_PREVIOUS, V94_SCOPE, V95_PREVIOUS, V96_PREVIOUS,
  readClosedV81PreviewBasis, readClosedV82LocalOnlyBasis, readClosedV83PreviewBasis, readClosedV84PreviewBasis, readClosedV85PreviewBasis, readClosedV86PreviewBasis, readClosedV87LocalObserverBasis, readClosedV88LocalObserverBasis, readClosedV89PreviewBasis, readClosedV90PreviewBasis, readClosedV91PreviewBasis, readClosedV92PreviewBasis, readClosedV93PreviewBasis, readClosedV94PreviewBasis, readClosedV95PreviewBasis, readClosedV96PreviewBasis, readV79Successor, v79FreshRootBasename,
  v79SuccessorControlMatches, v82DualClaimsAbsent, verifyV81PredecessorDebit, V99_SCOPE, V99_STRICT_SOURCE,
  V100_SCOPE, V100_REVIEW_ONLY_TEST, V100_SNAPSHOT_PIN_PROOF_PATH, V101_SCOPE, V101_SNAPSHOT_PIN_PROOF_PATH,
  V99_STRICT_REVIEWED_OWNERS, V108_OPERATOR_ROLE, V108_OPERATOR_MIGRATION,
  V108_OPERATOR_MIGRATION_REVIEW } from "../lib/preview_v79_successor.mjs";
import {
  PREVIEW_OPERATION,
  strictGraphScopeMatches,
  PREVIEW_OPERATION_FAILURE,
  DELEGATED_GRAPH_APPROVAL,
  ROUTE_A_PROPOSAL_SHA256,
  ROUTE_A_FOLLOWUP_PROPOSAL_SHA256,
  ROUTE_A_BROWSER_QUALIFICATION,
  ROUTE_A_SHORT_ROOT_PROPOSAL_SHA256,
  ROUTE_A_SHORT_ROOT_QUALIFICATION,
  POST_V74_EXTENSION,
  routeAShortRootGeometryMatches,
  routeAShortRootSocketFits,
  routeAFollowupStackMatches,
  validateV66MountedBuild,
  validatePostV74MountedBuild,
  validateV66Qualification,
  ROUTE_A_ATTEMPT_STORE_IDENTITY,
  claimBoundedPreviewAttempt,
  delegatedAttemptClaimsMatch,
  isPreviewSourceReviewPath,
  buildPublicPreviewTerminal,
  prepareV68RecipientSnapshot,
  readV68Recovery,
  v68RecipientSnapshotMatches,
  v68RecipientEnvironmentAllowed,
  standingDualIntent,
  readV79StagePacketPin,
  launchBoundedRunner,
  narrowAuthorizationGrants,
  previewReadinessDefects,
  validateFreshOwnedRoot,
  validatePrimaryReceiptIdentity,
  createOwnedOperationRoots,
  removeExactOwnedRoot,
  previewRootRemovalAllowed,
  bindPreviewController,
  checkDiskReserve,
  createOwnedOperationRootAfterCapacityCheck,
  startOperationDiskReserveWatchdog,
  attachPreviewActionLedger,
  previewOperationResult,
  boundedOperationExitCode,
  inspectProcIdentity,
  verifyOwnedRunnerProcess,
  verifyOwnedBrowserProcess,
  readBoundPreviewBrowserClosing,
  createPreviewBrowserCloseHandshake,
  waitForPreviewBrowserCloseAck,
  superviseRunnerResources,
  runnerCloseoutCustodyProved,
  validatePlaywrightBrowserIdentity,
  readBoundSourceReceipt,
  readBoundPreviewBrowserStartupFailure,
  createOwnedRunnerStopOwner,
  scheduleOwnedRunnerDeadline,
  monitorCompletePreviewWindow,
  validatePreviewSourceFreeze,
  validPreviewSourcePinCount,
  validatePreviewSnapshotPins,
  contractPermissionBindingIsValid,
  validateC3BoundedOperationScope,
  validatePreviewOperationAdmission,
  readV79PreviewOperationBasis,
  readStandingDualAuthority,
  readStandingEvidence,
  readPromptRuntimeSnapshotPins, readNodeRowRuntimeSnapshotPins, verifyNodeRowRuntimeLoad, bindNodeRowRunnerEnvironment,
  verifiedStandingBrowserObserver,
  checkStandingPreviewDispatch,
  checkMountedStandingPreviewDispatch,
  prepareMountedPreviewFactsGuard,
  mountedFactsProofStillBound,
  verifyStandingPredecessor,
  waitForPreviewReady,
  validatePublicPreviewTerminal,
  previewTerminalPaths,
  previewTerminalTargetIsFresh,
  resolveRepositoryFile,
  writePublicPreviewTerminal,
  writePublicPreviewPreflightFailure,
  writePublicPreviewGraphRefusal,
  writePublicStandingReservationCloseout,
  standingReservationManifestMatches,
  standingPredecessorRefusal,
  standingMaterialChange,
  publishPreviewOperationReceipts,
  executeBoundedHumanPreviewOperation,
} from "../bounded_human_preview_operation.mjs";

test("post-V97 strict graph requires the exact reviewed order-5 recipient scope", () => {
  const recipient = {
    providerId: "hpreview-deepseek-graph", modelId: "deepseek-flash", endpointClass: "deepseek_strict_tool",
    endpointOrigin: "https://api.deepseek.com", structureMode: "deepseek_beta_strict_tool_v1",
    providerConfigSha256: createHash("sha256").update(JSON.stringify({
      adapterKind: "", baseUrl: "https://api.deepseek.com", endpointClass: "deepseek_strict_tool",
      modelId: "deepseek-flash", providerId: "hpreview-deepseek-graph", structureMode: "deepseek_beta_strict_tool_v1",
    })).digest("hex"),
  };
  const scope = {
    schemaVersion: "navia-hpreview-strict-graph-route/v1", recipient, credentialPathSha256: "a".repeat(64),
    qualification: {
      path: "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-post-v97-deepseek-synthetic-20261209T142819Z/qualification.json",
      sha256: "9d6cd68fedd4ca1aa596106dcf896da5dc93f84af9857bbfd4bda8c21bde8020",
    },
  };
  const operation = { standingAttempt: { ordinal: 34 }, source: { ...PREVIEW_OPERATION.order5, order: 5 },
    previewMode: PREVIEW_OPERATION.mode, productConfirmationPolicy: {
      trustedUserClickRequired: false, delegation: { recipientConfigSha256: "c".repeat(64) },
    },
    strictGraphRouting: scope };
  const gate = { strictGraphRouting: scope };
  const review = { strictGraphRoutingReviewed: true };
  assert.equal(strictGraphScopeMatches(operation, gate, review), true);
  assert.equal(strictGraphScopeMatches({ ...operation, strictGraphRouting: undefined }, {}, {}), false);
  assert.equal(strictGraphScopeMatches({ ...operation, source: PREVIEW_OPERATION.order6 }, gate, review), false);
  assert.equal(strictGraphScopeMatches({ ...operation, standingAttempt: { ordinal: 33 } }, gate, review), false);
  assert.equal(strictGraphScopeMatches(operation, { strictGraphRouting: { ...scope, credentialPathSha256: "b".repeat(64) } }, review), false);
  assert.equal(strictGraphScopeMatches(operation, gate, {}), false);
  assert.equal(strictGraphScopeMatches({}, {}, {}), true);
  const qualification = {
    path: "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-post-v99-strict-synthetic-20261210T064900Z/qualification.json",
    sha256: "d".repeat(64),
  };
  const strictGraphRouting = { ...scope, qualification };
  const next = { ...operation, standingAttempt: { ordinal: 36 }, strictGraphRouting };
  assert.equal(strictGraphScopeMatches(next, { strictGraphRouting }, review, qualification), true);
  assert.equal(strictGraphScopeMatches(next, { strictGraphRouting }, review), false);
  assert.equal(strictGraphScopeMatches(next, { strictGraphRouting }, review, scope.qualification), false);
  assert.equal(strictGraphScopeMatches({ ...next, strictGraphRouting: scope }, gate, review, scope.qualification), false);
  assert.equal(strictGraphScopeMatches({ ...next, strictGraphRouting: undefined }, {}, {}, qualification), false);
  assert.equal(strictGraphScopeMatches({ ...next, standingAttempt: { ordinal: 35 } }, { strictGraphRouting }, review, qualification), false);
  const ordinal37 = { ...next, standingAttempt: { ordinal: 37 } };
  assert.equal(strictGraphScopeMatches(ordinal37, { strictGraphRouting }, review, qualification), true);
  assert.equal(strictGraphScopeMatches(ordinal37, { strictGraphRouting }, review), false);
  assert.equal(strictGraphScopeMatches(ordinal37, { strictGraphRouting }, review, scope.qualification), false);
  assert.equal(strictGraphScopeMatches({ ...ordinal37, strictGraphRouting: scope }, gate, review, scope.qualification), false);
  // Ordinals 36..45 are registered standing successors. The v101..v105 control keys
  // bind "v99StrictQualification", and the successor scope check requires
  // scope.strictSyntheticQualification to equal control.v99StrictQualification for
  // every successor except v102, v103, the v104 basis and v106. The v101 successor
  // therefore legitimately reuses the v99 strict receipt, so ordinal 38 accepts it.
  assert.equal(strictGraphScopeMatches({ ...ordinal37, standingAttempt: { ordinal: 38 } }, { strictGraphRouting }, review, qualification), true);
  // An ordinal beyond the registered successor range stays refused.
  assert.equal(strictGraphScopeMatches({ ...ordinal37, standingAttempt: { ordinal: 46 } }, { strictGraphRouting }, review, qualification), false);
});

test("post-V97 strict graph loopback listener belongs to the owned process", { timeout: 5000 }, async t => {
  const child = spawn(process.execPath, ["-e",
    "const s=require('node:net').createServer(); s.listen(0,'127.0.0.1',()=>console.log(s.address().port));"],
  { stdio: ["ignore", "pipe", "ignore"] });
  const exited = once(child, "exit");
  t.after(async () => {
    child.kill();
    await exited;
  });
  const [bytes] = await once(child.stdout, "data");
  const port = Number(bytes.toString().trim());
  assert.equal(strictRuntimeOwnsListener(child, port), true);
  assert.equal(strictRuntimeOwnsListener({ pid: process.pid, exitCode: null, signalCode: null }, port), false);
  child.kill();
  await exited;
  assert.equal(strictRuntimeOwnsListener(child, port), false);
});

test("v59 startup evidence survives cleanup failure only when bound to the exited owned runner", t => {
  const privateRoot = makeTempRoot("navia-preview-startup-facts-");
  t.after(() => removeTempRoot(privateRoot));
  fs.chmodSync(privateRoot, 0o700);
  const runId = "gc-b6b-20261206T130000Z";
  const file = path.join(privateRoot, "preview-browser-startup-failure.json");
  const expected = { privateRoot, privateIdentity: privateDirectoryIdentity(privateRoot), runId, runnerPid: 1234,
    terminalObserved: true, runnerOwnershipVerified: true };
  const failure = { code: "B6_BROWSER_STARTUP_FAILED", custody: "unknown", cleanupCode: null };
  const receipt = { schemaVersion: "navia-preview-browser-startup-failure/v1",
    runId, registrySha256: ACTIVE_REGISTRY_SHA256, order: 5, bvid: FROZEN_SIX[4].bvid, runnerPid: 1234, failure };
  const write = value => fs.writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
  write(receipt);
  for (const drift of [{ runId: "wrong" }, { runnerPid: 4321 }, { runnerOwnershipVerified: false },
    { terminalObserved: false }, { privateIdentity: { ...expected.privateIdentity, ino: 0 } }]) {
    assert.equal(readBoundPreviewBrowserStartupFailure({ ...expected, ...drift }), null);
  }
  for (const drift of [{ order: 6 }, { registrySha256: "0".repeat(64) },
    { failure: { ...failure, stderr: "must not project" } },
    { failure: { ...failure, custody: "closed", cleanupCode: "B6_BROWSER_CLEANUP_FAILED" } }]) {
    write({ ...receipt, ...drift });
    assert.equal(readBoundPreviewBrowserStartupFailure(expected), null);
  }
  write(receipt);
  const bound = readBoundPreviewBrowserStartupFailure(expected);
  assert.deepEqual(bound, failure);
  const terminal = buildPublicPreviewTerminal({ operation: { runId, authorizationId: "authorization-hpreview-c3b-20261206T130000Z" },
    planSha256: "a".repeat(64), reviewSha256: "b".repeat(64),
    flow: { failureCode: PREVIEW_OPERATION_FAILURE.CLEANUP }, closeout: null, deliveryV6: true,
    browserStartupFailure: bound, previewReady: false, rootRemoved: false });
  assert.equal(terminal.sources[0].failureCode, failure.code);
  assert.equal(terminal.failureCode, PREVIEW_OPERATION_FAILURE.CLEANUP);
  assert.equal(terminal.ownedRootRemoved, false);
  assert.equal(terminal.previewReadyObserved, false);
  assert.equal(validatePublicPreviewTerminal(terminal), true);
  fs.renameSync(file, `${file}.elsewhere`);
  fs.symlinkSync(`${file}.elsewhere`, file);
  assert.equal(readBoundPreviewBrowserStartupFailure(expected), null);
});

for (const closeMode of ["closed", "fail"]) {
  test(`v59 subprocess: startup owner -> terminal proof -> public receipt (${closeMode})`, async t => {
    const workspace = makeTempRoot("navia-preview-startup-composition-");
    t.after(() => removeTempRoot(workspace));
    const parent = fs.realpathSync(workspace);
    const root = `${parent}-operation`;
    const roots = createOwnedOperationRoots(root);
    assert.equal(roots.ok, true);
    t.after(() => removeExactOwnedRoot(root, roots.rootIdentity));
    const identity = privateDirectoryIdentity(roots.privateRoot);
    const runId = "gc-b6b-20261206T130001Z";
    const deadline = new Date(Date.now() + 60_000).toISOString();
    const env = createPreviewPhaseTemp(roots.privateRoot, "runner", deadline);
    const fixture = new URL("./_fixtures/b6l_browser_scenario.mjs", import.meta.url);
    const child = spawn(process.execPath, [fixture.pathname, "v59_startup_custody", roots.privateRoot, runId, closeMode],
      { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "ignore"] });
    let output = "";
    child.stdout.setEncoding("utf8").on("data", data => { output += data; });
    assert.deepEqual(await once(child, "close"), [1, null]);
    assert.equal(JSON.parse(output).closeCalls, 1);
    const diagnostic = readBoundPreviewBrowserStartupFailure({ privateRoot: roots.privateRoot, privateIdentity: identity,
      runId, runnerPid: child.pid, terminalObserved: true, runnerOwnershipVerified: true });
    const closed = closeMode === "closed";
    assert.deepEqual(diagnostic, { code: "B6_BROWSER_CONTEXT_SHAPE_INVALID", custody: closed ? "closed" : "unknown",
      cleanupCode: closed ? null : "B6_BROWSER_CLEANUP_FAILED" });
    const terminalProof = previewPhaseClosureProved("runner", runId, env);
    assert.equal(terminalProof, closed);
    const rootRemoved = terminalProof && previewRootRemovalAllowed({ browserScratchCleanupOk: true,
      preflightCustody: "terminal_proved", runnerOwnershipVerified: true, terminalObserved: true })
      && removeExactOwnedRoot(root, roots.rootIdentity);
    assert.equal(rootRemoved, closed);
    assert.equal(fs.existsSync(root), !closed);
    const terminal = buildPublicPreviewTerminal({ operation: { runId, authorizationId: "authorization-hpreview-c3b-20261206T130001Z" },
      planSha256: "a".repeat(64), reviewSha256: "b".repeat(64),
      flow: { failureCode: closed ? diagnostic.code : PREVIEW_OPERATION_FAILURE.CLEANUP },
      closeout: null, deliveryV6: true, browserStartupFailure: diagnostic, previewReady: false, rootRemoved });
    const published = publishPreviewOperationReceipts({ repositoryRoot: parent, terminal,
      browserStartupFailure: diagnostic, cleanup: { scratchRemoved: true, rootRemoved } });
    assert.equal(published.publishedTerminal.ok, true);
    assert.equal(published.browserStartupFailurePublished, true);
    const directory = path.dirname(path.join(parent, previewTerminalPaths(runId).terminal));
    const bytes = fs.readFileSync(path.join(directory, "browser-startup-failure.json"));
    const manifest = fs.readFileSync(path.join(directory, "BROWSER_STARTUP_FAILURE.sha256"), "utf8");
    assert.equal(manifest, `${createHash("sha256").update(bytes).digest("hex")}  browser-startup-failure.json\n`);
    assert.deepEqual(JSON.parse(bytes).diagnostic, diagnostic);
    assert.equal(JSON.parse(bytes).cleanup.rootRemoved, closed);
  });
}

const runId = "gc-b6b-20261202T100000Z";

for (const kind of ["legacy", "wire", "finish"])
test(`a graph refusal is immutable negative evidence, bound to a published terminal and proved cleanup (${kind})`, t => {
  const root = makeTempRoot("navia-preview-graph-refusal-");
  t.after(() => removeTempRoot(root));
  const operation = { runId, authorizationId: "authorization-hpreview-c3b-20261202T100000Z" };
  const cleanup = { scratchRemoved: true, rootRemoved: true };
  const planSha256 = "a".repeat(64);
  const terminal = buildPublicPreviewTerminal({ operation, planSha256, reviewSha256: "b".repeat(64),
    flow: { failureCode: PREVIEW_OPERATION_FAILURE.RUNNER }, closeout: null, deliveryV6: true,
    previewReady: false, rootRemoved: true });
  const diagnostic = { bindingSha256: "c".repeat(64),
    ...(kind === "wire" ? { validationStage: "wire_validation", failureClass: "candidate_schema",
      wireViolations: [{ keyword: "type", location: ["assertions", "item", "nodes", "item", "seekMs"] }] }
      : kind === "finish" ? { validationStage: "response_unpack", failureClass: "finish_incomplete", finishCategory: "output_limit" }
        : { validationStage: "final_candidate", failureClass: "node_seek" }) };
  const version = { legacy: "v1", wire: "v2", finish: "v3" }[kind];
  const sidecar = { schemaVersion: `navia-hpreview-graph-refusal/${version}`,
    runId, planSha256, diagnostic, cleanup };
  for (const bad of [{ ...sidecar, cleanup: { ...cleanup, rootRemoved: false } },
    { ...sidecar, diagnostic: { ...diagnostic, rawResponse: "/private/raw" } },
    { ...sidecar, diagnostic: { ...diagnostic, failureClass: "private_text" } }]) {
    assert.equal(writePublicPreviewGraphRefusal(bad, { repositoryRoot: root }).ok, false);
  }
  if (kind === "wire") for (const wireViolations of [
    [{ keyword: "type", location: ["private-response"] }],
    [{ keyword: "type", location: ["assertions", "item", "edges", "item", "seekMs"] }],
    [{ keyword: "type", location: ["assertions", "nodes", "item"] }],
    [{ keyword: "type", location: [], raw: "/private/response" }],
    Array.from({ length: 9 }, () => ({ keyword: "type", location: [] })),
  ]) {
    assert.equal(writePublicPreviewGraphRefusal({ ...sidecar,
      diagnostic: { ...diagnostic, wireViolations } }, { repositoryRoot: root }).ok, false);
  }
  if (kind === "finish") {
    const { finishCategory, ...withoutCategory } = diagnostic;
    for (const bad of [withoutCategory, { ...diagnostic, finishCategory: "length" },
      { ...diagnostic, finishCategory: "/private/raw-finish" }, { ...diagnostic, finishCategory: null },
      { ...diagnostic, validationStage: "wire_validation" }, { ...diagnostic, failureClass: "finish_absent" },
      { ...diagnostic, wireViolations: [] }]) {
      assert.equal(writePublicPreviewGraphRefusal({ ...sidecar, diagnostic: bad }, { repositoryRoot: root }).ok, false);
    }
    for (const oldVersion of ["v1", "v2"]) {
      assert.equal(writePublicPreviewGraphRefusal({ ...sidecar, schemaVersion: `navia-hpreview-graph-refusal/${oldVersion}` },
        { repositoryRoot: root }).ok, false);
    }
  }
  assert.equal(publishPreviewOperationReceipts({ repositoryRoot: root, terminal: { runId },
    graphRefusal: diagnostic, cleanup }).graphRefusalPublished, false);
  const publication = publishPreviewOperationReceipts({ repositoryRoot: root, terminal, graphRefusal: diagnostic, cleanup });
  assert.equal(publication.publishedTerminal.ok, true);
  assert.equal(publication.graphRefusalPublished, true);
  const directory = path.dirname(path.join(root, previewTerminalPaths(runId).terminal));
  const bytes = fs.readFileSync(path.join(directory, "graph-refusal.json"));
  assert.deepEqual(JSON.parse(bytes), sidecar);
  assert.equal(fs.readFileSync(path.join(directory, "GRAPH_REFUSAL.sha256"), "utf8"),
    `${createHash("sha256").update(bytes).digest("hex")}  graph-refusal.json\n`);
  assert.equal(writePublicPreviewGraphRefusal(sidecar, { repositoryRoot: root }).ok, false);
});

for (const [label, initiator, sourceChange, navObservation] of [
  ["v1", null, null],
  ["v2", "source-changed", null],
  ["v3", "source-changed", "different-part"],
  ["v4 observed", "source-changed", "different-part",
    { runnerMainFrame: "observed", guardFrameBinding: "unknown",
      relationAtWorkerRequest: "same", returnedBeforeWorkerRequest: true }],
  ["v4 unknown", null, null,
    { runnerMainFrame: "unknown", guardFrameBinding: "unknown",
      relationAtWorkerRequest: "unknown", returnedBeforeWorkerRequest: null }],
]) test(`a cancelled task publishes only bound observations: ${label}`, t => {
  const root = makeTempRoot("navia-preview-cancellation-");
  t.after(() => removeTempRoot(root));
  const evidence = path.join(root, "evidence/bvid-5-BV1HTbi6LERi");
  fs.mkdirSync(evidence, { recursive: true });
  const taskId = "media_task_" + "d".repeat(32);
  const sourceIdentity = "portal:bilibili:BV1HTbi6LERi:private-unit:part";
  const receipt = { schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, order: 5,
    bvid: "BV1HTbi6LERi", registrySha256: ACTIVE_REGISTRY_SHA256, taskId, sourceIdentity,
    disposition: "blocked", failureCode: "B6_STAGE_A_MEDIA_TASK_BLOCKED",
    mediaTaskTerminal: { state: "cancelled", reason: "cancelled" },
    mediaTaskCancelObservation: { taskId, sourceIdentity, observed: {
      requestMask: 2, http2xxMask: 2, ...(initiator ? { initiator } : {}), ...(sourceChange ? { sourceChange } : {}),
      ...(navObservation ? { navObservation } : {}),
    } } };
  const save = value => fs.writeFileSync(path.join(evidence, "b5-source-receipt.json"), JSON.stringify(value));
  save({ ...receipt, runId: "foreign" });
  assert.equal(readPreviewCloseout({ root, runId }).machine, null);
  save({ ...receipt, mediaTaskCancelObservation: { ...receipt.mediaTaskCancelObservation, raw: "/private/path" } });
  assert.equal(readPreviewCloseout({ root, runId }).machine.mediaTaskCancelObservation, null);
  save({ ...receipt, taskId: "media_task_" + "e".repeat(32) });
  assert.equal(readPreviewCloseout({ root, runId }).machine.mediaTaskCancelObservation, null);
  save({ ...receipt, sourceIdentity: sourceIdentity + "-changed" });
  assert.equal(readPreviewCloseout({ root, runId }).machine.mediaTaskCancelObservation, null);
  const privateUrl = "https://www.bilibili.com/video/BV1HTbi6LERi?trace=private-query";
  if (label === "v4 observed") {
    const bound = receipt.mediaTaskCancelObservation;
    const { guardFrameBinding: _omitted, ...missingGuardFrameBinding } = navObservation;
    for (const observed of [
      { ...bound.observed, navObservation: { ...navObservation, url: privateUrl } },
      { ...bound.observed, navObservation: { ...navObservation, relationAtWorkerRequest: privateUrl } },
      { ...bound.observed, navObservation: { ...navObservation, relationAtWorkerRequest: "unknown" } },
      { ...bound.observed, navObservation: { ...navObservation, runnerMainFrame: "unknown" } },
      { ...bound.observed, navObservation: { ...navObservation, guardFrameBinding: "verified" } },
      { ...bound.observed, navObservation: missingGuardFrameBinding },
      { ...bound.observed, navObservation: { ...navObservation, returnedBeforeWorkerRequest: "true" } },
      { requestMask: 1, http2xxMask: 1, navObservation },
    ]) {
      save({ ...receipt, mediaTaskCancelObservation: { ...bound, observed } });
      assert.equal(readPreviewCloseout({ root, runId }).machine.mediaTaskCancelObservation, null);
    }
  }
  save(receipt);
  const closeout = readPreviewCloseout({ root, runId });
  assert.deepEqual(closeout.machine.mediaTaskCancelObservation, receipt.mediaTaskCancelObservation.observed);
  const terminal = buildPublicPreviewTerminal({
    operation: { runId, authorizationId: "authorization-hpreview-c3b-20261202T100000Z" },
    planSha256: "a".repeat(64), reviewSha256: "b".repeat(64), deliveryV6: true,
    flow: { failureCode: PREVIEW_OPERATION_FAILURE.RUNNER }, closeout, previewReady: false, rootRemoved: true,
  });
  const cleanup = { scratchRemoved: true, rootRemoved: true };
  const publication = publishPreviewOperationReceipts({ repositoryRoot: root, terminal,
    cancellationObservation: closeout.machine.mediaTaskCancelObservation, cleanup });
  assert.equal(publication.publishedTerminal.ok, true);
  assert.equal(publication.cancellationObservationPublished, true);
  const directory = path.dirname(path.join(root, previewTerminalPaths(runId).terminal));
  const bytes = fs.readFileSync(path.join(directory, "cancellation-observation.json"));
  assert.deepEqual(JSON.parse(bytes), {
    schemaVersion: `navia-hpreview-cancellation-observation/${label.split(" ")[0]}`,
    runId, planSha256: terminal.planSha256,
    terminalSha256: publication.publishedTerminal.terminalSha256,
    observationWindow: "after-outline-binding-through-first-cancelled-poll",
    observedRequests: [{ route: "projection", actor: "worker", http2xxObserved: true }], initiator: initiator ?? "unknown",
    ...(sourceChange ? { sourceChange } : {}),
    ...(navObservation ? { navObservation } : {}),
  });
  assert.equal(fs.readFileSync(path.join(directory, "CANCELLATION_OBSERVATION.sha256"), "utf8"),
    `${createHash("sha256").update(bytes).digest("hex")}  cancellation-observation.json\n`);
  for (const privateValue of [taskId, sourceIdentity, privateUrl, "private-query"]) {
    assert.equal(bytes.includes(privateValue), false);
  }
  const terminalBytes = fs.readFileSync(path.join(directory, "preview-terminal.json"));
  assert.equal(terminalBytes.includes("navObservation"), false);
});

test("reserved-only closeout explicitly attests zero dispatch and cannot stand for a product terminal", t => {
  const root = makeTempRoot("navia-standing-reservation-closeout-");
  t.after(() => removeTempRoot(root));
  const receipt = { schemaVersion: "navia-hpreview-reservation-closeout/v1", runId, planSha256: "b".repeat(64),
    failureCode: "HPREVIEW_STANDING_RESERVED_NO_DISPATCH", preflightDispatched: false,
    runnerDispatched: false, ownedRootAbsent: true, finishedAtUtc: "2026-12-06T12:30:00.000Z" };
  for (const fields of [{ preflightDispatched: true }, { runnerDispatched: true }, { ownedRootAbsent: false }]) {
    assert.equal(writePublicStandingReservationCloseout({ ...receipt, ...fields }, { repositoryRoot: root }).ok, false);
  }
  assert.equal(writePublicStandingReservationCloseout(receipt, { repositoryRoot: root }).ok, true);
  assert.equal(writePublicStandingReservationCloseout(receipt, { repositoryRoot: root }).ok, false);
  assert.equal(fs.existsSync(path.join(root, previewTerminalPaths(runId).terminal)), false);
  const base = path.dirname(path.join(root, previewTerminalPaths(runId).terminal));
  const digest = createHash("sha256").update(fs.readFileSync(path.join(base, "reservation-closeout.json"))).digest("hex");
  assert.equal(standingReservationManifestMatches(root, runId, digest), true);
  assert.equal(standingReservationManifestMatches(root, runId, "a".repeat(64)), false);
  fs.unlinkSync(path.join(base, "RESERVATION_CLOSEOUT.sha256"));
  assert.equal(standingReservationManifestMatches(root, runId, digest), false);
});

test("Route A scopes the owned child and refuses drift before Cookie preparation", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-route-a-scope-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const planSha256 = "a".repeat(64);
  const expected = { runId, planSha256, registrySha256: ACTIVE_REGISTRY_SHA256 };
  const scope = { ...expected, sources: FROZEN_SIX.slice(4).map(({ order, bvid }) => ({ order, bvid })) };
  assert.equal(validPreviewPreflightScope(scope, expected), true);
  const scriptPath = path.join(root, "test-preflight.mjs");
  fs.writeFileSync(scriptPath, `
    import assert from "node:assert/strict";
    import fs from "node:fs";
    import { receivePreviewPreflightScope } from ${JSON.stringify(new URL("../lib/candidate_flow.mjs", import.meta.url).href)};
    import { receivePreviewCookieInput } from ${JSON.stringify(new URL("../lib/owned_session.mjs", import.meta.url).href)};
    const expected = ${JSON.stringify(expected)};
    const { scope, outcome } = await receivePreviewPreflightScope(expected);
    assert.equal(outcome, "accepted");
    assert.deepEqual(scope.sources.map(row => row.order), ["5","6"]);
    await receivePreviewCookieInput({ runId: expected.runId, phase: "preflight" });
    fs.writeFileSync("production-preflight-receipt.json", JSON.stringify({ scopes: scope.sources }));
  `);
  let reads = 0;
  const start = preflightScope => spawnProductionPreflight({
    snapshotRoot: root, scriptPath, evidenceRoot: root, beforeSpawn: () => true,
    environment: { ...process.env, NAVIA_B6_RUN_ID: runId, NAVIA_B6_REGISTRY_SHA256: ACTIVE_REGISTRY_SHA256 },
    previewCookieInput: { runId, preflightScope, prepare: () => {
      reads++;
      return { resolved: true, readable: true, requiredNamesPresent: true, missingRequiredNames: [],
        usableCookieCount: 1, allowedNameSetSha256: "e".repeat(64), failureCode: null };
    } },
  });
  for (const sources of [[...scope.sources].reverse(), scope.sources.slice(0, 1), FROZEN_SIX]) {
    assert.equal((await start({ ...scope, sources })).dispatchRefused, true);
  }
  assert.equal((await start({ ...scope, sources: [, scope.sources[1]] })).dispatchRefused, true);
  assert.equal(reads, 0);
  const accepted = await start(scope);
  assert.equal(accepted.ok, true);
  assert.equal(reads, 1);
  assert.deepEqual(accepted.receipt.scopes, scope.sources);
});

test("Route A v2 handshake public projection rejects unsafe, inconsistent or unsupported observations", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-scope-public-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const preflight = { childExitObserved: true, exitCode: 1, previewScopeParent: "/private/injection",
    receipt: { schemaVersion: "v3-5.10-b5-production-preflight/v1", activeRegistrySha256: ACTIVE_REGISTRY_SHA256,
      phase: "prerequisites", passed: false, checks: [{ id: "metadata.previewScope", ok: false }],
      failedChecks: ["metadata.previewScope"], previewScopeChild: "accepted" } };
  const diagnostic = projectPreflightFailure(preflight, ACTIVE_REGISTRY_SHA256);
  assert.deepEqual(diagnostic.scopeHandshake, { parent: "not_observed", child: "not_observed", scopeCheck: "failed" });
  const record = { schemaVersion: "navia-hpreview-preflight-failure/v2", runId, planSha256: "a".repeat(64),
    diagnostic, cleanup: { scratchRemoved: true, rootRemoved: true } };
  for (const scopeHandshake of [
    { parent: "sent", child: "accepted", scopeCheck: "failed" },
    { parent: "sent", child: "/private/canary", scopeCheck: "failed" },
    { parent: "sent", child: "response_rejected", scopeCheck: "failed", payload: "forbidden" },
    { parent: "sent" },
  ]) {
    assert.equal(writePublicPreviewPreflightFailure({ ...record,
      diagnostic: { ...diagnostic, scopeHandshake } }, { repositoryRoot: root }).ok, false);
  }
  const laterFailure = projectPreflightFailure({ ...preflight, receipt: { ...preflight.receipt,
    checks: [{ id: "metadata.previewScope", ok: true }, { id: "metadata.binding", ok: false }],
    failedChecks: ["metadata.binding"], previewScopeChild: "ipc_timeout",
  } }, ACTIVE_REGISTRY_SHA256);
  assert.equal(laterFailure.scopeHandshake.child, "not_observed");
  assert.equal(laterFailure.scopeHandshake.scopeCheck, "passed");
  assert.equal(writePublicPreviewPreflightFailure({ ...record, diagnostic: {
    ...laterFailure, scopeHandshake: { parent: "sent", child: "ipc_timeout", scopeCheck: "passed" },
  } }, { repositoryRoot: root }).ok, false);
  const absent = projectPreflightFailure({ ...preflight, receipt: { ...preflight.receipt,
    checks: [{ id: "metadata.binding", ok: false }],
    failedChecks: ["metadata.binding"], previewScopeChild: "accepted",
  } }, ACTIVE_REGISTRY_SHA256);
  assert.deepEqual(absent.scopeHandshake, { parent: "not_observed", child: "not_observed", scopeCheck: "not_observed" });
  assert.equal(writePublicPreviewPreflightFailure({ ...record, diagnostic: {
    ...absent, scopeHandshake: { parent: "sent", child: "accepted", scopeCheck: "not_observed" },
  } }, { repositoryRoot: root }).ok, false);
  const missing = projectPreflightFailure({ previewScopeParent: "guard_refused", receipt: null }, ACTIVE_REGISTRY_SHA256);
  assert.deepEqual(missing.scopeHandshake, { parent: "guard_refused", child: "not_observed", scopeCheck: "not_observed" });
  assert.equal(writePublicPreviewPreflightFailure({ ...record, diagnostic: missing }, { repositoryRoot: root }).ok, true);
  const childForgery = projectPreflightFailure({ ...preflight, receipt: { ...preflight.receipt,
    checks: [{ id: "preflight.factsReceiverDisconnected", ok: false },
      { id: "preflight.factsSenderNotAdmitted", ok: false }],
    failedChecks: ["preflight.factsReceiverDisconnected", "preflight.factsSenderNotAdmitted"],
  } }, ACTIVE_REGISTRY_SHA256);
  assert.equal(childForgery.receiptStatus, "invalid");
  assert.deepEqual(childForgery.failedCheckIds, []);
  const orphan = projectPreflightFailure({ ...preflight, previewFactsSender: "HPREVIEW_COOKIE_SENDER_NOT_ADMITTED" },
    ACTIVE_REGISTRY_SHA256);
  assert.deepEqual(orphan.failedCheckIds, ["metadata.previewScope"]);
  assert.equal(writePublicPreviewPreflightFailure({ ...record, diagnostic: { ...orphan,
    failedCheckIds: [...orphan.failedCheckIds, "preflight.factsSenderNotAdmitted"] },
  }, { repositoryRoot: root }).ok, false);
});

test("standing dispatch reuses only pinned bytes per guard and checks live bounds again after debit", () => {
  const binding = { path: "synthetic.json", sha256: "a".repeat(64) };
  let reads = 0, debits = 0, now = 2, validDebit = true, finishAt = 3, revoked = false;
  const guard = () => checkStandingPreviewDispatch({
    isLive: () => now < 5 && !revoked,
    readPinnedEvidence: () => Buffer.from(String(++reads)),
    checkRecipient: read => read(binding).toString() === String(reads),
    checkDebit: read => {
      debits += 1;
      assert.equal(read({ ...binding }).toString(), String(reads));
      now = finishAt;
      return validDebit;
    },
  });
  assert.equal(guard(), true);
  assert.deepEqual([reads, debits], [1, 1]);
  validDebit = false;
  assert.equal(guard(), false);
  assert.deepEqual([reads, debits], [2, 2]);
  validDebit = true;
  finishAt = 5;
  assert.equal(guard(), false);
  assert.deepEqual([reads, debits], [3, 3]);
  now = 3;
  revoked = true;
  assert.equal(guard(), false);
  assert.deepEqual([reads, debits], [3, 3]);
});

test("standing evidence binds the opened canonical file and its bytes", t => {
  const root = makeTempRoot("standing-evidence-canonical-");
  t.after(() => removeTempRoot(root));
  const digest = data => createHash("sha256").update(data).digest("hex");
  const file = path.join(root, "actual.json");
  const body = "{}";
  fs.writeFileSync(file, body);
  fs.symlinkSync(file, path.join(root, "alias.json"));
  fs.mkdirSync(path.join(root, "real"));
  fs.writeFileSync(path.join(root, "real", "one.json"), body);
  fs.symlinkSync(path.join(root, "real"), path.join(root, "linked"));
  const binding = { path: "actual.json", sha256: digest(body) };
  assert.equal(readStandingEvidence(root, binding).toString(), body);
  for (const relative of ["alias.json", "linked/one.json", "./actual.json", "../actual.json", "/actual.json"]) {
    assert.equal(readStandingEvidence(root, { ...binding, path: relative }), null, relative);
  }
  fs.writeFileSync(file, "replaced");
  assert.equal(readStandingEvidence(root, binding), null);
});

test("mounted dispatch evaluates authority once and rechecks control and settled claims before return", () => {
  const authority = { previousCloseoutSha256: "a".repeat(64) };
  const checks = [];
  let settled = true, revokedDuringDebit = false, revoked = false;
  const guard = (claimedAt = 5) => checkMountedStandingPreviewDispatch({
    isLive: () => true,
    readPinnedEvidence: () => assert.fail("not needed by this fixture"),
    checkControl: () => { checks.push("control"); return !revoked; },
    readAuthority: () => { checks.push("authority"); return authority; },
    checkRecipient: candidate => candidate === authority,
    checkMount: () => { checks.push("mount"); return true; },
    checkDebit: (candidate, at) => {
      assert.equal(candidate, authority);
      assert.equal(at, 5);
      checks.push("debit");
      revoked ||= revokedDuringDebit;
      return settled;
    },
    preparedAtMs: 4,
    claimedAt,
  });
  assert.equal(guard(3), false);
  assert.deepEqual(checks, []);
  assert.equal(guard(), true);
  assert.deepEqual(checks, ["control", "authority", "mount", "debit", "control"]);
  settled = false;
  assert.equal(guard(), false);
  settled = true;
  revokedDuringDebit = true;
  assert.equal(guard(), false);
});

test("mounted final guard reopens an approval even if the active control reference is unchanged", () => {
  const approval = { path: "approval.json", sha256: "f".repeat(64) };
  let present = true, reads = 0;
  assert.equal(checkMountedStandingPreviewDispatch({
    isLive: () => true, preparedAtMs: 1, claimedAt: 2,
    readPinnedEvidence: pin => { assert.deepEqual(pin, approval); reads++; return present ? Buffer.from("{}") : null; },
    checkControl: read => read(approval) !== null,
    readAuthority: read => read(approval),
    checkRecipient: () => true,
    checkMount: () => true,
    checkDebit: () => { present = false; return true; },
  }), false);
  assert.equal(reads, 2);
});

test("prepared facts guard freezes history but closes on live control, debit, recipient, mount or cutoff failures", () => {
  const historical = { path: "history.json", sha256: "a".repeat(64) };
  const approval = { path: "approval.json", sha256: "b".repeat(64) };
  for (const failed of ["approval", "duringDebit", "debit", "recipient", "mount", "proof", "cutoff", "rollback"]) {
    let fail = null, historyReads = 0, approvalReads = 0;
    let rereadHistory;
    const guard = prepareMountedPreviewFactsGuard({
      isLive: () => fail !== "cutoff", preparedAtMs: 1, claimedAt: 2,
      nowMs: () => fail === "rollback" ? 1 : 3,
      readPinnedEvidence: pin => {
        if (pin === historical) { historyReads++; return Buffer.from("{}"); }
        assert.equal(pin, approval);
        approvalReads++;
        return fail === "approval" ? null : Buffer.from("{}");
      },
      checkControl: read => read(approval) !== null,
      readAuthority: read => { rereadHistory = () => read(historical); return { proof: read(historical) }; },
      checkRecipient: () => fail !== "recipient",
      checkMount: () => fail !== "mount",
      checkActiveProof: () => fail !== "proof",
      checkDebit: ({ proof }, now) => {
        assert.equal(now, 2);
        assert.equal(rereadHistory(), proof);
        if (fail === "duringDebit") fail = "approval";
        return fail !== "debit";
      },
    });
    assert.equal(typeof guard, "function");
    assert.equal(guard(), true);
    assert.equal(approvalReads, 5);
    fail = failed;
    assert.equal(guard(), false, failed);
    fail = null;
    assert.equal(guard(), false, "revocation stays closed for this child");
    assert.equal(historyReads, 1);
  }
});

for (const ordinal of [0, 36, 37, 38]) test(`prepared facts reopens current source bytes despite unchanged signed pin records${ordinal ? ` (ordinal ${ordinal})` : ""}`, t => {
  const snapshotBound = ordinal >= 37;
  const postV101 = ordinal === 38;
  const snapshotPath = postV101 ? V101_SNAPSHOT_PIN_PROOF_PATH : V100_SNAPSHOT_PIN_PROOF_PATH;
  const approvalSha256 = (postV101 ? V101_SCOPE : V100_SCOPE).sha256;
  const base = makeTempRoot("post-v91-facts-pins-");
  t.after(() => removeTempRoot(base));
  const put = (relative, value) => {
    const bytes = Buffer.from(typeof value === "string" ? value : JSON.stringify(value));
    const file = path.join(base, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return { path: relative, sha256: createHash("sha256").update(bytes).digest("hex") };
  };
  const paths = postV101 ? [...new Set([...V99_STRICT_REVIEWED_OWNERS, "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs"])]
    : ordinal ? V99_STRICT_REVIEWED_OWNERS : ["current.mjs"];
  const sourcePins = Object.fromEntries(paths.map(relative => [relative, put(relative, "fixture source").sha256]));
  const reviewedPins = { ...sourcePins };
  let snapshotProofRef, snapshot, executionClosureVerification;
  const build = { extensionFileCount: 99, extensionManifestSha256: "a".repeat(64), backgroundJsSha256: "b".repeat(64) };
  if (snapshotBound) {
    reviewedPins[V100_REVIEW_ONLY_TEST] = put(V100_REVIEW_ONLY_TEST, "review-only fixture").sha256;
    // The normal source record is intentionally in a different order from the proof digest.
    const sorted = JSON.stringify(Object.fromEntries(Object.keys(sourcePins).sort().map(path => [path, sourcePins[path]])));
    const executionPinsSha256 = createHash("sha256").update(sorted).digest("hex");
    executionClosureVerification = { sourcePins: paths.length, extensionFiles: build.extensionFileCount, contractFiles: 39, unresolved: 0 };
    snapshot = { schemaVersion: `navia-hpreview-v${postV101 ? 102 : 101}-execution-pin-proof/v1`,
      approvalSha256, executionPinsSha256, reviewOnlyTestSha256: reviewedPins[V100_REVIEW_ONLY_TEST], ...build,
      sourcePinCount: paths.length, contractFileCount: 39, closureUnresolved: 0, positiveAccepted: true, negativeRejected: true,
      strictRuntimeLoadVerified: true, temporarySnapshotRemoved: true, liveActions: false };
    snapshotProofRef = put(snapshotPath, snapshot);
  }
  const runId = "gc-b6b-20261209T080000Z";
  const local = put("local.json", { runId, sourcePins: reviewedPins });
  const review = put("local-review.json", {});
  const receipt = put("receipts/qualification.json", {});
  put("receipts/PAYLOAD_MANIFEST.sha256", `${receipt.sha256}  qualification.json\n`);
  const browserObserver = put("receipts/browser-observer.json", {
    schemaVersion: "navia-hpreview-local-browser-observer/v1", runId, planSha256: local.sha256,
    phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true,
  });
  put("receipts/BROWSER_OBSERVER.sha256", `${browserObserver.sha256}  browser-observer.json\n`);
  const buildReview = put("build-review.json", { sourcePins: reviewedPins, build });
  const intent = put("intent.json", { buildReview });
  const setFreeze = (sourcePins, closure = executionClosureVerification) =>
    put("freeze.json", { refreshBasis: { browserObserver }, sourcePins, executionClosureVerification: closure }).sha256;
  const operation = { postV79Admission: intent, browserQualification: { plan: local, review, receipt },
    sourceBuildBinding: { sourceReview: "freeze.json", sourceReviewSha256: setFreeze(sourcePins), sourcePinCount: paths.length } };
  let synthetic;
  if (ordinal) {
    const operationId = "hpreview-post-v99-strict-synthetic-20261210T064900Z";
    const file = `docs/active/project/evidence/v3_media_companion/v3-completion/${operationId}/qualification.json`;
    synthetic = put(file, { operationId, schemaVersion: "navia-hpreview-post-v99-strict-qualification/v1",
      endpoint: "https://api.deepseek.com/beta/chat/completions", model: "deepseek-flash", requestSha256: "a".repeat(64),
      requestBytes: 7256, sourceSha256: sourcePins[V99_STRICT_SOURCE], approvalSha256: V99_SCOPE.sha256,
      planSha256: "b".repeat(64), reviewSha256: "c".repeat(64), thinkingDisabled: true, syntheticOnly: true,
      httpDispatches: 1, adapterHttpAttempts: 1, upstreamHttpStatus: 200, toolAccepted: true,
      projectedSchemaAccepted: true, localSchemaAndEvidenceAccepted: true, transportClosed: true, qualified: true,
      rawResponsePersisted: false, productionStateChanged: false, attemptAdmitted: true, ownedRootRemoved: true,
      finishedAtUtc: "2026-12-10T06:50:00Z" });
    Object.assign(operation, { standingAttempt: { ordinal }, strictGraphRouting: { qualification: synthetic } });
  }
  const read = binding => readStandingEvidence(base, binding);
  const check = () => mountedFactsProofStillBound(operation, read, snapshotProofRef);
  assert.equal(check(), true);
  for (const relative of paths) {
    put(relative, "changed source");
    assert.equal(check(), false);
    put(relative, "fixture source");
  }
  if (snapshotBound) {
    assert.equal(mountedFactsProofStillBound(operation, read), false);
    const { [paths[0]]: omitted, ...missingPin } = sourcePins;
    operation.sourceBuildBinding.sourceReviewSha256 = setFreeze(missingPin);
    assert.equal(check(), false);
    operation.sourceBuildBinding.sourceReviewSha256 = setFreeze({ ...missingPin, [V100_REVIEW_ONLY_TEST]: reviewedPins[V100_REVIEW_ONLY_TEST] });
    assert.equal(check(), false);
    operation.sourceBuildBinding.sourceReviewSha256 = setFreeze(sourcePins, { ...executionClosureVerification, contractFiles: 38 });
    assert.equal(check(), false);
    operation.sourceBuildBinding.sourceReviewSha256 = setFreeze(sourcePins);
    operation.sourceBuildBinding.sourcePinCount -= 1;
    assert.equal(check(), false);
    operation.sourceBuildBinding.sourcePinCount += 1;
    put(V100_REVIEW_ONLY_TEST, "drifted review-only fixture");
    assert.equal(check(), false);
    put(V100_REVIEW_ONLY_TEST, "review-only fixture");
    assert.equal(check(), true);
  }
  if (postV101) {
    const oldProof = put(V100_SNAPSHOT_PIN_PROOF_PATH, { ...snapshot, schemaVersion: "navia-hpreview-v101-execution-pin-proof/v1",
      approvalSha256: V100_SCOPE.sha256 });
    assert.equal(mountedFactsProofStillBound(operation, read, oldProof), false);
    put(snapshotPath, { ...snapshot, approvalSha256: V100_SCOPE.sha256 });
    assert.equal(check(), false, "snapshot proof drift under the original binding");
    assert.equal(mountedFactsProofStillBound(operation, read, put(snapshotPath, { ...snapshot,
      approvalSha256: V100_SCOPE.sha256 })), false, "fresh binding to the wrong approval");
    put(snapshotPath, snapshot);
    assert.equal(check(), true);
    put(browserObserver.path, { ...JSON.parse(read(browserObserver)), planSha256: "f".repeat(64) });
    assert.equal(check(), false, "browser observation is an independently bound record");
    put(browserObserver.path, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId, planSha256: local.sha256,
      phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true });
    assert.equal(check(), true);
  }
  if (synthetic) {
    operation.sourceBuildBinding.sourceReviewSha256 = setFreeze({ ...sourcePins, [V99_STRICT_SOURCE]: "f".repeat(64) });
    assert.equal(check(), false);
    operation.sourceBuildBinding.sourceReviewSha256 = setFreeze(sourcePins);
    assert.equal(check(), true);
    put(synthetic.path, {});
    assert.equal(check(), false);
  }
});

test("Route A persists only closed failure facts independently of normal terminal publication", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-route-a-failure-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const failure = { childExitObserved: true, exitCode: 1, receipt: {
    schemaVersion: "v3-5.10-b5-production-preflight/v1", activeRegistrySha256: ACTIVE_REGISTRY_SHA256,
    phase: "prerequisites", passed: false, failedChecks: ["metadata.binding"],
    checks: [{ id: "metadata.binding", ok: false, detail: "/private/canary" }],
  } };
  const diagnostic = projectPreflightFailure(failure, ACTIVE_REGISTRY_SHA256);
  assert.deepEqual(diagnostic, { receiptStatus: "failed_checks", phase: "prerequisites",
    failedCheckIds: ["metadata.binding"], childExitObserved: true, exitCode: 1, exitSignal: null });
  assert.equal(projectPreflightFailure({ ...failure, receipt: null }, ACTIVE_REGISTRY_SHA256).receiptStatus, "missing");
  assert.equal(projectPreflightFailure({ ...failure, receipt: null, receiptState: "invalid" }, ACTIVE_REGISTRY_SHA256).receiptStatus, "invalid");
  assert.equal(projectPreflightFailure({ ...failure, receipt: { ...failure.receipt,
    failedChecks: ["/private/canary"] } }, ACTIVE_REGISTRY_SHA256).receiptStatus, "invalid");
  const record = { schemaVersion: "navia-hpreview-preflight-failure/v1", runId, planSha256: "a".repeat(64),
    diagnostic, cleanup: { scratchRemoved: true, rootRemoved: false } };
  assert.equal(writePublicPreviewPreflightFailure({ ...record,
    diagnostic: { ...diagnostic, failedCheckIds: ["/private/canary"] } }, { repositoryRoot: root }).ok, false);
  const publication = publishPreviewOperationReceipts({ repositoryRoot: root, terminal: { runId, planSha256: record.planSha256 },
    preflightFailure: diagnostic, cleanup: record.cleanup });
  assert.equal(publication.preflightFailurePublished, true);
  assert.equal(publication.publishedTerminal.ok, false);
  const directory = path.dirname(path.join(root, previewTerminalPaths(runId).terminal));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(directory, "preflight-failure.json"), "utf8")), record);
  assert.equal(fs.existsSync(path.join(directory, "preview-terminal.json")), false);
});
const authorizationId = "authorization-hpreview-c3b-20261202T100000Z";
const fixturePlanPath = `${PREVIEW_OPERATION.planDirectory}/242-bounded-B-prelaunch-v34-reviewed.json`;
const fixtureReviewPath = `${PREVIEW_OPERATION.planDirectory}/242-bounded-B-prelaunch-v34-independent-review.json`;

function admissionFixture() {
  const plan = {
    schemaVersion: "navia-prospective-core-preview-prelaunch/v1",
    revision: "risk-v1",
    atUtc: "2026-12-02T09:27:00Z",
    previewOperation: {
      status: "READY_FOR_CONTROL_ACTIVATION",
      runId,
      authorizationId,
      userOperationSelection: {
        path: "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json",
        sha256: "1".repeat(64),
        decision: "B_single_fresh_order5_full_C3",
        graphCompletionsMaximum: 1,
        sharedSynthesisFamilyRequestsMaximum: 8,
        automaticRetries: 0,
        transportRetries: 0,
        source: { order: 5, bvid: PREVIEW_OPERATION.order5.bvid },
      },
      source: { order: 5, bvid: PREVIEW_OPERATION.order5.bvid },
      additionalSources: [{ order: "6", bvid: PREVIEW_OPERATION.order6.bvid, mode: "core" }],
      previewMode: PREVIEW_OPERATION.mode,
      order6Admission: {
        mustFollow: 5,
        requiresPrimaryDisposition: "complete",
        requiresPrimaryArtifactPublishedAndBound: true,
        requiresPrimaryDisplayCapturedAndAccountingKnown: true,
        requiresPrimaryGraphState: "published",
        requiresPrimaryGraphCleanupState: "complete",
        requiresKnownLedgerWithinPrimaryBudget: true,
        enforcedBeforeOrder6AttemptOrTaskCreation: true,
        onAnyMissingCondition: "stop_without_order6",
      },
      productConfirmationPolicy: {
        appliesTo: "order5-c3-graph-request",
        productAuthenticatedConsentRequired: true,
        runBinding: "fresh-run-to-primary-task-via-private-run-source-binding-receipt-validated-before-provider-post; product expected.taskId must equal that task",
        sourceBindingFields: ["expected.taskId", "expected.sourceIdentity", "expected.taskRevision"],
        recipientBindingField: "recipient.providerConfigSha256",
        inputBindingField: "confirmationInputSha256",
        trustedUserClickRequired: true,
        harnessGrantIsSeparate: true,
        missingOrMismatch: "block-provider-post-and-stop",
      },
      limits: {
        retryBudget: 0, reserveSources: 0, substitutions: 0,
        primarySynthesisAndGraphRequests: 8, secondarySynthesisRequests: 8,
        primaryGraphCompletions: 1, secondaryGraphCompletions: 0,
        sessionMaximumMilliseconds: PREVIEW_OPERATION.maxDurationMs,
        latestAdmissibleStartAtUtc: "2026-12-02T10:00:00Z",
        sessionStopAtUtc: "2026-12-02T10:50:00Z",
        parentCleanupDeadlineUtc: "2026-12-02T11:00:00Z",
        sources: 2, primaryOrder: 5, secondaryOrder: 6,
        queueOrConcurrency: false, totalSynthesisAndGraphRequests: 16,
      },
      sourceBuildBinding: { sourceReview: "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-02.json",
        sourcePinCount: 11, s5AssetStatus: "asset_identity_only_inference_unqualified",
        approvedContracts: [{ visibleActionAllowed: true }] },
      capacityEvidence: { filesystemRootClass: "wsl-root", observedAvailableBytes: 16 * 1024 ** 3,
        minimumPrelaunchAvailableBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
        minimumFreeBytesDuringOperation: PREVIEW_OPERATION.minimumPrelaunchBytes,
        recheckAtLaunchAndEvery5Seconds: true, logicalTaskArtifactCapIsNotPeakDiskProof: true },
      deleteByUtc: "2026-12-02T12:30:00Z",
      runnerInvocation: { entrypoint: "scripts/stage_b_b5_3/run_one_bvid.mjs", argv: [
        "--display-mode=v2", `--run-id=${runId}`, "--order=5", `--bvid=${PREVIEW_OPERATION.order5.bvid}`] },
    },
  };
  const planBytes = JSON.stringify(plan);
  const control = {
    coordinate: { stage: "Stage C", state: "bounded_preview_operation" },
    currentAuthorization: { runId: "spent-run", authorizationId: "spent-auth" },
    nextClaudeCodeGate: { status: "bounded_preview_operation", kind: "bounded_user_preview",
      visibleActionAllowed: true, implementationAllowed: false, fullGatesAllowed: false, semanticReviewAllowed: false,
      operationProfile: "risk_v1", operationPlanPath: fixturePlanPath,
      operationReviewPath: fixtureReviewPath, operationReviewSha256: createHash("sha256").update("{}").digest("hex"),
      operationRunId: runId, operationAuthorizationId: authorizationId },
  };
  control.nextClaudeCodeGate.operationPlanSha256 = createHash("sha256").update(planBytes).digest("hex");
  const review = { independent: true, result: "IMPLEMENTATION_REVIEW_PASS",
    reviewedPlanSha256: null, implementationReady: true, stagePass: false };
  return { plan, planBytes, control, review };
}

test("current live gate must be explicitly open", () => {
  const fixture = admissionFixture();
  fixture.control.nextClaudeCodeGate.visibleActionAllowed = false;
  const result = validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}" });
  assert.deepEqual(result, { ok: false, code: PREVIEW_OPERATION_FAILURE.GATE });
});

test("Route A followup needs the exact fresh approval and matching successful browser receipt", () => {
  const fixture = admissionFixture(), now = new Date("2026-12-02T09:50:00Z");
  const gate = fixture.control.nextClaudeCodeGate, operation = fixture.plan.previewOperation;
  gate.routeAProposalSha256 = ROUTE_A_FOLLOWUP_PROPOSAL_SHA256;
  gate.publicMetadataRequestsMaximum = 2;
  operation.launcherBinding = { attemptStoreIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY };
  fixture.review.graphDelegationReviewed = true;
  operation.productConfirmationPolicy.trustedUserClickRequired = false;
  const validate = approval => {
    gate.graphDelegation = { ...approval, recipientConfigSha256: "a".repeat(64) };
    operation.productConfirmationPolicy.delegation = { ...gate.graphDelegation };
    fixture.planBytes = JSON.stringify(fixture.plan);
    fixture.review.reviewedPlanSha256 = gate.operationPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
    return validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}", now }).ok;
  };
  assert.equal(validate(ROUTE_A_FOLLOWUP_GRAPH_APPROVAL), false);
  operation.browserQualification = gate.browserQualification = ROUTE_A_BROWSER_QUALIFICATION;
  assert.equal(validate(ROUTE_A_GRAPH_APPROVAL), false);
  assert.equal(validate(ROUTE_A_FOLLOWUP_GRAPH_APPROVAL), true);
  const qualification = JSON.parse(fs.readFileSync(
    "docs/active/project/design/stage-c-route-a-chromium-qualification-plan.json", "utf8"));
  assert.equal(routeAFollowupStackMatches(qualification, qualification.sourcePins), true);
  assert.equal(routeAFollowupStackMatches(qualification, {}), false);
  assert.equal(routeAFollowupStackMatches({ ...qualification, extensionManifestSha256: "0".repeat(64) },
    qualification.sourcePins), false);
  gate.routeAProposalSha256 = ROUTE_A_SHORT_ROOT_PROPOSAL_SHA256;
  operation.rootBinding = { basename: "nhp-0123456789abcdef" };
  assert.equal(validate(ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL), false, "prior qualification cannot authorize a short-root run");
  operation.browserQualification = gate.browserQualification = ROUTE_A_SHORT_ROOT_QUALIFICATION;
  assert.equal(validate(ROUTE_A_FOLLOWUP_GRAPH_APPROVAL), false);
  assert.equal(validate(ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL), true);
  operation.rootBinding.basename = "navia-hpreview-long-root";
  assert.equal(validate(ROUTE_A_SHORT_ROOT_GRAPH_APPROVAL), false);
  assert.equal(routeAShortRootSocketFits("/tmp/nhp-0123456789abcdef"), true);
  assert.equal(routeAShortRootSocketFits("/tmp/" + "x".repeat(40) + "/nhp-0123456789abcdef"), false);
  const shortPlan = JSON.parse(fs.readFileSync(
    "docs/active/project/design/stage-c-route-a-short-root-qualification-plan.json", "utf8"));
  assert.equal(routeAShortRootGeometryMatches(shortPlan.sourcePins), true);
  assert.equal(routeAShortRootGeometryMatches({ ...shortPlan.sourcePins,
    "scripts/stage_b_b5_3/lib/extension_fixture.mjs": "0".repeat(64) }), false);
});

test("v66 mount rejects wrong inode, alias, write access and retained capabilities before reading the build", () => {
  const root = "/fixture/repo";
  const build = `${root}/apps/chrome-extension/chrome-mv3-unpacked`;
  const id = { dev: 7, ino: 8, uid: 1000 };
  function run({ mountLine = `1 0 0:7 / ${build} ro - tmpfs tmpfs rw`, stat = id,
    alias = false, retained = false, uid = 1000 } = {}) {
    let backgroundRead = false;
    const fsImpl = {
      realpathSync: name => alias && name === build ? `${build}-other` : name,
      lstatSync: name => name === build ? { ...stat, mode: 0o700, isDirectory: () => true }
        : { isFile: () => true },
      readFileSync(name) {
        if (name === "/proc/self/mountinfo") return mountLine;
        if (name === "/proc/self/status") return ["CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb"]
          .map(field => `${field}:\t${retained && field === "CapBnd" ? "1" : "0"}`).join("\n");
        assert.equal(name, `${build}/background.js`);
        backgroundRead = true;
        return Buffer.from("not the qualified build");
      },
    };
    assert.equal(validateV66MountedBuild({ repositoryRoot: root, uid, fsImpl,
      mountBinding: { schemaVersion: "navia-route-a-v66-build-mount/v1", directoryIdentity: id } }), false);
    return backgroundRead;
  }
  assert.equal(run(), true, "only an eligible view reaches bin digest validation");
  for (const altered of [{ mountLine: `1 0 0:7 / ${build} rw - tmpfs tmpfs rw` },
    { stat: { ...id, ino: 9 } }, { alias: true }, { retained: true }, { uid: 1001 }, { mountLine: "" }]) {
    assert.equal(run(altered), false, JSON.stringify(altered));
  }
});

test("post-V74 mount requires its own profile and refuses incomplete or linked builds", () => {
  const repositoryRoot = "/fixture/repo";
  const build = `${repositoryRoot}/apps/chrome-extension/chrome-mv3-unpacked`;
  const id = { dev: 7, ino: 8, uid: 1000 };
  const mountBinding = { schemaVersion: "navia-hpreview-post-v74-build-mount/v1", directoryIdentity: id };
  const caps = ["CapInh", "CapPrm", "CapEff", "CapBnd", "CapAmb"].map(name => `${name}:\t0`).join("\n");
  let scans = 0;
  const fsImpl = {
    realpathSync: name => name,
    lstatSync(name) {
      if (name === build) return { ...id, mode: 0o700, isDirectory: () => true };
      return { isSymbolicLink: () => name.endsWith("extra.js"), isDirectory: () => false, isFile: () => true };
    },
    readFileSync(name) {
      if (name === "/proc/self/status") return caps;
      if (name === "/proc/self/mountinfo") return `1 0 0:7 / ${build} ro - tmpfs tmpfs rw`;
      return Buffer.from("not the reviewed background");
    },
    readdirSync() { scans += 1; return ["background.js"]; },
  };
  const run = (binding, io) => validatePostV74MountedBuild({ repositoryRoot, mountBinding: binding, fsImpl: io, uid: 1000 });
  assert.equal(run({ ...mountBinding, schemaVersion: "navia-route-a-v66-build-mount/v1" }, fsImpl), false);
  assert.equal(scans, 0);
  assert.equal(run(mountBinding, fsImpl), false);
  assert.equal(scans, 1);
  assert.equal(run(mountBinding, { ...fsImpl, readdirSync: () => ["background.js", "extra.js"] }), false);
});

test("v66 may not reuse the historical Chromium qualification", () => {
  assert.equal(validateV66Qualification({ repositoryRoot: process.cwd(), operation: {
    browserQualification: ROUTE_A_SHORT_ROOT_QUALIFICATION,
    sourceBuildBinding: { extensionManifestSha256: "73d5edd2fad9e0fc47ef8526b4ab1e0cc2a0a47b0a2be87fbbfc729b30d344b8" },
  } }), false);
});

test("standing delivery binds operation, gate and independent review to one eligible slot and per-run caps", () => {
  const fixture = admissionFixture(), now = new Date("2026-12-06T12:30:00Z");
  const gate = fixture.control.nextClaudeCodeGate, operation = fixture.plan.previewOperation;
  fixture.plan.atUtc = "2026-12-06T12:25:00Z";
  operation.runId = gate.operationRunId = "gc-b6b-20261206T122600Z";
  operation.authorizationId = gate.operationAuthorizationId = "authorization-hpreview-c3b-20261206T122600Z";
  operation.runnerInvocation.argv[1] = `--run-id=${operation.runId}`;
  Object.assign(operation.limits, { latestAdmissibleStartAtUtc: "2026-12-06T12:33:00Z",
    sessionStopAtUtc: "2026-12-06T12:53:00Z", parentCleanupDeadlineUtc: "2026-12-06T12:56:00Z" });
  operation.deleteByUtc = "2026-12-06T12:57:00Z";
  gate.routeAProposalSha256 = PREVIEW_STANDING_WINDOW.sha256;
  gate.publicMetadataRequestsMaximum = 2;
  operation.launcherBinding = { attemptStoreIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY };
  operation.rootBinding = { basename: "nhp-0123456789abcdef" };
  operation.browserQualification = gate.browserQualification = ROUTE_A_SHORT_ROOT_QUALIFICATION;
  operation.desktopDelivery = "user_desktop_workspace_evidence_v1";
  operation.standingAttempt = { ordinal: 1, previous: { path: "example" }, changeEvidence: { path: "example2" } };
  gate.standingAttempt = structuredClone(operation.standingAttempt);
  fixture.review.reviewedStandingAttempt = structuredClone(operation.standingAttempt);
  fixture.review.graphDelegationReviewed = true;
  operation.productConfirmationPolicy.trustedUserClickRequired = false;
  const { path, sha256, profile } = PREVIEW_STANDING_WINDOW;
  gate.graphDelegation = operation.productConfirmationPolicy.delegation = {
    path, sha256, profile, recipientConfigSha256: "a".repeat(64),
  };
  operation.sourceBuildBinding.sourcePinCount = 30;
  const validate = (clock = now) => {
    fixture.planBytes = JSON.stringify(fixture.plan);
    fixture.review.reviewedPlanSha256 = gate.operationPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
    return validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}", now: clock }).ok;
  };
  assert.equal(validate(), true);
  assert.equal(validate(new Date(operation.limits.latestAdmissibleStartAtUtc)), false);
  for (const mutate of [
    () => { fixture.review.reviewedStandingAttempt.ordinal = 2; },
    () => { gate.standingAttempt.ordinal = 2; },
    () => { operation.limits.primarySynthesisAndGraphRequests = 9; },
    () => { operation.limits.retryBudget = 1; },
    () => { operation.desktopDelivery = "plain"; },
  ]) {
    const original = structuredClone(fixture);
    mutate();
    assert.equal(validate(), false);
    Object.assign(operation, original.plan.previewOperation);
    Object.assign(gate, original.control.nextClaudeCodeGate);
    Object.assign(fixture.review, original.review);
  }
  operation.standingAttempt.ordinal = gate.standingAttempt.ordinal = fixture.review.reviewedStandingAttempt.ordinal = 101;
  assert.equal(validate(), false);
});

test("standing delivery binds the V76 successor to the cumulative decision and fresh qualification", () => {
  const fixture = admissionFixture();
  const { plan, control, review } = fixture, operation = plan.previewOperation, gate = control.nextClaudeCodeGate;
  const { path: basisPath, sha256: basisSha } = V76_STANDING_SUCCESSOR_PROFILE;
  const basis = JSON.parse(fs.readFileSync(basisPath));
  plan.atUtc = "2026-12-08T01:00:00Z";
  operation.runId = gate.operationRunId = "gc-b6b-20261208T010000Z";
  operation.authorizationId = gate.operationAuthorizationId = "authorization-hpreview-c3b-20261208T010000Z";
  operation.runnerInvocation.argv[1] = `--run-id=${operation.runId}`;
  Object.assign(operation.limits, { latestAdmissibleStartAtUtc: "2026-12-08T01:05:00Z",
    sessionStopAtUtc: "2026-12-08T01:25:00Z", parentCleanupDeadlineUtc: "2026-12-08T01:27:00Z" });
  operation.deleteByUtc = "2026-12-08T01:29:00Z";
  const ref = (path, digit) => ({ path, sha256: digit.repeat(64) });
  control.previewStandingAuthority = { envelope: ref("envelope", "a"), approval: ref("decision", "b") };
  control.v76DualPreviewCloseout = { planSha256: basis.plan.sha256, previewTerminal: basis.terminal,
    controllerReceipt: basis.controller };
  operation.authoritySpend = { ...control.previewStandingAuthority, slot: 2, effectSlot: 1 };
  operation.standingAttempt = { ordinal: 14, previous: { plan: basis.plan, terminal: basis.terminal, controller: basis.controller },
    changeEvidence: operation.authoritySpend.approval };
  gate.standingAttempt = review.reviewedStandingAttempt = structuredClone(operation.standingAttempt);
  operation.browserQualification = gate.browserQualification = { plan: ref("local-plan", "c"),
    review: ref("local-review", "d"), receipt: ref("receipt", "e") };
  operation.desktopDelivery = "user_desktop_workspace_evidence_v1";
  operation.rootBinding = { basename: "nhp-0123456789abcdef" };
  operation.launcherBinding = { attemptStoreIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY };
  Object.assign(operation.sourceBuildBinding, { extensionManifestSha256: POST_V74_EXTENSION.extensionManifestSha256,
    backgroundJsSha256: POST_V74_EXTENSION.backgroundJsSha256, extensionFileCount: POST_V74_EXTENSION.fileCount,
    buildMount: { fixture: true }, sourcePinCount: 43 });
  operation.productConfirmationPolicy.trustedUserClickRequired = false;
  gate.routeAProposalSha256 = basisSha;
  gate.publicMetadataRequestsMaximum = 2;
  gate.graphDelegation = operation.productConfirmationPolicy.delegation = {
    ...V76_STANDING_SUCCESSOR_PROFILE, recipientConfigSha256: "f".repeat(64),
  };
  review.graphDelegationReviewed = true;
  const validate = () => {
    const planBytes = JSON.stringify(plan);
    review.reviewedPlanSha256 = gate.operationPlanSha256 = createHash("sha256").update(planBytes).digest("hex");
    return validatePreviewOperationAdmission({ plan, planBytes, control, review, reviewBytes: "{}",
      now: new Date("2026-12-08T01:01:00Z") }).ok;
  };
  assert.equal(validate(), true);
  gate.browserQualification = { ...operation.browserQualification, receipt: ref("foreign", "1") };
  assert.equal(validate(), false);
  gate.browserQualification = operation.browserQualification;
  operation.authoritySpend.effectSlot = 2;
  assert.equal(validate(), false);
  operation.authoritySpend.effectSlot = 1;
  delete control.previewStandingAuthority;
  assert.equal(validate(), false);
});

test("post-V81 pinned consumed preflight basis accepts only the actual closed timeout", () => {
  const control = JSON.parse(fs.readFileSync("docs/active/project/design/v3-execution-control.json"));
  const closeout = control.v81DualPreviewCloseout;
  const read = binding => fs.readFileSync(binding.path);
  const basis = readClosedV81PreviewBasis(closeout, read);
  assert.equal(basis?.prior.runId, closeout.runId);
  assert.equal(basis?.finishedAtMs, Date.parse(closeout.finishedAtUtc));
  assert.notEqual(basis?.oldLocal.runId, basis?.prior.runId);
  for (const override of [{ dualDebit: false }, { localDebit: false }, { rootAbsent: false },
    { hostMountAbsent: false }, { retryUnchangedAllowed: true }, { order5Started: true },
    { preflightFailure: V80_PREVIOUS.preflight }, { finishedAtUtc: "2026-12-09T00:29:00Z" }]) {
    assert.equal(readClosedV81PreviewBasis({ ...closeout, ...override }, read), null);
  }
  assert.equal(readClosedV81PreviewBasis(control.v80DualPreviewCloseout, read), null);
  for (const pinned of Object.values(V81_PREVIOUS)) {
    assert.equal(readClosedV81PreviewBasis(closeout, binding =>
      binding.path === pinned.path ? Buffer.concat([read(binding), Buffer.from("\n")]) : read(binding)), null);
  }
  const priorIntent = standingDualIntent(basis.prior, V81_PREVIOUS.plan.sha256);
  for (const key of ["latestStartUtc", "sessionStopUtc", "cleanupByUtc"]) {
    let attemptedReadback = false;
    const drifted = { ...priorIntent, [key]: new Date(Date.parse(priorIntent[key]) - 1000).toISOString().replace(".000Z", "Z") };
    assert.equal(verifyV81PredecessorDebit({ closeout, priorIntent: drifted, read: binding => {
      if (binding.path === basis.prior.authoritySpend.envelope.path) attemptedReadback = true;
      return read(binding);
    } }), false);
    assert.equal(attemptedReadback, false, `${key} must be rejected before debit readback`);
  }
});

test("post-V81 mounted packet rejects a substituted closeout even with a valid manifest", t => {
  const root = makeTempRoot("navia-v81-packet-");
  t.after(() => removeTempRoot(root));
  const coordinate = { state: "bounded_preview_operation" };
  const standingAttempt = { ordinal: 18 };
  const previewOperationBinding = { operationProfile: "test-profile", operationPlanPath: "test-plan.json",
    operationPlanSha256: "1".repeat(64), operationReviewPath: "test-review.json", operationReviewSha256: "2".repeat(64),
    operationRunId: "test-run", operationAuthorizationId: "test-authorization" };
  const control = { coordinate, nextClaudeCodeGate: { standingAttempt, ...previewOperationBinding },
    v81DualPreviewCloseout: { rootAbsent: true } };
  const dir = path.join(root, "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31");
  fs.mkdirSync(dir, { recursive: true });
  const write = v81DualPreviewCloseout => {
    const bytes = JSON.stringify({ status: "bounded_preview_operation", coordinate, standingAttempt,
      previewOperationBinding, v81DualPreviewCloseout });
    fs.writeFileSync(path.join(dir, "stage-control.json"), bytes);
    fs.writeFileSync(path.join(dir, "PAYLOAD_MANIFEST.sha256"), `${createHash("sha256").update(bytes).digest("hex")}  stage-control.json\n`);
  };
  write(control.v81DualPreviewCloseout);
  assert.match(readV79StagePacketPin(root, control), /^[a-f0-9]{64}$/);
  write({ rootAbsent: false });
  assert.equal(readV79StagePacketPin(root, control), null);
});

test("post-V82 predecessor only accepts the pinned local-only closeout", () => {
  const control = JSON.parse(fs.readFileSync("docs/active/project/design/v3-execution-control.json"));
  const read = ({ path }) => fs.readFileSync(path);
  assert.ok(readClosedV82LocalOnlyBasis(control.v82LocalOnlyPreviewCloseout, read));
  assert.equal(readClosedV82LocalOnlyBasis(V81_PREVIOUS.controller, read), null);
  assert.equal(readClosedV82LocalOnlyBasis(V82_PREVIOUS.controller, binding => {
    if (binding.path !== V82_PREVIOUS.controller.path) return read(binding);
    return Buffer.from(JSON.stringify({ ...JSON.parse(read(binding)), dualDebit: true }));
  }), null);
});

test("post-V82 absence verifier rejects each partial old dual debit", t => {
  const store = makeTempRoot("navia-v82-claims-");
  t.after(() => removeTempRoot(store));
  const input = { store, storeIdentity: privateDirectoryIdentity(store), runId: "gc-b6b-20261209T050346Z",
    decisionId: `decision_${"a".repeat(32)}`, localReceiptSha256: "b".repeat(64) };
  assert.equal(v82DualClaimsAbsent(input), true);
  const prefix = `hpreview-envelope-${input.decisionId}`;
  for (const id of [input.runId, `${prefix}-total-2`, `${prefix}-dualPreview-1`, `${prefix}-after-${input.localReceiptSha256}`]) {
    const claim = path.join(store, `${createHash("sha256").update(id).digest("hex")}.attempt`);
    fs.writeFileSync(claim, "{}", { flag: "wx", mode: 0o600 });
    assert.equal(v82DualClaimsAbsent(input), false, id);
    fs.unlinkSync(claim);
  }
  assert.equal(v82DualClaimsAbsent(input), true);
});

test("post-V83 predecessor requires exact browser stop and both manifest bytes", () => {
  const control = JSON.parse(fs.readFileSync("docs/active/project/design/v3-execution-control.json"));
  const read = ({ path }) => fs.readFileSync(path);
  assert.ok(readClosedV83PreviewBasis(control.v83PreviewCloseout, read));
  for (const mutation of [V83_PREVIOUS.stop, V83_PREVIOUS.stopManifest, V83_PREVIOUS.terminalManifest]) {
    assert.equal(readClosedV83PreviewBasis(control.v83PreviewCloseout, ref => ref.path === mutation.path
      ? Buffer.from("forged") : read(ref)), null);
  }
});

test("post-V84 binds the natural exit, terminal, and manifest without a stop receipt", () => {
  const read = ref => fs.readFileSync(ref.path);
  assert.ok(readClosedV84PreviewBasis(V84_PREVIOUS.closeout, read));
  for (const mutation of [V84_PREVIOUS.controller, V84_PREVIOUS.terminal, V84_PREVIOUS.terminalManifest]) {
    assert.equal(readClosedV84PreviewBasis(V84_PREVIOUS.closeout, ref => ref.path === mutation.path
      ? Buffer.from("{}") : read(ref)), null);
  }
  assert.equal(readClosedV84PreviewBasis(V83_PREVIOUS.closeout, read), null);
});

test("post-V85 needs separate on-time disposal proof without changing the original no-go", () => {
  const read = ref => fs.readFileSync(ref.path);
  assert.ok(readClosedV85PreviewBasis(V85_PREVIOUS.closeout, read));
  for (const mutation of [V85_PREVIOUS.supplementalDisposal, V85_PREVIOUS.controller, V85_PREVIOUS.stopManifest]) {
    assert.equal(readClosedV85PreviewBasis(V85_PREVIOUS.closeout, ref => ref.path === mutation.path
      ? Buffer.from("{}") : read(ref)), null);
  }
  assert.equal(readClosedV85PreviewBasis(V84_PREVIOUS.closeout, read), null);
});

test("post-V86 binds both manifests and the exact pre-Runtime identity refusal", () => {
  const read = ref => fs.readFileSync(ref.path);
  assert.ok(readClosedV86PreviewBasis(V86_PREVIOUS.closeout, read));
  for (const mutation of [V86_PREVIOUS.terminal, V86_PREVIOUS.controller, V86_PREVIOUS.stopManifest]) {
    assert.equal(readClosedV86PreviewBasis(V86_PREVIOUS.closeout, ref => ref.path === mutation.path
      ? Buffer.from("{}") : read(ref)), null);
  }
  assert.equal(readClosedV86PreviewBasis(V85_PREVIOUS.closeout, read), null);
});

test("post-V87 binds the consumed local observer and sealed dual ancestor", () => {
  const read = ref => fs.readFileSync(ref.path);
  assert.ok(readClosedV87LocalObserverBasis(V87_PREVIOUS.closeout, read));
  for (const mutation of [V87_PREVIOUS.controller, V87_PREVIOUS.terminal, V87_PREVIOUS.observerManifest, V87_PREVIOUS.previousDualPlan]) {
    assert.equal(readClosedV87LocalObserverBasis(V87_PREVIOUS.closeout, ref => ref.path === mutation.path
      ? Buffer.from("{}") : read(ref)), null);
  }
});

test("V87 successor dual gate needs the same local plan's positive observer and manifest", () => {
  const hash = bytes => createHash("sha256").update(bytes).digest("hex");
  const row = { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId, planSha256: "a".repeat(64),
    phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true };
  const receiptRoot = "test/receipt", path = `${receiptRoot}/browser-observer.json`;
  for (const override of [null, { runId: "foreign" }, { planSha256: "b".repeat(64) },
    { phase: "startup", outcome: "refused", failureCode: "multiple_main_candidates" }, { rootAbsent: false }]) {
    const bytes = Buffer.from(JSON.stringify({ ...row, ...override }));
    const input = { binding: { path, sha256: hash(bytes) }, receiptRoot, runId, planSha256: row.planSha256 };
    const manifest = Buffer.from(`${input.binding.sha256}  browser-observer.json\n`);
    assert.equal(verifiedStandingBrowserObserver({ ...input, read: ref => ref.path === path ? bytes : manifest }), !override);
    assert.equal(verifiedStandingBrowserObserver({ ...input, read: ref => ref.path === path ? bytes : null }), false);
    assert.equal(verifiedStandingBrowserObserver({ ...input, binding: null, read: () => bytes }), false);
  }
});

test("post-V88 neither loses the V87 ancestor nor treats the latest local failure as qualified", () => {
  const read = ref => fs.readFileSync(ref.path);
  assert.ok(readClosedV88LocalObserverBasis(V88_PREVIOUS.closeout, read));
  for (const mutation of [V88_PREVIOUS.controller, V88_PREVIOUS.terminal, V87_PREVIOUS.closeout]) {
    assert.equal(readClosedV88LocalObserverBasis(V88_PREVIOUS.closeout, ref => ref.path === mutation.path
      ? Buffer.from("{}") : read(ref)), null);
  }
});

test("post-V89 binds the exact facts deadline and independent positive local observer", () => {
  const read = ref => fs.readFileSync(ref.path);
  assert.ok(readClosedV89PreviewBasis(V89_PREVIOUS.closeout, read));
  for (const mutation of [V89_PREVIOUS.preflight, V89_PREVIOUS.preflightManifest, V89_PREVIOUS.browserObserver]) {
    assert.equal(readClosedV89PreviewBasis(V89_PREVIOUS.closeout, ref => ref.path === mutation.path
      ? Buffer.from("{}") : read(ref)), null);
  }
});

test("post-V90 keeps the worker cancellation and browser stop separately bound", () => {
  const read = ref => fs.readFileSync(ref.path);
  assert.ok(readClosedV90PreviewBasis(V90_PREVIOUS.closeout, read));
  for (const mutation of [V90_PREVIOUS.cancellationObservation, V90_PREVIOUS.cancellationManifest,
    V90_PREVIOUS.stop, V90_PREVIOUS.browserObserver]) {
    assert.equal(readClosedV90PreviewBasis(V90_PREVIOUS.closeout, ref => ref.path === mutation.path
      ? Buffer.from("{}") : read(ref)), null);
  }
});

test("post-V91 consumes only the exact closed preflight no-go and positive local observer", () => {
  const read = pin => readStandingEvidence(process.cwd(), pin);
  assert.ok(readClosedV91PreviewBasis(V91_PREVIOUS.closeout, read));
  assert.equal(readClosedV91PreviewBasis(V89_PREVIOUS.closeout, read), null);
  for (const { path } of [V91_PREVIOUS.preflightManifest, V91_PREVIOUS.controller, V91_PREVIOUS.browserObserver]) {
    assert.equal(readClosedV91PreviewBasis(V91_PREVIOUS.closeout, pin => pin.path === path ? null : read(pin)), null, path);
  }
});

test("post-V92 accepts a local qualification and an exact pre-debit controller closeout only", () => {
  const read = pin => readStandingEvidence(process.cwd(), pin);
  assert.ok(readClosedV92PreviewBasis(V92_PREVIOUS.closeout, read));
  assert.equal(readClosedV92PreviewBasis(V91_PREVIOUS.closeout, read), null);
  for (const { path } of [V92_PREVIOUS.localQualification, V92_PREVIOUS.controller, V92_PREVIOUS.browserObserver]) {
    assert.equal(readClosedV92PreviewBasis(V92_PREVIOUS.closeout, pin => pin.path === path ? null : read(pin)), null, path);
  }
});

test("post-V93 independently requires the signed wire refusal, runner stop, and terminal", () => {
  const read = pin => readStandingEvidence(process.cwd(), pin);
  assert.ok(readClosedV93PreviewBasis(V93_PREVIOUS.closeout, read));
  for (const { path } of [V93_PREVIOUS.graphRefusal, V93_PREVIOUS.stop, V93_PREVIOUS.terminalManifest]) {
    assert.equal(readClosedV93PreviewBasis(V93_PREVIOUS.closeout, pin => pin.path === path ? null : read(pin)), null, path);
  }
});

test("prompt-only live binding admits both new packages, but not a legacy policy or drifted runtime pin", () => {
  const root = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v";
  const file = name => `${root}6/${name}`;
  const digest = name => createHash("sha256").update(fs.readFileSync(name)).digest("hex");
  const pins = Object.fromEntries(["freeze.json", "PAYLOAD_MANIFEST.sha256"].map(name => [file(name), digest(file(name))]));
  const manifest = new Map(fs.readFileSync(`${root}7/PAYLOAD_MANIFEST.sha256`, "utf8").trimEnd().split("\n")
    .map(row => row.split("  ").reverse()));
  const result = readPromptRuntimeSnapshotPins(process.cwd(), pins, manifest);
  assert.equal(result?.[file("policy.json")], digest(`${root}7/policy.json`));
  assert.equal(result?.[file("transport.schema.json")], digest(`${root}4/transport.schema.json`));
  const operationManifest = `${root}7/PAYLOAD_MANIFEST.sha256`;
  const approvedContractFiles = { ...result, [operationManifest]: digest(operationManifest),
    ...Object.fromEntries([...manifest].map(([name, sha]) => [`${root}7/${name}`, sha])) };
  const background = { relative: "apps/chrome-extension/chrome-mv3-unpacked/background.js",
    sha256: "a".repeat(64), byteCount: 1 };
  const extensionBuild = { fileCount: 1, backgroundJsSha256: background.sha256,
    manifestSha256: createHash("sha256").update(`${background.relative}\t${background.sha256}\t1`).digest("hex") };
  const entries = Object.entries(approvedContractFiles).map(([relative, sha256]) => ({ relative, sha256, byteCount: 1 }));
  const snapshot = { sourcePins: pins, extensionBuild, approvedContractFiles,
    manifest: { files: [background, ...entries] }, promptRevision: true };
  assert.equal(validatePreviewSnapshotPins(snapshot).contractFileCount, 39);
  assert.equal(validatePreviewSnapshotPins({ ...snapshot, promptRevision: false }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ ...snapshot, manifest: { files: [background,
    ...entries.filter(entry => entry.relative !== file("policy.json"))] } }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ ...snapshot, manifest: { files: [background, ...entries,
    { ...background, relative: file("unreviewed.json") }] } }).ok, false);
  assert.equal(readPromptRuntimeSnapshotPins(process.cwd(), { ...pins, [file("freeze.json")]: "a".repeat(64) }, manifest), null);
  manifest.set("policy.json", digest(`${root}5/policy.json`));
  assert.equal(readPromptRuntimeSnapshotPins(process.cwd(), pins, manifest), null);
});

test("post-V96 binds the exact node-row interpreter, package and runner environment", () => {
  const root = fs.realpathSync(process.cwd());
  const relative = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v8";
  const python = path.join(root, "services/local-runtime/.venv/bin/python");
  const digest = file => createHash("sha256").update(fs.readFileSync(path.join(root, relative, file))).digest("hex");
  const sourcePins = Object.fromEntries(["freeze.json", "PAYLOAD_MANIFEST.sha256"].map(file => [`${relative}/${file}`, digest(file)]));
  assert.equal(Object.keys(readNodeRowRuntimeSnapshotPins(root, sourcePins)).length, 19);
  const proof = verifyNodeRowRuntimeLoad({ snapshotRoot: root, python, sourcePins });
  assert.ok(proof);
  assert.equal(proof.facts.encoding, "evidence_scoped_node_rows_v1");
  assert.equal(proof.facts.profile, "minimax_guided_tool_v1");
  const environment = { NAVIA_RUNTIME_PYTHON: python };
  const rootEnv = "NAVIA_CONCEPT_GRAPH_CONTRACT_ROOT";
  const child = bindNodeRowRunnerEnvironment({ snapshotRoot: root, environment, proof });
  assert.equal(child[rootEnv], path.join(root, relative));
  assert.equal(child[NODE_ROW_RUNTIME_STARTUP_ENV], "1");
  const runtimeRoot = path.join(root, "services/local-runtime");
  assert.deepEqual(isolatedRuntimeServerArguments(runtimeRoot, 17861, child),
    ["-I", "-B", "-m", "uvicorn", "navia_runtime.app:app", "--host", "127.0.0.1", "--port", "17861", "--app-dir", runtimeRoot]);
  assert.equal(isolatedRuntimeServerArguments(runtimeRoot, 17861, environment)[0], "-m");
  assert.throws(() => isolatedRuntimeServerArguments(runtimeRoot, 17861, { ...child, [rootEnv]: "/tmp/wrong" }),
    /preview_node_row_runtime_startup_binding_invalid/);
  assert.equal(Object.hasOwn(environment, rootEnv), false);
  for (const changed of [{ ...environment, [rootEnv]: proof.contract }, { NAVIA_RUNTIME_PYTHON: "/usr/bin/python3" },
    { ...environment, [NODE_ROW_RUNTIME_STARTUP_ENV]: "1" }]) {
    assert.equal(bindNodeRowRunnerEnvironment({ snapshotRoot: root, environment: changed, proof }), null);
  }
  assert.equal(bindNodeRowRunnerEnvironment({ snapshotRoot: root, environment, proof: null }), null);
  assert.equal(bindNodeRowRunnerEnvironment({ snapshotRoot: root, environment, proof: { ...proof, facts: {} } }), null);
  assert.equal(verifyNodeRowRuntimeLoad({ snapshotRoot: root, python, sourcePins: {} }), null);
  assert.equal(verifyNodeRowRuntimeLoad({ snapshotRoot: root, python, sourcePins,
    spawnSyncImpl: () => ({ status: 0, stdout: JSON.stringify({ ...proof.facts, encoding: "evidence_scoped_assertions_v1" }) }) }), null);
});

test("post-V96 predecessor proof requires the closed graph refusal, not only a controller exit", () => {
  const read = binding => readStandingEvidence(process.cwd(), binding);
  assert.ok(readClosedV96PreviewBasis(V96_PREVIOUS.closeout, read));
  assert.equal(readClosedV96PreviewBasis(V96_PREVIOUS.closeout, binding =>
    binding.path === V96_PREVIOUS.graphManifest.path ? null : read(binding)), null);
});

test("post-V96 reviewed interpreter identity excludes ambient distribution metadata", t => {
  const root = fs.realpathSync(process.cwd());
  const owned = makeTempRoot("navia-preview-v8-pythonpath-");
  t.after(() => removeTempRoot(owned));
  const metadata = path.join(owned, "navia_preview_test_only-0.0.dist-info");
  fs.mkdirSync(metadata);
  fs.writeFileSync(path.join(metadata, "METADATA"), "Metadata-Version: 2.1\nName: navia-preview-test-only\nVersion: 0.0\n");
  const resolve = isolated => resolveRuntimePython({ toolRoot: root, environment: {}, isolated }).identity;
  const expected = resolve(true);
  const before = resolve(false);
  const saved = process.env.PYTHONPATH;
  try {
    process.env.PYTHONPATH = owned;
    const injected = resolve(false);
    assert.notEqual(injected.distributionsSha256, before.distributionsSha256);
    assert.equal(injected.binarySha256, expected.binarySha256);
    assert.deepEqual(resolve(true), expected);
  } finally {
    if (saved === undefined) delete process.env.PYTHONPATH;
    else process.env.PYTHONPATH = saved;
  }
});

test("post-V94 requires the exact closed scoped graph refusal", () => {
  const read = binding => readStandingEvidence(process.cwd(), binding);
  assert.ok(readClosedV94PreviewBasis(V94_PREVIOUS.closeout, read));
  assert.equal(readClosedV94PreviewBasis(V94_PREVIOUS.closeout, binding =>
    binding.path === V94_PREVIOUS.graphManifest.path ? null : read(binding)), null);
});

test("post-V95 requires the actual upstream refusal and closed ownership", () => {
  const read = binding => readStandingEvidence(process.cwd(), binding);
  assert.ok(readClosedV95PreviewBasis(V95_PREVIOUS.closeout, read));
  for (const key of ["controller", "terminal", "terminalManifest", "browserObserver", "localQualification"]) {
    assert.equal(readClosedV95PreviewBasis(V95_PREVIOUS.closeout, binding =>
      binding.path === V95_PREVIOUS[key].path ? null : read(binding)), null);
  }
  assert.equal(readClosedV95PreviewBasis(V94_PREVIOUS.closeout, read), null);
});

for (const revision of [79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94]) test(`post-V${revision} exact successor composes fresh admission`, t => {
  const postV80 = revision === 80, postV81 = revision === 81, postV82 = revision === 82, postV83 = revision === 83, postV84 = revision === 84, postV85 = revision === 85, postV86 = revision === 86, postV87 = revision === 87, postV88 = revision === 88, postV89 = revision === 89, postV90 = revision === 90, postV91 = revision === 91, postV92 = revision === 92, postV93 = revision === 93, postV94 = revision === 94;
  const version = `v${revision}`;
  const previous = postV94 ? V94_PREVIOUS : postV93 ? V93_PREVIOUS : postV92 ? V92_PREVIOUS : postV91 ? V91_PREVIOUS : postV90 ? V90_PREVIOUS : postV89 ? V89_PREVIOUS : postV88 ? V88_PREVIOUS : postV87 ? V87_PREVIOUS : postV86 ? V86_PREVIOUS : postV85 ? V85_PREVIOUS : postV84 ? V84_PREVIOUS : postV83 ? V83_PREVIOUS : postV82 ? V82_PREVIOUS : postV81 ? V81_PREVIOUS : postV80 ? V80_PREVIOUS : V79_PREVIOUS;
  const scopeRef = postV94 ? V94_SCOPE : postV93 ? V93_SCOPE : postV92 ? V92_SCOPE : postV91 ? V91_SCOPE : postV90 ? V90_SCOPE : postV89 ? V89_SCOPE : postV88 ? V88_SCOPE : postV87 ? V87_SCOPE : postV86 ? V86_SCOPE : postV85 ? V85_SCOPE : postV84 ? V84_SCOPE : postV83 ? V83_SCOPE : postV82 ? V82_SCOPE : postV81 ? V81_SCOPE : postV80 ? V80_SCOPE : V79_SCOPE;
  const date = time => `${postV94 ? "2026-12-09T10" : postV92 || postV93 ? "2026-12-09T09" : postV89 || postV90 || postV91 ? "2026-12-09T08" : postV85 || postV86 || postV87 || postV88 ? "2026-12-09T07" : postV82 || postV83 || postV84 ? "2026-12-09T06" : postV81 ? "2026-12-09T02" : postV80 ? "2026-12-08T15" : "2026-12-08T10"}:${time}:00Z`;
  const id = minute => `gc-b6b-${date(minute).replace(/[:-]/g, "")}`;
  const hash = bytes => createHash("sha256").update(bytes).digest("hex");
  const control = JSON.parse(fs.readFileSync("docs/active/project/design/v3-execution-control.json"));
  const plan = JSON.parse(fs.readFileSync((previous.previousDualPlan ?? previous.plan).path));
  const operation = plan.previewOperation;
  const old = structuredClone(operation);
  const scope = JSON.parse(fs.readFileSync(scopeRef.path));
  const fixtures = new Map();
  const put = (path, value) => {
    const bytes = Buffer.from(JSON.stringify(value));
    fixtures.set(path, bytes);
    return { path, sha256: hash(bytes) };
  };
  const read = ref => {
    if (!ref) return null;
    const bytes = fixtures.get(ref.path) ?? fs.readFileSync(ref.path);
    return hash(bytes) === ref.sha256 ? bytes : null;
  };
  const build = { extensionFileCount: postV81 ? old.sourceBuildBinding.extensionFileCount : 100,
    extensionManifestSha256: postV81 ? old.sourceBuildBinding.extensionManifestSha256 : hash("new-build"),
    backgroundJsSha256: postV81 ? old.sourceBuildBinding.backgroundJsSha256 : hash("worker"),
    buildMount: { ...old.sourceBuildBinding.buildMount, directoryIdentity: {
      ...old.sourceBuildBinding.buildMount.directoryIdentity, ino: old.sourceBuildBinding.buildMount.directoryIdentity.ino + 1,
    } } };
  const buildReview = put("synthetic-build-review.json", {
    schemaVersion: `navia-hpreview-${version}-build-review/v1`, scope: scopeRef, independent: true,
    reviewerAgentId: "synthetic-build-reviewer", result: "OFFLINE_BUILD_READY", liveActions: false, build,
    sourcePins: Object.fromEntries(Object.keys(revision >= 80 ? scope.proposedBaselinePins : scope.lanes.productContinuity.baselinePins)
      .map(relative => [relative, hash(fs.readFileSync(relative))])),
  });
  const target = (minute, latest, stop, cleanup, deleteBy) => ({ runId: id(minute),
    authorizationId: id(minute).replace("gc-b6b", "authorization-hpreview-c3b"),
    rootBasename: v79FreshRootBasename(id(minute)), latestStartUtc: date(latest), sessionStopUtc: date(stop),
    cleanupByUtc: date(cleanup), deleteByUtc: date(deleteBy) });
  const local = target("00", "02", "03", "04", "05");
  const dual = target("06", "08", "28", "29", "30");
  const intent = put("synthetic-intent.json", { schemaVersion: `navia-hpreview-${version}-successor-intent/v1`,
    previous, buildReview, local, dual });
  const priorAuthority = JSON.parse(read(old.authoritySpend.envelope));
  const decision = { decisionId: `decision_${intent.sha256.slice(0, 32)}`, purpose: priorAuthority.purpose,
    notBeforeUtc: new Date(Date.parse(date("00")) - 60_000).toISOString(), expiresAtUtc: dual.deleteByUtc,
    maximumStarts: { total: 2, localQualification: 1, dualPreview: 1 }, allowedEffects: priorAuthority.allowedEffects };
  const approval = put("synthetic-approval.json", { schemaVersion: "navia-preview-standing-user-decision/v1",
    decision: "approved", ...decision });
  const envelope = put("synthetic-envelope.json", { schemaVersion: "navia-preview-authority-envelope/v1",
    approvalSha256: approval.sha256, ...decision });
  control.previewStandingAuthority = { approval, envelope };
  plan.atUtc = date("06");
  Object.assign(operation, { runId: dual.runId, authorizationId: dual.authorizationId, deleteByUtc: dual.deleteByUtc,
    postV79Admission: intent, standingAttempt: { ordinal: revision - 63, previous, changeEvidence: intent },
    authoritySpend: { ...control.previewStandingAuthority, slot: 2, effectSlot: 1 },
    browserQualification: { plan: put("synthetic-local-plan.json", local), review: put("synthetic-local-review.json", {}),
      receipt: put("synthetic-local-receipt.json", {}) } });
  operation.rootBinding.basename = dual.rootBasename;
  Object.assign(operation.sourceBuildBinding, build);
  Object.assign(operation.limits, { latestAdmissibleStartAtUtc: dual.latestStartUtc, sessionStopAtUtc: dual.sessionStopUtc,
    parentCleanupDeadlineUtc: dual.cleanupByUtc });
  operation.runnerInvocation.argv = operation.runnerInvocation.argv.map(arg => arg.replace(old.runId, dual.runId));
  const template = admissionFixture();
  control.coordinate.state = "bounded_preview_operation";
  const gate = control.nextClaudeCodeGate = { ...template.control.nextClaudeCodeGate,
    standingAttempt: operation.standingAttempt, postV79Admission: intent, operationRunId: dual.runId,
    operationAuthorizationId: dual.authorizationId, browserQualification: operation.browserQualification,
    routeAProposalSha256: V76_STANDING_SUCCESSOR_PROFILE.sha256, publicMetadataRequestsMaximum: 2,
    graphDelegation: operation.productConfirmationPolicy.delegation };
  const review = { ...template.review, reviewedStandingAttempt: operation.standingAttempt,
    reviewedPostV79Admission: intent, graphDelegationReviewed: true };
  const now = new Date(date("07"));
  const admit = () => {
    const planBytes = JSON.stringify(plan);
    gate.operationPlanSha256 = review.reviewedPlanSha256 = hash(planBytes);
    const reviewBytes = JSON.stringify(review);
    gate.operationReviewSha256 = hash(reviewBytes);
    return validatePreviewOperationAdmission({ control, plan, planBytes, review, reviewBytes, now });
  };
  const basis = () => readV79PreviewOperationBasis(control, operation, read, gate.operationPlanSha256);
  assert.equal(isV76StandingSuccessor(operation), true);
  assert.equal(admit().ok, true);
  assert.deepEqual(basis()?.build, build);
  const originalAuthority = control.previewStandingAuthority;
  const malformedIntent = put("synthetic-subsecond-intent.json", {
    schemaVersion: `navia-hpreview-${version}-successor-intent/v1`, previous, buildReview, local,
    dual: { ...dual, latestStartUtc: dual.latestStartUtc.replace("Z", ".000Z") },
  });
  const malformedDecision = { ...decision, decisionId: `decision_${malformedIntent.sha256.slice(0, 32)}` };
  const malformedApproval = put("synthetic-subsecond-approval.json", {
    schemaVersion: "navia-preview-standing-user-decision/v1", decision: "approved", ...malformedDecision,
  });
  control.previewStandingAuthority = { approval: malformedApproval, envelope: put("synthetic-subsecond-envelope.json", {
    schemaVersion: "navia-preview-authority-envelope/v1", approvalSha256: malformedApproval.sha256, ...malformedDecision,
  }) };
  assert.equal(readV79Successor({ control, admission: malformedIntent, authority: control.previewStandingAuthority, read,
    postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91 }),
    null, "local qualification must reject a successor with unusable dual UTC");
  control.previewStandingAuthority = originalAuthority;
  if (postV81 || postV82 || postV83 || postV84 || postV85 || postV86 || postV87 || postV88 || postV89 || postV90 || postV91 || postV92 || postV93 || postV94) {
    const earlyIntent = put("synthetic-early-dual-intent.json", {
      schemaVersion: `navia-hpreview-${version}-successor-intent/v1`, previous, buildReview, local,
      dual: target("03", "08", "28", "29", "30"),
    });
    const earlyDecision = { ...decision, decisionId: `decision_${earlyIntent.sha256.slice(0, 32)}` };
    const earlyApproval = put("synthetic-early-dual-approval.json", { schemaVersion: "navia-preview-standing-user-decision/v1",
      decision: "approved", ...earlyDecision });
    const earlyEnvelope = put("synthetic-early-dual-envelope.json", { schemaVersion: "navia-preview-authority-envelope/v1",
      approvalSha256: earlyApproval.sha256, ...earlyDecision });
    assert.equal(readV79Successor({ control, admission: earlyIntent, authority: { approval: earlyApproval, envelope: earlyEnvelope },
      read, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91 }), null, "an early dual identity must be refused before local qualification can start");
  }
  gate.postV79Admission = undefined;
  assert.equal(admit().ok, false);
  gate.postV79Admission = intent;
  operation.standingAttempt.previous = postV80 ? V79_PREVIOUS : V80_PREVIOUS;
  assert.equal(admit().ok, false);
  operation.standingAttempt.previous = previous;
  operation.limits.primarySynthesisAndGraphRequests = 9;
  assert.equal(admit().ok, false);
  operation.limits.primarySynthesisAndGraphRequests = 8;
  operation.limits.primaryOrder = 6;
  assert.equal(admit().ok, false);
  operation.limits.primaryOrder = 5;
  operation.rootBinding.basename = old.rootBinding.basename;
  assert.equal(basis(), null);
  operation.rootBinding.basename = dual.rootBasename;
  operation.sourceBuildBinding.backgroundJsSha256 = hash("wrong-worker");
  assert.equal(basis(), null);
  operation.sourceBuildBinding.backgroundJsSha256 = build.backgroundJsSha256;
  if (postV81) {
    operation.standingAttempt.ordinal = 21;
    assert.equal(basis(), null, "unrecognized ordinal must not fall back to a legacy reader");
    operation.standingAttempt.ordinal = 18;
    operation.sourceBuildBinding.buildMount = old.sourceBuildBinding.buildMount;
    assert.equal(basis(), null, "identical bytes do not admit the old mount identity");
    operation.sourceBuildBinding.buildMount = build.buildMount;
    const revoked = structuredClone(control);
    revoked.v81DualPreviewCloseout.dualDebit = false;
    assert.equal(v79SuccessorControlMatches(revoked, control, false, true), false);
  }
  if (postV82 || postV83 || postV84 || postV85 || postV86 || postV87 || postV88 || postV89 || postV90 || postV91 || postV92 || postV93 || postV94) {
    const direction = control.hpreviewStandingUserDirection;
    control.hpreviewStandingUserDirection = previous.controller;
    assert.equal(basis(), null);
    control.hpreviewStandingUserDirection = direction;
  }
  const closeout = control[postV94 ? "v94PreviewCloseout" : postV93 ? "v93PreviewCloseout" : postV92 ? "v92PreviewCloseout" : postV91 ? "v91PreviewCloseout" : postV90 ? "v90PreviewCloseout" : postV89 ? "v89PreviewCloseout" : postV88 ? "v88PreviewCloseout" : postV87 ? "v87PreviewCloseout" : postV86 ? "v86PreviewCloseout" : postV85 ? "v85PreviewCloseout" : postV84 ? "v84PreviewCloseout" : postV83 ? "v83PreviewCloseout" : postV82 ? "v82LocalOnlyPreviewCloseout" : `${version}DualPreviewCloseout`];
  closeout.hostMountAbsent = false;
  assert.equal(basis(), null);
  closeout.hostMountAbsent = true;
  fixtures.set(approval.path, Buffer.from("{}"));
  assert.equal(basis(), null);
  put(approval.path, { schemaVersion: "navia-preview-standing-user-decision/v1", decision: "approved", ...decision });
  fixtures.set(buildReview.path, Buffer.from("{}"));
  assert.equal(basis(), null);
  // The adversarial plan passed structural admission before mutation, but
  // never had receipts or real claims and must not acquire either here.
  const root = makeTempRoot("post-v79-unclaimed-");
  t.after(() => removeTempRoot(root));
  assert.equal(readStandingDualAuthority({ repositoryRoot: root, control, plan,
    planSha256: gate.operationPlanSha256, nowMs: now.getTime(), store: root }), null);
});

test("standing successor requires an executed source delta, not just a new plan or labels", t => {
  const root = makeTempRoot("navia-standing-predecessor-");
  t.after(() => removeTempRoot(root));
  const to = (relative, bytes) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return { path: relative, sha256: createHash("sha256").update(bytes).digest("hex") };
  };
  const copy = relative => to(relative, fs.readFileSync(relative));
  const put = (relative, data) => to(relative, JSON.stringify(data));
  const previous = copy("docs/active/project/design/stage-c-route-a-v61-execution-no-go.json");
  const old = JSON.parse(fs.readFileSync(previous.path));
  copy(old.terminal);
  copy(old.planPath);
  const oldPlan = JSON.parse(fs.readFileSync(old.planPath));
  const oldReview = oldPlan.previewOperation.sourceBuildBinding.sourceReview;
  copy(oldReview);
  const file = "scripts/stage_b_b5_3/lib/preview_closeout.mjs";
  const before = JSON.parse(fs.readFileSync(oldReview)).sourcePins[file];
  const after = to(file, "export const changed = true;").sha256;
  const newReview = put("docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-06-r18.json",
    { sourcePins: { [file]: after } });
  const changePath = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-change-v62.json";
  const change = { schemaVersion: "navia-hpreview-material-change/v1", basisRunId: old.runId,
    priorRefusal: "CONCEPT_GRAPH_INVALID", basis: "verified_code_change", verification: ["fixture-specific regression"],
    sourceDelta: [{ path: file, beforeSha256: before, afterSha256: after }] };
  const plan = { atUtc: "2026-12-06T15:00:00Z", previewOperation: { runId: "gc-b6b-20261206T150000Z",
    sourceBuildBinding: { sourceReview: newReview.path, sourceReviewSha256: newReview.sha256 },
    standingAttempt: { ordinal: 1, previous, changeEvidence: put(changePath, change) } } };
  assert.equal(verifyStandingPredecessor(root, plan), true);
  assert.equal(verifyStandingPredecessor(root, { ...plan, atUtc: oldPlan.atUtc }), false);
  plan.previewOperation.standingAttempt.changeEvidence = put(changePath, { ...change,
    sourceDelta: [{ path: file, beforeSha256: before, afterSha256: before }] });
  assert.equal(verifyStandingPredecessor(root, plan), false);
  plan.previewOperation.standingAttempt.changeEvidence = put(changePath, { ...change, priorRefusal: "CONCEPT_PROVIDER_UNAVAILABLE" });
  assert.equal(verifyStandingPredecessor(root, plan), false);
  plan.previewOperation.standingAttempt.changeEvidence = put(changePath, change);
  to(file, "export const drifted = true;");
  assert.equal(verifyStandingPredecessor(root, plan), false);
});

test("standing causal owner comes from the bound v62 mapping refusal, not the generic sequencer failure", () => {
  const closeout = JSON.parse(fs.readFileSync("docs/active/project/design/stage-c-route-a-v62-execution-no-go.json"));
  const terminal = JSON.parse(fs.readFileSync(closeout.terminal));
  assert.equal(standingPredecessorRefusal(terminal), "B6_DISPLAY_SOURCE_UNAVAILABLE");
  const changed = structuredClone(terminal);
  changed.primarySourceAttribution.diagnostic.binding.acquisitionMatched = false;
  assert.equal(standingPredecessorRefusal(changed), terminal.failureCode);
  changed.graphOutcome.failureCode = "CONCEPT_GRAPH_INVALID";
  assert.equal(standingPredecessorRefusal(changed), "CONCEPT_GRAPH_INVALID");
});

test("standing causal owner comes from the bound v63 bundle-manifest refusal, not the generic sequencer failure", () => {
  const closeout = JSON.parse(fs.readFileSync("docs/active/project/design/stage-c-route-a-v63-execution-no-go.json"));
  const terminal = JSON.parse(fs.readFileSync(closeout.terminal));
  assert.equal(terminal.failureCode, "B6_CANDIDATE_SEQUENCER_FAILED");
  assert.equal(standingPredecessorRefusal(terminal), "B6_BUNDLE_MANIFEST_DRIFT");
  // Every fact below is a proved public order-5 fact of the consumed v63 run.
  // Losing any one of them must fall back to the generic sequencer failure
  // instead of relabelling an unproved refusal as a display-bundle refusal.
  const mutations = {
    "source binding": value => { value.primarySourceAttribution.diagnostic.binding.taskIdMatched = false; },
    "identity binding": value => { value.primarySourceAttribution.diagnostic.binding.sourceIdentityMatched = false; },
    "acquisition binding": value => { value.primarySourceAttribution.diagnostic.binding.acquisitionMatched = false; },
    "qualification": value => { value.primarySourceAttribution.qualified = false; },
    "observation availability": value => { value.primarySourceAttribution.observationAvailability = "unavailable"; },
    "stage order": value => { value.primarySourceAttribution.diagnostic.stages.qualification.outcome = "refused"; },
    "stage refusal": value => { value.primarySourceAttribution.diagnostic.stages.write_completion.refusal = "write_failed"; },
    "missing stage": value => { delete value.primarySourceAttribution.diagnostic.stages.callback_dispatch; },
    "descriptor": value => { value.primarySourceAttribution.diagnostic.observation.descriptorState = "absent"; },
    "observation phase": value => { value.primarySourceAttribution.diagnostic.observation.lastObservationPhase = "entered"; },
    "exception family": value => { value.primarySourceAttribution.diagnostic.observation.exceptionFamily = "transport"; },
    "cause class": value => { value.primarySourceAttribution.diagnostic.observation.causeClass = "unknown"; },
    "entered count": value => { value.primarySourceAttribution.diagnostic.observation.enteredCount = 2; },
    "completed count": value => { value.primarySourceAttribution.diagnostic.observation.completedCount = 0; },
    "read state": value => { value.primarySourceAttribution.diagnostic.observation.transport.readState = "unread"; },
    "payload class": value => { value.primarySourceAttribution.diagnostic.observation.transport.payloadClass = "error_envelope"; },
    "wrapper failure": value => { value.primarySourceAttribution.diagnostic.observation.transport.wrapperFailure = "wrapped"; },
    "artifact proof": value => { value.previewPredicate.primaryArtifactBound = false; },
    "display proof": value => { value.previewPredicate.primaryDisplayCaptured = true; },
    "display operation": value => { value.actionLedger.displayOperation = 2; },
    "decode attempt": value => { value.actionLedger.decodeAttempt = 5; },
    "published frames": value => { value.actionLedger.pngPublished = 5; },
    "order": value => { value.sources[0].order = 6; },
    "order row absent": value => { value.sources = value.sources.filter(row => row.order !== 5); },
  };
  for (const [label, mutate] of Object.entries(mutations)) {
    const changed = structuredClone(terminal);
    mutate(changed);
    assert.equal(standingPredecessorRefusal(changed), terminal.failureCode, `${label} must not classify as v63`);
  }
  const changed = structuredClone(terminal);
  changed.graphOutcome.failureCode = "CONCEPT_GRAPH_INVALID";
  assert.equal(standingPredecessorRefusal(changed), "CONCEPT_GRAPH_INVALID");
});

test("a v63 successor delta is admitted only through the bound display witness and the display owners", t => {
  const root = makeTempRoot("navia-v63-standing-");
  t.after(() => removeTempRoot(root));
  const to = (relative, bytes) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return { path: relative, sha256: createHash("sha256").update(bytes).digest("hex") };
  };
  const copy = relative => to(relative, fs.readFileSync(relative));
  const closeout = JSON.parse(fs.readFileSync("docs/active/project/design/stage-c-route-a-v63-execution-no-go.json"));
  const priorPlan = JSON.parse(fs.readFileSync(closeout.planPath));
  copy(closeout.planPath);
  copy(priorPlan.previewOperation.sourceBuildBinding.sourceReview);
  const witnessPath = "docs/active/project/design/stage-c-route-a-v63-display-offline-scope.json";
  copy(witnessPath);
  const witness = JSON.parse(fs.readFileSync(witnessPath));
  const beforePin = relative => witness.priorExecutionEvidence.entries.find(entry => entry.relative === relative).sha256;
  const capture = "scripts/stage_b_b5_3/lib/display_capture.mjs";
  const bundle = "scripts/stage_b_b5_3/lib/review_bundle.mjs";
  const operation = "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs";
  // The prior freeze omits both display owners, so their before-pins exist
  // only in the bound offline witness.
  const priorPins = JSON.parse(fs.readFileSync(priorPlan.previewOperation.sourceBuildBinding.sourceReview)).sourcePins;
  assert.equal(priorPins[capture], undefined);
  assert.equal(priorPins[bundle], undefined);
  assert.equal(beforePin(capture), "38591074ed3c9ccf51789d1f49d232efabc8a769d4940a28043234591040fdb5");
  assert.equal(beforePin(bundle), "dfff005d0d3fc118a7f3d778c369ea15262185370e699d2b0e3862ad3768d3fc");

  const after = {};
  const freezePath = "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-06-r20.json";
  const plan = { atUtc: "2026-12-06T14:00:00Z", previewOperation: { standingAttempt: { ordinal: 3 },
    sourceBuildBinding: { sourceReview: freezePath, sourceReviewSha256: null } } };
  const change = { basis: "verified_code_change", basisRunId: closeout.runId,
    priorRefusal: "B6_BUNDLE_MANIFEST_DRIFT", sourceDelta: [] };
  const finished = Date.parse("2026-12-06T13:20:53.223Z");
  const seal = () => {
    plan.previewOperation.sourceBuildBinding.sourceReviewSha256 = to(freezePath, JSON.stringify({ sourcePins: after })).sha256;
  };
  const rows = relative => ({ path: relative, beforeSha256: beforePin(relative), afterSha256: null });
  const admit = (...entries) => {
    for (const entry of entries) {
      entry.afterSha256 = to(entry.path, `// ${entry.path} after`).sha256;
      after[entry.path] = entry.afterSha256;
    }
    seal();
    change.sourceDelta = entries;
    return standingMaterialChange(root, change, priorPlan, plan, finished);
  };
  const admitWith = (entries, prior = priorPlan) => {
    seal();
    change.sourceDelta = entries;
    return standingMaterialChange(root, change, prior, plan, finished);
  };
  assert.equal(admit(rows(capture)), true);
  assert.equal(admit(rows(bundle)), true);

  // The admission classifier itself is not a corrective basis: a delta that
  // touches only the runner admission file must stay refused, and so must an
  // unrelated real drift that never reaches the display owners.
  assert.equal(admit({ path: operation, beforeSha256: priorPins[operation], afterSha256: null }), false);
  const unrelated = "scripts/stage_b_b5_3/lib/preview_closeout.mjs";
  assert.equal(admit({ path: unrelated, beforeSha256: priorPins[unrelated], afterSha256: null }), false);

  // Witness binding: the before-pins are only as good as the bound scope bytes.
  to(witnessPath, JSON.stringify({ ...witness, priorExecutionEvidence: { ...witness.priorExecutionEvidence, same: false } }));
  assert.equal(admit(rows(capture)), false);
  copy(witnessPath);
  assert.equal(admit(rows(capture)), true);

  const driftedClosure = structuredClone(priorPlan);
  driftedClosure.preparationEvidence.staticClosure.filesSha256 = "0".repeat(64);
  assert.equal(admitWith([rows(capture)], driftedClosure), false);
  const unresolvedClosure = structuredClone(priorPlan);
  unresolvedClosure.preparationEvidence.staticClosure.unresolvedCount = 1;
  assert.equal(admitWith([rows(capture)], unresolvedClosure), false);

  // A different consumed run cannot borrow the v63 witness.
  change.basisRunId = "gc-b6b-20261206T125727Z";
  assert.equal(admit(rows(capture)), false);
  change.basisRunId = closeout.runId;

  // Neither can a refusal code that has no registered causal owner.
  change.priorRefusal = "B6_CANDIDATE_SEQUENCER_FAILED";
  assert.equal(admit(rows(capture)), false);
  change.priorRefusal = "B6_BUNDLE_MANIFEST_DRIFT";
  assert.equal(admit(rows(capture)), true);

  // An after-pin that is not actually on disk is refused.
  const absent = rows(capture);
  absent.afterSha256 = "0".repeat(64);
  after[capture] = absent.afterSha256;
  assert.equal(admitWith([absent]), false);
  // So is a row whose before-pin contradicts the bound witness.
  assert.equal(admit({ ...rows(capture), beforeSha256: "1".repeat(64) }), false);
  // So is a test path, even when it accompanies a real display owner.
  const testFile = "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs";
  assert.equal(admit(rows(capture), { path: testFile, beforeSha256: priorPins[testFile], afterSha256: null }), false);
  // So is a duplicated row, and so is an empty delta.
  assert.equal(admit(rows(capture), rows(capture)), false);
  assert.equal(admitWith([]), false);
});

test("standing causal owner comes from the bound v64 media-task refusal, not the generic sequencer failure", () => {
  const closeout = JSON.parse(fs.readFileSync("docs/active/project/design/stage-c-route-a-v64-execution-no-go.json"));
  const terminal = JSON.parse(fs.readFileSync(closeout.terminal));
  assert.equal(closeout.ordinal, 3);
  assert.equal(closeout.result, "PREVIEW_NO_GO");
  assert.equal(terminal.failureCode, null);
  assert.equal(terminal.graphOutcome.failureCode, null);
  assert.equal(standingPredecessorRefusal(terminal), "B6_STAGE_A_MEDIA_TASK_BLOCKED");
  // Every fact below is a proved public order-5 fact of the consumed v64 run.
  // Losing any one of them must fall back to the generic terminal failure
  // instead of relabelling an unproved refusal as a media-task refusal.
  const mutations = {
    "source binding": value => { value.primarySourceAttribution.diagnostic.binding.taskIdMatched = false; },
    "identity binding": value => { value.primarySourceAttribution.diagnostic.binding.sourceIdentityMatched = false; },
    "acquisition binding": value => { value.primarySourceAttribution.diagnostic.binding.acquisitionMatched = false; },
    "qualification": value => { value.primarySourceAttribution.qualified = true; },
    "observation availability": value => { value.primarySourceAttribution.observationAvailability = "unavailable"; },
    "pending proof outcome": value => { value.primarySourceAttribution.diagnostic.stages.pending_proof.outcome = "refused"; },
    "pending proof refusal": value => { value.primarySourceAttribution.diagnostic.stages.pending_proof.refusal = "pending_proof_missing"; },
    "mapping outcome": value => { value.primarySourceAttribution.diagnostic.stages.mapping_finalization.outcome = "reached"; },
    "mapping refusal": value => { value.primarySourceAttribution.diagnostic.stages.mapping_finalization.refusal = "mapping_receipt_not_bound"; },
    "callback outcome": value => { value.primarySourceAttribution.diagnostic.stages.callback_dispatch.outcome = "unreached"; },
    "callback refusal": value => { value.primarySourceAttribution.diagnostic.stages.callback_dispatch.refusal = "callback_no_cache_entry"; },
    "qualification stage": value => { value.primarySourceAttribution.diagnostic.stages.qualification.outcome = "refused"; },
    "write stage": value => { value.primarySourceAttribution.diagnostic.stages.write_completion.outcome = "reached"; },
    "missing stage": value => { delete value.primarySourceAttribution.diagnostic.stages.callback_dispatch; },
    "descriptor": value => { value.primarySourceAttribution.diagnostic.observation.descriptorState = "absent"; },
    "observation phase": value => { value.primarySourceAttribution.diagnostic.observation.lastObservationPhase = "entered"; },
    "exception family": value => { value.primarySourceAttribution.diagnostic.observation.exceptionFamily = "transport"; },
    "cause class": value => { value.primarySourceAttribution.diagnostic.observation.causeClass = "unknown"; },
    "entered count": value => { value.primarySourceAttribution.diagnostic.observation.enteredCount = 2; },
    "completed count": value => { value.primarySourceAttribution.diagnostic.observation.completedCount = 0; },
    "read state": value => { value.primarySourceAttribution.diagnostic.observation.transport.readState = "unread"; },
    "payload class": value => { value.primarySourceAttribution.diagnostic.observation.transport.payloadClass = "error_envelope"; },
    "wrapper failure": value => { value.primarySourceAttribution.diagnostic.observation.transport.wrapperFailure = "wrapped"; },
    "disposition": value => { value.sources[0].disposition = "refused"; },
    "secondary qualified": value => { value.sources[1].qualified = true; },
    "secondary artifact": value => { value.sources[1].artifactBound = true; },
    "secondary requests": value => { value.sources[1].requestCount = 1; },
    "secondary attempts": value => { value.sources[1].attemptCount = 1; },
    "secondary absent": value => { value.sources = value.sources.filter(row => row.order !== 6); },
    "graph terminal": value => { value.graphOutcome.terminal = "entered"; },
    "source qualification": value => { value.previewPredicate.primarySourceQualified = true; },
    "artifact proof": value => { value.previewPredicate.primaryArtifactBound = true; },
    "display proof": value => { value.previewPredicate.primaryDisplayCaptured = true; },
    "graph completions": value => { value.previewPredicate.graphCompletions = 0; },
    "source attempt": value => { value.actionLedger.sourceAttempt = 2; },
    "media task": value => { value.actionLedger.mediaTask = 2; },
    "source completion": value => { value.actionLedger.sourceCompletion = 1; },
    "synthesis": value => { value.actionLedger.runtimeSynthesize = 1; },
    "provider call": value => { value.actionLedger.providerCall = 1; },
    "display operation": value => { value.actionLedger.displayOperation = 1; },
    "decode attempt": value => { value.actionLedger.decodeAttempt = 1; },
    "published frames": value => { value.actionLedger.pngPublished = 1; },
    "order": value => { value.sources[0].order = 6; },
    "order row absent": value => { value.sources = value.sources.filter(row => row.order !== 5); },
  };
  for (const [label, mutate] of Object.entries(mutations)) {
    const changed = structuredClone(terminal);
    mutate(changed);
    assert.equal(standingPredecessorRefusal(changed), terminal.failureCode, `${label} must not classify as v64`);
  }
  const changed = structuredClone(terminal);
  changed.graphOutcome.failureCode = "CONCEPT_GRAPH_INVALID";
  assert.equal(standingPredecessorRefusal(changed), "CONCEPT_GRAPH_INVALID");
});

test("a v64 successor delta is admitted only through the bound mapping witness and the proof-context owner", t => {
  const root = makeTempRoot("navia-v64-standing-");
  t.after(() => removeTempRoot(root));
  const to = (relative, bytes) => {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return { path: relative, sha256: createHash("sha256").update(bytes).digest("hex") };
  };
  const copy = relative => to(relative, fs.readFileSync(relative));
  const closeout = JSON.parse(fs.readFileSync("docs/active/project/design/stage-c-route-a-v64-execution-no-go.json"));
  const priorPlan = JSON.parse(fs.readFileSync(closeout.planPath));
  copy(closeout.planPath);
  copy(priorPlan.previewOperation.sourceBuildBinding.sourceReview);
  const witnessPath = "docs/active/project/design/stage-c-route-a-v64-mapping-offline-scope.json";
  copy(witnessPath);
  const witness = JSON.parse(fs.readFileSync(witnessPath));
  const owner = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/proof_context.py";
  const timeline = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_provenance.py";
  const downloader = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py";
  const operation = "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs";
  const testFile = "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs";
  const governance = "docs/active/project/design/stage-c-route-a-v64-mapping-offline-scope.json";
  const beforePin = relative => witness.priorExecutionEvidence.entries.find(entry => entry.relative === relative).sha256;
  const priorPins = JSON.parse(fs.readFileSync(priorPlan.previewOperation.sourceBuildBinding.sourceReview)).sourcePins;
  // The r20 freeze already pins the v64 causal owner at exactly the witness pin.
  assert.equal(priorPins[owner], beforePin(owner));
  assert.equal(beforePin(owner), "b467e96805194d5025c16480a4fa600e19b992f3b328968257808a14569ea584");

  // The fixture owns the owner bytes, so this test never depends on whatever
  // the repository currently carries at that path.
  to(owner, "# v64 fixture owner bytes\n");
  const after = {};
  const freezePath = "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-06-r21.json";
  const plan = { atUtc: "2026-12-06T15:00:00Z", previewOperation: { standingAttempt: { ordinal: 4 },
    sourceBuildBinding: { sourceReview: freezePath, sourceReviewSha256: null } } };
  const change = { basis: "verified_code_change", basisRunId: closeout.runId,
    priorRefusal: "B6_STAGE_A_MEDIA_TASK_BLOCKED", sourceDelta: [] };
  const finished = Date.parse("2026-12-06T14:42:57.186Z");
  const seal = () => {
    plan.previewOperation.sourceBuildBinding.sourceReviewSha256 = to(freezePath, JSON.stringify({ sourcePins: after })).sha256;
  };
  const rows = relative => ({ path: relative, beforeSha256: beforePin(relative), afterSha256: null });
  const admit = (...entries) => {
    for (const entry of entries) {
      entry.afterSha256 = to(entry.path, `# ${entry.path} after`).sha256;
      after[entry.path] = entry.afterSha256;
    }
    seal();
    change.sourceDelta = entries;
    return standingMaterialChange(root, change, priorPlan, plan, finished);
  };
  const admitWith = (entries, prior = priorPlan) => {
    seal();
    change.sourceDelta = entries;
    return standingMaterialChange(root, change, prior, plan, finished);
  };
  // A row that claims the v64 causal owner did not move must stay refused.
  const pinned = { path: owner, beforeSha256: beforePin(owner), afterSha256: beforePin(owner) };
  after[owner] = pinned.afterSha256;
  assert.equal(admitWith([pinned]), false);
  // The admission opens only through the owner actually leaving its r20 pin.
  const changed = rows(owner);
  assert.equal(admit(changed), true);

  // This classification admits exactly the v64 causal owner: the other two
  // files the witness records, the runner, the tests and any governance file
  // may not stand in for a product correction.
  assert.equal(admit(rows(timeline)), false);
  assert.equal(admit(rows(downloader)), false);
  assert.equal(admit({ path: operation, beforeSha256: priorPins[operation], afterSha256: null }), false);
  assert.equal(admit({ path: testFile, beforeSha256: priorPins[testFile], afterSha256: null }), false);
  assert.equal(admit({ path: governance, beforeSha256: beforePin(owner), afterSha256: null }), false);
  assert.equal(admit(rows(owner), rows(timeline)), false);
  assert.equal(admitWith([]), false);

  // Witness binding: the before-pin is only as good as the bound scope bytes.
  to(witnessPath, JSON.stringify({ ...witness, priorExecutionEvidence: { ...witness.priorExecutionEvidence, same: false } }));
  assert.equal(admitWith([changed]), false);
  copy(witnessPath);
  assert.equal(admitWith([changed]), true);
  const withoutOwner = structuredClone(witness);
  withoutOwner.priorExecutionEvidence.entries = withoutOwner.priorExecutionEvidence.entries
    .filter(entry => entry.relative !== owner);
  to(witnessPath, JSON.stringify(withoutOwner));
  assert.equal(admitWith([changed]), false);
  copy(witnessPath);

  const driftedClosure = structuredClone(priorPlan);
  driftedClosure.preparationEvidence.staticClosure.filesSha256 = "0".repeat(64);
  assert.equal(admitWith([changed], driftedClosure), false);
  const unresolvedClosure = structuredClone(priorPlan);
  unresolvedClosure.preparationEvidence.staticClosure.unresolvedCount = 1;
  assert.equal(admitWith([changed], unresolvedClosure), false);

  // A different consumed run cannot borrow the v64 witness.
  change.basisRunId = "gc-b6b-20261206T131250Z";
  assert.equal(admitWith([changed]), false);
  change.basisRunId = closeout.runId;

  // Neither can a refusal code that has no registered causal owner.
  change.priorRefusal = "B6_CANDIDATE_SEQUENCER_FAILED";
  assert.equal(admitWith([changed]), false);
  change.priorRefusal = "B6_STAGE_A_MEDIA_TASK_BLOCKED";
  assert.equal(admitWith([changed]), true);

  // An after-pin that is not actually on disk is refused.
  const absent = { ...changed, afterSha256: "0".repeat(64) };
  after[owner] = absent.afterSha256;
  assert.equal(admitWith([absent]), false);
  after[owner] = changed.afterSha256;
  // So is a row whose before-pin contradicts the bound witness.
  assert.equal(admit({ ...rows(owner), beforeSha256: "1".repeat(64) }), false);
});

test("Route A admitted bounded entry preserves a real negative preflight and closes owned custody", async t => {
  const workspace = fs.realpathSync(process.cwd());
  const fixture = fs.mkdtempSync(path.join(os.tmpdir(), "navia-route-a-admitted-"));
  const ownedRoot = `${fixture}-operation`;
  t.after(() => {
    fs.rmSync(fixture, { recursive: true, force: true });
    fs.rmSync(ownedRoot, { recursive: true, force: true });
  });
  const home = path.join(fixture, "home");
  const store = path.join(home, ".local", "state", "navia-hpreview-attempts");
  fs.mkdirSync(store, { recursive: true, mode: 0o700 });
  const put = (relative, value) => {
    const file = path.join(fixture, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, value, { mode: 0o600 });
    return file;
  };
  const putJson = (relative, value) => put(relative, JSON.stringify(value));
  const digest = value => createHash("sha256").update(value).digest("hex");
  const url = relative => new URL(relative, import.meta.url).href;
  const { plan, control, review } = admissionFixture();
  const { previewOperation: operation } = plan;
  const date = new Date(Math.floor(Date.now() / 1000) * 1000);
  const utc = seconds => new Date(date.getTime() + seconds * 1000).toISOString().replace(".000Z", "Z");
  const stamp = utc(0).replace(/[-:]/g, "");
  const id = `gc-b6b-${stamp}`;
  const authorization = `authorization-hpreview-c3b-${stamp}`;
  plan.atUtc = utc(-1);
  Object.assign(operation, { runId: id, authorizationId: authorization, deleteByUtc: utc(110),
    rootBinding: { basename: path.basename(ownedRoot) } });
  Object.assign(operation.limits, { latestAdmissibleStartAtUtc: utc(65), sessionStopAtUtc: utc(85),
    parentCleanupDeadlineUtc: utc(100) });
  operation.runnerInvocation.argv = operation.runnerInvocation.argv.map(value =>
    value.startsWith("--run-id=") ? `--run-id=${id}` : value);

  // Pull in immutable public contract inputs only. Plans, lock identities,
  // cookies and all retained state are newly created beneath the fixture.
  const publicShape = JSON.parse(fs.readFileSync(
    `${PREVIEW_OPERATION.planDirectory}/242-bounded-B-prelaunch-v58-reviewed.json`, "utf8")).previewOperation;
  const contracts = publicShape.sourceBuildBinding.approvedContracts;
  for (const { root } of contracts) fs.cpSync(path.join(workspace, root), path.join(fixture, root), { recursive: true });
  for (const name of ["242-v5-user-scope-approval-2026-12-03.md", "242-sequential-core-route-A.md"]) {
    const relative = `${PREVIEW_OPERATION.planDirectory}/${name}`;
    put(relative, fs.readFileSync(relative));
  }
  const selection = fs.readFileSync(operation.userOperationSelection.path);
  put(operation.userOperationSelection.path, selection);
  const selectionFacts = JSON.parse(selection);
  Object.assign(operation.userOperationSelection, { sha256: digest(selection),
    appliesTo: selectionFacts.appliesTo, failurePolicy: selectionFacts.failurePolicy });
  const extension = "apps/chrome-extension/chrome-mv3-unpacked/background.js";
  const background = Buffer.from("// Synthetic extension identity; never launched.\n");
  put(extension, background);
  fs.symlinkSync(path.join(workspace, "apps/chrome-extension/node_modules"),
    path.join(fixture, "apps/chrome-extension/node_modules"), "dir");
  put("apps/chrome-extension/package.json", "{}");
  const sourcePins = {};
  for (let index = 0; index < 9; index++) {
    const relative = `scripts/stage_b_b5_3/fixture-${index}.mjs`;
    put(relative, "");
    sourcePins[relative] = digest("");
  }
  const sourceReview = operation.sourceBuildBinding.sourceReview;
  const freeze = { schemaVersion: "navia-preview-package-source-freeze/v1", independent: true,
    reviewerAgentId: "synthetic-source-reviewer", qaSourceReady: true, mediaSourceReady: true,
    independentReview: { result: "SOURCE_READY", reviewerAgentId: "synthetic-source-reviewer",
      liveActions: false, stagePass: false },
    fullQualificationPassed: false, realModelOrBrowserPreviewPassed: false, stagePass: false,
    sourcePins, approvedContracts: contracts, operationAuthority: operation.userOperationSelection };
  putJson(sourceReview, freeze);
  Object.assign(operation.sourceBuildBinding, { sourcePinCount: 9, sourceReviewSha256: digest(JSON.stringify(freeze)),
    approvedContracts: contracts, extensionFileCount: 1, extensionManifestSha256:
      digest(`${extension}\t${digest(background)}\t${background.length}`), backgroundJsSha256: digest(background),
    typecheckExitCode: 0, targetedFrontendTestsFailed: 0, targetedFrontendTestsPassed: 1 });
  operation.browserIdentity = { source: PREVIEW_OPERATION.browserExecutableSource, transportClass: "linux_playwright",
    headless: false, playwrightVersion: PREVIEW_OPERATION.playwrightVersion, executableBasename: "chrome",
    executableBytes: PREVIEW_OPERATION.browserExecutableBytes, executableSha256: PREVIEW_OPERATION.browserExecutableSha256 };
  const chrome = path.join(os.homedir(), ".cache/ms-playwright/chromium-1228/chrome-linux64/chrome");
  assert.ok(fs.existsSync(chrome), "the explicitly pinned existing browser is required; it is not launched");
  const cookiePath = put("synthetic-cookies.txt", ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n");
  const metadata = fs.statSync(cookiePath, { bigint: true });
  operation.cookieBinding = { pathSha256: digest(cookiePath), fileIdentity: Object.fromEntries(
    ["dev", "ino", "size", "mtimeNs", "ctimeNs"].map(key => [key, String(metadata[key])])) };
  const bridge = "scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs";
  const bridgeCode = `
    import { spawn } from "node:child_process";
    const child = spawn(process.execPath, [${JSON.stringify(path.join(fixture, "operator.mjs"))}], {
      stdio: ["ignore", "inherit", "inherit", "ipc"], env: process.env,
    });
    process.once("SIGTERM", () => { if (child.exitCode === null && child.signalCode === null) child.kill("SIGTERM"); });
    child.once("exit", code => { process.exitCode = code ?? 1; });
  `;
  const bridgeFile = put(bridge, bridgeCode);
  operation.launcherBinding = { profile: "owned_ipc_bridge_v1", entrypoint: bridge,
    entrypointSha256: digest(bridgeCode), attemptStoreIdentity: privateDirectoryIdentity(store) };
  const planBytes = JSON.stringify(plan);
  review.reviewedPlanSha256 = digest(planBytes);
  const reviewBytes = JSON.stringify(review);
  Object.assign(control.nextClaudeCodeGate, { operationPlanSha256: digest(planBytes),
    operationReviewSha256: digest(reviewBytes), operationRunId: id, operationAuthorizationId: authorization });
  put(fixturePlanPath, planBytes);
  put(fixtureReviewPath, reviewBytes);
  const controlPath = putJson("synthetic-control.json", control);
  const { startMetadataDouble } = await import("./_fixtures/b6lr4_preflight_harness.mjs");
  const local = await startMetadataDouble([FROZEN_SIX[4].bvid]);
  const requests = [];
  local.server.prependListener("request", request => requests.push(new URL(request.url, local.url).searchParams.get("bvid")));
  t.after(() => new Promise(resolve => local.server.close(resolve)));
  const { createOwnedPrerequisiteState } = await import("./_fixtures/sealed_v2_handoff.mjs");
  const prerequisites = createOwnedPrerequisiteState({ repoRoot: workspace });
  put("operator.mjs", `
    import fs from "node:fs";
    import path from "node:path";
    import { createHash } from "node:crypto";
    import { executeBoundedHumanPreviewOperation, validatePreviewSourceFreeze } from ${JSON.stringify(url("../bounded_human_preview_operation.mjs"))};
    import { runOfficialCandidateFlow } from ${JSON.stringify(url("../lib/candidate_flow.mjs"))};
    import { resolveBrowserTransportAuthority } from ${JSON.stringify(url("../lib/browser_launch.mjs"))};
    const root = ${JSON.stringify(fixture)};
    let phases = [];
    const result = await executeBoundedHumanPreviewOperation({
      repoRoot: root, ownedRoot: ${JSON.stringify(ownedRoot)}, controlPath: ${JSON.stringify(controlPath)},
      onControlPhase: (_run, phase) => {
        phases.push(phase);
        if (phase === "preflight_child_owned") {
          const target = path.join(root, ${JSON.stringify(previewTerminalPaths(id).terminal)});
          fs.mkdirSync(path.dirname(target), { recursive: true });
          fs.writeFileSync(target, "synthetic publication collision", { flag: "wx" });
        }
      }, controllerAttached: () => process.connected,
      flowRunner: opts => {
        const plan = JSON.parse(fs.readFileSync(path.join(root, ${JSON.stringify(fixturePlanPath)})));
        const freeze = validatePreviewSourceFreeze({ plan, repositoryRoot: root });
        const files = [...new Set([...Object.keys(freeze.sourcePins), ...Object.keys(freeze.contractSnapshotPins), ${JSON.stringify(extension)}])].map(relative => {
          const bytes = fs.readFileSync(path.join(root, relative));
          return { relative, sha256: createHash("sha256").update(bytes).digest("hex"), byteCount: bytes.length };
        });
        return runOfficialCandidateFlow({ ...opts, toolRoot: ${JSON.stringify(workspace)}, prepare: () => ({
          ok: true, snapshotRoot: ${JSON.stringify(workspace)}, manifest: { files },
          manifestPath: path.join(opts.privateRoot, "synthetic-manifest.json"),
          browserAuthority: resolveBrowserTransportAuthority({ environment: process.env }).authority,
        }) });
      },
      spawnImpl: () => { throw new Error("negative preflight must not dispatch a runner"); },
    });
    console.log(JSON.stringify({ result, phases }));
    if (process.connected) process.disconnect();
  `);
  const proc = spawn(process.execPath, [bridgeFile, "--supervisor", `--owned-root=${ownedRoot}`], {
    cwd: workspace, env: { ...prerequisites.environment, HOME: home, NAVIA_BROWSER_EXECUTABLE: chrome,
      NAVIA_B5_TEST_METADATA_BASE_URL: local.url, NAVIA_B5_TEST_NO_RUNTIME: "1",
      NAVIA_BILIBILI_COOKIE_FILE: cookiePath, NAVIA_V3_BILIBILI_COOKIE_FILE: cookiePath },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "", stderr = "";
  proc.stdout.on("data", chunk => { stdout += chunk; });
  proc.stderr.on("data", chunk => { stderr += chunk; });
  const watchdog = setTimeout(() => proc.kill("SIGTERM"), 110_000);
  try { assert.deepEqual(await once(proc, "close"), [0, null], stderr); }
  finally { clearTimeout(watchdog); }
  const { result, phases } = JSON.parse(stdout.trim().split("\n").at(-1));
  assert.deepEqual(phases, ["attempt_reserved", "owned_root_created", "prepared", "entering_preflight", "preflight_child_owned"], JSON.stringify(result));
  assert.deepEqual(requests, FROZEN_SIX.slice(4).map(row => row.bvid));
  assert.equal(result.ok, false);
  assert.equal(result.preflightFailurePublished, true);
  assert.equal(result.publicTerminalWritten, false);
  assert.equal(result.cleanupOk, true);
  assert.equal(fs.existsSync(ownedRoot), false);
  const terminalPath = path.join(fixture, previewTerminalPaths(id).terminal);
  assert.equal(fs.readFileSync(terminalPath, "utf8"), "synthetic publication collision");
  const directory = path.dirname(terminalPath);
  const sidecar = JSON.parse(fs.readFileSync(path.join(directory, "preflight-failure.json"), "utf8"));
  assert.deepEqual(sidecar.diagnostic.failedCheckIds, ["metadata.binding"]);
  assert.equal(sidecar.diagnostic.exitCode, 1);
  assert.equal(fs.readdirSync(store).length, 1);
});

test("review is cryptographically bound to exact plan bytes", () => {
  const fixture = admissionFixture();
  const now = new Date("2026-12-02T09:50:00Z");
  fixture.review.reviewedPlanSha256 = "0".repeat(64);
  const result = validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}", now });
  assert.deepEqual(result, { ok: false, code: PREVIEW_OPERATION_FAILURE.REVIEW });
  fixture.review.reviewedPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
  assert.equal(validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}", now }).ok, true);
});

test("graph admission requires an independently approved visible-action contract", () => {
  const fixture = admissionFixture();
  const now = new Date("2026-12-02T09:50:00Z");
  fixture.plan.previewOperation.sourceBuildBinding.approvedContracts[0].visibleActionAllowed = false;
  fixture.planBytes = JSON.stringify(fixture.plan);
  fixture.control.nextClaudeCodeGate.operationPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
  fixture.review.reviewedPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
  assert.deepEqual(validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}", now }), {
    ok: false, code: PREVIEW_OPERATION_FAILURE.CONTRACT_AUTHORITY,
  });
});

test("delegation requires the exact plan, control and independent review; a flag is not authority", () => {
  const fixture = admissionFixture(), now = new Date("2026-12-02T09:50:00Z");
  const gate = fixture.control.nextClaudeCodeGate;
  const policy = fixture.plan.previewOperation.productConfirmationPolicy;
  policy.trustedUserClickRequired = false;
  policy.delegation = { ...DELEGATED_GRAPH_APPROVAL, recipientConfigSha256: "c".repeat(64) };
  fixture.planBytes = JSON.stringify(fixture.plan);
  fixture.review.reviewedPlanSha256 = gate.operationPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
  const validate = () => validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}", now });
  assert.equal(validate().ok, false);
  gate.graphDelegation = { ...policy.delegation };
  assert.equal(validate().ok, false);
  fixture.review.graphDelegationReviewed = true;
  assert.equal(validate().ok, true);
  policy.delegation.profile = gate.graphDelegation.profile = "codex_delegated_286_once";
  fixture.planBytes = JSON.stringify(fixture.plan);
  fixture.review.reviewedPlanSha256 = gate.operationPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
  assert.equal(validate().ok, false, "a reviewed, mutually consistent old profile is still spent");
  policy.delegation.profile = gate.graphDelegation.profile = DELEGATED_GRAPH_APPROVAL.profile;
  fixture.planBytes = JSON.stringify(fixture.plan);
  fixture.review.reviewedPlanSha256 = gate.operationPlanSha256 = createHash("sha256").update(fixture.planBytes).digest("hex");
  gate.graphDelegation.sha256 = "0".repeat(64);
  assert.equal(validate().ok, false);
});

test("delegation reserves the real authorization and a universal one-shot approval", t => {
  const store = makeTempRoot("navia-preview-delegation-");
  t.after(() => removeTempRoot(store));
  fs.chmodSync(store, 0o700);
  const scope = { store, storeIdentity: privateDirectoryIdentity(store), planSha256: "c".repeat(64),
    deleteByUtc: "2030-01-01T00:00:00Z" };
  assert.equal(claimBoundedPreviewAttempt({ ...scope, runId: "r1", authorizationId: "a1" }, true), true);
  assert.equal(delegatedAttemptClaimsMatch({ ...scope, runId: "r1", authorizationId: "a1" }), true);
  assert.equal(delegatedAttemptClaimsMatch({ ...scope, runId: "r1", authorizationId: "wrong" }), false);
  assert.equal(delegatedAttemptClaimsMatch({ ...scope, runId: "r1", authorizationId: "a1", planSha256: "0".repeat(64) }), false);
  assert.equal(claimBoundedPreviewAttempt({ ...scope, runId: "r2", authorizationId: "a1" }, false), false);
  assert.equal(claimBoundedPreviewAttempt({ ...scope, runId: "r3", authorizationId: "a3" }, true), false);
  assert.equal(delegatedAttemptClaimsMatch({ ...scope, runId: "r3", authorizationId: "a3" }), false);
});

test("Route A binds the new approval and refuses cross-binding or replay with a fresh run", t => {
  const fixture = admissionFixture(), now = new Date("2026-12-02T09:50:00Z");
  const gate = fixture.control.nextClaudeCodeGate;
  const policy = fixture.plan.previewOperation.productConfirmationPolicy;
  gate.routeAProposalSha256 = ROUTE_A_PROPOSAL_SHA256;
  gate.publicMetadataRequestsMaximum = 2;
  fixture.plan.previewOperation.launcherBinding = { attemptStoreIdentity: ROUTE_A_ATTEMPT_STORE_IDENTITY };
  fixture.review.graphDelegationReviewed = true;
  policy.trustedUserClickRequired = false;
  const validate = approval => {
    policy.delegation = { ...approval, recipientConfigSha256: "c".repeat(64) };
    gate.graphDelegation = { ...policy.delegation };
    fixture.planBytes = JSON.stringify(fixture.plan);
    fixture.review.reviewedPlanSha256 = gate.operationPlanSha256 =
      createHash("sha256").update(fixture.planBytes).digest("hex");
    return validatePreviewOperationAdmission({ ...fixture, reviewBytes: "{}", now }).ok;
  };
  assert.equal(validate(ROUTE_A_GRAPH_APPROVAL), true);
  fixture.plan.previewOperation.launcherBinding.attemptStoreIdentity = { ...ROUTE_A_ATTEMPT_STORE_IDENTITY,
    ino: ROUTE_A_ATTEMPT_STORE_IDENTITY.ino + 1 };
  assert.equal(validate(ROUTE_A_GRAPH_APPROVAL), false, "a fresh store must not reopen a spent approval");
  fixture.plan.previewOperation.launcherBinding.attemptStoreIdentity = ROUTE_A_ATTEMPT_STORE_IDENTITY;
  gate.publicMetadataRequestsMaximum = 3;
  assert.equal(validate(ROUTE_A_GRAPH_APPROVAL), false);
  gate.publicMetadataRequestsMaximum = 2;
  assert.equal(validate(DELEGATED_GRAPH_APPROVAL), false);
  assert.equal(validate({ ...ROUTE_A_GRAPH_APPROVAL, sha256: DELEGATED_GRAPH_APPROVAL.sha256 }), false);
  delete gate.routeAProposalSha256;
  assert.equal(validate(ROUTE_A_GRAPH_APPROVAL), false);

  const store = makeTempRoot("navia-preview-route-a-");
  t.after(() => removeTempRoot(store));
  fs.chmodSync(store, 0o700);
  const scope = { store, storeIdentity: privateDirectoryIdentity(store), planSha256: "c".repeat(64),
    deleteByUtc: "2030-01-01T00:00:00Z" };
  const old = { ...scope, runId: "old", authorizationId: "a0", planSha256: "d".repeat(64) };
  assert.equal(claimBoundedPreviewAttempt(old, true), true);
  const fresh = { ...scope, runId: "new", authorizationId: "a1" };
  assert.equal(claimBoundedPreviewAttempt(fresh, ROUTE_A_GRAPH_APPROVAL), true);
  assert.equal(delegatedAttemptClaimsMatch({ ...fresh, delegated: ROUTE_A_GRAPH_APPROVAL }), true);
  assert.equal(delegatedAttemptClaimsMatch({ ...fresh, delegated: DELEGATED_GRAPH_APPROVAL }), false);
  assert.equal(delegatedAttemptClaimsMatch({ ...old, delegated: ROUTE_A_GRAPH_APPROVAL }), false);
  assert.equal(delegatedAttemptClaimsMatch({ ...fresh, delegated: ROUTE_A_GRAPH_APPROVAL,
    planSha256: "1".repeat(64) }), false);
  const another = { ...scope, runId: "another", authorizationId: "a2" };
  assert.equal(claimBoundedPreviewAttempt(another, false), true);
  assert.equal(delegatedAttemptClaimsMatch({ ...another, delegated: ROUTE_A_GRAPH_APPROVAL }), false,
    "an unrelated claim with the same plan digest cannot be paired with the Route A marker");
  assert.equal(claimBoundedPreviewAttempt(another, ROUTE_A_GRAPH_APPROVAL), false);
  assert.equal(claimBoundedPreviewAttempt(another, true), false);
});

test("failure of the second durable claim cannot restore the delegated approval", t => {
  const store = makeTempRoot("navia-preview-delegation-partial-");
  t.after(() => removeTempRoot(store));
  fs.chmodSync(store, 0o700);
  const scope = { store, storeIdentity: privateDirectoryIdentity(store), planSha256: "c".repeat(64),
    deleteByUtc: "2030-01-01T00:00:00Z" };
  assert.equal(claimBoundedPreviewAttempt({ ...scope, runId: "r1", authorizationId: "a1" }, false), true);
  assert.equal(claimBoundedPreviewAttempt({ ...scope, runId: "r2", authorizationId: "a1" }, true), false);
  assert.equal(claimBoundedPreviewAttempt({ ...scope, runId: "r3", authorizationId: "a3" }, true), false);
  assert.equal(delegatedAttemptClaimsMatch({ ...scope, runId: "r2", authorizationId: "a1" }), false);
});

test("contract permission binding follows the exact freeze and independent review rather than hardcoded false", () => {
  const reviewHash = "a".repeat(64);
  const contract = { status: "approved", implementationAllowed: true,
    visibleActionAllowed: false, semanticReviewAllowed: false, fullGatesAllowed: false };
  const freeze = { schemaVersion: "navia-c3-freeze/v1", status: "approved",
    implementationAllowed: true, visibleActionAllowed: false, semanticReviewAllowed: false,
    fullGatesAllowed: false, approval: { result: "READY_FOR_OFFLINE_IMPLEMENTATION",
      independentReview: "independent-review.json", independentReviewSha256: reviewHash } };
  const review = { schemaVersion: "navia-c3-independent-review/v1", independent: true,
    result: "READY_FOR_OFFLINE_IMPLEMENTATION", noLiveAuthorization: true };
  const bindings = { contract, contractFreeze: freeze, contractReview: review, contractReviewSha256: reviewHash };
  assert.equal(contractPermissionBindingIsValid(bindings), true);
  assert.equal(contractPermissionBindingIsValid({ ...bindings,
    contract: { ...contract, visibleActionAllowed: true } }), false);
  const visibleContract = { ...contract, visibleActionAllowed: true };
  const visibleFreeze = { ...freeze, visibleActionAllowed: true,
    approval: { ...freeze.approval, result: "READY_FOR_BOUNDED_VISIBLE_ACTION" } };
  const visibleReview = { ...review, result: "READY_FOR_BOUNDED_VISIBLE_ACTION", noLiveAuthorization: true,
    operationScopeReviewed: true, perOperationProductConfirmationRequired: true };
  assert.equal(contractPermissionBindingIsValid({ ...bindings, contract: visibleContract,
    contractFreeze: visibleFreeze, contractReview: visibleReview, operationScopeValid: true }), true);
  assert.equal(contractPermissionBindingIsValid({ ...bindings, contract: visibleContract,
    contractFreeze: visibleFreeze, contractReview: visibleReview }), false);
  assert.equal(contractPermissionBindingIsValid({ ...bindings, contract: visibleContract,
    contractFreeze: visibleFreeze, contractReview: { ...visibleReview, noLiveAuthorization: false },
    operationScopeValid: true }), false);
  assert.equal(contractPermissionBindingIsValid({ ...bindings, contract: visibleContract,
    contractFreeze: visibleFreeze, contractReview: { ...visibleReview, operationScopeReviewed: false },
    operationScopeValid: true }), false);
  assert.equal(contractPermissionBindingIsValid({ ...bindings, contract: visibleContract,
    contractFreeze: visibleFreeze, contractReviewSha256: "b".repeat(64) }), false);
});

test("v5 scope is exact, source-bound, and still requires separate product confirmation", () => {
  const root = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v5";
  const read = relative => fs.readFileSync(relative);
  const approvalRecordBytes = read("docs/active/project/design/gc-stage-c-visual-workspace/242-v5-user-scope-approval-2026-12-03.md");
  const order5SelectionBytes = read("docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json");
  const order6RouteBytes = read("docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-core-route-A.md");
  const scope = JSON.parse(read(`${root}/operation-scope.json`));
  const input = { scope, approvalRecordBytes, order5SelectionBytes, order6RouteBytes };
  assert.equal(validateC3BoundedOperationScope(input), true);
  assert.equal(scope.livePrerequisites.freshRunSpecificHarnessGrantRequired, true);
  assert.equal(scope.livePrerequisites.authenticatedPerOperationProductConfirmationRequired, true);
  assert.equal(scope.livePrerequisites.harnessGrantIsNotProductConfirmation, true);
  const mutations = [
    value => { value.extra = true; },
    value => { value.operation.sources[0].graphCompletionsMaximum = 2; },
    value => { value.operation.sources[0].sharedSynthesisFamilyRequestsMaximum = 9; },
    value => { value.operation.sources[1].graphCompletionsMaximum = 1; },
    value => { value.operation.sources[1].bvid = PREVIEW_OPERATION.order5.bvid; },
    value => { value.operation.executionOrder.reverse(); },
    value => { value.operation.automaticRetries = 1; },
    value => { value.operation.reserveSources = 1; },
    value => { value.operation.queueOrConcurrency = true; },
    value => { value.review.semanticReviewAllowed = true; },
    value => { value.livePrerequisites.harnessGrantIsNotProductConfirmation = false; },
    value => { value.approvalRecord.sha256 = "0".repeat(64); },
  ];
  for (const mutate of mutations) {
    const candidate = structuredClone(scope);
    mutate(candidate);
    assert.equal(validateC3BoundedOperationScope({ ...input, scope: candidate }), false);
  }
  assert.equal(validateC3BoundedOperationScope({ ...input,
    approvalRecordBytes: Buffer.from("forged approval") }), false);
  assert.equal(validateC3BoundedOperationScope({ ...input,
    order5SelectionBytes: Buffer.from(order5SelectionBytes.toString().replace("BV1HTbi6LERi", "BV1v58B6GEan")) }), false);
  assert.equal(validateC3BoundedOperationScope({ ...input,
    order6RouteBytes: Buffer.from("unbound route") }), false);
});

test("operation admission rejects expired and malformed plan windows", () => {
  const fixture = admissionFixture();
  assert.deepEqual(validatePreviewOperationAdmission({ ...fixture, now: new Date("2026-12-02T10:01:00Z") }), {
    ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN,
  });
  const mutations = [
    plan => { plan.atUtc = "2026-99-99T09:27:00Z"; },
    plan => { plan.previewOperation.limits.latestAdmissibleStartAtUtc = "2026-12-02T10:00:00"; },
    plan => { plan.previewOperation.limits.sessionStopAtUtc = "2026-12-02T09:59:00Z"; },
    plan => { plan.previewOperation.limits.parentCleanupDeadlineUtc = "2026-12-02T10:49:00Z"; },
    plan => { plan.previewOperation.deleteByUtc = "2026-12-02T10:59:00Z"; },
    plan => { plan.previewOperation.order6Admission.requiresPrimaryDisposition = "limited"; },
    plan => { plan.previewOperation.order6Admission.enforcedBeforeOrder6AttemptOrTaskCreation = false; },
    plan => { plan.previewOperation.productConfirmationPolicy.runBinding = "none"; },
    plan => { plan.previewOperation.productConfirmationPolicy.harnessGrantIsSeparate = false; },
    plan => { plan.previewOperation.capacityEvidence.minimumPrelaunchAvailableBytes = 16 * 1024 ** 3; },
    plan => { plan.previewOperation.capacityEvidence.minimumFreeBytesDuringOperation = 4 * 1024 ** 3; },
    plan => { plan.previewOperation.capacityEvidence.recheckAtLaunchAndEvery5Seconds = false; },
  ];
  for (const mutate of mutations) {
    const candidate = structuredClone(fixture);
    mutate(candidate.plan);
    assert.deepEqual(validatePreviewOperationAdmission({ ...candidate, reviewBytes: "{}" }), {
      ok: false, code: PREVIEW_OPERATION_FAILURE.PLAN,
    });
  }
});

test("selected two grants survive while all four unselected grant files are removed", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-grants-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  const result = narrowAuthorizationGrants({ stageRoot, authorizationId, runId });
  assert.equal(result.ok, true);
  const { consumedDirectory, grantDirectory } = authorizationPaths({ stageRoot });
  const markerPath = path.join(consumedDirectory, `${result.digest}.consumed`);
  const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
  assert.equal(marker.grants.length, 6);
  assert.equal(result.markerSha256.length, 64);
  for (const entry of marker.grants) {
    const file = path.join(grantDirectory, `${entry.grantId}.grant.json`);
    assert.equal(fs.existsSync(file), ["5", "6"].includes(String(entry.order)));
  }
  assert.deepEqual(result.primary.order, "5");
  assert.deepEqual(result.secondary.order, "6");
  assert.equal(fs.readdirSync(grantDirectory).filter(name => name.endsWith(".used")).length, 0);
});

test("spent authorization cannot be consumed or pruned a second time", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-replay-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  assert.equal(narrowAuthorizationGrants({ stageRoot, authorizationId, runId }).ok, true);
  assert.deepEqual(narrowAuthorizationGrants({ stageRoot, authorizationId, runId }), {
    ok: false, code: PREVIEW_OPERATION_FAILURE.AUTHORIZATION,
  });
});

test("runner invocation binds order 5, order 6 grant, v2 display, and exact owned group", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-spawn-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  const captured = {};
  const child = new EventEmitter();
  child.pid = 987654;
  const spawned = launchBoundedRunner({
    snapshotRoot: path.join(root, "snapshot"), environment: {}, evidenceRoot: path.join(root, "evidence"),
    runId, authorizationId, stageRoot, batch: null, onChild: value => { captured.child = value; },
    spawnImpl: (executable, args, options) => { Object.assign(captured, { executable, args, options }); return child; },
  });
  assert.equal(spawned.ok, true);
  assert.equal(captured.child, child);
  assert.equal(captured.args.some(arg => arg === "--order=5"), true);
  assert.equal(captured.args.some(arg => arg === "--bvid=BV1HTbi6LERi"), true);
  assert.equal(captured.args.some(arg => arg === "--display-mode=v2"), true);
  assert.equal(captured.args.some(arg => arg === "--core-preview-additional-order=6"), true);
  assert.equal(captured.options.detached, true);
  const additional = JSON.parse(captured.options.env.NAVIA_CORE_PREVIEW_ADDITIONAL_GRANT);
  assert.equal(typeof additional.grantId, "string");
  assert.match(additional.authorizationDigest, /^[0-9a-f]{64}$/);
  assert.equal(captured.options.env.NAVIA_B6_BROWSER_SCRATCH_CHILD, undefined);
  child.emit("spawn");
  const signals = [];
  const stopped = await superviseRunnerResources({ child, operationRoot: root, runId,
    procRoot: path.join(root, "unavailable-proc"), expectedParentPid: process.pid,
    statfsImpl: () => ({ bsize: 4096, bavail: 10_000_000 }),
    killImpl: (pid, signal) => {
      signals.push([pid, signal]);
      child.signalCode = signal;
      child.emit("exit", null, signal);
    }, sleep: async () => {}, now: () => 1000 });
  assert.equal(stopped.ok, false);
  assert.equal(stopped.reason, "runner_identity_unknown");
  assert.equal(stopped.facts.runnerOwnershipVerified, true, "the exact detached spawn handle owns the process group");
  assert.equal(stopped.facts.terminalObserved, true);
  assert.deepEqual(signals, [[-child.pid, "SIGTERM"]]);
  assert.equal(FROZEN_SIX.length, 6);
});

test("partial root allocation cannot delete after the disposal cutoff", t => {
  const root = path.join(fs.realpathSync(os.tmpdir()), `navia-preview-expired-root-${process.pid}-${Date.now()}`);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  let inTime = true;
  const result = createOwnedOperationRoots(root, { beforeRemoval: () => inTime, mkdirImpl(target, options) {
    if (target !== root) {
      inTime = false;
      throw new Error("synthetic allocation failure");
    }
    fs.mkdirSync(target, options);
  } });
  assert.equal(result.ok, false);
  assert.equal(result.cleanupOk, false);
  assert.equal(fs.existsSync(root), true);
});

test("the controller binding detects actual IPC disconnect while the controller process is still alive", { timeout: 5_000 }, async t => {
  assert.equal(bindPreviewController({ ppid: process.pid, channel: null })(), false);
  const moduleUrl = new URL("../bounded_human_preview_operation.mjs", import.meta.url).href;
  const child = spawn(process.execPath, ["--input-type=module", "-e", `
    import { bindPreviewController } from ${JSON.stringify(moduleUrl)};
    const attached = bindPreviewController();
    process.once("disconnect", () => { process.exitCode = attached() ? 1 : 0; clearTimeout(timer); });
    const timer = setTimeout(() => { process.exit(2); }, 3000);
    process.send(attached());
  `], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
  t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill(); });
  const exit = once(child, "exit");
  const [attached] = await once(child, "message");
  assert.equal(attached, true);
  child.disconnect();
  assert.deepEqual(await exit, [0, null]);
});

test("elapsed latest start or a disconnected controller refuses before issuing grants", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-refuse-grants-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  const base = { snapshotRoot: path.join(root, "snapshot"), environment: {},
    evidenceRoot: path.join(root, "evidence"), runId, authorizationId, stageRoot, batch: null,
    now: () => 1_000, spawnImpl: () => assert.fail("runner spawned"), onGrantsConsumed: () => assert.fail("grants issued") };
  for (const options of [{ notAfterUtc: new Date(1_000).toISOString() }, { admissionOpen: () => false }]) {
    assert.equal(launchBoundedRunner({ ...base, ...options }).ok, false);
    assert.deepEqual(fs.readdirSync(stageRoot), []);
  }
});

test("runner does not spawn when the latest start expires during argument preparation", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-deadline-grants-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  let clock = 1_000, spawnCount = 0;
  const result = launchBoundedRunner({ snapshotRoot: path.join(root, "snapshot"),
    evidenceRoot: path.join(root, "evidence"), runId, authorizationId, stageRoot, batch: null,
    notAfterUtc: new Date(1_001).toISOString(), now: () => clock,
    environment: Object.defineProperty({}, "TEST_DEADLINE_ADVANCE", {
      enumerable: true, get() { clock = 1_001; return "1"; },
    }),
    spawnImpl: () => { spawnCount += 1; return new EventEmitter(); } });
  assert.equal(result.ok, false);
  assert.equal(result.code, PREVIEW_OPERATION_FAILURE.RUNNER);
  assert.equal(result.grantsConsumed, true);
  assert.equal(spawnCount, 0);
  assert.equal(previewRootRemovalAllowed({ browserScratchCleanupOk: true, runnerDispatched: false,
    preflightCustody: "terminal_proved", grantsConsumed: true }), false);
  const { consumedDirectory } = authorizationPaths({ stageRoot });
  assert.equal(fs.readdirSync(consumedDirectory).filter(name => name.endsWith(".consumed")).length, 1);
});

test("v68 launch stops if its receipt expires during grant narrowing", (t) => {
  const root = makeTempRoot("navia-v68-expired-grant-");
  t.after(() => removeTempRoot(root));
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  let recoveryFresh = true;
  const result = launchBoundedRunner({ snapshotRoot: path.join(root, "snapshot"),
    evidenceRoot: path.join(root, "evidence"), runId, authorizationId, stageRoot, batch: null,
    environment: {}, admissionOpen: () => recoveryFresh, onGrantsConsumed: () => { recoveryFresh = false; },
    spawnImpl: () => assert.fail("runner must not spawn on expired recovery") });
  assert.equal(result.ok, false);
  assert.equal(result.grantsConsumed, true);
  assert.equal(recoveryFresh, false);
});

test("a grant write failure after marker creation still reports the authorization as spent", t => {
  const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-partial-grant-"));
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const digest = authorizationDigest(authorizationId);
  const { consumedDirectory, grantDirectory } = authorizationPaths({ stageRoot });
  const grantId = childGrantId({ authorizationDigest: digest, runId,
    order: String(FROZEN_SIX[0].order), bvid: FROZEN_SIX[0].bvid });
  fs.mkdirSync(path.join(grantDirectory, `${grantId}.grant.json.tmp`), { recursive: true });
  const consumed = [];
  const result = launchBoundedRunner({ snapshotRoot: stageRoot, evidenceRoot: stageRoot, environment: {},
    runId, authorizationId, stageRoot, onGrantsConsumed: facts => consumed.push(facts),
    spawnImpl: () => assert.fail("runner spawned after partial grant issuance") });
  assert.equal(result.ok, false);
  assert.deepEqual(consumed, [{ digest }]);
  assert.equal(fs.existsSync(path.join(consumedDirectory, `${digest}.consumed`)), true);
});

test("all stop causes share one exact run-bound TERM/KILL operation", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-stop-owner-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  const child = new EventEmitter(); child.pid = 987655;
  launchBoundedRunner({ snapshotRoot: path.join(root, "snapshot"), environment: {},
    evidenceRoot: path.join(root, "evidence"), runId, authorizationId, stageRoot, batch: null,
    spawnImpl: () => child });
  child.emit("spawn");
  const signals = [];
  const owner = createOwnedRunnerStopOwner({ child, runId, procRoot: path.join(root, "absent-proc"),
    graceMs: 20, killImpl: (pid, signal) => {
      signals.push([pid, signal]);
      child.signalCode = signal;
      child.emit("exit", null, signal);
    } });
  const results = await Promise.all([owner.request("disk_reserve"), owner.request("preview_integrity_lost")]);
  assert.deepEqual(signals, [[-child.pid, "SIGTERM"]]);
  assert.equal(results[0].terminalObserved, true);
  assert.strictEqual(results[0], results[1]);
});

test("fresh owned roots must be absent and outside the repository", (t) => {
  const fresh = path.join(os.tmpdir(), `navia-preview-root-${process.pid}-${Date.now()}`);
  t.after(() => fs.rmSync(fresh, { recursive: true, force: true }));
  assert.equal(validateFreshOwnedRoot({ ownedRoot: fresh, repositoryRoot: process.cwd() }), true);
  fs.mkdirSync(fresh);
  assert.equal(validateFreshOwnedRoot({ ownedRoot: fresh, repositoryRoot: process.cwd() }), false);
  assert.equal(validateFreshOwnedRoot({ ownedRoot: path.join(process.cwd(), ".preview-root"), repositoryRoot: process.cwd() }), false);
});

test("the frozen registry identity is the only source order used", () => {
  assert.equal(ACTIVE_REGISTRY_SHA256, "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454");
  assert.deepEqual(FROZEN_SIX.slice(4).map(row => row.bvid), [PREVIEW_OPERATION.order5.bvid, PREVIEW_OPERATION.order6.bvid]);
});

function readyCloseout({ historical = false } = {}) {
  const primaryTask = `media_task_${"a".repeat(32)}`;
  const secondaryTask = `media_task_${"b".repeat(32)}`;
  const views = [
    { order: 5, bvid: PREVIEW_OPERATION.order5.bvid, taskId: primaryTask,
      sourceIdentity: `portal:bilibili:${PREVIEW_OPERATION.order5.bvid}:unit:part`, taskRevision: 1,
      publication: { artifactBound: true, displayCleanupKnown: true, displayAccountingKnown: true, requestCount: 3, qualityStatus: "complete" },
      seekLocated: true, switchVerified: true },
    { order: 6, bvid: PREVIEW_OPERATION.order6.bvid, taskId: secondaryTask,
      sourceIdentity: `portal:bilibili:${PREVIEW_OPERATION.order6.bvid}:unit:part`, taskRevision: 1,
      publication: { artifactBound: true, displayCleanupKnown: true, displayAccountingKnown: true, requestCount: 3, qualityStatus: "complete" },
      seekLocated: true, switchVerified: true },
  ];
  const current = !historical;
  const sourceProducerDiagnostic = {
    schemaVersion: "navia-media-source-producer-diagnostic/v6",
    binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
    stages: Object.fromEntries(SOURCE_PRODUCER_STAGES.map(stage => [stage, { outcome: "reached", refusal: "none" }])),
    observation: { descriptorState: "ready", lastObservationPhase: "video_observation",
      exceptionFamily: "none", causeClass: "none", enteredCount: 1, completedCount: 1,
      transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null } },
  };
  return {
    machine: { runId, taskId: primaryTask, disposition: "complete", attempted: { attemptCount: 2, requestCount: 3 },
      sourceProducerDiagnostic, permissionFieldDiagnostics: [
        { field: "permissionNamed", outcome: "match" },
        { field: "permissionHost", outcome: "unavailable" },
      ] },
    toolIdentityDiagnostics: ["node", "python", "platform", "playwright", "extensionDependencyTreeSha256",
      "extensionDependencyCount", "runtimeDependencyTreeSha256", "runtimeDependencyCount"]
      .map(field => ({ field, outcome: "match" })),
    primaryProof: { sourceQualified: true, artifactBound: true, displayCaptured: true, displayAccountingKnown: true, taskRevision: 1 },
    primaryIdentityBinding: true,
    preview: { previewMode: PREVIEW_OPERATION.mode, primaryFullReady: current,
      secondaryCoreReady: current, pairReady: current, completeMediaFeedbackReady: current,
      primaryFullEverReady: true, secondaryCoreEverReady: true, pairEverReady: true,
      completeMediaFeedbackEverReady: true, graphPostsAdmitted: 1, graphCleanupKnown: true,
      graphTerminal: "published", graphFailureCode: null, graphCleanupState: "complete",
      layoutDragged: true, layoutReopened: true, views,
      sequentialSwitchChecks: [views[0], views[1], views[0]].map((view, index) => ({
        order: index === 1 ? 6 : 5, bvid: view.bvid, taskId: view.taskId,
        taskRevision: view.taskRevision, sourceIdentity: view.sourceIdentity,
        shellTaskIdMatched: true, workspaceCurrent: true, workspaceCommitted: true,
        seekLocated: true, playerSourceMatched: true,
      })) },
    secondaryQualification: { availability: "valid", qualified: true, order: "6",
      bvid: PREVIEW_OPERATION.order6.bvid, taskId: secondaryTask },
    actionLedger: { totals: { integrityOk: true, candidateRunIds: [runId],
      candidate: { browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1, runtimeStart: 1,
        mediaTask: 2, sourceCompletion: 1, displayOperation: 2, providerCall: 7, runtimeSynthesize: 4 } } },
    secondaryIdentityBinding: true, secondaryAttemptCount: 2,
  };
}

test("readiness requires exact source, graph, ledger and A-B-A switching facts", () => {
  assert.deepEqual(previewReadinessDefects(readyCloseout()), []);
  const invalid = readyCloseout();
  invalid.actionLedger.totals.candidate.providerCall = 8;
  assert.ok(previewReadinessDefects(invalid).includes("action_ledger_unknown_or_over_budget"));
  const wrongPrimary = readyCloseout();
  wrongPrimary.preview.views[0].bvid = PREVIEW_OPERATION.order6.bvid;
  assert.ok(previewReadinessDefects(wrongPrimary).includes("primary_view_identity_invalid"));
  const wrongRun = readyCloseout();
  wrongRun.machine.runId = "gc-b6b-20261202T000000Z";
  assert.ok(previewReadinessDefects(wrongRun, { expectedRunId: runId }).includes("primary_machine_identity_invalid"));
  const wrongSwitch = readyCloseout();
  wrongSwitch.preview.sequentialSwitchChecks[1].taskId = wrongSwitch.preview.views[0].taskId;
  assert.ok(previewReadinessDefects(wrongSwitch).includes("a_b_a_switch_binding_invalid"));
});

test("raw primary receipt must bind run, registry, task, revision, source, disposition and artifact", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-primary-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const closeout = readyCloseout();
  const receiptDir = path.join(root, "evidence", "bvid-5-BV1HTbi6LERi");
  fs.mkdirSync(receiptDir, { recursive: true, mode: 0o700 });
  const receipt = { runId, order: 5, bvid: PREVIEW_OPERATION.order5.bvid,
    registrySha256: ACTIVE_REGISTRY_SHA256, taskId: closeout.machine.taskId,
    sourceIdentity: closeout.preview.views[0].sourceIdentity,
    taskRevision: closeout.preview.views[0].taskRevision,
    derivativeSha256: "a".repeat(64), disposition: "complete",
    provider: { attempted: { attemptCount: 2, requestCount: 3 } } };
  closeout.primaryProof.artifactSha256 = receipt.derivativeSha256;
  fs.writeFileSync(path.join(receiptDir, "b5-source-receipt.json"), JSON.stringify(receipt), { mode: 0o600 });
  assert.equal(validatePrimaryReceiptIdentity({ root, runId, closeout }), true);
  receipt.provider.attempted.requestCount = 2;
  fs.writeFileSync(path.join(receiptDir, "b5-source-receipt.json"), JSON.stringify(receipt));
  assert.equal(validatePrimaryReceiptIdentity({ root, runId, closeout }), false,
    "raw machine request count must equal the publication/closeout count");
  receipt.provider.attempted.requestCount = 3;
  receipt.sourceIdentity = `portal:attacker:${PREVIEW_OPERATION.order5.bvid}:unit:part`;
  fs.writeFileSync(path.join(receiptDir, "b5-source-receipt.json"), JSON.stringify(receipt));
  assert.equal(validatePrimaryReceiptIdentity({ root, runId, closeout }), false);
});

test("rejected primary receipt roots, paths and files cannot become successful identity bindings", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-rejected-receipt-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const closeout = readyCloseout();
  const identity = {
    runId, order: 5, bvid: PREVIEW_OPERATION.order5.bvid,
    taskId: closeout.machine.taskId, sourceIdentity: closeout.preview.views[0].sourceIdentity,
    taskRevision: closeout.preview.views[0].taskRevision,
    artifactSha256: "e".repeat(64), disposition: "complete", attemptCount: 2, requestCount: 3,
  };
  closeout.primaryProof.artifactSha256 = identity.artifactSha256;

  const invalidRoot = path.join(root, "not-a-directory");
  fs.writeFileSync(invalidRoot, "not a directory");
  assert.equal(readBoundSourceReceipt({ ...identity, root: invalidRoot }), null);
  assert.equal(validatePrimaryReceiptIdentity({ root: invalidRoot, runId, closeout }), false);

  const invalidPathRoot = path.join(root, "invalid-path");
  fs.mkdirSync(invalidPathRoot);
  fs.writeFileSync(path.join(invalidPathRoot, "evidence"), "not a directory");
  assert.equal(readBoundSourceReceipt({ ...identity, root: invalidPathRoot }), null);
  assert.equal(validatePrimaryReceiptIdentity({ root: invalidPathRoot, runId, closeout }), false);

  const symlinkRoot = path.join(root, "symlink-file");
  const receiptDir = path.join(symlinkRoot, "evidence", `bvid-5-${PREVIEW_OPERATION.order5.bvid}`);
  fs.mkdirSync(receiptDir, { recursive: true });
  const outsideReceipt = path.join(root, "outside-receipt.json");
  fs.writeFileSync(outsideReceipt, JSON.stringify({ runId, ...identity,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    provider: { attempted: { attemptCount: 2, requestCount: 3 } },
  }));
  fs.symlinkSync(outsideReceipt, path.join(receiptDir, "b5-source-receipt.json"));
  assert.equal(readBoundSourceReceipt({ ...identity, root: symlinkRoot }), null);
  assert.equal(validatePrimaryReceiptIdentity({ root: symlinkRoot, runId, closeout }), false);
});

test("source receipt reader refuses traversal and wrong-source receipt identities", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-source-receipt-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  assert.equal(readBoundSourceReceipt({ root, runId, order: 5, bvid: "../../outside" }), null);
});

test("secondary raw attempts and requests must exactly equal ledger and publication facts", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-secondary-receipt-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const bvid = PREVIEW_OPERATION.order6.bvid, taskId = `media_task_${"c".repeat(32)}`;
  const sourceIdentity = `portal:bilibili:${bvid}:unit:part`, digest = "d".repeat(64);
  const directory = path.join(root, "evidence", `bvid-6-${bvid}`);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(directory, "b5-source-receipt.json"), JSON.stringify({ runId,
    order: 6, bvid, registrySha256: ACTIVE_REGISTRY_SHA256, taskId, sourceIdentity,
    taskRevision: 3, derivativeSha256: digest, disposition: "complete",
    provider: { attempted: { attemptCount: 2, requestCount: 3 } } }), { mode: 0o600 });
  const expected = { root, runId, order: 6, bvid, taskId, sourceIdentity, taskRevision: 3,
    artifactSha256: digest, disposition: "complete", attemptCount: 2, requestCount: 3 };
  assert.notEqual(readBoundSourceReceipt(expected), null);
  assert.equal(readBoundSourceReceipt({ ...expected, requestCount: 4 }), null);
  assert.equal(readBoundSourceReceipt({ ...expected, attemptCount: 1 }), null);
});

test("partial root creation failure removes only the root created by this attempt", (t) => {
  const root = path.join(os.tmpdir(), `navia-preview-roots-${process.pid}-${Date.now()}`);
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const result = createOwnedOperationRoots(root, { mkdirImpl(target, options) {
    if (target.endsWith(`${path.sep}evidence`)) throw new Error("injected mkdir failure");
    fs.mkdirSync(target, options);
  } });
  assert.equal(result.ok, false);
  assert.equal(result.cleanupOk, true);
  assert.equal(fs.existsSync(root), false);
});

test("owned-root cleanup refuses a replacement inode at the same path", (t) => {
  const root = path.join(os.tmpdir(), `navia-preview-root-identity-${process.pid}-${Date.now()}`);
  const moved = `${root}.original`;
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(moved, { recursive: true, force: true });
  });
  const roots = createOwnedOperationRoots(root);
  assert.equal(roots.ok, true);
  fs.renameSync(root, moved);
  fs.mkdirSync(root, { mode: 0o700 });

  assert.equal(removeExactOwnedRoot(root, roots.rootIdentity), false);
  assert.equal(fs.lstatSync(root).isDirectory(), true, "the replacement directory is preserved");
  assert.equal(fs.lstatSync(moved).isDirectory(), true, "the original owned directory is not silently substituted");
});

test("an operation root is retained unless runner exit, ownership and scratch cleanup are all verified", () => {
  const ready = { browserScratchCleanupOk: true, runnerOwnershipVerified: true, terminalObserved: true };
  assert.equal(previewRootRemovalAllowed(ready), true);
  for (const key of Object.keys(ready)) {
    assert.equal(previewRootRemovalAllowed({ ...ready, [key]: false }), false, `${key}=false`);
    assert.equal(previewRootRemovalAllowed({ ...ready, [key]: null }), false, `${key}=unknown`);
  }
  assert.equal(previewRootRemovalAllowed({}), false);
});

test("disk reserve is checked from the target filesystem and refuses before allocation threshold", () => {
  const below = checkDiskReserve("/tmp", { statfsImpl: () => ({ bsize: 4096, bavail: 2_097_151 }) });
  assert.equal(below.ok, false);
  assert.equal(below.availableBytes, 8_589_930_496);
  const exact = checkDiskReserve("/tmp", { statfsImpl: () => ({ bsize: 4096, bavail: 2_097_152 }) });
  assert.equal(exact.ok, true);
  assert.equal(exact.availableBytes, 8_589_934_592);
  assert.equal(checkDiskReserve("/tmp", { statfsImpl: () => { throw new Error("statfs"); } }).ok, false);
});

test("operation startup enforces the approved 8 GiB floor and retains its 8 GiB runtime reserve", () => {
  assert.equal(PREVIEW_OPERATION.minimumPrelaunchBytes, 8 * 1024 ** 3);
  const below = checkDiskReserve("/tmp", { minimumFreeBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
    statfsImpl: () => ({ bsize: 4096, bavail: 1_048_576 }) });
  assert.equal(below.ok, false);
  assert.equal(below.availableBytes, 4 * 1024 ** 3);
  const exact = checkDiskReserve("/tmp", { minimumFreeBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
    statfsImpl: () => ({ bsize: 4096, bavail: 2_097_152 }) });
  assert.equal(exact.ok, true);
  assert.equal(exact.availableBytes, PREVIEW_OPERATION.minimumPrelaunchBytes);
  assert.equal(PREVIEW_OPERATION.minimumFreeBytes, 8 * 1024 ** 3);
});

test("capacity gate does not create an operation root below 8 GiB and creates it at the exact boundary", (t) => {
  const parent = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-capacity-root-"));
  const repositoryRoot = path.join(parent, "repo");
  fs.mkdirSync(repositoryRoot);
  const target = path.join(os.tmpdir(), `navia-preview-capacity-${process.pid}-${Date.now()}`);
  t.after(() => { fs.rmSync(parent, { recursive: true, force: true }); fs.rmSync(target, { recursive: true, force: true }); });
  let creatorCalls = 0;
  const rootCreator = (...args) => { creatorCalls += 1; return createOwnedOperationRoots(...args); };
  const below = createOwnedOperationRootAfterCapacityCheck({ ownedRoot: target, repositoryRoot,
    statfsImpl: () => ({ bsize: 1, bavail: PREVIEW_OPERATION.minimumPrelaunchBytes - 1 }), rootCreator });
  assert.equal(below.ok, false);
  assert.equal(creatorCalls, 0);
  assert.equal(fs.existsSync(target), false);
  const exact = createOwnedOperationRootAfterCapacityCheck({ ownedRoot: target, repositoryRoot,
    statfsImpl: () => ({ bsize: 1, bavail: PREVIEW_OPERATION.minimumPrelaunchBytes }), rootCreator });
  assert.equal(exact.ok, true);
  assert.equal(creatorCalls, 1);
  assert.equal(fs.existsSync(target), true);
});

test("operation disk watchdog latches the disk cause and stops polling promptly", async () => {
  let bytes = PREVIEW_OPERATION.minimumFreeBytes + 10;
  let polls = 0;
  let onBreachReason = null;
  const watch = startOperationDiskReserveWatchdog({ filesystemPath: "/unused", initialAvailableBytes: bytes,
    reserveBytes: PREVIEW_OPERATION.minimumFreeBytes, intervalMs: 1,
    statfsImpl: () => { polls += 1; return { bsize: 1, bavail: bytes }; },
    sleep: async () => { bytes = PREVIEW_OPERATION.minimumFreeBytes - 1; },
    onBreach: async reason => { onBreachReason = reason; throw new Error("stop owner failed"); } });
  const facts = await watch.done;
  assert.equal(facts.reason, "disk_reserve");
  assert.equal(facts.reserveBreached, true);
  assert.equal(onBreachReason, "disk_reserve");
  const beforeStop = polls;
  await watch.stop();
  assert.equal(polls, beforeStop);
});

test("outer operation result requires every final closeout fact", () => {
  const base = { flowOk: true, flowExitCode: 0, lockWritten: true, cleanupOk: true,
    terminalPublished: true, previewReady: true };
  assert.deepEqual(previewOperationResult(base), { ok: true, exitCode: 0 });
  for (const key of Object.keys(base)) {
    const result = previewOperationResult({ ...base, [key]: key === "flowExitCode" ? 1 : false });
    assert.deepEqual(result, { ok: false, exitCode: 1 }, `${key} must block success`);
  }
});

test("production action-ledger reader shape is accepted by preview readiness", (t) => {
  const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-ledger-shape-"));
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const candidateRunId = runId;
  for (const [event, count] of [["browserLaunchAttempt", 1], ["chromeLaunch", 1], ["visibleWindow", 1],
    ["runtimeStart", 1], ["runtimeSynthesize", 4], ["providerCall", 7], ["mediaTask", 2],
    ["sourceAttempt", 2], ["sourceCompletion", 1], ["cookieInjection", 12], ["focusEvent", 3]]) {
    appendLedgerEvent({ stageRoot, event, count, candidateRunId });
  }
  for (const [order, operationId] of [["5", "33333333-4444-4555-8666-777777777775"],
    ["6", "33333333-4444-4555-8666-777777777776"]]) {
    appendLedgerEvent({ stageRoot, schemaVersion: LEDGER_SCHEMA_V3, event: "displayOperation", count: 1,
      candidateRunId, detail: { stage: "display_operation_reserved", order, operationId, sequence: 1 } });
  }
  const accounting = readStageAccounting({ stageRoot, candidateRunId });
  const closeout = readyCloseout();
  assert.equal(attachPreviewActionLedger(closeout, accounting), true);
  assert.equal(closeout.actionLedger.totals.integrityOk, true);
  assert.deepEqual(previewReadinessDefects(closeout), [],
    "the actual production reader envelope must satisfy the same path as a successful closeout");
});

test("outer operation exit is nonzero when cleanup/publication/readiness fails despite child exit zero", () => {
  assert.equal(boundedOperationExitCode({ operationOk: false, flowExitCode: 0 }), 1);
  assert.equal(boundedOperationExitCode({ operationOk: true, flowExitCode: 0 }), 0);
  assert.equal(boundedOperationExitCode({ operationOk: true, flowExitCode: 1 }), 1);
});

function makeProcFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-proc-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const procRoot = path.join(root, "proc"), browserRoot = path.join(root, "browser");
  const runnerPid = 31111, browserPid = 32222;
  const runner = path.join(procRoot, String(runnerPid)), browser = path.join(procRoot, String(browserPid));
  fs.mkdirSync(path.join(runner, "task", String(runnerPid)), { recursive: true });
  fs.mkdirSync(path.join(browser, "task", String(browserPid)), { recursive: true });
  fs.mkdirSync(browserRoot);
  const executable = path.join(browserRoot, "chrome");
  fs.writeFileSync(executable, "synthetic-browser-bytes", { mode: 0o700 });
  fs.writeFileSync(path.join(runner, "stat"),
    `${runnerPid} (node runner) S 1 ${runnerPid} ${Array(16).fill("0").join(" ")} 731\n`);
  fs.writeFileSync(path.join(runner, "cmdline"), ["node", "/sealed/scripts/stage_b_b5_3/run_one_bvid.mjs",
    "--order=5", `--run-id=${runId}`].join("\0") + "\0");
  fs.writeFileSync(path.join(runner, "task", String(runnerPid), "children"), String(browserPid));
  fs.writeFileSync(path.join(browser, "cmdline"), "chrome\0--no-first-run\0");
  fs.writeFileSync(path.join(browser, "stat"),
    `${browserPid} (chrome) S ${runnerPid} ${runnerPid} ${Array(16).fill("0").join(" ")} 732\n`);
  fs.writeFileSync(path.join(browser, "task", String(browserPid), "children"), "");
  fs.symlinkSync(executable, path.join(browser, "exe"));
  return { root, procRoot, runnerPid, browserPid, executable };
}

function v108RunnerCustodyFixture(t) {
  const f = makeProcFixture(t);
  const child = spawn(process.execPath, ["-e", "process.stdin.resume()"], { stdio: ["pipe", "ignore", "ignore"] });
  t.after(() => child.stdin.end());
  const original = path.join(f.procRoot, String(f.runnerPid));
  const runner = path.join(f.procRoot, String(child.pid));
  const stat = path.join(runner, "stat");
  const cmdline = path.join(runner, "cmdline");
  fs.renameSync(original, runner);
  fs.renameSync(path.join(runner, "task", String(f.runnerPid)), path.join(runner, "task", String(child.pid)));
  fs.writeFileSync(path.join(runner, "task", String(child.pid), "children"), "");
  const liveStat = fs.readFileSync(stat, "utf8").replaceAll(String(f.runnerPid), String(child.pid));
  fs.writeFileSync(stat, liveStat);
  const signals = [];
  const stop = (...args) => { signals.push(args); };
  const observe = ({ sleep, readFileImpl, requestStop } = {}) => superviseRunnerResources({
    child, runId, operationRoot: f.root, procRoot: f.procRoot, expectedParentPid: 1,
    statfsImpl: () => ({ bsize: 1, bavail: PREVIEW_OPERATION.minimumFreeBytes + 1 }),
    killImpl: stop, sleep, readFileImpl, requestStop,
  });
  const settle = options => settleChildProcess({ child, requestStop: stop, ...options });
  const finish = async () => {
    child.ref(); // The unconfirmed settle path unrefs the child before the late exit.
    const exit = once(child, "exit");
    child.stdin.end();
    assert.deepEqual(await exit, [0, null]);
    assert.deepEqual(signals, []);
  };
  return { child, procRoot: f.procRoot, stat, cmdline, liveStat, observe, settle, finish };
}

test("V108 runner custody rejects green null-batch scratch without confirmed exit", async t => {
  const f = v108RunnerCustodyFixture(t);
  const settled = f.settle({ terminalDeadlineMs: 10 });
  const flow = { batch: null, cleanup: { ok: true, removed: true }, sequencerExit: await settled };
  assert.equal(flow.sequencerExit.terminalUnconfirmed, true);
  assert.equal(flow.sequencerExit.exitObserved, false);
  const monitor = await f.observe({ sleep: async () => { await f.finish(); } });
  assert.equal(monitor.ok, true);
  assert.notEqual(monitor.runnerExitWindow, true);
  const runnerClosed = runnerCloseoutCustodyProved({
    child: f.child, monitor, sequencerExit: flow.sequencerExit, phaseClosed: true,
  });
  assert.equal(runnerClosed && flow.cleanup.ok && flow.cleanup.removed, false);
});

test("V108 runner custody accepts only matching confirmed sequencer exit with phase closure", async t => {
  const f = v108RunnerCustodyFixture(t);
  const settled = f.settle();
  const monitor = await f.observe({ sleep: async () => { await f.finish(); } });
  const sequencerExit = await settled;
  assert.equal(sequencerExit.exitObserved, true);
  assert.equal(monitor.ok, true);
  const input = { child: f.child, monitor, sequencerExit, phaseClosed: true };
  assert.equal(runnerCloseoutCustodyProved(input), true);
  assert.equal(runnerCloseoutCustodyProved({ ...input, phaseClosed: false }), false);
  for (const altered of [{ exitObserved: false }, { terminalUnconfirmed: true }, { timedOut: true },
    { code: 7 }, { signal: "SIGTERM" }]) {
    assert.equal(runnerCloseoutCustodyProved({ ...input, sequencerExit: { ...sequencerExit, ...altered } }),
      false, JSON.stringify(altered));
  }
});

test("V108 runner custody binds late exit to exact process, proc state and closed phase", async t => {
  for (const mode of ["missing stat", "same zombie", "wrong pid", "wrong start ticks",
    "wrong ticks and unreadable cmdline", "unreadable cmdline", "unreadable stat", "never verified"]) {
    await t.test(mode, async t => {
      const f = v108RunnerCustodyFixture(t);
      const settled = f.settle();
      let afterVerification = mode === "never verified";
      const zombie = f.liveStat.replace(") S ", ") Z ");
      const procError = code => { throw Object.assign(new Error("synthetic proc read failure"), { code }); };
      const monitor = await f.observe({
        sleep: async () => {
          assert.equal(afterVerification, false, "monitor must close on the changed sample");
          afterVerification = true;
        },
        readFileImpl(file, encoding) {
          if (afterVerification && file === f.stat) {
            if (mode === "missing stat" || mode === "never verified") procError("ENOENT");
            if (mode === "unreadable stat") procError("EACCES");
            if (mode === "same zombie") return zombie;
            if (mode === "wrong pid") return zombie.replace(/^\d+ /, `${f.child.pid + 1} `);
            if (mode.startsWith("wrong") && mode.includes("ticks")) return zombie.replace(/731\n$/, "733\n");
          }
          if (afterVerification && file === f.cmdline) {
            if (mode === "wrong ticks and unreadable cmdline") procError("EACCES");
            if (mode === "unreadable cmdline") procError("ENOENT");
            if (["same zombie", "wrong pid", "wrong start ticks"].includes(mode)) return Buffer.alloc(0);
          }
          return fs.readFileSync(file, encoding);
        },
      });
      const lateExitBound = mode === "missing stat" || mode === "same zombie";
      assert.equal(monitor.ok, false);
      assert.equal(monitor.facts.terminalObserved, false);
      assert.equal(monitor.runnerExitWindow === true, lateExitBound);
      assert.equal(runnerCloseoutCustodyProved({ child: f.child, monitor, phaseClosed: true }),
        false, "no sequencer exit has been observed yet");
      await f.finish();
      const sequencerExit = await settled;
      assert.equal(sequencerExit.exitObserved, true);
      const input = { child: f.child, monitor, sequencerExit, phaseClosed: true };
      assert.equal(runnerCloseoutCustodyProved(input), lateExitBound);
      assert.equal(runnerCloseoutCustodyProved({ ...input, phaseClosed: false }), false);
      if (lateExitBound) {
        assert.equal(Object.isFrozen(monitor), true);
        assert.equal(runnerCloseoutCustodyProved({ ...input, monitor: Object.freeze({ ...monitor }) }), false);
        const other = v108RunnerCustodyFixture(t);
        await other.finish();
        assert.equal(runnerCloseoutCustodyProved({ ...input, child: other.child }), false);
      }
      assert.equal(monitor.ok, false, "custody proof must not promote monitor readiness");
    });
  }
});

test("V108 runner custody refuses drift even when a pending stop later confirms exit", async t => {
  const f = v108RunnerCustodyFixture(t);
  const settled = f.settle();
  const signals = [];
  let pendingStop, finishGrace;
  const grace = new Promise(resolve => { finishGrace = resolve; });
  const stopOwner = createOwnedRunnerStopOwner({
    child: f.child, runId, procRoot: f.procRoot, expectedParentPid: 1,
    killImpl: (...args) => { signals.push(args); },
    sleep: () => grace,
  });
  const originalTerm = [-f.child.pid, "SIGTERM"];
  const monitor = await f.observe({
    sleep: async () => {
      assert.equal(pendingStop, undefined, "monitor must close after drift, not poll again");
      pendingStop = stopOwner.request("deadline");
      assert.deepEqual(signals, [originalTerm]);
      fs.writeFileSync(f.stat, f.liveStat.replace(/731\n$/, "733\n"));
    },
    requestStop: async (reason, options) => {
      assert.equal(reason, "runner_identity_unknown");
      assert.equal(options.withholdSignal, true);
      const joinedStop = stopOwner.request(reason, options);
      assert.equal(joinedStop, pendingStop);
      try { await f.finish(); } finally { finishGrace(); }
      return joinedStop;
    },
  });
  const stopped = await pendingStop;
  const sequencerExit = await settled;
  assert.equal(stopped.terminalObserved, true);
  assert.equal(stopped.runnerOwnershipVerified, true);
  assert.equal(sequencerExit.exitObserved, true);
  assert.deepEqual(signals, [originalTerm], "drift must not send another TERM or a KILL");
  assert.equal(monitor.ok, false);
  assert.notEqual(monitor.runnerExitWindow, true);
  const runnerClosed = runnerCloseoutCustodyProved({
    child: f.child, monitor, sequencerExit, phaseClosed: true,
  });
  assert.equal(runnerClosed, false);
  assert.equal(previewRootRemovalAllowed({
    browserScratchCleanupOk: true, runnerDispatched: true, preflightCustody: "terminal_proved",
    runnerOwnershipVerified: runnerClosed, terminalObserved: runnerClosed,
  }), false, "neither direct removal nor disposal handoff is allowed");
});

test("/proc runner ownership binds direct parent, PID=PGID, argv, order and exact run", (t) => {
  const fixture = makeProcFixture(t);
  assert.equal(inspectProcIdentity(fixture.runnerPid, { procRoot: fixture.procRoot }).processGroup, fixture.runnerPid);
  assert.notEqual(verifyOwnedRunnerProcess(fixture.runnerPid, runId, { procRoot: fixture.procRoot, expectedParentPid: 1 }), null);
  assert.equal(verifyOwnedRunnerProcess(fixture.runnerPid, runId, { procRoot: fixture.procRoot, expectedParentPid: 2 }), null);
  assert.equal(verifyOwnedRunnerProcess(fixture.runnerPid, "gc-b6b-20261202T111111Z", { procRoot: fixture.procRoot, expectedParentPid: 1 }), null);
  fs.writeFileSync(path.join(fixture.procRoot, String(fixture.runnerPid), "stat"), `${fixture.runnerPid} (node) S 1 99 0 0\n`);
  assert.equal(verifyOwnedRunnerProcess(fixture.runnerPid, runId, { procRoot: fixture.procRoot, expectedParentPid: 1 }), null);
});

test("owned browser identity rejects headless_shell, headless flags and binary drift", (t) => {
  const fixture = makeProcFixture(t);
  const digest = createHash("sha256").update(fs.readFileSync(fixture.executable)).digest("hex");
  const verified = verifyOwnedBrowserProcess({ runnerPid: fixture.runnerPid, expectedExecutableSha256: digest,
    procRoot: fixture.procRoot });
  assert.equal(verified.observed, true);
  assert.equal(verified.valid, true);
  assert.equal(verified.main.pid, fixture.browserPid);
  assert.equal(verified.main.startTicks, "732");
  fs.writeFileSync(path.join(fixture.procRoot, String(fixture.browserPid), "cmdline"), "chrome\0--headless\0");
  assert.deepEqual(verifyOwnedBrowserProcess({ runnerPid: fixture.runnerPid, expectedExecutableSha256: digest,
    procRoot: fixture.procRoot }), { observed: true, valid: false });
  fs.writeFileSync(path.join(fixture.procRoot, String(fixture.browserPid), "cmdline"), "headless_shell\0");
  fs.unlinkSync(path.join(fixture.procRoot, String(fixture.browserPid), "exe"));
  fs.symlinkSync(path.join(path.dirname(fixture.executable), "headless_shell"),
    path.join(fixture.procRoot, String(fixture.browserPid), "exe"));
  assert.deepEqual(verifyOwnedBrowserProcess({ runnerPid: fixture.runnerPid, expectedExecutableSha256: digest,
    procRoot: fixture.procRoot }), { observed: false, valid: true });
});

test("only a same-argv descendant may be a temporary clone of the main", t => {
  for (const shape of ["fork", "independent", "changedArgv", "unverifiedParent", "lateReparent"]) {
    const f = makeProcFixture(t), second = f.browserPid + 1;
    const base = pid => path.join(f.procRoot, String(pid));
    const children = pid => path.join(base(pid), "task", String(pid), "children");
    const parent = shape === "independent" ? f.runnerPid : f.browserPid;
    fs.mkdirSync(path.dirname(children(second)), { recursive: true });
    fs.writeFileSync(children(second), "");
    if (parent === f.runnerPid) fs.writeFileSync(children(parent), `${f.browserPid} ${second}`);
    else fs.writeFileSync(children(parent), String(second));
    fs.writeFileSync(path.join(base(second), "cmdline"),
      shape === "changedArgv" ? "chrome\0--user-data-dir=/different\0" : "chrome\0--no-first-run\0");
    fs.writeFileSync(path.join(base(second), "stat"),
      `${second} (chrome) S ${shape === "unverifiedParent" ? f.runnerPid : parent} ${f.runnerPid} ${Array(16).fill("0").join(" ")} 733\n`);
    fs.symlinkSync(f.executable, path.join(base(second), "exe"));
    const details = []; let duplicateReads = 0;
    const verify = expectedMain => verifyOwnedBrowserProcess({ runnerPid: f.runnerPid, procRoot: f.procRoot,
      expectedExecutableSha256: createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex"),
      expectedMain, onIdentityRefusal: value => details.push(value), readFileImpl(file, encoding) {
        const data = fs.readFileSync(file, encoding);
        if (shape === "lateReparent" && file === path.join(base(second), "stat") && ++duplicateReads === 3)
          return data.replace(` S ${f.browserPid} `, ` S ${f.runnerPid} `);
        return data;
      } });
    const outcome = verify(null);
    if (shape === "fork") {
      assert.equal(outcome.main?.pid, f.browserPid);
      assert.deepEqual(verify(outcome.main), outcome);
    } else {
      assert.equal(outcome.valid, false, shape);
      if (["unverifiedParent", "lateReparent"].includes(shape)) assert.equal(outcome.reason, "browser_observation_unavailable");
      else assert.deepEqual(details, [shape === "changedArgv" ? "descendant_launch_args_changed" : "multiple_main_candidates"]);
    }
  }
});

test("rewritten Chromium titles preserve main identity and identify typed descendants", t => {
  const f = makeProcFixture(t), child = f.browserPid + 1;
  const base = pid => path.join(f.procRoot, String(pid));
  const children = pid => path.join(base(pid), "task", String(pid), "children");
  const options = { runnerPid: f.runnerPid, procRoot: f.procRoot,
    expectedExecutableSha256: createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex") };
  const initial = verifyOwnedBrowserProcess(options);
  fs.mkdirSync(path.dirname(children(child)), { recursive: true });
  fs.writeFileSync(children(f.browserPid), String(child));
  fs.writeFileSync(children(child), "");
  fs.writeFileSync(path.join(base(f.browserPid), "cmdline"), "chrome --no-first-run\0");
  fs.writeFileSync(path.join(base(child), "cmdline"), "chrome --type=zygote --no-zygote-sandbox\0");
  fs.writeFileSync(path.join(base(child), "stat"),
    `${child} (chrome) S ${f.browserPid} ${f.runnerPid} ${Array(16).fill("0").join(" ")} 733\n`);
  fs.symlinkSync(f.executable, path.join(base(child), "exe"));
  assert.deepEqual(verifyOwnedBrowserProcess({ ...options, expectedMain: initial.main }), initial);
  fs.writeFileSync(path.join(base(child), "cmdline"), "chrome --type=zygote --headless=new\0");
  assert.equal(verifyOwnedBrowserProcess({ ...options, expectedMain: initial.main }).valid, false);
});

test("an unreadable owned-browser identity is fatal in the supervisor, not treated as browser-absent", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  fs.writeFileSync(path.join(fixture.procRoot, String(fixture.runnerPid), "task", String(fixture.runnerPid), "children"),
    String(fixture.browserPid));
  const unreadableBrowserCommand = path.join(fixture.procRoot, String(fixture.browserPid), "cmdline");
  let stopRequests = 0;
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    procRoot: fixture.procRoot, expectedParentPid: 1,
    readFileImpl: (file, encoding) => {
      if (file === unreadableBrowserCommand) throw new Error("proc read denied");
      return fs.readFileSync(file, encoding);
    },
    statfsImpl: () => ({ bsize: 4096, bavail: PREVIEW_OPERATION.minimumFreeBytes + 1 }),
    requestStop: async () => { stopRequests += 1; child.signalCode = "SIGTERM";
      return { terminalObserved: true, runnerOwnershipVerified: true, sigtermSent: true, sigkillSent: false }; },
    sleep: async () => {}, now: () => 1_000 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "browser_observation_unavailable");
  assert.equal(result.facts.browserIdentityVerified, false);
  assert.equal(stopRequests, 1);
});

test("a verified browser may recover one unavailable proc sample, not a second failure", async t => {
  for (const persistent of [false, true]) {
    const f = makeProcFixture(t), child = new EventEmitter(), stops = [];
    child.pid = f.runnerPid;
    const browserCmd = path.join(f.procRoot, String(f.browserPid), "cmdline");
    const expectedBrowserSha256 = createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex");
    let ticks = 0, suspectReads = 0;
    const result = await superviseRunnerResources({ child, runId, operationRoot: f.root, procRoot: f.procRoot,
      expectedParentPid: 1, expectedBrowserSha256, now: () => 1_000,
      statfsImpl: () => ({ bsize: 4096, bavail: PREVIEW_OPERATION.minimumFreeBytes + 1 }),
      readFileImpl(file, encoding) {
        if (ticks === 1 && file === browserCmd && (++suspectReads === 1 || persistent)) return Buffer.alloc(0);
        return fs.readFileSync(file, encoding);
      },
      sleep: async () => { if (++ticks === 2) child.exitCode = 0; },
      requestStop: async reason => { stops.push(reason); child.signalCode = "SIGTERM";
        return { terminalObserved: true, runnerOwnershipVerified: true, sigtermSent: true, sigkillSent: false }; },
    });
    assert.equal(suspectReads, 2, "one reobservation must be sufficient or stop");
    assert.equal(result.ok, !persistent);
    assert.equal(result.facts.browserIdentityVerified, true);
    assert.deepEqual(stops, persistent ? ["browser_observation_unavailable"] : []);
  }
});

test("vanishing descendants cannot veto or substitute for the pinned main Chrome", async t => {
  for (const mode of ["children", "exe", "liveUnreadable", "mainMissing", "mainReplaced", "permission"]) {
    const f = makeProcFixture(t), child = new EventEmitter(), stops = [];
    child.pid = f.runnerPid;
    const fpath = pid => path.join(f.procRoot, String(pid));
    const children = pid => path.join(fpath(pid), "task", String(pid), "children");
    const helper = f.browserPid + 1;
    fs.mkdirSync(path.dirname(children(helper)), { recursive: true });
    fs.writeFileSync(children(helper), "");
    fs.writeFileSync(path.join(fpath(helper), "cmdline"), "chrome\0--type=renderer\0");
    fs.writeFileSync(path.join(fpath(helper), "stat"), `${helper} (chrome) ${mode === "exe" ? "Z" : "S"} ${f.browserPid} ${f.runnerPid} ${Array(16).fill("0").join(" ")} 733\n`);
    fs.symlinkSync(f.executable, path.join(fpath(helper), "exe"));
    let ticks = 0;
    const denied = code => { throw Object.assign(new Error("fixture proc failure"), { code }); };
    const output = await superviseRunnerResources({
      child, runId, operationRoot: f.root, procRoot: f.procRoot, expectedParentPid: 1,
      expectedBrowserSha256: createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex"),
      statfsImpl: () => ({ bsize: 4096, bavail: PREVIEW_OPERATION.minimumFreeBytes + 1 }),
      readFileImpl(file, encoding) {
        if (ticks === 1 && mode === "children" && file === children(helper)) denied("ENOENT");
        if (ticks === 1 && mode === "children" && file === path.join(fpath(helper), "stat")) denied("ENOENT");
        if (ticks === 1 && mode === "permission" && file === path.join(fpath(f.browserPid), "cmdline")) denied("EPERM");
        return fs.readFileSync(file, encoding);
      },
      readlinkImpl(file) {
        if (ticks === 1 && ["exe", "liveUnreadable"].includes(mode) && file === path.join(fpath(helper), "exe")) denied("ESRCH");
        return fs.readlinkSync(file);
      },
      sleep: async () => {
        if (++ticks === 2) child.exitCode = 0;
        else {
          fs.writeFileSync(children(f.runnerPid), `${f.browserPid} ${helper}`);
          if (mode === "mainMissing") fs.rmSync(fpath(f.browserPid), { recursive: true });
          if (mode === "mainReplaced") {
            const stat = path.join(fpath(f.browserPid), "stat");
            fs.writeFileSync(stat, fs.readFileSync(stat, "utf8").replace(/732\n$/, "733\n"));
          }
        }
      },
      requestStop: async reason => {
        stops.push(reason);
        child.signalCode = "SIGTERM";
        return { terminalObserved: true, runnerOwnershipVerified: true, sigtermSent: true, sigkillSent: false };
      },
    });
    assert.equal(output.facts.browserIdentityVerified, true, mode);
    const expected = { mainMissing: "browser_proc_entry_missing", mainReplaced: "browser_identity_invalid",
      permission: "browser_observation_unavailable", liveUnreadable: "browser_observation_unavailable" }[mode];
    assert.equal(output.ok, expected === undefined, mode);
    assert.deepEqual(stops, expected ? [expected] : [], mode);
  }
});

test("proc disappearance is distinguished from executable mismatch and remains fail-closed", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  const stops = [];
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    procRoot: fixture.procRoot, expectedParentPid: 1,
    readlinkImpl: () => { throw Object.assign(new Error("synthetic vanished proc entry"), { code: "ENOENT" }); },
    statfsImpl: () => ({ bsize: 4096, bavail: PREVIEW_OPERATION.minimumFreeBytes + 1 }),
    requestStop: async reason => { stops.push(reason); child.signalCode = "SIGTERM";
      return { terminalObserved: true, runnerOwnershipVerified: true, sigtermSent: true, sigkillSent: false }; },
    sleep: async () => {}, now: () => 1_000 });
  assert.equal(result.ok, false);
  assert.equal(result.facts.browserIdentityVerified, false);
  assert.deepEqual(stops, ["browser_proc_entry_missing"]);
});

test("browser supervision refuses a runner replacement between polls before observing its browser", async t => {
  const f = makeProcFixture(t), child = new EventEmitter(), stops = [];
  child.pid = f.runnerPid;
  const status = path.join(f.procRoot, String(f.runnerPid), "stat");
  let browserReads = 0;
  const result = await superviseRunnerResources({ child, runId, operationRoot: f.root,
    procRoot: f.procRoot, expectedParentPid: 1, now: () => 1_000,
    expectedBrowserSha256: createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex"),
    statfsImpl: () => ({ bsize: 4096, bavail: PREVIEW_OPERATION.minimumFreeBytes + 1 }),
    readlinkImpl(file) { browserReads++; return fs.readlinkSync(file); },
    sleep: async () => fs.writeFileSync(status, fs.readFileSync(status, "utf8").replace(/731\s*$/, "732\n")),
    requestStop: async (reason, { withholdSignal }) => { stops.push({ reason, withholdSignal });
      return { runnerOwnershipVerified: false, sigtermSent: false, sigkillSent: false, terminalObserved: false }; },
  });
  assert.equal(result.ok, false);
  assert.equal(browserReads, 1);
  assert.deepEqual(stops, [{ reason: "runner_identity_unknown", withholdSignal: true }]);
});

test("a transient proc disappearance recovers only with a positively verified same-run browser", async t => {
  for (const mode of ["verified", "absent", "wrongBinary", "headless", "runnerDrift", "deadline", "disk"]) {
    const f = makeProcFixture(t);
    const child = new EventEmitter(); child.pid = f.runnerPid;
    const stops = [];
    const expectedBrowserSha256 = mode === "wrongBinary" ? "a".repeat(64)
      : createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex");
    if (mode === "headless") fs.writeFileSync(path.join(f.procRoot, String(f.browserPid), "cmdline"), "chrome\0--headless=new\0");
    let reads = 0, sleeps = 0, timer = 1_000;
    const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
      procRoot: f.procRoot, expectedParentPid: 1, expectedBrowserSha256,
      now: () => timer, durationMs: 10,
      readlinkImpl(file) {
        if (++reads === 1) {
          if (mode === "absent") fs.writeFileSync(path.join(f.procRoot, String(f.runnerPid), "task", String(f.runnerPid), "children"), "");
          if (mode === "runnerDrift") {
            const stat = path.join(f.procRoot, String(f.runnerPid), "stat");
            fs.writeFileSync(stat, fs.readFileSync(stat, "utf8").replace(/731\n$/, "732\n"));
          }
          if (mode === "deadline") timer += 10;
          throw Object.assign(new Error("synthetic vanished descendant"), { code: "ENOENT" });
        }
        return fs.readlinkSync(file);
      },
      statfsImpl: () => ({ bsize: 4096, bavail: mode === "disk" ? 0 : PREVIEW_OPERATION.minimumFreeBytes + 1 }),
      requestStop: async (reason, { withholdSignal }) => {
        assert.equal(withholdSignal, mode === "runnerDrift", mode);
        stops.push(reason);
        if (!withholdSignal) child.signalCode = "SIGTERM";
        return { terminalObserved: !withholdSignal, runnerOwnershipVerified: !withholdSignal,
          sigtermSent: !withholdSignal, sigkillSent: false };
      },
      sleep: async () => { sleeps++; child.exitCode = 0; },
    });
    assert.equal(result.ok, mode === "verified", mode);
    assert.equal(result.facts.browserIdentityVerified, mode === "verified", mode);
    assert.equal(sleeps, mode === "verified" ? 1 : 0, mode);
    assert.deepEqual(stops, mode === "verified" ? [] : [mode === "disk" ? "disk_reserve"
      : mode === "runnerDrift" ? "runner_identity_unknown"
      : ["headless", "wrongBinary"].includes(mode) ? "browser_identity_invalid" : "browser_proc_entry_missing"], mode);
    if (["disk", "deadline", "runnerDrift"].includes(mode)) assert.equal(reads, 1, mode);
  }
});

test("only bound browser closing allows the verified runner to finish, inside the original deadline", async t => {
  for (const mode of ["bound", "boundChurn", "missing", "missingChurn", "foreign", "late", "expired", "deadline", "disk", "unreadable"]) {
    const f = makeProcFixture(t), child = new EventEmitter(), stops = [];
    child.pid = f.runnerPid;
    const privateRoot = path.join(f.root, "private");
    fs.mkdirSync(privateRoot, { mode: 0o700 });
    const marker = path.join(privateRoot, "preview-browser-closing.json");
    const identity = privateDirectoryIdentity(privateRoot);
    const children = path.join(f.procRoot, String(child.pid), "task", String(child.pid), "children");
    const churn = mode.endsWith("Churn");
    const allowsClose = mode.startsWith("bound");
    const writeMarker = () => fs.writeFileSync(marker, JSON.stringify({ schemaVersion: "navia-preview-browser-closing/v1",
      runId: mode === "foreign" ? "foreign" : runId, runnerPid: child.pid, startTicks: "731" }), { mode: 0o600 });
    let ticks = 0, time = 0;
    const result = await superviseRunnerResources({
      child, runId, operationRoot: f.root, procRoot: f.procRoot, expectedParentPid: 1,
      expectedBrowserSha256: createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex"),
      monotonicNow: () => time, deadlineMonotonicMs: 100,
      graceMs: 20,
      statfsImpl: () => ({ bsize: 4096, bavail: mode === "disk" && ticks > 0 ? 0 : PREVIEW_OPERATION.minimumFreeBytes + 1 }),
      browserClosing: runner => readBoundPreviewBrowserClosing({ privateRoot, privateIdentity: identity, runId, runner }),
      readlinkImpl(file) {
        if (ticks === 1 && file.endsWith("/exe")) {
          if (mode === "unreadable") throw Object.assign(new Error("unreadable"), { code: "EACCES" });
          fs.rmSync(path.join(f.procRoot, String(f.browserPid)), { recursive: true });
          fs.writeFileSync(children, churn ? String(f.browserPid + 1) : "");
          if (mode === "late") writeMarker();
          throw Object.assign(new Error("browser closed"), { code: "ENOENT" });
        }
        return fs.readlinkSync(file);
      },
      sleep: async () => {
        ticks++;
        if (ticks === 1 && !mode.startsWith("missing") && mode !== "late") writeMarker();
        time = ticks === 2 && mode === "deadline" ? 100 : ticks === 2 && mode === "expired" ? 30 : ticks;
        if (ticks === 2 && allowsClose) child.exitCode = 1;
      },
      requestStop: async reason => {
        stops.push(reason); child.signalCode = "SIGTERM";
        return { terminalObserved: true, runnerOwnershipVerified: true, sigtermSent: true, sigkillSent: false };
      },
    });
    assert.equal(result.ok, allowsClose, mode);
    assert.equal(result.facts.browserIdentityVerified, true, mode);
    assert.equal(result.facts.sigtermSent, !allowsClose, mode);
    if (allowsClose) assert.equal(child.exitCode, 1);
    assert.deepEqual(stops, allowsClose ? []
      : [mode === "deadline" ? "deadline" : mode === "disk" ? "disk_reserve"
        : mode === "unreadable" ? "browser_observation_unavailable" : "browser_proc_entry_missing"]);
  }
});

for (const mode of ["race", "missing", "late", "unknown", "foreign", "runnerDrift", "deadline", "disk", "expired"]) {
  test(`mounted browser close handshake: ${mode}`, async t => {
    const f = makeProcFixture(t), child = new EventEmitter(), stops = [];
    child.pid = f.runnerPid;
    const privateRoot = path.join(f.root, "private");
    fs.mkdirSync(privateRoot, { mode: 0o700 });
    const ackPath = path.join(privateRoot, "preview-browser-close-ack.json");
    const browser = path.join(f.procRoot, String(f.browserPid));
    const removeBrowser = () => {
      fs.rmSync(browser, { recursive: true });
      fs.writeFileSync(path.join(f.procRoot, String(child.pid), "task", String(child.pid), "children"), "");
    };
    const request = () => fs.writeFileSync(path.join(privateRoot, "preview-browser-close-request.json"),
      JSON.stringify({ schemaVersion: "navia-preview-browser-close-request/v1", runId, runnerPid: child.pid,
        startTicks: mode === "foreign" ? "730" : "731",
        deadlineNs: String(process.hrtime.bigint() + 9_000_000_000n) }), { flag: "wx", mode: 0o600 });
    let ticks = 0, time = 0, appearedDuringScan = false;
    const result = await superviseRunnerResources({
      child, runId, operationRoot: f.root, procRoot: f.procRoot, expectedParentPid: 1,
      expectedBrowserSha256: createHash("sha256").update(fs.readFileSync(f.executable)).digest("hex"),
      monotonicNow: () => time, deadlineMonotonicMs: 100, graceMs: 20,
      statfsImpl: () => ({ bsize: 4096, bavail: mode === "disk" && ticks > 0 ? 0 : 4_000_000 }),
      browserCloseHandshake: createPreviewBrowserCloseHandshake({
        privateRoot, privateIdentity: privateDirectoryIdentity(privateRoot), runId,
      }),
      readlinkImpl(file) {
        if (ticks === 1) {
          if (mode === "race" && !appearedDuringScan) {
            appearedDuringScan = true;
            request(); // The marker was sampled already; Chrome must wait.
            assert.equal(fs.existsSync(ackPath), false);
          } else if (mode === "late") {
            removeBrowser();
            request();
            throw Object.assign(new Error("browser closed before requesting"), { code: "ENOENT" });
          } else if (mode === "unknown") {
            throw Object.assign(new Error("browser observation denied"), { code: "EACCES" });
          } else if (mode === "runnerDrift") {
            const runnerStat = path.join(f.procRoot, String(child.pid), "stat");
            fs.writeFileSync(runnerStat, fs.readFileSync(runnerStat, "utf8").replace(/731\n$/, "733\n"));
          }
        }
        return fs.readlinkSync(file);
      },
      sleep: async () => {
        ticks++;
        time = mode === "deadline" && ticks === 1 ? 100 : mode === "expired" && ticks === 4 ? 30 : ticks;
        if (ticks === 1 && !["race", "missing", "late"].includes(mode)) request();
        if (ticks === 1 && ["missing", "foreign"].includes(mode)) removeBrowser();
        if ((mode === "race" && ticks === 3) || (mode === "expired" && ticks === 2)) {
          assert.equal(JSON.parse(fs.readFileSync(ackPath)).startTicks, "731");
          removeBrowser();
        }
        if (mode === "race" && ticks === 4) child.exitCode = 1;
      },
      requestStop: async (reason, { withholdSignal }) => {
        assert.equal(withholdSignal, mode === "runnerDrift");
        stops.push(reason);
        if (!withholdSignal) child.signalCode = "SIGTERM";
        return { runnerOwnershipVerified: !withholdSignal, sigtermSent: !withholdSignal, sigkillSent: false };
      },
    });
    assert.equal(result.ok, mode === "race");
    assert.equal(result.facts.browserIdentityVerified, true);
    assert.equal(fs.existsSync(ackPath), ["race", "expired"].includes(mode));
    assert.equal(result.facts.sigtermSent, !["race", "runnerDrift"].includes(mode));
    if (mode === "race") {
      assert.equal(appearedDuringScan, true);
      assert.equal(child.exitCode, 1);
      assert.deepEqual(stops, []);
    } else {
      assert.deepEqual(stops, [mode === "disk" ? "disk_reserve" : mode === "deadline" ? "deadline"
        : mode === "runnerDrift" ? "runner_identity_unknown"
        : mode === "unknown" ? "browser_observation_unavailable" : "browser_proc_entry_missing"]);
    }
  });
}

test("runner close wait accepts only its bound acknowledgement and returns on stop without an ACK", async t => {
  const root = makeProcFixture(t).root;
  for (const mode of ["matching", "wrong", "stopped", "timeout"]) {
    const privateRoot = path.join(root, mode);
    fs.mkdirSync(privateRoot, { mode: 0o700 });
    const controller = new AbortController();
    const pending = waitForPreviewBrowserCloseAck({ privateRoot, runId, signal: controller.signal,
      stopAt: Date.now() + (mode === "timeout" || mode === "wrong" ? 100 : 2000) });
    const request = JSON.parse(fs.readFileSync(path.join(privateRoot, "preview-browser-close-request.json")));
    if (mode === "stopped") controller.abort();
    if (mode === "matching") {
      const runner = inspectProcIdentity(process.pid);
      const handshake = createPreviewBrowserCloseHandshake({
        privateRoot, privateIdentity: privateDirectoryIdentity(privateRoot), runId,
      });
      assert.deepEqual(handshake.readRequest(runner), request);
      assert.equal(handshake.acknowledge(runner, request), true);
    }
    if (mode === "wrong") {
      fs.writeFileSync(path.join(privateRoot, "preview-browser-close-ack.json"), JSON.stringify({
        ...request, schemaVersion: "navia-preview-browser-close-ack/v1",
        runnerPid: request.runnerPid + 1,
      }), { mode: 0o600 });
    }
    assert.equal(await pending, mode === "matching", mode);
  }
});

test("reobservation of a replaced runner withholds signals despite the original spawn binding", async t => {
  const f = makeProcFixture(t); const child = new EventEmitter(); child.pid = f.runnerPid;
  const stageRoot = path.join(f.root, "stage"); fs.mkdirSync(stageRoot);
  const launch = launchBoundedRunner({ snapshotRoot: f.root, evidenceRoot: f.root, stageRoot, runId, authorizationId,
    environment: {}, batch: null, spawnImpl: () => child });
  assert.equal(launch.ok, true); child.emit("spawn");
  const signals = [];
  const owner = createOwnedRunnerStopOwner({ child, runId, procRoot: f.procRoot, expectedParentPid: 1,
    killImpl: (_, signal) => signals.push(signal) });
  const stat = path.join(f.procRoot, String(f.runnerPid), "stat");
  const original = fs.readFileSync(stat, "utf8");
  const result = await superviseRunnerResources({ child, operationRoot: f.root, runId,
    procRoot: f.procRoot, expectedParentPid: 1,
    readlinkImpl: () => {
      fs.writeFileSync(stat, original.replace(/731\n$/, "732\n"));
      throw Object.assign(new Error("synthetic disappearing entry"), { code: "ENOENT" });
    },
    statfsImpl: () => ({ bsize: 4096, bavail: PREVIEW_OPERATION.minimumFreeBytes + 1 }),
    requestStop: (reason, options) => owner.request(reason, options),
  });
  assert.equal(result.ok, false);
  assert.equal(result.facts.runnerOwnershipVerified, false);
  assert.equal(result.facts.sigtermSent, false);
  fs.writeFileSync(stat, original);
  assert.equal((await owner.request("cleanup_deadline")).sigtermSent, false);
  assert.deepEqual(signals, []);
});

test("the first runner stop survives a cleanup refusal but foreign and raw facts are refused", async t => {
  const f = makeProcFixture(t); const child = new EventEmitter(); child.pid = f.runnerPid;
  const sent = [];
  const owner = createOwnedRunnerStopOwner({ child, runId, procRoot: f.procRoot, expectedParentPid: 1,
    killImpl: (_pid, signal) => { sent.push(signal); child.signalCode = signal; } });
  assert.equal(await owner.observation(), null);
  await owner.request("browser_proc_entry_missing");
  await owner.request("controller_disconnect");
  assert.deepEqual(sent, ["SIGTERM"]);
  const observation = await owner.observation();
  assert.equal(observation.reason, "browser_proc_entry_missing");
  const terminal = buildPublicPreviewTerminal({
    operation: { runId, authorizationId: "authorization-hpreview-c3b-20261202T100000Z" },
    planSha256: "a".repeat(64), reviewSha256: "b".repeat(64), deliveryV6: true,
    flow: { failureCode: PREVIEW_OPERATION_FAILURE.CLEANUP }, closeout: null, previewReady: false, rootRemoved: false,
  });
  for (const bad of [{ ...observation, runId: "foreign" }, { ...observation, reason: "/private/secret" },
    { ...observation, argv: ["secret"] }]) {
    const root = makeTempRoot("navia-stop-observation-refusal-");
    t.after(() => removeTempRoot(root));
    assert.equal(publishPreviewOperationReceipts({ repositoryRoot: root, terminal, runnerStopObservation: bad })
      .runnerStopObservationPublished, false);
  }
  const root = makeTempRoot("navia-stop-observation-");
  t.after(() => removeTempRoot(root));
  const delivery = publishPreviewOperationReceipts({ repositoryRoot: root, terminal, runnerStopObservation: observation });
  assert.equal(delivery.runnerStopObservationPublished, true);
  const directory = path.dirname(path.join(root, previewTerminalPaths(runId).terminal));
  const bytes = fs.readFileSync(path.join(directory, "runner-stop-observation.json"));
  assert.deepEqual(JSON.parse(bytes), {
    schemaVersion: "navia-hpreview-runner-stop-observation/v1", planSha256: terminal.planSha256,
    terminalSha256: delivery.publishedTerminal.terminalSha256, ...observation,
  });
  assert.match(fs.readFileSync(path.join(directory, "RUNNER_STOP_OBSERVATION.sha256"), "utf8"),
    /^\w{64}  runner-stop-observation.json\n$/);
});

test("resource monitor terminates only a verified run-bound process group on reserve breach", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  fs.writeFileSync(path.join(fixture.procRoot, String(fixture.runnerPid), "task", String(fixture.runnerPid), "children"), "");
  const signals = [];
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    procRoot: fixture.procRoot, expectedParentPid: 1, statfsImpl: () => ({ bsize: 4096, bavail: 1024 }),
    killImpl: (pid, signal) => { signals.push([pid, signal]); child.signalCode = signal; child.emit("exit", null, signal); },
    sleep: async () => {}, now: () => 1_000 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "disk_reserve");
  assert.deepEqual(signals, [[-fixture.runnerPid, "SIGTERM"]]);
  assert.equal(result.facts.reserveBreached, true);
  assert.equal(result.facts.terminalObserved, true);
});

test("resource monitor polls the exact root filesystem every five seconds", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  fs.writeFileSync(path.join(fixture.procRoot, String(fixture.runnerPid), "task", String(fixture.runnerPid), "children"), "");
  const intervals = [];
  let samples = 0, clock = 0;
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    initialAvailableBytes: 12_000_000_000, procRoot: fixture.procRoot, expectedParentPid: 1,
    statfsImpl: filesystemPath => {
      assert.equal(filesystemPath, "/tmp/owned");
      samples += 1;
      return { bsize: 1, bavail: samples === 1 ? 12_000_000_000 : 8_000_000_000 };
    },
    killImpl: (pid, signal) => { assert.equal(pid, -fixture.runnerPid); child.signalCode = signal; child.emit("exit", null, signal); },
    sleep: async ms => { intervals.push(ms); clock += ms; }, now: () => clock });
  assert.deepEqual(intervals, [PREVIEW_OPERATION.resourcePollIntervalMs]);
  assert.equal(result.facts.checks, 2);
  assert.equal(result.facts.initialAvailableBytes, 12_000_000_000);
  assert.equal(result.facts.minimumAvailableBytes, 8_000_000_000);
  assert.equal(result.reason, "disk_reserve");
});

test("resource monitor honors the earlier absolute monotonic deadline", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  fs.writeFileSync(path.join(fixture.procRoot, String(fixture.runnerPid), "task", String(fixture.runnerPid), "children"), "");
  const signals = [];
  let monotonic = 100;
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    procRoot: fixture.procRoot, expectedParentPid: 1, intervalMs: 5, durationMs: 30_000,
    deadlineMonotonicMs: 105, monotonicNow: () => monotonic,
    statfsImpl: () => ({ bsize: 4096, bavail: 10_000_000_000 }),
    killImpl: (pid, signal) => {
      signals.push([pid, signal]); child.signalCode = signal; child.emit("exit", null, signal);
    }, sleep: async ms => { monotonic += ms; }, now: () => 1_000 });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "deadline");
  assert.equal(result.facts.deadlineExceeded, true);
  assert.deepEqual(signals, [[-fixture.runnerPid, "SIGTERM"]]);
});

test("resource monitor refuses to signal an unverified process group", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  const signals = [];
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    procRoot: fixture.procRoot, expectedParentPid: 1, statfsImpl: () => ({ bsize: 4096, bavail: 1024 }),
    readFileImpl: (file, encoding) => file.endsWith("/stat")
      ? `${fixture.runnerPid} (node) S 1 99 0 0\n` : fs.readFileSync(file, encoding),
    killImpl: (...args) => signals.push(args), sleep: async () => {}, now: () => 1_000 });
  assert.deepEqual(signals, []);
  assert.equal(result.ok, false);
  assert.equal(result.facts.runnerOwnershipVerified, false);
});

test("SIGKILL escalation is exact-group reverified and always prevents readiness", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  const signals = [];
  let clock = 1_000;
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    procRoot: fixture.procRoot, expectedParentPid: 1, statfsImpl: () => ({ bsize: 4096, bavail: 1024 }),
    killImpl: (pid, signal) => {
      signals.push([pid, signal]);
      if (signal === "SIGKILL") { child.signalCode = signal; child.emit("exit", null, signal); }
    }, sleep: async ms => { clock += ms; }, now: () => clock, graceMs: 500 });
  assert.deepEqual(signals, [[-fixture.runnerPid, "SIGTERM"], [-fixture.runnerPid, "SIGKILL"]]);
  assert.equal(result.ok, false);
  assert.equal(result.facts.sigkillSent, true);
  assert.equal(result.facts.terminalObserved, true);
});

test("process-group drift after SIGTERM prevents SIGKILL escalation", async (t) => {
  const fixture = makeProcFixture(t);
  const child = new EventEmitter(); child.pid = fixture.runnerPid;
  const signals = [];
  let clock = 0;
  const stat = path.join(fixture.procRoot, String(fixture.runnerPid), "stat");
  const result = await superviseRunnerResources({ child, operationRoot: "/tmp/owned", runId,
    procRoot: fixture.procRoot, expectedParentPid: 1,
    statfsImpl: () => ({ bsize: 1, bavail: 1 }),
    killImpl: (pid, signal) => {
      signals.push([pid, signal]);
      if (signal === "SIGTERM") fs.writeFileSync(stat, fs.readFileSync(stat, "utf8")
        .replace(` S 1 ${fixture.runnerPid} `, ` S 1 ${fixture.runnerPid + 1} `));
    },
    sleep: async ms => { clock += ms; }, now: () => clock, graceMs: 500 });
  assert.deepEqual(signals, [[-fixture.runnerPid, "SIGTERM"]]);
  assert.equal(result.reason, "runner_ownership_lost_after_sigterm");
  assert.equal(result.facts.sigkillSent, false);
});

test("deadline helper requires positive process-group ownership before signaling", () => {
  const killed = [], timers = [];
  const setTimeoutImpl = (fn, delay) => { const timer = { fn, delay, unref() {} }; timers.push(timer); return timer; };
  const child = new EventEmitter(); child.pid = 81234;
  scheduleOwnedRunnerDeadline(child, { durationMs: 10, graceMs: 5,
    verifyOwnedGroup: () => true,
    killImpl: (...args) => killed.push(args), setTimeoutImpl, clearTimeoutImpl: timer => { timer.cleared = true; } });
  child.emit("spawn"); timers[0].fn(); timers[1].fn();
  assert.deepEqual(killed, [[-81234, "SIGTERM"], [-81234, "SIGKILL"]]);
  const other = new EventEmitter(); other.pid = 81235;
  const otherTimers = [];
  scheduleOwnedRunnerDeadline(other, { durationMs: 10, graceMs: 5,
    verifyOwnedGroup: () => false,
    killImpl: (...args) => killed.push(args), setTimeoutImpl: (fn, delay) => {
      const timer = { fn, delay, unref() {} }; otherTimers.push(timer); return timer;
    }, clearTimeoutImpl: timer => { timer.cleared = true; } });
  other.emit("spawn"); other.emit("exit", 0, null); otherTimers[0].fn();
  assert.equal(killed.some(([pid]) => pid === -81235), false);
});

test("loss of either live preview half terminates the owned group and never returns intact", async () => {
  const child = new EventEmitter(); child.pid = 54321;
  const killed = [];
  const result = await monitorCompletePreviewWindow({ child, graceMs: 20, sleep: async () => {},
    runId, verifyOwnedGroup: () => true,
    readCloseout: () => ({ preview: { primaryFullReady: true, secondaryCoreReady: false,
      pairReady: false, completeMediaFeedbackReady: false } }),
    killImpl: (...args) => {
      killed.push(args);
      queueMicrotask(() => { child.signalCode = "SIGTERM"; child.emit("exit", null, "SIGTERM"); });
    } });
  assert.deepEqual(killed, [[-54321, "SIGTERM"]]);
  assert.deepEqual(result, { intact: false, exitObserved: true, ownershipVerified: true });
});

test("preview-window integrity monitoring returns a bounded negative when exit stays unobserved", async () => {
  const child = new EventEmitter(); child.pid = 54322;
  let clock = 0;
  const result = await monitorCompletePreviewWindow({ child, maximumWaitMs: 10, intervalMs: 5,
    now: () => clock, sleep: async ms => { clock += ms; }, verifyOwnedGroup: () => true,
    readCloseout: () => ({ preview: { primaryFullReady: true, secondaryCoreReady: true,
      pairReady: true, completeMediaFeedbackReady: true } }) });
  assert.deepEqual(result, { intact: false, exitObserved: false, ownershipVerified: false, deadlineExceeded: true });
});

test("closed preview uses historical readiness, not current window booleans", () => {
  const closeout = readyCloseout({ historical: true });
  assert.ok(previewReadinessDefects(closeout).includes("complete_preview_predicate_false"));
  assert.deepEqual(previewReadinessDefects(closeout, { historical: true }), []);
});

test("readiness monitor emits one sanitized readiness receipt", async () => {
  let emitted = 0;
  const result = await waitForPreviewReady({ root: "/unused", runId, child: new EventEmitter(),
    readCloseout: () => readyCloseout(), onReady: () => { emitted += 1; } });
  assert.equal(result.ready, true);
  assert.equal(result.provisional, true);
  assert.equal(result.stagePass, false);
  assert.equal(emitted, 1);
});

test("an exited runner cannot emit an in-window readiness signal", async () => {
  const child = new EventEmitter();
  child.exitCode = 1;
  let emitted = 0;
  const result = await waitForPreviewReady({ root: "/unused", runId, child,
    readCloseout: () => readyCloseout(), onReady: () => { emitted += 1; } });
  assert.equal(result.ready, false);
  assert.equal(emitted, 0);
});

test("a previously consumed source freeze is rejected after source edits", () => {
  const plan = JSON.parse(fs.readFileSync(fixturePlanPath, "utf8"));
  assert.deepEqual(validatePreviewSourceFreeze({ plan, repositoryRoot: process.cwd() }),
    { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE });
});

test("source pin count accepts r4's 23 pins and refuses a 24-pin overflow", () => {
  for (const count of [9, 22, 23]) assert.equal(validPreviewSourcePinCount(count), true);
  for (const count of [8, 24, 23.5, "23"]) assert.equal(validPreviewSourcePinCount(count), false);
});

test("a fresh reviewed 17-pin package binds the USER selection, C3 package and complete snapshot", (t) => {
  const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-current-freeze-"));
  t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
  const plan = JSON.parse(fs.readFileSync(
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v38-reviewed.json", "utf8"));
  const freezePath = plan.previewOperation.sourceBuildBinding.sourceReview;
  const originalFreeze = JSON.parse(fs.readFileSync(freezePath, "utf8"));
  const copyFile = relative => {
    const source = path.resolve(relative), target = path.join(repositoryRoot, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  };
  for (const relative of Object.keys(originalFreeze.sourcePins)) copyFile(relative);
  const extensionRoot = "apps/chrome-extension/chrome-mv3-unpacked";
  fs.cpSync(extensionRoot, path.join(repositoryRoot, extensionRoot), { recursive: true, errorOnExist: true });
  const contractRoot = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v4";
  fs.cpSync(contractRoot, path.join(repositoryRoot, contractRoot), { recursive: true, errorOnExist: true });
  copyFile(plan.previewOperation.userOperationSelection.path);

  const readyFreeze = structuredClone(originalFreeze);
  for (const relative of Object.keys(readyFreeze.sourcePins)) {
    readyFreeze.sourcePins[relative] = createHash("sha256").update(fs.readFileSync(relative)).digest("hex");
    copyFile(relative);
  }
  readyFreeze.status = "SOURCE_READY";
  readyFreeze.independent = true;
  readyFreeze.reviewerAgentId = "independent-test-reviewer";
  readyFreeze.independentReview.result = "SOURCE_READY";
  readyFreeze.independentReview.reviewerAgentId = readyFreeze.reviewerAgentId;
  const freezeBytes = `${JSON.stringify(readyFreeze, null, 2)}\n`;
  const targetFreeze = path.join(repositoryRoot, freezePath);
  fs.mkdirSync(path.dirname(targetFreeze), { recursive: true });
  fs.writeFileSync(targetFreeze, freezeBytes);
  plan.previewOperation.sourceBuildBinding.sourceReviewSha256 = createHash("sha256").update(freezeBytes).digest("hex");

  const frozen = validatePreviewSourceFreeze({ plan, repositoryRoot });
  assert.equal(frozen.ok, true, JSON.stringify(frozen));
  assert.equal(frozen.sourcePinCount, 17);
  assert.deepEqual(frozen.operationAuthority, plan.previewOperation.userOperationSelection);
  assert.equal(Object.keys(frozen.contractSnapshotPins).length, 19);

  const entries = new Map();
  for (const relative of [
    ...Object.keys(frozen.sourcePins), ...Object.keys(frozen.contractSnapshotPins),
  ]) {
    const bytes = fs.readFileSync(path.join(repositoryRoot, relative));
    entries.set(relative, { relative, sha256: createHash("sha256").update(bytes).digest("hex"), byteCount: bytes.length });
  }
  const visitBuild = directory => {
    for (const name of fs.readdirSync(path.join(repositoryRoot, directory)).sort()) {
      const relative = `${directory}/${name}`;
      const absolute = path.join(repositoryRoot, relative);
      const stat = fs.lstatSync(absolute);
      if (stat.isDirectory()) visitBuild(relative);
      else {
        const bytes = fs.readFileSync(absolute);
        entries.set(relative, { relative, sha256: createHash("sha256").update(bytes).digest("hex"), byteCount: bytes.length });
      }
    }
  };
  visitBuild(extensionRoot);
  const snapshot = validatePreviewSnapshotPins({ sourcePins: frozen.sourcePins,
    extensionBuild: frozen.extensionBuild, approvedContractFiles: frozen.contractSnapshotPins,
    manifest: { files: [...entries.values()] } });
  assert.equal(snapshot.ok, true, JSON.stringify(snapshot));
  assert.equal(snapshot.contractFileCount, 19);
  assert.equal(snapshot.extensionFileCount, 99);

  const testPin = "apps/chrome-extension/src/modules/media_companion/tests/MediaJumpbackController.test.ts";
  fs.writeFileSync(path.join(repositoryRoot, testPin), "changed after freeze");
  assert.deepEqual(validatePreviewSourceFreeze({ plan, repositoryRoot }),
    { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE },
  "source-frozen test bytes must remain bound even though they are omitted from the runtime snapshot");
});

test("a fresh v5 freeze requires its exact scope package, two authorities, and a full snapshot", (t) => {
  const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-v5-freeze-"));
  t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
  const plan = JSON.parse(fs.readFileSync(
    "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v38-reviewed.json", "utf8"));
  const sourceReviewPath = plan.previewOperation.sourceBuildBinding.sourceReview;
  const originalFreeze = JSON.parse(fs.readFileSync(sourceReviewPath, "utf8"));
  const copyFile = relative => {
    const source = path.resolve(relative), target = path.join(repositoryRoot, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
  };
  for (const relative of Object.keys(originalFreeze.sourcePins)) copyFile(relative);
  const extensionRoot = "apps/chrome-extension/chrome-mv3-unpacked";
  fs.cpSync(extensionRoot, path.join(repositoryRoot, extensionRoot), { recursive: true, errorOnExist: true });
  const contractRoot = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v5";
  fs.cpSync(contractRoot, path.join(repositoryRoot, contractRoot), { recursive: true, errorOnExist: true });
  for (const relative of [
    "docs/active/project/design/gc-stage-c-visual-workspace/242-v5-user-scope-approval-2026-12-03.md",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json",
    "docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-core-route-A.md",
  ]) copyFile(relative);

  const freezeBytes = fs.readFileSync(`${contractRoot}/freeze.json`);
  const manifestBytes = fs.readFileSync(`${contractRoot}/PAYLOAD_MANIFEST.sha256`);
  const scopeBytes = fs.readFileSync(`${contractRoot}/operation-scope.json`);
  const approvedContract = {
    root: contractRoot,
    freezePath: `${contractRoot}/freeze.json`,
    freezeSha256: createHash("sha256").update(freezeBytes).digest("hex"),
    manifestPath: `${contractRoot}/PAYLOAD_MANIFEST.sha256`,
    manifestSha256: createHash("sha256").update(manifestBytes).digest("hex"),
    status: "approved", implementationAllowed: true, visibleActionAllowed: true,
    semanticReviewAllowed: false, fullGatesAllowed: false,
    operationScopePath: `${contractRoot}/operation-scope.json`,
    operationScopeSha256: createHash("sha256").update(scopeBytes).digest("hex"),
  };
  const readyFreeze = structuredClone(originalFreeze);
  readyFreeze.approvedContracts = [approvedContract];
  readyFreeze.sourcePins[`${contractRoot}/freeze.json`] = approvedContract.freezeSha256;
  readyFreeze.sourcePins[`${contractRoot}/PAYLOAD_MANIFEST.sha256`] = approvedContract.manifestSha256;
  const extraPinCount = 23 - Object.keys(readyFreeze.sourcePins).length;
  const extraPins = Array.from({ length: extraPinCount }, (_, index) => `test-fixtures/source-pin-${index + 1}.txt`);
  for (const [index, relative] of extraPins.entries()) {
    const target = path.join(repositoryRoot, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, `synthetic source pin ${index + 1}\n`);
    readyFreeze.sourcePins[relative] = createHash("sha256").update(fs.readFileSync(target)).digest("hex");
  }
  readyFreeze.pinCount = Object.keys(readyFreeze.sourcePins).length;
  plan.previewOperation.sourceBuildBinding.sourcePinCount = readyFreeze.pinCount;
  for (const relative of Object.keys(readyFreeze.sourcePins)) {
    const isolated = path.join(repositoryRoot, relative);
    const source = fs.existsSync(isolated) ? isolated : path.resolve(relative);
    readyFreeze.sourcePins[relative] = createHash("sha256").update(fs.readFileSync(source)).digest("hex");
    if (!fs.existsSync(isolated)) copyFile(relative);
  }
  readyFreeze.status = "SOURCE_READY";
  readyFreeze.independent = true;
  readyFreeze.reviewerAgentId = "independent-v5-source-reviewer";
  readyFreeze.independentReview.result = "SOURCE_READY";
  readyFreeze.independentReview.reviewerAgentId = readyFreeze.reviewerAgentId;
  const sourceFreezeBytes = Buffer.from(`${JSON.stringify(readyFreeze, null, 2)}\n`);
  const sourceFreezeTarget = path.join(repositoryRoot, sourceReviewPath);
  fs.mkdirSync(path.dirname(sourceFreezeTarget), { recursive: true });
  fs.writeFileSync(sourceFreezeTarget, sourceFreezeBytes);
  plan.previewOperation.sourceBuildBinding.sourceReviewSha256 = createHash("sha256").update(sourceFreezeBytes).digest("hex");
  plan.previewOperation.sourceBuildBinding.approvedContracts = [approvedContract];

  assert.equal(readyFreeze.sourcePins && Object.keys(readyFreeze.sourcePins).length,
    plan.previewOperation.sourceBuildBinding.sourcePinCount);
  assert.deepEqual(readyFreeze.approvedContracts, plan.previewOperation.sourceBuildBinding.approvedContracts);
  assert.deepEqual(readyFreeze.operationAuthority, plan.previewOperation.userOperationSelection);
  assert.equal(readyFreeze.schemaVersion, "navia-preview-package-source-freeze/v1");
  assert.equal(readyFreeze.independent, true);
  assert.equal(readyFreeze.qaSourceReady, true);
  assert.equal(readyFreeze.mediaSourceReady, true);
  assert.equal(readyFreeze.independentReview.result, "SOURCE_READY");
  assert.equal(readyFreeze.independentReview.reviewerAgentId, readyFreeze.reviewerAgentId);
  assert.equal(readyFreeze.independentReview.liveActions, false);
  assert.equal(readyFreeze.independentReview.stagePass, false);
  assert.equal(readyFreeze.fullQualificationPassed, false);
  assert.equal(readyFreeze.realModelOrBrowserPreviewPassed, false);
  assert.equal(readyFreeze.stagePass, false);
  assert.equal(validateC3BoundedOperationScope({
    scope: JSON.parse(scopeBytes.toString("utf8")),
    approvalRecordBytes: fs.readFileSync(path.join(repositoryRoot,
      "docs/active/project/design/gc-stage-c-visual-workspace/242-v5-user-scope-approval-2026-12-03.md")),
    order5SelectionBytes: fs.readFileSync(path.join(repositoryRoot,
      "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json")),
    order6RouteBytes: fs.readFileSync(path.join(repositoryRoot,
      "docs/active/project/design/gc-stage-c-visual-workspace/242-sequential-core-route-A.md")),
  }), true);
  const order5Selection = JSON.parse(fs.readFileSync(path.join(repositoryRoot,
    "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json"), "utf8"));
  assert.equal(readyFreeze.operationAuthority.path, "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json");
  assert.equal(readyFreeze.operationAuthority.sha256, createHash("sha256").update(fs.readFileSync(path.join(repositoryRoot,
    "docs/active/project/design/gc-stage-c-visual-workspace/242-full-c3-option-B-user-selection-2026-11-30.json"))).digest("hex"));
  assert.equal(order5Selection.schemaVersion, "navia-user-material-selection/v1");
  assert.equal(order5Selection.decision, readyFreeze.operationAuthority.decision);
  assert.equal(order5Selection.graphCompletionsMaximum, readyFreeze.operationAuthority.graphCompletionsMaximum);
  assert.equal(order5Selection.sharedSynthesisFamilyRequestsMaximum, readyFreeze.operationAuthority.sharedSynthesisFamilyRequestsMaximum);
  assert.equal(order5Selection.automaticRetries, readyFreeze.operationAuthority.automaticRetries);
  assert.equal(order5Selection.transportRetries, readyFreeze.operationAuthority.transportRetries);
  assert.equal(order5Selection.source.order, readyFreeze.operationAuthority.source.order);
  assert.equal(order5Selection.source.bvid, readyFreeze.operationAuthority.source.bvid);
  assert.equal(order5Selection.appliesTo, readyFreeze.operationAuthority.appliesTo);
  assert.equal(order5Selection.failurePolicy, readyFreeze.operationAuthority.failurePolicy);
  assert.equal(contractPermissionBindingIsValid({ contract: approvedContract,
    contractFreeze: JSON.parse(freezeBytes.toString("utf8")),
    contractReview: JSON.parse(fs.readFileSync(`${contractRoot}/independent-review.json`, "utf8")),
    contractReviewSha256: JSON.parse(fs.readFileSync(`${contractRoot}/freeze.json`, "utf8"))
      .approval.independentReviewSha256,
    operationScopeValid: true }), true);
  for (const [relative, expectedSha] of Object.entries(readyFreeze.sourcePins)) {
    const absolute = resolveRepositoryFile(repositoryRoot, relative);
    assert.ok(absolute, `source pin path missing: ${relative}`);
    assert.equal(createHash("sha256").update(fs.readFileSync(absolute)).digest("hex"), expectedSha,
      `source pin drift: ${relative}`);
  }
  const freezeDocument = JSON.parse(freezeBytes.toString("utf8"));
  const manifestRows = fs.readFileSync(path.join(repositoryRoot,
    `${contractRoot}/PAYLOAD_MANIFEST.sha256`), "utf8").trimEnd().split("\n");
  const contractRows = new Map(manifestRows.map(line => {
    const match = /^([0-9a-f]{64})  ([A-Za-z0-9._-]+)$/.exec(line);
    assert.ok(match, `invalid package manifest row: ${line}`);
    return [match[2], match[1]];
  }));
  assert.equal(freezeDocument.status, "approved");
  assert.equal(freezeDocument.payloads.length, contractRows.size - 1);
  assert.equal(freezeDocument.payloads.every(item => contractRows.get(item.file) === item.sha256), true);
  const extensionEntries = [];
  const inspectExtension = directory => {
    for (const name of fs.readdirSync(path.join(repositoryRoot, directory)).sort()) {
      const relative = `${directory}/${name}`;
      const absolute = path.join(repositoryRoot, relative);
      const stat = fs.lstatSync(absolute);
      if (stat.isDirectory()) inspectExtension(relative);
      else {
        const bytes = fs.readFileSync(absolute);
        extensionEntries.push({ relative, line: `${relative}\t${createHash("sha256").update(bytes).digest("hex")}\t${bytes.length}` });
      }
    }
  };
  inspectExtension(extensionRoot);
  extensionEntries.sort((left, right) => left.relative.localeCompare(right.relative));
  assert.equal(extensionEntries.length, plan.previewOperation.sourceBuildBinding.extensionFileCount);
  assert.equal(createHash("sha256").update(extensionEntries.map(entry => entry.line).join("\n")).digest("hex"),
    plan.previewOperation.sourceBuildBinding.extensionManifestSha256);

  const frozen = validatePreviewSourceFreeze({ plan, repositoryRoot });
  assert.equal(frozen.ok, true, JSON.stringify(frozen));
  assert.equal(frozen.sourcePinCount, 23);
  assert.equal(frozen.operationAuthority.decision, "B_single_fresh_order5_full_C3");
  assert.equal(frozen.approvedContracts[0].visibleActionAllowed, true);
  assert.equal(Object.keys(frozen.contractSnapshotPins).length, 20);

  const entries = new Map();
  for (const relative of [...Object.keys(frozen.sourcePins), ...Object.keys(frozen.contractSnapshotPins)]) {
    const bytes = fs.readFileSync(path.join(repositoryRoot, relative));
    entries.set(relative, { relative, sha256: createHash("sha256").update(bytes).digest("hex"), byteCount: bytes.length });
  }
  const visitBuild = directory => {
    for (const name of fs.readdirSync(path.join(repositoryRoot, directory)).sort()) {
      const relative = `${directory}/${name}`;
      const absolute = path.join(repositoryRoot, relative);
      const stat = fs.lstatSync(absolute);
      if (stat.isDirectory()) visitBuild(relative);
      else {
        const bytes = fs.readFileSync(absolute);
        entries.set(relative, { relative, sha256: createHash("sha256").update(bytes).digest("hex"), byteCount: bytes.length });
      }
    }
  };
  visitBuild(extensionRoot);
  const snapshot = validatePreviewSnapshotPins({ sourcePins: frozen.sourcePins,
    extensionBuild: frozen.extensionBuild, approvedContractFiles: frozen.contractSnapshotPins,
    manifest: { files: [...entries.values()] } });
  assert.equal(snapshot.ok, true, JSON.stringify(snapshot));
  assert.equal(snapshot.contractFileCount, 20);
  assert.equal(snapshot.extensionFileCount, 99);

  const overflowFreeze = structuredClone(readyFreeze);
  const overflowPin = "test-fixtures/source-pin-24.txt";
  const overflowFile = path.join(repositoryRoot, overflowPin);
  fs.writeFileSync(overflowFile, "synthetic overflow pin\n");
  overflowFreeze.sourcePins[overflowPin] = createHash("sha256").update(fs.readFileSync(overflowFile)).digest("hex");
  overflowFreeze.pinCount = 24;
  const overflowBytes = `${JSON.stringify(overflowFreeze, null, 2)}\n`;
  fs.writeFileSync(sourceFreezeTarget, overflowBytes);
  plan.previewOperation.sourceBuildBinding.sourcePinCount = 24;
  plan.previewOperation.sourceBuildBinding.sourceReviewSha256 = createHash("sha256").update(overflowBytes).digest("hex");
  assert.deepEqual(validatePreviewSourceFreeze({ plan, repositoryRoot }),
    { ok: false, code: PREVIEW_OPERATION_FAILURE.SOURCE_FREEZE });
});

test("source freeze path resolver rejects traversal and ancestor symlinks", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-source-path-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-source-outside-"));
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); });
  fs.mkdirSync(path.join(outside, "nested"));
  fs.writeFileSync(path.join(outside, "nested", "source.json"), "{}\n");
  fs.mkdirSync(path.join(root, "docs"));
  fs.symlinkSync(outside, path.join(root, "docs", "linked"), "dir");
  assert.equal(resolveRepositoryFile(root, "docs/linked/nested/source.json"), null);
  assert.equal(resolveRepositoryFile(root, "../outside/source.json"), null);
  fs.mkdirSync(path.join(root, "docs", "local"));
  fs.writeFileSync(path.join(root, "docs", "local", "source.json"), "{}\n");
  assert.equal(resolveRepositoryFile(root, "docs/local/source.json"), path.join(root, "docs/local/source.json"));
});

test("source freeze path accepts date-versioned records only inside the governed directory", () => {
  assert.equal(isPreviewSourceReviewPath("docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03.json"), true);
  assert.equal(isPreviewSourceReviewPath("docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r2.json"), true);
  assert.equal(isPreviewSourceReviewPath("docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r0.json"), false);
  assert.equal(isPreviewSourceReviewPath("docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-r02.json"), false);
  assert.equal(isPreviewSourceReviewPath("docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-12-03-extra.json"), false);
  assert.equal(isPreviewSourceReviewPath("docs/active/project/design/other/242-preview-package-source-freeze-2026-12-03.json"), false);
  assert.equal(isPreviewSourceReviewPath("../242-preview-package-source-freeze-2026-12-03.json"), false);
});

test("sealed candidate manifest must preserve every independently frozen source pin", () => {
  const sourcePins = { "src/a.mjs": "a".repeat(64), "src/b.mjs": "b".repeat(64) };
  const buildPrefix = "apps/chrome-extension/chrome-mv3-unpacked/";
  const buildEntries = [
    { relative: `${buildPrefix}background.js`, sha256: "d".repeat(64), byteCount: 4 },
    { relative: `${buildPrefix}sidepanel.js`, sha256: "e".repeat(64), byteCount: 5 },
  ];
  const buildDigest = createHash("sha256").update(buildEntries
    .map(entry => `${entry.relative}\t${entry.sha256}\t${entry.byteCount}`)
    .join("\n")).digest("hex");
  const extensionBuild = { fileCount: 2, manifestSha256: buildDigest,
    backgroundJsSha256: "d".repeat(64) };
  const contractRoot = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v4/";
  const approvedContractFiles = {
    [`${contractRoot}freeze.json`]: "f".repeat(64),
    [`${contractRoot}PAYLOAD_MANIFEST.sha256`]: "1".repeat(64),
  };
  const manifest = { files: [
    { relative: "src/a.mjs", sha256: sourcePins["src/a.mjs"], byteCount: 1 },
    { relative: "src/b.mjs", sha256: sourcePins["src/b.mjs"], byteCount: 1 },
    { relative: "src/extra.mjs", sha256: "c".repeat(64), byteCount: 1 },
    ...buildEntries,
    ...Object.entries(approvedContractFiles).map(([relative, digest]) => ({
      relative, sha256: digest, byteCount: 10,
    })),
  ] };
  assert.deepEqual(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles, manifest }),
    { ok: true, code: null, sourcePinCount: 2, extensionFileCount: 2, contractFileCount: 2 });
  assert.equal(validatePreviewSnapshotPins({ sourcePins,
    extensionBuild, approvedContractFiles, manifest: { files: manifest.files.slice(1) } }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles,
    manifest: { files: [...manifest.files, manifest.files[0]] } }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles,
    manifest: { files: manifest.files.map((entry, index) => index === 0
      ? { ...entry, sha256: "0".repeat(64) } : entry) } }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild: { ...extensionBuild,
    manifestSha256: "0".repeat(64) }, approvedContractFiles, manifest }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild: { ...extensionBuild,
    fileCount: 3 }, approvedContractFiles, manifest }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild: { ...extensionBuild,
    backgroundJsSha256: "0".repeat(64) }, approvedContractFiles, manifest }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles,
    manifest: { files: manifest.files.map(entry => entry.relative.endsWith("sidepanel.js")
      ? { ...entry, byteCount: entry.byteCount + 1 } : entry) } }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles,
    manifest: { files: manifest.files.filter(entry => !entry.relative.endsWith("freeze.json")) } }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles,
    manifest: { files: [...manifest.files, { relative: `${contractRoot}surprise.md`, sha256: "8".repeat(64), byteCount: 1 }] } }).ok, false);
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles,
    manifest: { files: manifest.files.map(entry => entry.relative.endsWith("PAYLOAD_MANIFEST.sha256")
      ? { ...entry, sha256: "0".repeat(64) } : entry) } }).ok, false);
});

test("source-frozen test-only pins may be absent from the production execution snapshot", () => {
  const buildPrefix = "apps/chrome-extension/chrome-mv3-unpacked/";
  const buildEntries = [
    { relative: `${buildPrefix}background.js`, sha256: "d".repeat(64), byteCount: 4 },
    { relative: `${buildPrefix}sidepanel.js`, sha256: "e".repeat(64), byteCount: 5 },
  ];
  const buildDigest = createHash("sha256").update(buildEntries
    .map(entry => `${entry.relative}\t${entry.sha256}\t${entry.byteCount}`)
    .join("\n")).digest("hex");
  const extensionBuild = { fileCount: 2, manifestSha256: buildDigest,
    backgroundJsSha256: "d".repeat(64) };
  const contractRoot = "docs/active/project/contracts/gc-c3-concept-graph-scoped-v5/";
  const approvedContractFiles = {
    [`${contractRoot}freeze.json`]: "f".repeat(64),
    [`${contractRoot}PAYLOAD_MANIFEST.sha256`]: "1".repeat(64),
  };
  const testPin = "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs";
  const sourcePins = {
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs": "a".repeat(64),
    [testPin]: "b".repeat(64),
  };
  const manifest = { files: [
    { relative: "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
      sha256: sourcePins["scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"], byteCount: 10 },
    ...buildEntries,
    ...Object.entries(approvedContractFiles).map(([relative, sha256]) => ({ relative, sha256, byteCount: 10 })),
  ] };
  const missingProductionManifest = { files: manifest.files.filter(entry =>
    entry.relative !== "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs") };
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles,
    manifest: missingProductionManifest }).ok, false,
    "a missing production source pin must still fail");

  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles, manifest }).ok, true);

  const appTestPin = "apps/chrome-extension/src/modules/media_companion/tests/MediaJumpbackController.test.ts";
  assert.equal(validatePreviewSnapshotPins({ sourcePins: {
    "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs": "a".repeat(64),
    [appTestPin]: "c".repeat(64),
  },
    extensionBuild, approvedContractFiles, manifest }).ok, true,
  "the second exact frozen test root may also be absent from the production snapshot");

  manifest.files.push({ relative: testPin, sha256: "0".repeat(64), byteCount: 20 });
  assert.equal(validatePreviewSnapshotPins({ sourcePins, extensionBuild, approvedContractFiles, manifest }).ok, false,
    "an excluded test pin that is present must still match its frozen digest");

  for (const invalidPath of [
    "/tmp/test/payload.mjs",
    "../test/payload.mjs",
    "src/../test/payload.mjs",
    "src/./test/payload.mjs",
    "src//test/payload.mjs",
    "src/\0/test/payload.mjs",
    "scripts\\test\\payload.mjs",
    "C:/repo/test/payload.mjs",
  ]) {
    assert.equal(validatePreviewSnapshotPins({ sourcePins: { [invalidPath]: "b".repeat(64) },
      extensionBuild, approvedContractFiles, manifest: { files: manifest.files.filter(entry => entry.relative !== testPin) } }).ok,
    false, `non-canonical path must not be treated as an excluded test pin: ${invalidPath}`);
  }
  assert.equal(validatePreviewSnapshotPins({ sourcePins: { "src/test/payload.mjs": "b".repeat(64) },
    extensionBuild, approvedContractFiles, manifest }).ok, false,
  "a lookalike test directory outside the frozen test roots must not be exempt");
});

test("Playwright headed Chrome executable is identity-bound separately from toolchain headless_shell", () => {
  const browserPath = path.join(os.homedir(), ".cache/ms-playwright/chromium-1228/chrome-linux64/chrome");
  const plan = JSON.parse(fs.readFileSync(fixturePlanPath, "utf8"));
  plan.previewOperation.browserIdentity = {
    source: "existing_playwright_cache_chromium-1228",
    transportClass: "linux_playwright",
    headless: false,
    playwrightVersion: PREVIEW_OPERATION.playwrightVersion,
    executableBasename: "chrome",
    executableBytes: PREVIEW_OPERATION.browserExecutableBytes,
    executableSha256: PREVIEW_OPERATION.browserExecutableSha256,
  };
  const identity = validatePlaywrightBrowserIdentity({ repositoryRoot: process.cwd(), plan,
    environment: { NAVIA_BROWSER_EXECUTABLE: browserPath } });
  assert.equal(identity.ok, true);
  assert.equal(identity.basename, "chrome");
  assert.equal(identity.bytes, PREVIEW_OPERATION.browserExecutableBytes);
  assert.equal(identity.sha256, PREVIEW_OPERATION.browserExecutableSha256);
  assert.equal(Object.hasOwn(identity, "headlessShell"), false);
  assert.equal(validatePlaywrightBrowserIdentity({ repositoryRoot: process.cwd(), plan,
    environment: {} }).ok, false, "the plan cannot silently fall back to Playwright's missing default browser");
});

test("public terminal rejects path leakage and ready claims without known ledger totals", () => {
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout: null, previewReady: false, ledger: null, rootRemoved: false,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  record.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.equal(validatePublicPreviewTerminal(record), true);
  record.privateRoot = "/tmp/private";
  assert.equal(validatePublicPreviewTerminal(record), false);
});

test("public terminal retains only the sanitized task-bound source refusal for future attribution", () => {
  const closeout = readyCloseout();
  closeout.machine.sourceProducerDiagnostic.stages.pending_proof = {
    outcome: "refused", refusal: "pending_proof_observation_absent",
  };
  closeout.primaryProof.sourceQualified = false;
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout, previewReady: false, ledger: null, rootRemoved: true,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  record.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.equal(record.schemaVersion, "navia-hpreview-bounded-terminal/v5");
  assert.equal(record.primarySourceAttribution.qualified, false);
  assert.equal(record.primarySourceAttribution.diagnostic.stages.pending_proof.refusal,
    "pending_proof_observation_absent");
  assert.equal(Object.hasOwn(record.primarySourceAttribution.diagnostic, "rawException"), false);
  assert.equal(validatePublicPreviewTerminal(record), true);

  const leaked = structuredClone(record);
  leaked.primarySourceAttribution.diagnostic.rawException = "Bearer synthetic-secret /private/path";
  assert.equal(validatePublicPreviewTerminal(leaked), false);
  const mismatch = structuredClone(record);
  mismatch.primarySourceAttribution.qualified = true;
  assert.equal(validatePublicPreviewTerminal(mismatch), false);
  const missing = structuredClone(record);
  missing.primarySourceAttribution.diagnostic.stages.pending_proof = { outcome: "reached", refusal: "none" };
  assert.equal(validatePublicPreviewTerminal(missing), false);
});

for (const refusal of ["mapping_cache_binding_failed", "mapping_proof_failed", "mapping_proof_time_exhausted",
  "mapping_proof_size_exhausted", "mapping_proof_invalid_state"]) {
test(`public terminal keeps mapping refusal ${refusal} alongside a separate browser observation stop`, () => {
  const closeout = readyCloseout();
  closeout.machine.sourceProducerDiagnostic.stages.mapping_finalization = {
    outcome: "refused", refusal,
  };
  closeout.primaryProof.sourceQualified = false;
  const failureCode = PREVIEW_OPERATION_FAILURE.BROWSER_OBSERVATION_UNAVAILABLE;
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false, failureCode },
    closeout, previewReady: false, ledger: null, rootRemoved: true, finishedAtUtc: "2026-12-02T07:00:00Z" });
  assert.equal(record.failureCode, failureCode);
  assert.equal(record.primarySourceAttribution.qualified, false);
  assert.equal(record.primarySourceAttribution.diagnostic.stages.mapping_finalization.refusal, refusal);
  assert.equal(validatePublicPreviewTerminal(record), true);
  record.primarySourceAttribution.diagnostic.stages.mapping_finalization.refusal = "mapping_proof_forged";
  assert.equal(validatePublicPreviewTerminal(record), false);
});
}

test("public terminal preserves only the closed graph failure category and cleanup state", () => {
  const closeout = readyCloseout();
  closeout.preview.graphTerminal = "failed";
  closeout.preview.graphFailureCode = "CONCEPT_GRAPH_INVALID";
  closeout.preview.graphCleanupState = "complete";
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout, previewReady: false, ledger: null, rootRemoved: true,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  record.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.deepEqual(record.graphOutcome, { terminal: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" });
  assert.equal(validatePublicPreviewTerminal(record), true);
  const leaked = structuredClone(record);
  leaked.graphOutcome.failureCode = "Bearer /private/path";
  assert.equal(validatePublicPreviewTerminal(leaked), false);
  const contradictoryPublished = structuredClone(record);
  contradictoryPublished.graphOutcome.terminal = "published";
  contradictoryPublished.graphOutcome.failureCode = "CONCEPT_GRAPH_INVALID";
  assert.equal(validatePublicPreviewTerminal(contradictoryPublished), false);
  const failedWithoutCode = structuredClone(record);
  failedWithoutCode.graphOutcome.terminal = "failed";
  failedWithoutCode.graphOutcome.failureCode = null;
  assert.equal(validatePublicPreviewTerminal(failedWithoutCode), false);
  const cancelledWithCode = structuredClone(record);
  cancelledWithCode.graphOutcome.terminal = "cancelled";
  cancelledWithCode.graphOutcome.failureCode = "CONCEPT_GRAPH_INVALID";
  assert.equal(validatePublicPreviewTerminal(cancelledWithCode), false);
  const legacyV2 = structuredClone(record);
  legacyV2.schemaVersion = "navia-hpreview-bounded-terminal/v2";
  delete legacyV2.graphOutcome;
  delete legacyV2.toolIdentityDiagnostics;
  delete legacyV2.permissionFieldDiagnostics;
  assert.equal(validatePublicPreviewTerminal(legacyV2), true);
  const legacyV3 = structuredClone(record);
  legacyV3.schemaVersion = "navia-hpreview-bounded-terminal/v3";
  delete legacyV3.toolIdentityDiagnostics;
  delete legacyV3.permissionFieldDiagnostics;
  assert.equal(validatePublicPreviewTerminal(legacyV3), true);
  const legacyV4 = structuredClone(record);
  legacyV4.schemaVersion = "navia-hpreview-bounded-terminal/v4";
  delete legacyV4.permissionFieldDiagnostics;
  assert.equal(validatePublicPreviewTerminal(legacyV4), true);
  const legacyV1 = structuredClone(record);
  legacyV1.schemaVersion = "navia-hpreview-bounded-terminal/v1";
  delete legacyV1.permissionFieldDiagnostics;
  delete legacyV1.toolIdentityDiagnostics;
  delete legacyV1.primarySourceAttribution;
  delete legacyV1.graphOutcome;
  assert.equal(validatePublicPreviewTerminal(legacyV1), true);
  const forgedReady = structuredClone(record);
  forgedReady.previewReadyObserved = true;
  assert.equal(validatePublicPreviewTerminal(forgedReady), false);
});

test("public terminal carries only closed tool identity field facts", () => {
  const closeout = readyCloseout();
  closeout.toolIdentityDiagnostics = [
    { field: "node", outcome: "mismatch" }, { field: "python", outcome: "match" },
  ];
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout, previewReady: false, ledger: null, rootRemoved: true,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  record.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.deepEqual(record.toolIdentityDiagnostics, [
    { field: "node", outcome: "mismatch" }, { field: "python", outcome: "match" },
  ]);
  assert.equal(validatePublicPreviewTerminal(record), true);
  for (const mutate of [
    (value) => value.toolIdentityDiagnostics[0].path = "/private/tool",
    (value) => value.toolIdentityDiagnostics[0].outcome = "secret",
    (value) => value.toolIdentityDiagnostics.push({ field: "node", outcome: "match" }),
    (value) => value.toolIdentityDiagnostics.push({ field: "providerKey", outcome: "match" }),
    (value) => value.toolIdentityDiagnostics.push(null),
  ]) {
    const invalid = structuredClone(record);
    mutate(invalid);
    assert.doesNotThrow(() => assert.equal(validatePublicPreviewTerminal(invalid), false));
  }
});

test("owned machine receipt facts and seek refusal flow through the production reader into the public terminal", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-tool-identity-chain-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const evidence = path.join(root, "evidence/bvid-5-BV1HTbi6LERi");
  fs.mkdirSync(evidence, { recursive: true });
  const closeout = readyCloseout();
  const taskId = closeout.preview.views[0].taskId;
  fs.writeFileSync(path.join(evidence, "b5-source-receipt.json"), JSON.stringify({
    schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, order: 5,
    bvid: PREVIEW_OPERATION.order5.bvid, registrySha256: ACTIVE_REGISTRY_SHA256,
    taskId, sourceIdentity: `portal:bilibili:${PREVIEW_OPERATION.order5.bvid}:unit:part`,
    disposition: "failed", failureCode: "B6_PREVIEW_SEEK_BLOCKED_OBSERVATION",
    provider: { attempted: { attemptCount: 2, requestCount: 3 } },
    executionClosure: { toolIdentityDiagnostics: [{ field: "node", outcome: "mismatch" }] },
    stageADiagnostic: { permissionFieldDiagnostics: [
      { field: "permissionNamed", outcome: "match" },
      { field: "permissionHost", outcome: "mismatch" },
    ] },
  }));
  const observed = readPreviewCloseout({ root, runId });
  closeout.machine = observed.machine;
  closeout.toolIdentityDiagnostics = observed.toolIdentityDiagnostics;
  closeout.primaryProof.sourceQualified = false;
  const terminal = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout, previewReady: false, ledger: null, rootRemoved: true,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  terminal.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.deepEqual(terminal.toolIdentityDiagnostics, [{ field: "node", outcome: "mismatch" }]);
  assert.deepEqual(terminal.permissionFieldDiagnostics, [
    { field: "permissionNamed", outcome: "match" },
    { field: "permissionHost", outcome: "mismatch" },
  ]);
  assert.equal(validatePublicPreviewTerminal(terminal), true);
  assert.equal(terminal.sources[0].failureCode, "B6_PREVIEW_SEEK_BLOCKED_OBSERVATION");
  const foreign = structuredClone(terminal);
  foreign.sources[0].failureCode = "B6_PREVIEW_SEEK_BLOCKED_private_url";
  assert.equal(validatePublicPreviewTerminal(foreign), false);
  assert.equal(JSON.stringify(terminal).includes(taskId), false);
});

test("a real runner process carries one permission mismatch through receipt to validated terminal", async (t) => {
  const source = FROZEN_SIX[4];
  const sourceIdentity = `portal:bilibili:${source.bvid}:unit:part`;
  const testRunId = "gc-b6b-20261204T121500Z";
  const testAuthorizationId = "authorization-hpreview-c3b-20261204T121500Z";
  const operationRoot = makeTempRoot("navia-permission-chain-operation-");
  const evidenceRoot = path.join(operationRoot, "evidence");
  const stageRoot = makeTempRoot("navia-permission-chain-stage-");
  const mediaTaskRoot = makeTempRoot("navia-permission-chain-media-");
  t.after(() => {
    for (const root of [operationRoot, stageRoot, mediaTaskRoot]) removeTempRoot(root);
  });

  const dbPath = path.join(mediaTaskRoot, "runtime.sqlite3");
  fs.writeFileSync(dbPath, "");
  const sql = [
    "CREATE TABLE media_source_authority(task_id TEXT, source_identity TEXT, state TEXT, consent_policy_id TEXT, updated_at TEXT);",
    `INSERT INTO media_source_authority VALUES('${TASK_ID}', '${sourceIdentity}', 'active', 'bilibili-media-consent/v1', '2026-12-04T00:00:00Z');`,
    "CREATE TABLE media_tasks(task_id TEXT, state TEXT, revision INTEGER);",
    `INSERT INTO media_tasks VALUES('${TASK_ID}', 'ready', 1);`,
  ].join(" ");
  const seeded = spawnSync("sqlite3", [dbPath, sql], { encoding: "utf8" });
  assert.equal(seeded.status, 0, seeded.stderr);
  const cookieFile = path.join(mediaTaskRoot, "synthetic-cookie.txt");
  fs.writeFileSync(cookieFile,
    ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n", { mode: 0o600 });

  const { server, url } = await startDouble({ mediaTaskRoot, bvid: source.bvid, sourceIdentity });
  t.after(() => server.close());
  const consumed = consumeAuthorization({ stageRoot, authorizationId: testAuthorizationId,
    runId: testRunId, registrySha256: ACTIVE_REGISTRY_SHA256, identities: FROZEN_SIX });
  const grant = consumed.grants.find((item) => item.order === "5" || item.order === 5);
  assert.ok(grant, "the synthetic order-5 grant exists only in this owned test root");
  const runnerPath = path.resolve("scripts/stage_b_b5_3/run_one_bvid.mjs");
  const completed = await runRunner([
    "--order=5", `--bvid=${source.bvid}`, `--run-id=${testRunId}`,
    `--evidence-root=${evidenceRoot}`, `--grant-id=${grant.grantId}`,
    `--authorization-digest=${consumed.digest}`,
  ], {
    NAVIA_B5_STAGE_ROOT: stageRoot,
    NAVIA_B5_TEST_RUNTIME_URL: url,
    NAVIA_B5_TEST_DB_PATH: dbPath,
    NAVIA_B5_TEST_MEDIA_TASK_ROOT: mediaTaskRoot,
    NAVIA_B5_TEST_NO_BROWSER: "1",
    NAVIA_B5_TEST_PERMISSION_DIAGNOSTIC: "named-mismatch",
    NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
  }, { runnerPath, repoRoot: process.cwd(), timeoutMs: 30_000, observationMs: 1_000 });
  const sourceRoot = path.join(evidenceRoot, `bvid-5-${source.bvid}`);
  const receiptPath = path.join(sourceRoot, "b5-source-receipt.json");
  assert.ok(fs.existsSync(receiptPath), `real runner receipt exists: ${completed.stderr}`);
  const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  assert.equal(receipt.stageADiagnostic.productPhase, "permission_requested",
    JSON.stringify({ disposition: receipt.disposition, failureCode: receipt.failureCode, finishReason: receipt.finishReason }));
  assert.deepEqual(receipt.stageADiagnostic.permissionFieldDiagnostics, [
    { field: "permissionNamed", outcome: "mismatch" },
    { field: "permissionHost", outcome: "match" },
  ]);
  assert.equal(receipt.stageADiagnostic.permissionState, "unknown");
  assert.ok(projectPreviewMachine(receipt, { runId: testRunId }), JSON.stringify({
    schemaVersion: receipt.schemaVersion, runId: receipt.runId, order: receipt.order, bvid: receipt.bvid,
    registrySha256: receipt.registrySha256, taskId: receipt.taskId, sourceIdentity: receipt.sourceIdentity,
    disposition: receipt.disposition, failureCode: receipt.failureCode,
  }));

  const readback = readPreviewCloseout({ root: operationRoot, runId: testRunId });
  assert.ok(readback.machine, JSON.stringify(readback.diagnosticAvailability));
  const closeout = readyCloseout();
  closeout.machine = readback.machine;
  closeout.primaryProof.sourceQualified = false;
  const terminal = buildPublicPreviewTerminal({ operation: { runId: testRunId, authorizationId: testAuthorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout, previewReady: false, ledger: null, rootRemoved: true,
    finishedAtUtc: "2026-12-04T12:16:00Z" });
  terminal.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.deepEqual(terminal.permissionFieldDiagnostics, receipt.stageADiagnostic.permissionFieldDiagnostics);
  assert.equal(validatePublicPreviewTerminal(terminal), true);

  const accounting = readStageAccounting({ stageRoot, candidateRunId: testRunId });
  assert.equal(accounting.totals.candidate.runtimeStart, 1,
    "the only Runtime start fact is the in-process synthetic HTTP double used by this offline case");
  assert.equal(accounting.totals.candidate.mediaTask, 1,
    "the only media-task fact is the synthetic task served by the local Runtime double");
  assert.equal(accounting.totals.candidate.providerCall, 3,
    "the local Runtime double returns three synthetic journal records; it makes no external Provider request");
  assert.equal(accounting.totals.candidate.runtimeSynthesize, 1,
    "the one synthesis fact is served by the local Runtime double");
  for (const event of ["browserLaunchAttempt", "chromeLaunch", "visibleWindow", "cookieInjection",
    "download", "import", "audioOutput", "tabCaptureAction"]) {
    assert.equal(accounting.totals.candidate[event], 0, `${event} remains zero`);
  }
  assert.equal(JSON.stringify(terminal).includes("synthetic-offline-value"), false);
  assert.equal(JSON.stringify(terminal).includes('"permissionNamed":"true"'), false);
});

test("safe tool identity facts reach terminal when strict machine identity projection fails", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-tool-identity-refusal-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const evidence = path.join(root, "evidence/bvid-5-BV1HTbi6LERi");
  fs.mkdirSync(evidence, { recursive: true });
  const closeout = readyCloseout();
  const taskId = closeout.preview.views[0].taskId;
  fs.writeFileSync(path.join(evidence, "b5-source-receipt.json"), JSON.stringify({
    schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, order: 5,
    bvid: PREVIEW_OPERATION.order5.bvid, registrySha256: "foreign-registry",
    taskId, sourceIdentity: `portal:bilibili:${PREVIEW_OPERATION.order5.bvid}:unit:part`,
    disposition: "failed", failureCode: null,
    provider: { attempted: { attemptCount: 1, requestCount: 5 } },
    executionClosure: { toolIdentityDiagnostics: [
      { field: "node", outcome: "mismatch" }, { field: "python", outcome: "match" },
    ] },
  }));
  const refused = readPreviewCloseout({ root, runId });
  assert.equal(refused.machine, null);
  assert.equal(refused.projectionFailed, true);
  const terminal = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout: refused, previewReady: false, ledger: null, rootRemoved: true,
    finishedAtUtc: "2026-12-04T07:00:00Z" });
  terminal.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.deepEqual(terminal.toolIdentityDiagnostics, [
    { field: "node", outcome: "mismatch" }, { field: "python", outcome: "match" },
  ]);
  assert.equal(terminal.primarySourceAttribution.qualified, false);
  assert.equal(terminal.previewReadyObserved, false);
  assert.equal(terminal.operationSucceeded, false);
  assert.equal(validatePublicPreviewTerminal(terminal), true);
  const serialized = JSON.stringify(terminal);
  for (const forbidden of [taskId, "foreign-registry", "/private/"]) assert.equal(serialized.includes(forbidden), false);
});

// The PUBLIC order-6 refusal receipt is built from the SAME run facts: the
// refused producer stage, the producer's own stage ledger and the producer's
// own sanitized observation. No other fact is ever added to it.
const order6RefusalTerminal = (closeout, sourceAttempt) => {
  const counts = { browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1, runtimeStart: 1,
    runtimeSynthesize: 1, providerCall: 3, download: 0, import: 0, mediaTask: 2,
    cookieInjection: 12, audioOutput: 0, tabCaptureAction: 0, focusEvent: 3, sourceAttempt: 2,
    sourceCompletion: 0, displayOperation: 1, decodeAttempt: 6, pngPublished: 6 };
  return buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), deliveryV6: true, previewReady: false,
    flow: { failureCode: PREVIEW_OPERATION_FAILURE.RUNNER, preflightReceipt: { passed: true },
      cleanup: { removed: true, ok: true } }, closeout, rootRemoved: true,
    resourceFacts: { observed: true, checks: 1, initialAvailableBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
      minimumAvailableBytes: PREVIEW_OPERATION.minimumFreeBytes, reserveBreached: false, deadlineExceeded: false,
      runnerOwnershipVerified: true, sigtermSent: false, sigkillSent: false, terminalObserved: true,
      browserIdentityVerified: true }, browserIdentityVerified: true,
    ledger: { totals: { integrityOk: true, candidateRunIds: [runId], candidate: { ...counts, sourceAttempt } } } });
};

test("order 6 refusal survives closeout and publishes only exact closed facts", t => {
  const root = makeTempRoot("navia-preview-order6-closeout-");
  t.after(() => removeTempRoot(root));
  const privateDir = path.join(root, "private");
  fs.mkdirSync(privateDir);
  const taskId = "media_task_" + "a".repeat(32);
  const qualificationFile = path.join(privateDir, "secondary-source-qualification.json");
  const refusal = secondaryQualification({ runId, taskId, diagnostic: null });
  fs.writeFileSync(qualificationFile, JSON.stringify({ ...refusal, runId: "foreign" }));
  assert.equal(readPreviewCloseout({ root, runId }).order6Refusal, null);
  fs.writeFileSync(qualificationFile, JSON.stringify(refusal));
  assert.equal(readPreviewCloseout({ root, runId }).order6Refusal, null);
  const primaryId = "media_task_" + "b".repeat(32);
  const sourceIdentity = `portal:bilibili:${PREVIEW_OPERATION.order5.bvid}:unit:part`;
  const evidence = path.join(root, "evidence/bvid-5-BV1HTbi6LERi");
  fs.mkdirSync(evidence, { recursive: true });
  fs.writeFileSync(path.join(evidence, "b5-source-receipt.json"), JSON.stringify({
    schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, order: 5, bvid: PREVIEW_OPERATION.order5.bvid,
    registrySha256: ACTIVE_REGISTRY_SHA256, taskId: primaryId, sourceIdentity,
    disposition: "failed", failureCode: "B6_RUNNER_UNEXPECTED_FAILURE",
    provider: { attempted: { attemptCount: 1, requestCount: 2 } },
  }));
  const preview = { schemaVersion: "navia-human-preview/v3", previewMode: "full_primary_core_secondary",
    runId, taskId: primaryId, bvid: PREVIEW_OPERATION.order5.bvid, candidate: false, stagePass: false,
    semanticReviewPerformed: false, graphTerminal: "published", graphFailureCode: null, graphCleanupState: "complete",
    graphRequestMaximum: 1, graphPostsAdmitted: 1, graphPostsBlocked: 0, foreignGraphPostsBlocked: 0,
    requestedViews: 2, allRequestedViewsReady: false, layoutDragged: true, layoutReopened: true,
    graphCleanupKnown: true, seekLocated: true, primaryCoreReady: false, primaryFullReady: false,
    secondaryCoreReady: false, pairReady: false, completeMediaFeedbackReady: false,
    primaryCoreEverReady: true, primaryFullEverReady: true, secondaryCoreEverReady: false, pairEverReady: false,
    completeMediaFeedbackEverReady: false, additionalViewFailure: "source_unavailable",
    additionalViewFailureStage: "source_qualification",
    views: [{ order: "5", bvid: PREVIEW_OPERATION.order5.bvid, taskId: primaryId, taskRevision: 1,
      sourceIdentity, coreReady: false, seekLocated: true, switchVerified: false }] };
  const savePreview = additionalViewFailureTaskId => fs.writeFileSync(path.join(privateDir, "human-preview.json"),
    JSON.stringify({ ...preview, additionalViewFailureTaskId }));
  for (const foreign of [primaryId, "media_task_" + "c".repeat(32)]) {
    savePreview(foreign);
    assert.equal(readPreviewCloseout({ root, runId }).order6Refusal?.qualificationEvidence, null);
  }
  savePreview(taskId);
  const closed = readPreviewCloseout({ root, runId });
  assert.deepEqual(closed.order6Refusal, { stage: "source_qualification", category: "source_unavailable",
    qualificationEvidence: "unavailable" });
  const diagnostic = readyCloseout().machine.sourceProducerDiagnostic;
  diagnostic.stages.mapping_finalization = { outcome: "refused", refusal: "mapping_receipt_not_bound" };
  fs.writeFileSync(qualificationFile, JSON.stringify(secondaryQualification({ runId, taskId, diagnostic })));
  savePreview(primaryId);
  assert.equal(Object.hasOwn(readPreviewCloseout({ root, runId }).order6Refusal, "producerRefusal"), false);
  savePreview(taskId);
  const detailed = readPreviewCloseout({ root, runId }).order6Refusal;
  assert.deepEqual(detailed, { stage: "source_qualification", category: "source_unavailable",
    qualificationEvidence: "valid", producerRefusal: {
      stage: "mapping_finalization", outcome: "refused", refusal: "mapping_receipt_not_bound",
    } });

  const proof = readyCloseout();
  const closeout = { ...proof, secondaryQualification: closed.secondaryQualification, secondaryAttemptCount: null,
    preview: { ...proof.preview, views: proof.preview.views.slice(0, 1), secondaryCoreEverReady: false,
      pairEverReady: false, completeMediaFeedbackEverReady: false } };
  const cleanup = { scratchRemoved: true, rootRemoved: true };
  const withHiddenSerializer = { ...closed.order6Refusal };
  Object.defineProperty(withHiddenSerializer, "toJSON", { value: () => ({ raw: "/private/path" }) });
  const changingField = { ...closed.order6Refusal };
  let reads = 0;
  Object.defineProperty(changingField, "stage", { enumerable: true,
    get: () => ++reads === 1 ? "source_qualification" : "/private/path" });
  const changingProducer = { ...detailed.producerRefusal };
  Object.defineProperty(changingProducer, "refusal", { enumerable: true, get: () => ++reads && "/private/path" });
  for (const [order6Refusal, sourceAttempt, owned, expected, terminalObserved = true] of [
    [closed.order6Refusal, 2, true, true],
    [withHiddenSerializer, 2, true, true],
    [detailed, 2, true, false],
    [{ ...detailed, producerRefusal: changingProducer }, 2, true, false],
    [{ ...detailed, producerRefusal: { ...detailed.producerRefusal, refusal: "write_failed" } }, 2, true, false],
    [{ ...detailed, qualificationEvidence: "missing" }, 2, true, false],
    [changingField, 2, true, false],
    [closed.order6Refusal, 1, true, false],
    [closed.order6Refusal, 2, false, false],
    [{ ...closed.order6Refusal, detail: "/private/task" }, 2, true, false],
    [{ ...closed.order6Refusal, stage: "seek" }, 2, true, false],
    [{ ...closed.order6Refusal, category: "https://private.invalid/" }, 2, true, false],
    [closed.order6Refusal, 2, true, false, false],
  ]) {
    const output = makeTempRoot("navia-preview-order6-public-");
    t.after(() => removeTempRoot(output));
    const terminal = order6RefusalTerminal(closeout, sourceAttempt);
    terminal.resourceFacts.terminalObserved = terminalObserved;
    const result = publishPreviewOperationReceipts({ repositoryRoot: output, terminal,
      order6Refusal, cleanup: { ...cleanup, rootRemoved: owned } });
    assert.equal(result.publishedTerminal.ok, true);
    assert.equal(result.order6RefusalPublished, expected);
    const directory = path.dirname(path.join(output, previewTerminalPaths(runId).terminal));
    const file = path.join(directory, "order6-refusal.json");
    if (!expected) {
      assert.equal(fs.existsSync(file), false);
      continue;
    }
    const bytes = fs.readFileSync(file);
    assert.deepEqual(JSON.parse(bytes), { schemaVersion: "navia-hpreview-order6-refusal/v1", runId,
      planSha256: terminal.planSha256, terminalSha256: result.publishedTerminal.terminalSha256,
      order: 6, refusal: closed.order6Refusal });
    assert.equal(bytes.includes(taskId), false);
    assert.equal(terminal.sources[1].attemptCount, null);
    assert.equal(terminal.requestTotalsKnown, false);
    assert.equal(fs.readFileSync(path.join(directory, "ORDER6_REFUSAL.sha256"), "utf8"),
      `${createHash("sha256").update(bytes).digest("hex")}  order6-refusal.json\n`);
  }
  assert.equal(reads, 0);
});

test("order 6 refusal publishes the producer's own staged facts only when the qualification proves them", t => {
  const secondaryTaskId = "media_task_" + "d".repeat(32);
  const diagnostic = readyCloseout().machine.sourceProducerDiagnostic;
  diagnostic.stages.mapping_finalization = { outcome: "refused", refusal: "mapping_receipt_not_bound" };
  const qualification = secondaryQualification({ runId, taskId: secondaryTaskId, diagnostic });
  assert.equal(qualification.qualified, false);
  assert.equal(qualification.observationAvailability, "valid");
  const refusal = { stage: "source_qualification", category: "source_unavailable",
    qualificationEvidence: "valid",
    producerRefusal: { stage: "mapping_finalization", outcome: "refused", refusal: "mapping_receipt_not_bound" } };
  const proof = readyCloseout();
  const closeout = { ...proof, secondaryQualification: qualification, secondaryAttemptCount: null,
    preview: { ...proof.preview, views: proof.preview.views.slice(0, 1), secondaryCoreEverReady: false,
      pairEverReady: false, completeMediaFeedbackEverReady: false } };
  const terminal = order6RefusalTerminal(closeout, 2);
  const publish = secondaryQualificationRecord => {
    const output = makeTempRoot("navia-preview-order6-v3-");
    t.after(() => removeTempRoot(output));
    const result = publishPreviewOperationReceipts({ repositoryRoot: output, terminal,
      order6Refusal: refusal, secondaryQualification: secondaryQualificationRecord,
      cleanup: { scratchRemoved: true, rootRemoved: true } });
    const directory = path.dirname(path.join(output, previewTerminalPaths(runId).terminal));
    const file = path.join(directory, "order6-refusal.json");
    return { result, directory, bytes: fs.existsSync(file) ? fs.readFileSync(file) : null };
  };
  const proven = publish(qualification);
  assert.equal(proven.result.order6RefusalPublished, true);
  const published = JSON.parse(proven.bytes);
  assert.equal(published.schemaVersion, "navia-hpreview-order6-refusal/v3");
  assert.deepEqual(Object.keys(published.refusal).sort(),
    ["category", "producerRefusal", "qualificationEvidence", "stage"]);
  assert.deepEqual(published.refusal.producerRefusal, { stage: "mapping_finalization",
    outcome: "refused", refusal: "mapping_receipt_not_bound",
    stages: { pending_proof: { outcome: "reached", refusal: "none" },
      mapping_finalization: { outcome: "refused", refusal: "mapping_receipt_not_bound" },
      callback_dispatch: { outcome: "reached", refusal: "none" },
      qualification: { outcome: "reached", refusal: "none" },
      write_completion: { outcome: "reached", refusal: "none" } },
    observation: qualification.diagnostic.observation });
  assert.equal(proven.bytes.includes(secondaryTaskId), false);
  assert.equal(fs.readFileSync(path.join(proven.directory, "ORDER6_REFUSAL.sha256"), "utf8"),
    `${createHash("sha256").update(proven.bytes).digest("hex")}  order6-refusal.json\n`);
  const other = readyCloseout().machine.sourceProducerDiagnostic;
  other.stages.pending_proof = { outcome: "refused", refusal: "pending_proof_missing" };
  const disagreeing = secondaryQualification({ runId, taskId: secondaryTaskId, diagnostic: other });
  const tampered = { ...qualification, diagnostic: { ...qualification.diagnostic,
    observation: { ...qualification.diagnostic.observation, causeClass: "raw_payload_bytes" } } };
  const extra = { ...qualification, diagnostic: { ...qualification.diagnostic,
    observation: { ...qualification.diagnostic.observation, privatePath: "/private/order6" } } };
  for (const [label, record] of [
    ["absent", null],
    ["unproven", { ...qualification, qualified: true }],
    ["without observation", { ...qualification, observationAvailability: "missing" }],
    ["disagreeing", disagreeing],
    ["tampered observation", tampered],
    ["unclean observation", extra],
  ]) {
    const refused = publish(record);
    assert.equal(refused.result.order6RefusalPublished, false, label);
    assert.equal(refused.bytes, null, label);
  }
});

test("public terminal rejects mismatched provider and synthesis totals", () => {
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    flow: { ok: true, exitCode: 0, preflightReceipt: { passed: true }, cleanup: { ok: true, removed: true } },
    closeout: readyCloseout(), previewReady: true,
    ledger: { totals: { integrityOk: true, candidateRunIds: [runId], candidate: {
      browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1, runtimeStart: 1,
      mediaTask: 2, sourceCompletion: 1, displayOperation: 2, providerCall: 7, runtimeSynthesize: 1 } } },
    rootRemoved: true, finishedAtUtc: "2026-12-02T07:00:00Z" });
  assert.equal(record.requestTotalsKnown, false);
  assert.equal(record.previewReadyObserved, false);
  assert.equal(record.operationSucceeded, false);
});

test("even a complete media predicate cannot become READY after forced SIGKILL", () => {
  const counts = { browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1, runtimeStart: 1,
    runtimeSynthesize: 4, providerCall: 7, download: 0, import: 0, mediaTask: 2,
    cookieInjection: 0, audioOutput: 0, tabCaptureAction: 0, focusEvent: 3, sourceAttempt: 2,
    sourceCompletion: 1, displayOperation: 2, decodeAttempt: 0, pngPublished: 0 };
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    flow: { ok: true, exitCode: 0, preflightReceipt: { passed: true }, cleanup: { ok: true, removed: true },
      previewWindowIntact: true }, closeout: readyCloseout(), previewReady: true,
    ledger: { totals: { integrityOk: true, candidateRunIds: [runId], candidate: counts } }, rootRemoved: true,
    resourceFacts: { observed: true, checks: 3, initialAvailableBytes: 20_000_000_000,
      minimumAvailableBytes: 18_000_000_000, reserveBreached: true, deadlineExceeded: false,
      runnerOwnershipVerified: true, sigtermSent: true, sigkillSent: true, terminalObserved: true,
      browserIdentityVerified: true },
    browserIdentityVerified: true, finishedAtUtc: "2026-12-02T07:00:00Z" });
  assert.equal(record.previewReadyObserved, false);
  assert.equal(record.operationSucceeded, false);
  assert.equal(validatePublicPreviewTerminal(record), true);
});

test("terminal success is exactly the fully closed preview-ready predicate", () => {
  const counts = { browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1, runtimeStart: 1,
    runtimeSynthesize: 4, providerCall: 7, download: 0, import: 0, mediaTask: 2,
    cookieInjection: 12, audioOutput: 0, tabCaptureAction: 0, focusEvent: 3, sourceAttempt: 2,
    sourceCompletion: 1, displayOperation: 2, decodeAttempt: 0, pngPublished: 0 };
  const input = { operation: { runId, authorizationId }, planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    flow: { ok: true, exitCode: 0, preflightReceipt: { passed: true }, cleanup: { ok: true, removed: true },
      previewWindowIntact: true }, closeout: readyCloseout(), previewReady: true,
    ledger: { totals: { integrityOk: true, candidateRunIds: [runId], candidate: counts } }, rootRemoved: true,
    resourceFacts: { observed: true, checks: 1, initialAvailableBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
      minimumAvailableBytes: PREVIEW_OPERATION.minimumFreeBytes, reserveBreached: false, deadlineExceeded: false,
      runnerOwnershipVerified: true, sigtermSent: false, sigkillSent: false, terminalObserved: true,
      browserIdentityVerified: true }, browserIdentityVerified: true, finishedAtUtc: "2026-12-02T07:00:00Z" };
  const ready = buildPublicPreviewTerminal(input);
  assert.equal(ready.previewReadyObserved, true);
  assert.equal(ready.operationSucceeded, true);
  assert.equal(validatePublicPreviewTerminal(ready), true);
  const mismatch = structuredClone(ready);
  mismatch.operationSucceeded = false;
  assert.equal(validatePublicPreviewTerminal(mismatch), false);
  const notReady = buildPublicPreviewTerminal({ ...input, previewReady: false });
  assert.equal(notReady.previewReadyObserved, false);
  assert.equal(notReady.operationSucceeded, false);
  assert.equal(validatePublicPreviewTerminal(notReady), true);
});

test("tool identity diagnostics must be complete and all-match for a positive preview", () => {
  const counts = { browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1, runtimeStart: 1,
    runtimeSynthesize: 4, providerCall: 7, download: 0, import: 0, mediaTask: 2,
    cookieInjection: 0, audioOutput: 0, tabCaptureAction: 0, focusEvent: 3, sourceAttempt: 2,
    sourceCompletion: 1, displayOperation: 2, decodeAttempt: 0, pngPublished: 0 };
  const input = { operation: { runId, authorizationId }, planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    flow: { ok: true, exitCode: 0, preflightReceipt: { passed: true }, cleanup: { ok: true, removed: true },
      previewWindowIntact: true }, closeout: readyCloseout(), previewReady: true,
    ledger: { totals: { integrityOk: true, candidateRunIds: [runId], candidate: counts } }, rootRemoved: true,
    resourceFacts: { observed: true, checks: 1, initialAvailableBytes: PREVIEW_OPERATION.minimumPrelaunchBytes,
      minimumAvailableBytes: PREVIEW_OPERATION.minimumFreeBytes, reserveBreached: false, deadlineExceeded: false,
      runnerOwnershipVerified: true, sigtermSent: false, sigkillSent: false, terminalObserved: true,
      browserIdentityVerified: true }, browserIdentityVerified: true, finishedAtUtc: "2026-12-02T07:00:00Z" };
  const matching = buildPublicPreviewTerminal(input);
  assert.equal(matching.previewReadyObserved, true);
  assert.equal(validatePublicPreviewTerminal(matching), true);

  for (const diagnostics of [
    [],
    [{ field: "node", outcome: "match" }],
    readyCloseout().toolIdentityDiagnostics.map((fact, index) => ({ ...fact,
      outcome: index === 3 ? "mismatch" : fact.outcome })),
    readyCloseout().toolIdentityDiagnostics.map((fact, index) => ({ ...fact,
      outcome: index === 6 ? "unavailable" : fact.outcome })),
  ]) {
    const notReady = buildPublicPreviewTerminal({ ...input,
      closeout: { ...readyCloseout(), toolIdentityDiagnostics: diagnostics } });
    assert.equal(notReady.previewReadyObserved, false);
    assert.equal(notReady.operationSucceeded, false);
    assert.equal(validatePublicPreviewTerminal(notReady), true);

    const forgedReady = { ...matching, toolIdentityDiagnostics: diagnostics };
    assert.equal(validatePublicPreviewTerminal(forgedReady), false);
  }
});

test("public terminal failure codes are stable enums, never free-form provider text", () => {
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    flow: { ok: false, failureCode: "Provider refused account request" },
    closeout: null, previewReady: false, ledger: null, rootRemoved: false,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  assert.equal(record.failureCode, PREVIEW_OPERATION_FAILURE.RUNNER);
  assert.equal(validatePublicPreviewTerminal(record), true);
  record.failureCode = "Provider refused account request";
  assert.equal(validatePublicPreviewTerminal(record), false);
  record.failureCode = PREVIEW_OPERATION_FAILURE.RUNNER;
  record.sources[0].failureCode = "Provider refused account request";
  assert.equal(validatePublicPreviewTerminal(record), false);
  record.sources[0].failureCode = null;
  record.failureCode = undefined;
  assert.equal(validatePublicPreviewTerminal(record), false);
  record.failureCode = null;
  record.sources[0].failureCode = undefined;
  assert.equal(validatePublicPreviewTerminal(record), false);
  record.sources[0].failureCode = "V3510B_NOT_IN_FROZEN_CONTRACT";
  assert.equal(validatePublicPreviewTerminal(record), false);
  record.sources[0].failureCode = "V352_NOT_IN_PRIVATE_ADAPTER_VOCABULARY";
  assert.equal(validatePublicPreviewTerminal(record), false);
  for (const code of HUMAN_PREVIEW_FAILURE_CODES) {
    const typed = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
      planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
      flow: { ok: false, failureCode: code }, closeout: null, previewReady: false,
      ledger: null, rootRemoved: false, finishedAtUtc: "2026-12-02T07:00:00Z" });
    assert.equal(typed.failureCode, code);
    assert.equal(validatePublicPreviewTerminal(typed), true);
  }
});

test("the consumed 12/02 v1 no-go terminal remains valid and byte-bound to its manifest", () => {
  const relative = "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-c3b-bounded-operation-2026-12-02";
  const terminalBytes = fs.readFileSync(path.join(process.cwd(), relative, "preview-terminal.json"));
  const digest = createHash("sha256").update(terminalBytes).digest("hex");
  assert.equal(fs.readFileSync(path.join(process.cwd(), relative, "PAYLOAD_MANIFEST.sha256"), "utf8"),
    `${digest}  preview-terminal.json\n`);
  const terminal = JSON.parse(terminalBytes);
  assert.equal(terminal.schemaVersion, "navia-hpreview-bounded-terminal/v1");
  assert.equal(terminal.failureCode, "B6_CANDIDATE_SEQUENCER_FAILED");
  assert.equal(validatePublicPreviewTerminal(terminal), true);
});

test("an in-window readiness signal cannot become preview-ready after failed runner closeout", () => {
  const counts = { browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1, runtimeStart: 1,
    runtimeSynthesize: 2, providerCall: 7, download: 0, import: 0, mediaTask: 2,
    cookieInjection: 0, audioOutput: 0, tabCaptureAction: 0, focusEvent: 3, sourceAttempt: 2,
    sourceCompletion: 1, displayOperation: 2, decodeAttempt: 0, pngPublished: 0 };
  const closeout = readyCloseout();
  const ledger = { totals: { integrityOk: true, candidateRunIds: [runId], candidate: counts } };
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    flow: { ok: false, exitCode: 1, preflightReceipt: { passed: false }, cleanup: { ok: false, removed: false } },
    closeout, previewReady: true, ledger, rootRemoved: false,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  assert.equal(record.previewReadyObserved, false);
  assert.equal(record.operationSucceeded, false);
  assert.equal(record.preflightPassed, false);
  assert.equal(validatePublicPreviewTerminal(record), true);
});

test("public terminal writer creates one exact payload and a verifiable manifest", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-terminal-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout: null, previewReady: false, ledger: null, rootRemoved: false,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  const result = writePublicPreviewTerminal(record, { repositoryRoot: root });
  assert.equal(result.ok, true);
  const outputPaths = previewTerminalPaths(record.runId);
  const terminal = path.join(root, outputPaths.terminal);
  const manifest = path.join(root, outputPaths.manifest);
  const digest = createHash("sha256").update(fs.readFileSync(terminal)).digest("hex");
  assert.equal(result.terminalSha256, digest);
  assert.equal(fs.readFileSync(manifest, "utf8"), `${digest}  preview-terminal.json\n`);
});

test("public terminal publication never replaces a destination won by a concurrent writer", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-terminal-race-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout: null, previewReady: false, ledger: null, rootRemoved: false,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  const output = previewTerminalPaths(runId);
  const terminal = path.join(root, output.terminal);
  const expectedBytes = Buffer.from(`${JSON.stringify(record, null, 2)}\n`);
  const racingFs = Object.create(fs);
  racingFs.linkSync = (source, destination) => {
    if (destination === terminal) fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
    return fs.linkSync(source, destination);
  };
  const result = writePublicPreviewTerminal(record, { repositoryRoot: root, fsImpl: racingFs });
  assert.equal(result.ok, false);
  assert.deepEqual(fs.readFileSync(terminal), expectedBytes);
  assert.equal(fs.existsSync(path.join(root, output.manifest)), false);
});

test("rollback removes only this run's terminal and preserves a racing manifest", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-terminal-rollback-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout: null, previewReady: false, ledger: null, rootRemoved: false,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  const output = previewTerminalPaths(runId);
  const manifest = path.join(root, output.manifest);
  const competingManifest = Buffer.from("another writer owns this manifest\n");
  const racingFs = Object.create(fs);
  racingFs.linkSync = (source, destination) => {
    if (destination === manifest) {
      fs.writeFileSync(manifest, competingManifest, { flag: "wx" });
    }
    return fs.linkSync(source, destination);
  };
  const result = writePublicPreviewTerminal(record, { repositoryRoot: root, fsImpl: racingFs });
  assert.equal(result.ok, false);
  assert.equal(fs.existsSync(path.join(root, output.terminal)), false);
  assert.deepEqual(fs.readFileSync(manifest), competingManifest);
});

test("each fresh run receives a distinct immutable public terminal path", () => {
  const first = previewTerminalPaths("gc-b6b-20261202T100000Z");
  const second = previewTerminalPaths("gc-b6b-20261202T100001Z");
  assert.ok(first && second);
  assert.notEqual(first.terminal, second.terminal);
  assert.notEqual(first.manifest, second.manifest);
  assert.equal(previewTerminalPaths("../outside"), null);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-target-"));
  try {
    assert.equal(previewTerminalTargetIsFresh(root, "gc-b6b-20261202T100000Z"), true);
    fs.mkdirSync(path.join(root, path.dirname(first.terminal)), { recursive: true });
    assert.equal(previewTerminalTargetIsFresh(root, "gc-b6b-20261202T100000Z"), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("public terminal writer refuses a symlinked evidence ancestor", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-terminal-link-"));
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-outside-"));
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(outside, { recursive: true, force: true }); });
  fs.mkdirSync(path.join(root, "docs", "active", "project", "evidence", "v3_media_companion"), { recursive: true });
  fs.symlinkSync(outside, path.join(root, "docs", "active", "project", "evidence", "v3_media_companion", "v3-completion"), "dir");
  const record = buildPublicPreviewTerminal({ operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), flow: { ok: false },
    closeout: null, previewReady: false, ledger: null, rootRemoved: false,
    finishedAtUtc: "2026-12-02T07:00:00Z" });
  assert.equal(writePublicPreviewTerminal(record, { repositoryRoot: root }).ok, false);
  assert.deepEqual(fs.readdirSync(outside), []);
});

test("offline execution gate refuses before creating roots or consuming any grant", async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-control-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const controlPath = path.join(root, "closed-control.json");
  const actualControlPath = path.join(process.cwd(), "docs/active/project/design/v3-execution-control.json");
  const closedControl = JSON.parse(fs.readFileSync(actualControlPath, "utf8"));
  if (closedControl.postV79OfflineImplementation?.status === "approved_exact_offline"
      && closedControl.nextClaudeCodeGate?.status === "offline_design_required") {
    const guarded = await executeBoundedHumanPreviewOperation({ repoRoot: process.cwd(),
      ownedRoot: path.join(root, "registered-uncreated"), controlPath: actualControlPath,
      spawnImpl: () => assert.fail("registered offline control spawned"),
      flowRunner: () => assert.fail("registered offline control entered the flow") });
    assert.equal(guarded.failureCode, PREVIEW_OPERATION_FAILURE.GATE);
    assert.deepEqual(guarded.actions, { authorization: 0, browser: 0, provider: 0, media: 0 });
    assert.equal(fs.existsSync(path.join(root, "registered-uncreated")), false);
  }
  closedControl.coordinate.state = "offline_scoped_correction";
  closedControl.nextClaudeCodeGate.status = "offline_scoped_correction";
  closedControl.nextClaudeCodeGate.visibleActionAllowed = false;
  fs.writeFileSync(controlPath, JSON.stringify(closedControl));
  const result = await executeBoundedHumanPreviewOperation({
    repoRoot: process.cwd(), ownedRoot: path.join(root, "uncreated"),
    controlPath,
  });
  assert.equal(result.ok, false);
  assert.equal(result.failureCode, PREVIEW_OPERATION_FAILURE.GATE);
  assert.deepEqual(result.actions, { authorization: 0, browser: 0, provider: 0, media: 0 });
  assert.equal(fs.existsSync(path.join(root, "uncreated")), false);
});

// ---- the NEGATIVE-ONLY early authority acquisition row of the v6 terminal --
//
// An early authority outcome never created a media task, so the public machine
// row is refused because the NORMAL media task identity was absent. The
// terminal preserves a strictly bound NEGATIVE observation in its place. It
// is never a source qualification, never a proof and never a PASS.

const negativeAcquisition = () => projectNegativeAuthorityAcquisitionObservation({
  httpStatus: 200, identityMatched: true, state: "blocked", failureCode: null,
});

const earlyAuthorityCounts = () => ({ sourceAttempt: 1, browserLaunchAttempt: 1, chromeLaunch: 1,
  visibleWindow: 1, runtimeStart: 1, cookieInjection: 28, focusEvent: 1, runtimeSynthesize: 0,
  providerCall: 0, download: 0, import: 0, mediaTask: 0, audioOutput: 0, tabCaptureAction: 0,
  sourceCompletion: 0, displayOperation: 0, decodeAttempt: 0, pngPublished: 0 });

function earlyAuthorityTerminal({ closeout = {}, counts = earlyAuthorityCounts() } = {}) {
  return buildPublicPreviewTerminal({
    operation: { runId, authorizationId },
    planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    flow: { ok: false, exitCode: 1, failureCode: null, preflightReceipt: { passed: true },
      cleanup: { removed: true, ok: true }, previewWindowIntact: false },
    closeout: { machine: null, preview: null, primaryProof: null, secondaryQualification: null,
      toolIdentityDiagnostics: [], ...closeout },
    deliveryV6: true, previewReady: false,
    ledger: { totals: { candidate: counts, integrityOk: true, candidateRunIds: [runId] } },
    rootRemoved: true,
    resourceFacts: { observed: true, checks: 17, initialAvailableBytes: 24852307968,
      minimumAvailableBytes: 24696782848, reserveBreached: false, deadlineExceeded: false,
      runnerOwnershipVerified: true, sigtermSent: false, sigkillSent: false, terminalObserved: true,
      browserIdentityVerified: true },
    browserIdentityVerified: true, finishedAtUtc: "2026-12-06T15:06:53.555Z" });
}

test("v6 publishes a bound synthesis refusal without confusing an upstream status with the Runtime code", (t) => {
  const root = makeTempRoot("navia-synthesis-refusal-closeout-");
  t.after(() => removeTempRoot(root));
  const bvid = PREVIEW_OPERATION.order5.bvid;
  const directory = path.join(root, "evidence", `bvid-5-${bvid}`);
  fs.mkdirSync(directory, { recursive: true });
  const file = path.join(directory, "b5-source-receipt.json");
  const receipt = { schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId,
    registrySha256: ACTIVE_REGISTRY_SHA256, order: 5, bvid, taskId: "media_task_" + "5".repeat(32),
    sourceIdentity: `portal:bilibili:${bvid}:unit:1`, disposition: "failed",
    failureCode: "V3510B_PROVIDER_UNAVAILABLE", provider: { attempted: { requestCount: 1, attemptCount: 1 } },
    chapterDiagnostic: { schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v2", stages: [{
      stage: "provider_attempt", failureCode: "V352_SYNTHESIS_PROVIDER_UNAVAILABLE", providerOutboundHttpAttempts: 1,
      providerTransport: { schemaVersion: "navia-private-provider-transport/v1", attemptCountKnown: true,
        attempts: [{ upstreamHttpStatus: 429, errorFamily: "http_error" }] },
    }] },
  };
  const terminalFor = (value, overrides = {}) => {
    fs.writeFileSync(file, JSON.stringify(value));
    return earlyAuthorityTerminal({ closeout: readPreviewCloseout({ root, runId }),
      counts: { ...earlyAuthorityCounts(), mediaTask: 1, runtimeSynthesize: 1, providerCall: 1, ...overrides } });
  };
  for (const status of [429, 503]) {
    receipt.chapterDiagnostic.stages[0].providerTransport.attempts[0].upstreamHttpStatus = status;
    const terminal = terminalFor(receipt);
    assert.equal(terminal.sources[0].failureCode, "V3510B_PROVIDER_UNAVAILABLE");
    assert.deepEqual(terminal.primarySynthesisRefusal, { upstreamHttpStatus: status, errorFamily: "http_error" });
    assert.equal(terminal.previewReadyObserved, false);
    assert.equal(validatePublicPreviewTerminal(terminal), true);
  }
  for (const alter of [
    (value) => { delete value.chapterDiagnostic; },
    (value) => { value.runId = "foreign"; },
    (value) => { value.chapterDiagnostic.stages[0].stage = "provider_bounded_repair"; },
    (value) => { value.chapterDiagnostic.stages[0].failureCode = "V352_SYNTHESIS_RESPONSE_INVALID"; },
    (value) => { value.chapterDiagnostic.stages[0].providerTransport.attempts[0].upstreamHttpStatus = 200; },
  ]) {
    const value = structuredClone(receipt);
    alter(value);
    const terminal = terminalFor(value);
    assert.equal("primarySynthesisRefusal" in terminal, false, alter.toString());
    assert.equal(validatePublicPreviewTerminal(terminal), true);
  }
  for (const overrides of [{ providerCall: 2 }, { sourceAttempt: 2 }, { mediaTask: 2 }, { displayOperation: 1 }]) {
    assert.equal("primarySynthesisRefusal" in terminalFor(receipt, overrides), false);
  }
  for (const alter of [
    (value) => { value.primarySynthesisRefusal.message = "forbidden"; },
    (value) => { value.primarySynthesisRefusal.upstreamHttpStatus = 200; },
    (value) => { value.sources[0].failureCode = "V3510B_PROVIDER_AUTHORIZATION_DENIED"; },
    (value) => { value.actionLedger.sourceAttempt = 2; },
    (value) => { value.actionLedger.mediaTask = 2; },
    (value) => { value.sources[1].attemptCount = 1; },
    (value) => { value.graphOutboundRequests = 1; },
  ]) {
    const terminal = terminalFor(receipt);
    alter(terminal);
    assert.equal(validatePublicPreviewTerminal(terminal), false, alter.toString());
  }
});

test("v68 only accepts the completed, reviewed diagnostic bound to the exact successor", (t) => {
  const root = makeTempRoot("navia-v68-proof-");
  t.after(() => removeTempRoot(root));
  const save = (relative, value) => {
    const filename = path.join(root, relative);
    fs.mkdirSync(path.dirname(filename), { recursive: true, mode: 0o700 });
    const bytes = Buffer.from(JSON.stringify(value));
    fs.writeFileSync(filename, bytes);
    return { path: relative, sha256: createHash("sha256").update(bytes).digest("hex") };
  };
  const basisRunId = "gc-b6b-20261206T165407Z", successorRunId = "gc-b6b-20261206T180000Z";
  const diagnostic = { schemaVersion: "navia-hpreview-synthesis-neutral-plan/v1",
    diagnosticId: "hpreview-synthesis-neutral-20261206T175000Z", basisRunId, successorRunId,
    recipientConfigSha256: "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc",
    notBeforeUtc: "2026-12-06T17:50:00.000Z", expiresAtUtc: "2026-12-06T17:55:00.000Z",
    requestBudget: 1, retries: 0, sharedStartNumber: 8 };
  const prefix = `docs/active/project/design/gc-stage-c-visual-workspace/242-${diagnostic.diagnosticId}`;
  const diagnosticPlan = save(prefix + "-plan.json", diagnostic);
  const diagnosticReview = save(prefix + "-review.json", {
    schemaVersion: "navia-hpreview-synthesis-neutral-plan-review/v1", result: "READY_FOR_COORDINATOR_ACTIVATION",
    independent: true, singleSendAndCustodyReviewed: true, diagnosticId: diagnostic.diagnosticId,
    planSha256: diagnosticPlan.sha256,
  });
  const record = buildNeutralSynthesisCloseout({ plan: diagnostic, planSha256: diagnosticPlan.sha256,
    child: { requestCount: 1, upstreamHttpStatus: 200, recipientMatched: true, neutralResponseValid: true, failureClass: "none" },
    resource: { started: true, exitObserved: true, exitCode: 0, signal: null, processGroupClosed: true, rootAbsent: true },
    finishedAtUtc: "2026-12-06T17:50:10.000Z", providerMetadataSha256: "a".repeat(64) });
  const receipt = save(`docs/active/project/evidence/v3_media_companion/v3-completion/${diagnostic.diagnosticId}.json`, record);
  const controlFile = "docs/active/project/design/v3-execution-control.json";
  const activeDiagnosticAuthorization = { status: "completed_available", consumed: true, diagnosticId: diagnostic.diagnosticId,
    planSha256: diagnosticPlan.sha256, reviewSha256: diagnosticReview.sha256, receiptSha256: receipt.sha256, sharedStartNumber: 8 };
  save(controlFile, { activeDiagnosticAuthorization });
  const change = { basisRunId, priorRefusal: "B6_CANDIDATE_SEQUENCER_FAILED", basis: "verified_external_condition_change",
    externalCondition: { condition: "grounded_synthesis_recipient_availability", receipt, diagnosticPlan, diagnosticReview } };
  const plan = { atUtc: "2026-12-06T18:00:00.000Z",
    previewOperation: { runId: successorRunId, sourceBuildBinding: {
      extensionManifestSha256: "73d5edd2fad9e0fc47ef8526b4ab1e0cc2a0a47b0a2be87fbbfc729b30d344b8" },
    standingAttempt: { ordinal: 7 } } };
  const finished = Date.parse("2026-12-06T16:57:49.225Z");
  assert.deepEqual(readV68Recovery(root, change, plan, finished), record);
  assert.equal(readV68Recovery(root, change, plan, finished, Date.parse("2026-12-06T18:20:10.001Z")), null);
  assert.equal(readV68Recovery(root, change, { ...plan, previewOperation: {
    ...plan.previewOperation, runId: "gc-b6b-20261206T180001Z" } }, finished), null);
  save(controlFile, { activeDiagnosticAuthorization: { ...activeDiagnosticAuthorization, sharedStartNumber: 7 } });
  assert.equal(readV68Recovery(root, change, plan, finished), null);

  const renewed = { ...diagnostic, diagnosticId: "hpreview-synthesis-neutral-20261207T041500Z",
    successorRunId: "gc-b6b-20261207T042000Z", sharedStartNumber: 9,
    notBeforeUtc: "2026-12-07T04:15:00.000Z", expiresAtUtc: "2026-12-07T04:20:00.000Z" };
  const renewedPrefix = `docs/active/project/design/gc-stage-c-visual-workspace/242-${renewed.diagnosticId}`;
  const renewedPlan = save(renewedPrefix + "-plan.json", renewed);
  const renewedReview = save(renewedPrefix + "-review.json", {
    schemaVersion: "navia-hpreview-synthesis-neutral-plan-review/v1", result: "READY_FOR_COORDINATOR_ACTIVATION",
    independent: true, singleSendAndCustodyReviewed: true, diagnosticId: renewed.diagnosticId,
    planSha256: renewedPlan.sha256,
  });
  const renewedRecord = buildNeutralSynthesisCloseout({ plan: renewed, planSha256: renewedPlan.sha256,
    child: record.observed, resource: record.resource, finishedAtUtc: "2026-12-07T04:18:23.122Z",
    providerMetadataSha256: record.providerMetadataSha256 });
  const renewedReceipt = save(`docs/active/project/evidence/v3_media_companion/v3-completion/${renewed.diagnosticId}.json`, renewedRecord);
  save(controlFile, { activeDiagnosticAuthorization: { ...activeDiagnosticAuthorization,
    diagnosticId: renewed.diagnosticId, sharedStartNumber: 9, planSha256: renewedPlan.sha256,
    reviewSha256: renewedReview.sha256, receiptSha256: renewedReceipt.sha256 } });
  const nextChange = { ...change, externalCondition: { ...change.externalCondition,
    receipt: renewedReceipt, diagnosticPlan: renewedPlan, diagnosticReview: renewedReview } };
  const nextPlan = { atUtc: "2026-12-07T04:20:00.000Z", previewOperation: {
    ...plan.previewOperation, runId: renewed.successorRunId,
    productConfirmationPolicy: { delegation: { profile: "route_a_renewed_window_20261207" } },
  } };
  assert.deepEqual(readV68Recovery(root, nextChange, nextPlan, finished), renewedRecord);
  assert.equal(readV68Recovery(root, nextChange, { ...nextPlan, previewOperation: {
    ...nextPlan.previewOperation, productConfirmationPolicy: undefined } }, finished), null);
});

test("v68 fences the same immutable recipient snapshot through dependency preparation", (t) => {
  const privateRoot = makeTempRoot("navia-v68-recipient-");
  t.after(() => removeTempRoot(privateRoot));
  const contents = "synthetic metadata bytes";
  const digest = createHash("sha256").update(contents).digest("hex");
  const snapshot = prepareV68RecipientSnapshot({ repositoryRoot: privateRoot, privateRoot, expectedSha256: digest,
    copyProvider: ({ ownedRoot }) => {
      const dbPath = path.join(ownedRoot, "runtime/vision-providers.sqlite3");
      fs.mkdirSync(path.dirname(dbPath), { mode: 0o700 });
      fs.writeFileSync(dbPath, contents);
      return { dbPath };
    } });
  assert.ok(snapshot);
  const dependency = { paths: { visionProviderSourceDb: snapshot.dbPath },
    dependencies: { visionProviderSourceDb: { providerMetadataSha256: digest } } };
  assert.equal(v68RecipientSnapshotMatches(snapshot, dependency), true);
  assert.equal(v68RecipientSnapshotMatches(snapshot, { ...dependency, paths: {} }), false);
  assert.equal(v68RecipientSnapshotMatches(snapshot, { ...dependency, dependencies: {} }), false);
  assert.equal(v68RecipientEnvironmentAllowed({ HOME: "/tmp/owned" }), true);
  assert.equal(v68RecipientEnvironmentAllowed({ NAVIA_B5_TEST_DB_PATH: "/tmp/not-the-fresh-settings" }), false);
  assert.equal(v68RecipientEnvironmentAllowed({ NAVIA_B6_TEST_COOKIE: "" }), false);
  fs.chmodSync(snapshot.dbPath, 0o600);
  fs.writeFileSync(snapshot.dbPath, "drift");
  fs.chmodSync(snapshot.dbPath, 0o400);
  assert.equal(v68RecipientSnapshotMatches(snapshot, dependency), false);
});

test("v68 diagnostic, candidate and runner use byte-identical production metadata copies", (t) => {
  const root = makeTempRoot("navia-v68-metadata-composition-");
  t.after(() => removeTempRoot(root));
  fs.mkdirSync(path.join(root, ".navia"), { mode: 0o700 });
  const sourceDb = path.join(root, ".navia/navia.sqlite3");
  bootstrapHandoffProviderMetadata(sourceDb, "/usr/bin/python3");
  const fresh = name => {
    const directory = path.join(root, name);
    fs.mkdirSync(directory, { mode: 0o700 });
    return directory;
  };
  const diagnostic = visionProviderHelper.prepareOwnedVisionProviderMetadata({ sourceDb, ownedRoot: fresh("diagnostic") });
  const digest = filename => createHash("sha256").update(fs.readFileSync(filename)).digest("hex");
  const snapshot = prepareV68RecipientSnapshot({ repositoryRoot: root, privateRoot: fresh("candidate"),
    expectedSha256: digest(diagnostic.dbPath) });
  assert.ok(snapshot);
  const runner = visionProviderHelper.prepareOwnedVisionProviderMetadata({
    sourceDb: snapshot.dbPath, ownedRoot: fresh("runner"), expectedMetadataSha256: snapshot.sha256,
  });
  assert.equal(digest(runner.dbPath), digest(diagnostic.dbPath));
  fs.chmodSync(snapshot.dbPath, 0o600);
  const modify = spawnSync("/usr/bin/python3", ["-c",
    "import sqlite3,sys; db=sqlite3.connect(sys.argv[1]); db.execute('update vision_providers set model=?', ('drifted',)); db.commit(); db.close()",
    snapshot.dbPath], { encoding: "utf8", timeout: 5000 });
  assert.equal(modify.status, 0);
  fs.chmodSync(snapshot.dbPath, 0o400);
  const refused = fresh("refused");
  assert.throws(() => visionProviderHelper.prepareOwnedVisionProviderMetadata({
    sourceDb: snapshot.dbPath, ownedRoot: refused, expectedMetadataSha256: snapshot.sha256,
  }), /copied Provider metadata does not match/);
  assert.equal(fs.existsSync(path.join(refused, "runtime/vision-providers.sqlite3")), false);
  assert.throws(() => visionProviderHelper.prepareOwnedVisionProviderMetadata({
    sourceDb, ownedRoot: fresh("malformed"), expectedMetadataSha256: "",
    run: () => assert.fail("must not invoke the copy"),
  }), /metadata binding is invalid/);
});

test("the v6 terminal preserves the negative acquisition observation of a refused machine row", () => {
  const record = earlyAuthorityTerminal({ closeout: { negativeAuthorityAcquisition: negativeAcquisition() } });
  record.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.equal(record.schemaVersion, "navia-hpreview-bounded-terminal/v6");
  assert.equal(record.sources[0].disposition, "unknown");
  assert.equal(record.primarySourceAttribution.qualified, false);
  assert.deepEqual(record.negativeAuthorityAcquisition, negativeAcquisition());
  assert.equal(record.negativeAuthorityAcquisition.taskIdentityBound, false);
  assert.equal(record.negativeAuthorityAcquisition.sourceQualified, false);
  assert.equal(validatePublicPreviewTerminal(record), true);
});

test("the negative acquisition row is absent when the closeout carries none", () => {
  const record = earlyAuthorityTerminal();
  record.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.equal(Object.hasOwn(record, "negativeAuthorityAcquisition"), false);
  assert.equal(validatePublicPreviewTerminal(record), true);
});

test("a malformed negative acquisition observation never reaches the terminal", () => {
  for (const value of [null, "observation", [], { ...negativeAcquisition(), rawBody: "private" },
    { ...negativeAcquisition(), sourceQualified: true }, { ...negativeAcquisition(), taskIdentityBound: true },
    { ...negativeAcquisition(), acquisitionState: "succeeded" }]) {
    const record = earlyAuthorityTerminal({ closeout: { negativeAuthorityAcquisition: value } });
    record.registrySha256 = ACTIVE_REGISTRY_SHA256;
    assert.equal(Object.hasOwn(record, "negativeAuthorityAcquisition"), false);
    assert.equal(validatePublicPreviewTerminal(record), true);
  }
});

test("the negative acquisition row cannot accompany a qualified source, a proof, a task or a PASS", () => {
  const base = earlyAuthorityTerminal({ closeout: { negativeAuthorityAcquisition: negativeAcquisition() } });
  base.registrySha256 = ACTIVE_REGISTRY_SHA256;
  assert.equal(validatePublicPreviewTerminal(base), true);
  for (const mutate of [
    record => { record.previewReadyObserved = true; record.operationSucceeded = true; },
    record => { record.sources[0].disposition = "complete"; },
    record => { record.sources[0].requestCount = 1; },
    record => { record.sources[0].attemptCount = 1; },
    record => { record.sources[1].qualified = true; },
    record => { record.sources[1].artifactBound = true; },
    record => { record.primarySourceAttribution.qualified = true; },
    record => { record.previewPredicate.primarySourceQualified = true; },
    record => { record.previewPredicate.primaryArtifactBound = true; },
    record => { record.previewPredicate.primaryDisplayCaptured = true; },
    record => { record.mediaTaskTerminal = { state: "blocked", reason: "unknown" }; },
    record => { record.graphOutboundRequests = 1; },
    record => { record.requestTotalsKnown = true; },
    record => { record.actionLedger.mediaTask = 1; },
    record => { record.actionLedger.providerCall = 1; },
    record => { record.actionLedger.runtimeSynthesize = 1; },
    record => { record.actionLedger.sourceCompletion = 1; },
    record => { record.actionLedger.displayOperation = 1; },
  ]) {
    const record = structuredClone(base);
    mutate(record);
    assert.equal(validatePublicPreviewTerminal(record), false, mutate.toString());
  }
});

test("the negative acquisition row keeps the exact key set and never leaks a private identity", () => {
  const record = earlyAuthorityTerminal({ closeout: { negativeAuthorityAcquisition: negativeAcquisition() } });
  record.registrySha256 = ACTIVE_REGISTRY_SHA256;
  const text = JSON.stringify(record);
  for (const forbidden of ["media_task_", "portal:bilibili", "httpStatus", "rawBody", "Cookie", "Bearer"]) {
    assert.equal(text.includes(forbidden), false, forbidden);
  }
  assert.equal(validateNegativeAuthorityAcquisitionObservation(record.negativeAuthorityAcquisition).ok, true);
  // An extra key on the terminal itself is still refused.
  assert.equal(validatePublicPreviewTerminal({ ...record, privateRoot: "/tmp/private" }), false);
});

test("every historical terminal version stays valid without the negative acquisition row", () => {
  const base = earlyAuthorityTerminal();
  base.registrySha256 = ACTIVE_REGISTRY_SHA256;
  for (const [version, mutate] of [
    ["v1", record => { delete record.primarySourceAttribution; delete record.graphOutcome;
      delete record.toolIdentityDiagnostics; delete record.permissionFieldDiagnostics;
      delete record.mediaTaskTerminal; delete record.graphOutboundRequests; }],
    ["v2", record => { delete record.graphOutcome; delete record.toolIdentityDiagnostics;
      delete record.permissionFieldDiagnostics; delete record.mediaTaskTerminal;
      delete record.graphOutboundRequests; }],
    ["v3", record => { delete record.toolIdentityDiagnostics; delete record.permissionFieldDiagnostics;
      delete record.mediaTaskTerminal; delete record.graphOutboundRequests; }],
    ["v4", record => { delete record.permissionFieldDiagnostics; delete record.mediaTaskTerminal;
      delete record.graphOutboundRequests; }],
    ["v5", record => { delete record.mediaTaskTerminal; delete record.graphOutboundRequests; }],
  ]) {
    const record = structuredClone(base);
    mutate(record);
    record.schemaVersion = `navia-hpreview-bounded-terminal/${version}`;
    assert.equal(validatePublicPreviewTerminal(record), true, version);
    // A negative acquisition row on a pre-v6 terminal is refused: the row
    // belongs to the v6 key set alone.
    record.negativeAuthorityAcquisition = negativeAcquisition();
    assert.equal(validatePublicPreviewTerminal(record), false, `${version} with row`);
  }
});

// The authority envelope carries the operator attribution pair. The pair is
// optional for the legacy generations and, when it is present, it is accepted
// only as a complete and exactly bound pair on both records.
const authorityEnvelopeScope = () => ({
  decisionId: "decision_0123456789abcdef0123456789abcdef",
  purpose: "stage-c-hpreview",
  notBeforeUtc: "2026-12-13T00:00:00Z",
  expiresAtUtc: "2026-12-13T02:00:00Z",
  maximumStarts: { total: 2, localQualification: 1, dualPreview: 1 },
  allowedEffects: {
    localQualification: { browser: 1, cookie: 0, provider: 0, publicMetadata: 0, sources: [], retries: 0 },
    dualPreview: {
      browser: 1, cookie: 1, provider: 16, publicMetadata: 2, retries: 0,
      sources: [
        { order: 5, bvid: "BV1HTbi6LERi", mode: "full", requests: 8, graph: 1 },
        { order: 6, bvid: "BV1qM9fB8Eb2", mode: "core", requests: 8, graph: 0 },
      ],
    },
  },
});

const authorityEnvelopeIntent = scope => ({
  effect: "dualPreview", slot: 2, effectSlot: 1,
  runId: "gc-b6b-20261213T010101Z",
  authorizationId: "authorization-hpreview-c3b-20261213T010101Z",
  planSha256: "e".repeat(64),
  latestStartUtc: "2026-12-13T00:45:00Z",
  sessionStopUtc: "2026-12-13T01:00:00Z",
  cleanupByUtc: "2026-12-13T01:10:00Z",
  deleteByUtc: "2026-12-13T01:20:00Z",
  effects: scope.allowedEffects.dualPreview,
});

const authorityEnvelopeBytes = (scope, { envelope = {}, approval = {} } = {}) => {
  const approvalBytes = Buffer.from(JSON.stringify({
    schemaVersion: "navia-preview-standing-user-decision/v1", decision: "approved", ...scope, ...approval,
  }));
  const envelopeBytes = Buffer.from(JSON.stringify({
    schemaVersion: "navia-preview-authority-envelope/v1",
    approvalSha256: createHash("sha256").update(approvalBytes).digest("hex"), ...scope, ...envelope,
  }));
  return { envelopeBytes, approvalBytes };
};

const checkAuthorityEnvelope = (bytes, intent) => checkPreviewAuthorityEnvelope({
  ...bytes,
  expectedSha256: createHash("sha256").update(bytes.envelopeBytes).digest("hex"),
  approvalSha256: createHash("sha256").update(bytes.approvalBytes).digest("hex"),
  intent, previousCloseoutVerified: true, previousCloseoutSha256: "f".repeat(64),
  now: Date.parse("2026-12-13T00:30:00Z"),
});

test("the operator attribution pair is accepted only as a complete and exactly bound pair", () => {
  const scope = authorityEnvelopeScope();
  const intent = authorityEnvelopeIntent(scope);
  const migration = { path: V108_OPERATOR_MIGRATION.path, sha256: V108_OPERATOR_MIGRATION.sha256 };
  const pair = { operatorRole: V108_OPERATOR_ROLE, operatorRoleMigration: migration };
  // A legacy envelope without the pair keeps its previous conclusion.
  assert.deepEqual(checkAuthorityEnvelope(authorityEnvelopeBytes(scope), intent),
    { ok: true, code: null, decisionId: scope.decisionId });
  // The complete pair is accepted on both records.
  assert.deepEqual(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, { envelope: pair, approval: pair }), intent),
    { ok: true, code: null, decisionId: scope.decisionId });
  // Half a pair is refused on the record that carries it.
  assert.equal(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, {
    envelope: { operatorRole: V108_OPERATOR_ROLE } }), intent).code, "envelope_shape");
  assert.equal(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, {
    approval: { operatorRole: V108_OPERATOR_ROLE } }), intent).code, "approval_scope");
  // A pair on one record alone is refused.
  assert.equal(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, { envelope: pair }), intent).code, "approval_scope");
  assert.equal(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, { approval: pair }), intent).code, "approval_scope");
  // Two pairs that disagree are refused.
  assert.equal(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, {
    envelope: pair, approval: { ...pair, operatorRole: "Codex" } }), intent).code, "approval_scope");
  // A malformed migration binding is refused.
  for (const operatorRoleMigration of [
    { ...migration, extra: true },
    { path: "", sha256: migration.sha256 },
    { path: migration.path, sha256: "not-a-digest" },
    { path: migration.path },
    "not-an-object",
  ]) {
    const broken = { operatorRole: V108_OPERATOR_ROLE, operatorRoleMigration };
    assert.equal(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, {
      envelope: broken, approval: broken }), intent).code, "envelope_shape", JSON.stringify(operatorRoleMigration));
  }
  // An empty operator role is refused.
  const blank = { operatorRole: "  ", operatorRoleMigration: migration };
  assert.equal(checkAuthorityEnvelope(authorityEnvelopeBytes(scope, { envelope: blank, approval: blank }), intent).code,
    "envelope_shape");
});

test("the frozen operator role migration binds the ordinal 45 role to its record and its review", () => {
  const root = path.resolve(fileURLToPath(import.meta.url), "../../../..");
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const migrationBytes = fs.readFileSync(path.join(root, V108_OPERATOR_MIGRATION.path));
  assert.equal(sha(migrationBytes), V108_OPERATOR_MIGRATION.sha256);
  const migration = JSON.parse(migrationBytes.toString("utf8"));
  assert.equal(migration.previousOperator, "Codex");
  assert.equal(migration.newOperator, "ClaudeCode");
  assert.equal(migration.newOperatorRole, V108_OPERATOR_ROLE);
  assert.equal(migration.migrationKind, "explicit_role_migration");
  assert.equal(migration.approvedBy, "user");
  assert.equal(migration.externalActionsAllowed, false);
  assert.equal(migration.stagePass, false);
  assert.equal(migration.formalStagePassClaimed, false);
  assert.equal(migration.frozenRecordsUnchanged, true);
  assert.equal(migration.requiresIndependentReview, true);
  const binding = migration.operatorAttributionBinding;
  assert.equal(binding.rule, "operator_field_change_requires_bound_migration_record");
  assert.deepEqual([...binding.requiredFields].sort(), ["operatorRole", "operatorRoleMigration"]);
  assert.deepEqual([...binding.requiredOn].sort(),
    ["navia-preview-authority-envelope/v1", "navia-preview-standing-user-decision/v1"]);
  assert.equal(binding.operatorRoleValue, V108_OPERATOR_ROLE);
  assert.deepEqual(binding.migrationBindingShape, { path: V108_OPERATOR_MIGRATION.path, sha256: "self" });
  // The independent review of that record is the only thing that made the
  // migration usable, and it is bound to the record it reviewed.
  const reviewBytes = fs.readFileSync(path.join(root, V108_OPERATOR_MIGRATION_REVIEW.path));
  assert.equal(sha(reviewBytes), V108_OPERATOR_MIGRATION_REVIEW.sha256);
  const review = JSON.parse(reviewBytes.toString("utf8"));
  assert.equal(review.independent, true);
  assert.equal(review.result, "OFFLINE_SCOPE_READY");
  assert.equal(review.liveActions, false);
  assert.equal(review.externalActions, 0);
  assert.equal(review.stagePass, false);
  assert.deepEqual(review.reviewed, { path: V108_OPERATOR_MIGRATION.path, sha256: V108_OPERATOR_MIGRATION.sha256 });
});
