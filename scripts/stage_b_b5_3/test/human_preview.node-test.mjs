import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { performance } from "node:perf_hooks";
import { EventEmitter } from "node:events";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { parseStrictJson } from "../lib/strict_json.mjs";
import { dispositionForQualityStatus } from "../lib/contracts.mjs";
import { ACTIVE_REGISTRY_SHA256 } from "../lib/registry.mjs";
import { SOURCE_PRODUCER_STAGES } from "../lib/source_producer_stages.mjs";
import { appendLedgerEvent, readStageAccounting, LEDGER_SCHEMA_V3 } from "../lib/action_ledger.mjs";
import { secondaryQualification } from "../lib/secondary_qualification.mjs";
import { buildPublicPreviewTerminal, previewReadinessDefects, projectLivePreviewHandoff, readBoundPreviewCloseout,
  validatePublicPreviewTerminal, waitForPreviewReady, monitorCompletePreviewWindow } from "../bounded_human_preview_operation.mjs";
import { projectPreviewGraphRefusal, projectPreviewMachine, projectPreviewMetadata } from "../lib/preview_closeout.mjs";
import { assertHumanPreviewIdentity, assertHumanPreviewPrerequisites, assertNoKnownPreviewSourceRefusal, createGraphAdmission, waitForHumanEnd, runHumanPreview,
  projectConceptEntry, projectConceptOperation, projectConceptFailureDiagnostic, projectCombinationRecord, provePreviewGraphOutbound,
  projectPreviewProviderTransport, verifyCoreViewSwitching, clickAndRequireLocatedSeek,
  CONCEPT_FAILURE_CLASSES, HUMAN_PREVIEW_FAILURE, HUMAN_PREVIEW_MAX_MS, assertAdditionalCoreSource, prepareAdditionalCoreTab, refreshCoreViewAvailability,
  bindProductGraphConfirmation, productGraphRequestMatchesConfirmation, validatePreviewRunBinding,
  readHumanPreviewGraphCleanupKnown, runOrder6PreviewIfAdmitted,
  waitForTrustedProductConfirmation, createWorkspaceEvidence, ROUTE_A_GRAPH_APPROVAL } from "../lib/human_preview.mjs";

test("workspace evidence binds origin and task revision, excludes consent on success and failure", async t => {
  const privateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-workspace-capture-"));
  t.after(() => fs.rmSync(privateRoot, { force: true, recursive: true }));
  const root = path.join(privateRoot, "async-workspace-capture");
  const context = {}, task = "media_task_" + "a".repeat(32);
  let host = "owned", revision = "4", consent = false, screens = 0, showAfterCapture = false, transient = false;
  const frame = {};
  const surface = { screenshot: async ({ mask }) => {
    assert.match(mask.selector, /media-concept-confirm/);
    assert.match(mask.selector, /media-runtime-details/);
    assert.match(mask.selector, /data-evidence-return-id/);
    assert.match(mask.selector, /video,audio,iframe/);
    screens++;
    consent = showAfterCapture;
    if (transient) page.emit("framenavigated", frame);
    return Buffer.from("89504e470d0a1a0a", "hex");
  } };
  const shell = { locator: () => surface, getAttribute: async name => name === "data-task-id" ? task : revision,
    evaluateHandle: async () => ({ evaluate: async () => !consent, dispose: async () => {} }) };
  const page = Object.assign(new EventEmitter(), {
    url: () => `chrome-extension://${host}/workspace.html#/media/tasks/${task}/outline`,
    context: () => context, mainFrame: () => frame, getByTestId: () => shell,
    locator: selector => ({ selector, count: async () => Number(consent) }),
  });
  const signal = new AbortController();
  const proof = createWorkspaceEvidence({ context, extensionId: "owned", privateRoot, runId: "synthetic",
    signal: signal.signal, deadline: 8000, now: () => 5, sleep: async () => {} });
  host = "foreign";
  await proof.still("c1-order5", page, task, 4);
  host = "owned"; revision = "3";
  await proof.still("c1-order6", page, task, 4);
  revision = "4"; consent = true;
  await proof.still("failure", page, task, 4);
  assert.equal(screens, 0);
  consent = false; showAfterCapture = true;
  await proof.still("c2-timeline", page, task, 4);
  assert.equal(screens, 1);
  assert.deepEqual(fs.readdirSync(root), ["manifest.json"]);
  consent = false; showAfterCapture = false; transient = true;
  await proof.still("c3-reopened", page, task, 4);
  assert.deepEqual(fs.readdirSync(root), ["manifest.json"]);
  transient = false;
  await proof.still("c1-evidence5", page, task, 4, `#/media/tasks/${task}/evidence/expected`);
  assert.deepEqual(fs.readdirSync(root), ["manifest.json"]);
  await proof.still("c0-return", page, task, 4);
  signal.abort();
  await proof.still("c4-narrow", page, task, 4);
  const receipt = JSON.parse(fs.readFileSync(path.join(root, "manifest.json")));
  assert.equal(receipt.cases.find(r => r.id === "c0-return").frames.length, 1);
  assert.equal(receipt.cases.find(r => r.id === "c4-narrow").reason, "capture_stopped");
  assert.equal(receipt.cases.filter(r => r.status === "captured").length, 1);
  assert.ok(!JSON.stringify(receipt).includes(task));
});

test("workspace evidence requires C4 keyboard focus within the captured surface", async t => {
  const privateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-workspace-focus-"));
  t.after(() => fs.rmSync(privateRoot, { force: true, recursive: true }));
  const context = {}, task = "focus-task";
  let within = false, loseFocus = false, shots = 0;
  const bounds = { left: 10, top: 10, right: 80, bottom: 40 };
  const focus = { matches: selector => selector === ":focus-visible", getBoundingClientRect: () => bounds };
  const main = { ownerDocument: { activeElement: focus, defaultView: { innerWidth: 640, innerHeight: 720 } },
    contains: element => within && element === focus, getBoundingClientRect: () => bounds };
  const surface = {
    evaluate: async fn => fn(main),
    screenshot: async () => {
      shots++;
      if (loseFocus) within = false;
      return Buffer.from("89504e470d0a1a0a", "hex");
    },
  };
  const shell = { locator: () => surface, getAttribute: async name => name === "data-task-id" ? task : "4",
    evaluateHandle: async () => ({ evaluate: async () => true, dispose: async () => {} }) };
  const page = Object.assign(new EventEmitter(), {
    url: () => `chrome-extension://owned/workspace.html#/media/tasks/${task}/outline`,
    context: () => context, getByTestId: () => shell,
    locator: () => ({ count: async () => 0 }),
  });
  for (const [i, startWithin, move, expectedShots, status] of [
    [0, false, false, 0, "not_verified"], [1, true, true, 1, "not_verified"], [2, true, false, 1, "captured"],
  ]) {
    const runRoot = path.join(privateRoot, String(i));
    fs.mkdirSync(runRoot);
    within = startWithin;
    loseFocus = move;
    shots = 0;
    const evidence = createWorkspaceEvidence({ context, extensionId: "owned", privateRoot: runRoot,
      runId: "synthetic", deadline: 8000, now: () => 5 });
    await evidence.still("c4-narrow", page, task, 4);
    const captureRoot = path.join(runRoot, "async-workspace-capture");
    const [row] = JSON.parse(fs.readFileSync(path.join(captureRoot, "manifest.json"))).cases;
    assert.equal(shots, expectedShots);
    assert.equal(row.status, status);
    assert.equal(row.frames.length, Number(status === "captured"));
    assert.equal(fs.readdirSync(captureRoot).length, 1 + row.frames.length);
    if (status !== "captured") assert.equal(row.reason, "capture_keyboard_focus_unproved");
  }
});

test("bounded samples retain product outcome and never mark failed actions captured", async t => {
  const privateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-workspace-capture-"));
  t.after(() => fs.rmSync(privateRoot, { force: true, recursive: true }));
  const ctx = {};
  let time = 0, steps = 0, oversize = false;
  const page = Object.assign(new EventEmitter(), { context: () => ctx,
    url: () => "chrome-extension://owned/workspace.html#/media/tasks/id/outline",
    locator: () => ({ count: async () => 0 }), getByTestId: () => ({
      getAttribute: async name => name.endsWith("revision") ? "1" : "id",
      evaluateHandle: async () => ({ evaluate: async () => true, dispose: async () => {} }),
      locator: () => ({ screenshot: async () => oversize ? Buffer.alloc(1048577) : Buffer.from("89504e470d0a1a0a", "hex") }),
    }) });
  const proof = createWorkspaceEvidence({ context: ctx, extensionId: "owned", privateRoot, runId: "synthetic",
    deadline: 25000, now: () => time, sleep: async ms => { time += ms; } });
  assert.equal(await proof.during("c2-order5", page, "id", 1, async () => {
    await new Promise(resolve => setImmediate(resolve));
    return ++steps;
  }), 1);
  await assert.rejects(() => proof.during("c2-order6", page, "id", 1, async () => { throw new Error("action failed"); }), /action failed/);
  oversize = true;
  assert.equal(await proof.during("c3-layout", page, "id", 1, async () => ++steps), 2);
  const x = JSON.parse(fs.readFileSync(path.join(privateRoot, "async-workspace-capture/manifest.json")));
  assert.equal(x.cases[0].status, "captured");
  assert.ok(x.cases[0].frames.length >= 2 && x.cases[0].frames.length <= 24);
  assert.equal(x.cases[1].reason, "action_not_proved");
  assert.equal(x.cases[2].reason, "capture_bytes_refused");
  assert.equal(x.cases[2].frames.length, 0);
});

test("an immediate action cannot turn before/after screenshots into a recorded transition", async t => {
  const privateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-workspace-capture-"));
  t.after(() => fs.rmSync(privateRoot, { force: true, recursive: true }));
  const context = {};
  let time = 0;
  const page = Object.assign(new EventEmitter(), { context: () => context,
    url: () => "chrome-extension://owned/workspace.html#/media/tasks/id/outline",
    locator: () => ({ count: async () => 0 }), getByTestId: () => ({
      getAttribute: async name => name.endsWith("revision") ? "1" : "id",
      evaluateHandle: async () => ({ evaluate: async () => true, dispose: async () => {} }),
      locator: () => ({ screenshot: async () => Buffer.from("89504e470d0a1a0a", "hex") }),
    }) });
  const evidence = createWorkspaceEvidence({ context, extensionId: "owned", runId: "synthetic", privateRoot,
    deadline: 8000, now: () => time, sleep: async ms => { time += ms; } });
  await evidence.during("c2-order5", page, "id", 1, async () => true);
  const receipt = JSON.parse(fs.readFileSync(path.join(privateRoot, "async-workspace-capture/manifest.json")));
  assert.equal(receipt.cases[0].status, "not_verified");
  assert.equal(receipt.cases[0].reason, "capture_incomplete");
});

test("evidence seek requires a fresh request-bound receipt and emits only stable failure codes", async () => {
  const run = async ({ outcome = "located", neverFresh = false, productCode = null, phase = null, detailDrift = false } = {}) => {
    let clicked = 0, observedAt = "old", currentOutcome = "located", clock = 0;
    const value = name => ({
      "data-seek-observed-at": observedAt,
      "data-seek-requested-ms": "1200",
      "data-seek-outcome": currentOutcome,
      "data-seek-failure-code": productCode,
      "data-seek-failure-phase": phase,
    })[name] ?? null;
    const receipt = { first() { return this; }, count: async () => 1, getAttribute: async name => value(name),
      evaluate: async fn => fn({ getAttribute: name => detailDrift && name === "data-seek-observed-at" ? "other" : value(name) }) };
    const alert = { first() { return this; }, count: async () => 0 };
    const control = { locator: selector => selector.includes('role="alert"') ? alert : receipt };
    const button = { getAttribute: async () => "1200", click: async () => {
      clicked += 1;
      if (!neverFresh) { observedAt = "new"; currentOutcome = outcome; }
    } };
    const workspace = { locator: () => ({ filter: () => ({ first: () => control }) }) };
    const promise = clickAndRequireLocatedSeek({ workspace, button, deadline: 300,
      remaining: () => 300 - clock, now: () => clock,
      sleep: async ms => { clock += ms; } });
    return { promise, clicks: () => clicked };
  };
  const success = await run();
  assert.equal((await success.promise).outcome, "located");
  assert.equal(success.clicks(), 1);
  for (const [outcome, code] of [["fallback", "B6_PREVIEW_SEEK_FALLBACK"],
    ["blocked", "B6_PREVIEW_SEEK_BLOCKED"], ["unknown", "B6_PREVIEW_SEEK_RECEIPT_INVALID"]]) {
    const result = await run({ outcome });
    await assert.rejects(result.promise, error => error.code === code);
    assert.equal(result.clicks(), 1);
  }
  for (const [productCode, code] of [
    ["V3_MEDIA_PAGE_IDENTITY_INCOMPLETE", "B6_PREVIEW_SEEK_BLOCKED_SOURCE"],
    ["V3_MEDIA_SEEK_INVALID", "B6_PREVIEW_SEEK_BLOCKED_TARGET"],
    ["V3_MEDIA_PLAYBACK_UNAVAILABLE", "B6_PREVIEW_SEEK_BLOCKED_PLAYBACK"],
    ["https://example.invalid/private?token=synthetic", "B6_PREVIEW_SEEK_BLOCKED"],
  ]) {
    const result = await run({ outcome: "blocked", productCode });
    await assert.rejects(result.promise, error => error.code === code && !error.message.includes(productCode));
    assert.equal(result.clicks(), 1);
  }
  for (const [phase, code] of [["command", "B6_PREVIEW_SEEK_BLOCKED_COMMAND"],
    ["observation", "B6_PREVIEW_SEEK_BLOCKED_OBSERVATION"]]) {
    const observed = await run({ outcome: "blocked", productCode: "V3_MEDIA_PLAYBACK_UNAVAILABLE", phase });
    await assert.rejects(observed.promise, error => error.code === code);
  }
  const drift = await run({ outcome: "blocked", productCode: "V3_MEDIA_SEEK_INVALID", detailDrift: true });
  await assert.rejects(drift.promise, error => error.code === "B6_PREVIEW_SEEK_BLOCKED");
  const timeout = await run({ neverFresh: true });
  await assert.rejects(timeout.promise, error => error.code === "B6_PREVIEW_SEEK_RECEIPT_TIMEOUT");
  assert.equal(timeout.clicks(), 1);
});

const key = "79dde359-0b4d-4380-923d-171611592777";
const graphOperationId = "11111111-1111-4111-8111-111111111111";
const taskId = "media_task_" + "a".repeat(32);
const runId = "gc-b6b-20261203T120000Z";
const derivativeSha256 = "b".repeat(64);
const runBindingReceipt = Object.freeze({
  schemaVersion: "navia-hpreview-run-source-binding/v1", runId, registrySha256: ACTIVE_REGISTRY_SHA256,
  order: 5, bvid: "BV1HTbi6LERi", taskId, sourceIdentity: "portal:bilibili:BV1HTbi6LERi:unit:1",
  taskRevision: 2, derivativeSha256, disposition: "complete", displayCaptured: true,
  displayAccountingKnown: true, attemptCount: 2, requestCount: 3,
});
const graphExpected = Object.freeze({ taskId, taskRevision: 2,
  sourceIdentity: "portal:bilibili:BV1HTbi6LERi:unit:1", semanticGenerationId: "11111111-1111-4111-8111-111111111111",
  evidenceCatalogSha256: "a".repeat(64), derivativeSha256: "b".repeat(64) });
const graphRecipient = Object.freeze({ providerId: "locked-provider", modelId: "locked-model",
  endpointClass: "minimax_chat_completions", structureMode: "direct", endpointOrigin: "https://provider.invalid",
  providerConfigSha256: "c".repeat(64) });
const graphStatus = Object.freeze({ schemaVersion: "navia-concept-status/v1", taskId,
  policyId: "concept-graph-grounded-v1", state: "absent", expectedInput: graphExpected,
  recipient: graphRecipient, availability: { canGenerate: true, failureCode: null },
  confirmationInputSha256: "d".repeat(64) });
const graphRequest = Object.freeze({ schemaVersion: "navia-concept-request/v1", idempotencyKey: key,
  expected: graphExpected, policyId: "concept-graph-grounded-v1", consent: true,
  confirmation: { purposeId: "concept-graph-grounded-v1", inputSha256: graphStatus.confirmationInputSha256,
    recipientConfigSha256: graphRecipient.providerConfigSha256 } });

test("product graph confirmation binds exact source, revision, input and recipient", () => {
  const args = { taskId, bvid: "BV1HTbi6LERi", sourceIdentity: graphExpected.sourceIdentity,
    taskRevision: 2, runBindingReceipt, runId, registrySha256: ACTIVE_REGISTRY_SHA256, derivativeSha256 };
  const binding = bindProductGraphConfirmation(graphStatus, args);
  assert.ok(binding);
  assert.equal(validatePreviewRunBinding(runBindingReceipt, args)?.sha256, binding.runBindingSha256);
  assert.equal(productGraphRequestMatchesConfirmation(graphRequest, binding, taskId), true);
  for (const mutate of [
    status => ({ ...status, expectedInput: { ...status.expectedInput, sourceIdentity: "portal:bilibili:BV11t8w6oEtP:unit:1" } }),
    status => ({ ...status, expectedInput: { ...status.expectedInput, taskRevision: 3 } }),
    status => ({ ...status, expectedInput: { ...status.expectedInput, derivativeSha256: "f".repeat(64) } }),
  ]) assert.equal(bindProductGraphConfirmation(mutate(graphStatus), args), null);
  for (const changed of [
    { ...args, runId: "gc-b6b-20261203T120001Z" },
    { ...args, derivativeSha256: "f".repeat(64) },
    { ...args, runBindingReceipt: { ...runBindingReceipt, taskRevision: 3 } },
    { ...args, runBindingReceipt: { ...runBindingReceipt, disposition: "limited" } },
  ]) assert.equal(bindProductGraphConfirmation(graphStatus, changed), null);
  assert.equal(productGraphRequestMatchesConfirmation({ ...graphRequest, confirmation: {
    ...graphRequest.confirmation, recipientConfigSha256: "f".repeat(64) } }, binding, taskId), false);
  assert.equal(productGraphRequestMatchesConfirmation({ ...graphRequest, extra: true }, binding, taskId), false);
  assert.equal(productGraphRequestMatchesConfirmation({ ...graphRequest, idempotencyKey: "" }, binding, taskId), false);
  const changedInput = bindProductGraphConfirmation({ ...graphStatus,
    confirmationInputSha256: "e".repeat(64) }, args);
  assert.ok(changedInput);
  assert.equal(productGraphRequestMatchesConfirmation(graphRequest, changedInput, taskId), false);
  const changedRecipient = bindProductGraphConfirmation({ ...graphStatus,
    recipient: { ...graphRecipient, providerConfigSha256: "f".repeat(64) } }, args);
  assert.ok(changedRecipient);
  assert.equal(productGraphRequestMatchesConfirmation(graphRequest, changedRecipient, taskId), false);
});

test("order-6 attempt and task creation stay at zero unless the complete primary closes", async () => {
  const source = { order: "6", bvid: "BV1qM9fB8Eb2" };
  const ready = { disposition: "complete", artifactPublishedAndBound: true, displayCaptured: true,
    displayAccountingKnown: true, requestCount: 4, graphState: "published", graphCleanupState: "complete" };
  for (const defect of [
    { disposition: "limited" }, { artifactPublishedAndBound: false }, { displayCaptured: false },
    { displayAccountingKnown: false }, { requestCount: null }, { requestCount: 9 },
    { graphState: "failed" }, { graphCleanupState: "unknown" },
  ]) {
    let sourceAttempt = 0, taskCreated = 0;
    await assert.rejects(runOrder6PreviewIfAdmitted({ source, primary: { ...ready, ...defect },
      beforeSource: () => { sourceAttempt += 1; },
      prepare: () => { taskCreated += 1; } }));
    assert.equal(sourceAttempt, 0);
    assert.equal(taskCreated, 0);
  }
  let sourceAttempt = 0, taskCreated = 0;
  assert.equal(await runOrder6PreviewIfAdmitted({ source, primary: ready,
    beforeSource: () => { sourceAttempt += 1; },
    prepare: () => { taskCreated += 1; return "admitted"; } }), "admitted");
  assert.equal(sourceAttempt, 1);
  assert.equal(taskCreated, 1);
});

test("trusted confirmation is accepted only from the matching isolated CDP execution context", async () => {
  const session = new EventEmitter();
  let bindingName = null, bindingWorldName = null, isolatedWorldName = null, expression = null, detached = false;
  session.send = async (method, params = {}) => {
    if (method === "Page.getFrameTree") return { frameTree: { frame: { id: "main-frame" } } };
    if (method === "Page.createIsolatedWorld") { isolatedWorldName = params.worldName; return { executionContextId: 77 }; }
    if (method === "Runtime.addBinding") { bindingName = params.name; bindingWorldName = params.executionContextName; return {}; }
    if (method === "Runtime.evaluate") { expression = params.expression; assert.equal(params.contextId, 77); return {}; }
    return {};
  };
  session.detach = async () => { detached = true; };
  const context = { newCDPSession: async () => session };
  const waiting = waitForTrustedProductConfirmation({ context, page: {}, timeoutMs: 200 });
  while (!bindingName || !expression) await new Promise(resolve => setTimeout(resolve, 0));
  const tokenMatch = /globalThis\[("[^"]+")\]\(("[^"]+")\)/.exec(expression);
  assert.ok(tokenMatch);
  assert.equal(bindingWorldName, isolatedWorldName);
  assert.match(expression, /if\s*\(!event\.isTrusted\)\s*return/);
  assert.match(expression, /media-concept-confirm-send/);
  const token = JSON.parse(tokenMatch[2]);
  session.emit("Runtime.bindingCalled", { name: bindingName, executionContextId: 78, payload: token });
  assert.equal(await Promise.race([waiting.then(() => "settled"), new Promise(resolve => setTimeout(() => resolve("pending"), 5))]), "pending");
  session.emit("Runtime.bindingCalled", { name: bindingName, executionContextId: 77, payload: "not-the-click-token" });
  assert.equal(await Promise.race([waiting.then(() => "settled"), new Promise(resolve => setTimeout(() => resolve("pending"), 5))]), "pending");
  session.emit("Runtime.bindingCalled", { name: bindingName, executionContextId: 77, payload: token });
  assert.equal(await waiting, true);
  assert.equal(detached, true);
});

test("confirmation observer setup failure is not classified as a user timeout", async () => {
  const session = new EventEmitter();
  session.send = async method => method === "Page.getFrameTree" ? { frameTree: { frame: {} } } : {};
  session.detach = async () => {};
  await assert.rejects(waitForTrustedProductConfirmation({ context: { newCDPSession: async () => session },
    page: {}, timeoutMs: 5 }), /main frame was not observable/);

  const evaluation = new EventEmitter();
  evaluation.send = async method => {
    if (method === "Page.getFrameTree") return { frameTree: { frame: { id: "main-frame" } } };
    if (method === "Page.createIsolatedWorld") return { executionContextId: 77 };
    if (method === "Runtime.evaluate") return { exceptionDetails: { text: "synthetic setup failure" } };
    return {};
  };
  evaluation.detach = async () => {};
  await assert.rejects(waitForTrustedProductConfirmation({ context: { newCDPSession: async () => evaluation },
    page: {}, timeoutMs: 5 }), /observer could not be installed/);
});
const valid = { order: "5", bvid: "BV1HTbi6LERi", displayMode: "v2", canaryMode: null, sealed: true };

async function additionalScenario({ badOwner = false, badCreated = false, badProjection = false,
  badDisplay = false, badPlayer = false, refuseGrant = false, refuseQualification = false, refusePublication = false,
  refuseSynthesis = false, duplicateSend = false } = {}) {
  const source = { order: "6", bvid: "BV1qM9fB8Eb2" };
  const id = "media_task_" + "6".repeat(32), identity = "portal:bilibili:" + source.bvid + ":unit:1";
  const listeners = new Set(), events = [], stages = [];
  let pages = 0, guard, forwarded = 0, seekObservedAt = "old";
  const response = (route, body, status = 200) => ({ url: () => "http://127.0.0.1:17861" + route,
    request: () => ({ method: () => "POST" }), status: () => status, ok: () => status === 200, json: async () => body });
  const emit = async value => { for (const listener of listeners) await listener(value); };
  const interception = { request: () => ({ method: () => "POST",
    url: () => `http://127.0.0.1:17861/v1/media/tasks/${id}/comprehension/synthesize`,
    postDataJSON: () => ({ expectedRevision: 1, consent: true, style: "structured" }) }),
    continue: async () => { forwarded++; events.push("forwarded"); }, abort: async () => events.push("blocked") };
  const locator = label => ({ waitFor: async () => {}, first() { return this; }, filter() { return this; },
    count: async () => 1,
    getAttribute: async name => ({ "data-seek-ms": "1000", "data-seek-observed-at": seekObservedAt,
      "data-seek-requested-ms": "1000", "data-seek-outcome": "located" })[name] ?? null,
    isVisible: async () => false,
    click: async () => {
      events.push(label);
      if (label.includes("data-seek-ms")) seekObservedAt = "fresh";
      if (label.includes("navia-floating-launcher")) await emit(response("/v1/media/acquisitions/resolve", { data: { disposition: "created", authoritativeTaskId: id } }, 201));
      if (label === "允许并生成") {
        await guard(interception);
        if (duplicateSend) await guard(interception);
        await emit(response(`/v1/media/tasks/${id}/comprehension/synthesize`,
          { data: { projection: { task: { taskId: badProjection ? taskId : id } } } }, refuseSynthesis ? 503 : 200));
      }
    }, locator: name => locator(name) });
  const page = () => ({ goto: async url => events.push(url), locator,
    frameLocator: () => ({ locator }), getByRole: (_role, options) => locator(options.name),
    getByTestId: locator, waitForFunction: async () => {}, evaluate: async () => {}, bringToFront: async () => events.push("owned-focus"),
    url: () => "https://www.bilibili.com/video/" + (badPlayer ? "BV1HTbi6LERi" : source.bvid) });
  const context = { newPage: async () => { pages++; return page(); }, on: (_name, fn) => listeners.add(fn),
    off: (_name, fn) => listeners.delete(fn), route: async (_match, fn) => { guard = fn; } };
  const api = async (route, method = "GET", _cleanup, _until, body) => {
    events.push(method + " " + route);
    if (route.includes("/acquisitions/")) return { data: { task: { taskId: id, sourceIdentity: badOwner ? "portal:attacker:" + source.bvid + ":unit:1" : identity } } };
    if (method === "POST") {
      assert.deepEqual(body, { sourceIdentity: identity });
      return { data: { task: { taskId: badCreated ? taskId : id, sourceIdentity: identity } } };
    }
    if (route.endsWith("/workspace")) return { data: { workspace: { semanticState: "current",
      binding: { taskId: badDisplay ? taskId : id }, display: { state: "committed" } } } };
    return { data: { task: { taskId: id, sourceIdentity: identity, state: "ready", revision: 1 } } };
  };
  let result = null, error = null;
  try {
    result = await prepareAdditionalCoreTab({ context, extensionId: "synthetic-extension", source,
      primaryTaskId: taskId, api, runtimePort: 17861, deadline: performance.now() + 5000,
      signal: new AbortController().signal,
      onStage: stage => { stages.push(stage); },
      beforeSource: () => { events.push("grant"); if (refuseGrant) throw Error("refused"); },
      qualifySource: binding => { assert.deepEqual(binding, { taskId: id, sourceIdentity: identity });
        events.push("qualified"); if (refuseQualification) throw Error("refused"); },
      taskCreated: () => events.push("task-created"), synthesisAdmitted: () => events.push("synthesis-admitted"),
      verifyPublication: () => {
        if (refusePublication) throw Error("unproved");
        return { artifactBound: true, displayCleanupKnown: true, displayAccountingKnown: true,
          requestCount: 3, qualityStatus: "complete", taskRevision: 2 };
      } });
  } catch (caught) { error = caught; }
  return { result, error, events, stages, pages, forwarded, listeners: listeners.size };
}

test("two-video preview adds only the exact declared secondary source", () => {
  assert.doesNotThrow(() => assertAdditionalCoreSource(null));
  assert.doesNotThrow(() => assertAdditionalCoreSource({ order: "6", bvid: "BV1qM9fB8Eb2" }));
  for (const source of [{}, { order: 6, bvid: "BV1qM9fB8Eb2" }, { order: "6", bvid: "BV1HTbi6LERi" },
    { order: "6", bvid: "BV1qM9fB8Eb2", extra: true }]) assert.throws(() => assertAdditionalCoreSource(source));
});

test("second UI flow reuses browser, consumes before navigation, qualifies before one synthesis, and seeks its own video", async () => {
  const facts = await additionalScenario();
  assert.equal(facts.error, null);
  assert.equal(facts.pages, 2);
  assert.equal(facts.forwarded, 1);
  assert.equal(facts.listeners, 0);
  assert.equal(facts.result.bvid, "BV1qM9fB8Eb2");
  assert.equal(facts.result.coreReady, true);
  assert.equal(facts.result.seekLocated, true);
  assert.deepEqual(facts.stages, ["source_entry", "task_creation", "media_ready", "source_qualification",
    "synthesis", "publication", "seek"]);
  assert.equal(facts.events[0], "grant");
  assert.ok(facts.events.indexOf("qualified") < facts.events.indexOf("forwarded"));
  assert.ok(facts.events.indexOf("synthesis-admitted") < facts.events.indexOf("forwarded"));
});

for (const defect of ["badOwner", "badCreated", "badProjection", "badDisplay", "badPlayer", "refuseGrant", "refuseQualification", "refuseSynthesis", "duplicateSend", "refusePublication"]) {
  test(`second UI flow refuses ${defect} without retry or foreign publication`, async () => {
    const facts = await additionalScenario({ [defect]: true });
    assert.ok(facts.error);
    assert.equal(facts.result, null);
    assert.equal(facts.listeners, 0);
    assert.ok(facts.forwarded <= 1);
    if (["badOwner", "badCreated", "refuseGrant", "refuseQualification"].includes(defect)) assert.equal(facts.forwarded, 0);
    if (defect === "refuseGrant") assert.equal(facts.pages, 0);
    if (["badOwner", "refuseSynthesis", "refusePublication"].includes(defect)) assert.equal(facts.error.previewCritical, true);
    if (defect === "refuseQualification") {
      assert.equal(facts.error.previewCritical, true);
      assert.deepEqual(facts.stages, ["source_entry", "task_creation", "media_ready", "source_qualification"]);
      assert.deepEqual(facts.events.filter(event => ["task-created", "qualified", "synthesis-admitted"].includes(event)),
        ["task-created", "qualified"]);
      assert.equal(facts.pages, 1);
    }
  });
}

test("closing or navigating one view clears its own readiness without discarding the other", () => {
  let closed = false, foreignPlayer = false, foreignWorkspace = false;
  const make = (id, bvid, secondary) => ({ facts: { taskId: id, bvid, coreReady: true },
    player: { isClosed: () => secondary && closed, url: () => "https://www.bilibili.com/video/" + (secondary && foreignPlayer ? "foreign" : bvid) },
    workspace: { isClosed: () => false, url: () => `chrome-extension://synthetic-extension/workspace.html#/media/tasks/${secondary && foreignWorkspace ? "foreign" : id}/outline` } });
  const rows = [make("task5", "BV1HTbi6LERi", false), make("task6", "BV1qM9fB8Eb2", true)];
  assert.equal(refreshCoreViewAvailability(rows, "synthetic-extension").readyViews, 2);
  for (const mode of ["closed", "player", "workspace"]) {
    closed = mode === "closed"; foreignPlayer = mode === "player"; foreignWorkspace = mode === "workspace";
    assert.equal(refreshCoreViewAvailability(rows, "synthetic-extension").readyViews, 1);
    assert.equal(rows[0].facts.coreReady, true);
    assert.equal(rows[1].facts.coreReady, false);
  }
});

test("actual private diagnostic callback uses a bounded no-follow read", () => {
  const source = fs.readFileSync(new URL("../run_one_bvid.mjs", import.meta.url), "utf8");
  const body = [...source.matchAll(/readFailureDiagnostic: \(operationId\) => \{([\s\S]*?)\n        \},/g)];
  assert.equal(body.length, 1);
  const root = makeTempRoot("navia-preview-diagnostic-");
  try {
    const read = new Function("fs", "path", "mediaTaskRoot", "synthesizeTaskId", "parseStrictJson",
      "return (operationId) => {" + body[0][1] + "};")(fs, path, root, taskId, parseStrictJson);
    const directory = path.join(root, "product-evidence", "diagnostics", taskId);
    fs.mkdirSync(directory, { recursive: true });
    const file = path.join(directory, "concept-" + key + ".json");
    const data = { schemaVersion: "navia-private-concept-failure/v1", taskId, operationId: key,
      failure: { failureClass: "content_json", nodeCount: null, edgeCount: null, violations: [] } };
    fs.writeFileSync(file, JSON.stringify(data));
    assert.deepEqual(read(key), data);
    assert.equal(read("../foreign"), null);
    fs.writeFileSync(file, "{" + " ".repeat(16384));
    assert.equal(read(key), null);
    fs.writeFileSync(file, '{"duplicate":1,"duplicate":2}');
    assert.equal(read(key), null);
    fs.unlinkSync(file);
    const other = path.join(root, "other.json");
    fs.writeFileSync(other, JSON.stringify(data));
    fs.symlinkSync(other, file);
    assert.equal(read(key), null);
    assert.deepEqual(JSON.parse(fs.readFileSync(other)), data);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test("private concept diagnostic vocabularies agree and never project raw values", () => {
  const python = "import ast,json,sys\nt=ast.parse(open(sys.argv[1]).read())\nd=next(x.value for x in t.body if isinstance(x,ast.Assign) and any(isinstance(y,ast.Name) and y.id=='_CONCEPT_FAILURE_MESSAGES' for y in x.targets))\nprint(json.dumps(list(ast.literal_eval(d).values())+['unknown']))";
  const labels = JSON.parse(execFileSync("/usr/bin/python3", ["-I", "-B", "-c", python,
    new URL("../../../services/local-runtime/navia_runtime/modules/media_companion/comprehension/diagnostics.py", import.meta.url).pathname], { encoding: "utf8" }));
  assert.deepEqual(CONCEPT_FAILURE_CLASSES, labels);
  assert.deepEqual(projectConceptOperation({ state: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "pending", text: "private" }),
    { graphState: "failed", graphTerminal: "failed", graphFailureCode: "CONCEPT_GRAPH_INVALID", graphCleanupState: "pending" });
  assert.deepEqual(projectConceptOperation({ state: "private", failureCode: "private", cleanupState: "private" }),
    { graphState: "unknown", graphTerminal: null, graphFailureCode: "unknown", graphCleanupState: "unknown" });
  const document = { schemaVersion: "navia-private-concept-failure/v1", taskId, operationId: key,
    failure: { failureClass: "candidate_schema", nodeCount: 2, edgeCount: 1,
      violations: [{ keyword: "enum", location: ["nodes", "item", "kind"] }] } };
  assert.deepEqual(projectConceptFailureDiagnostic(document, { taskId, operationId: key }), document.failure);
  const scoped = { ...document, failure: { ...document.failure, validationStage: "wire_validation",
    violations: [{ keyword: "required", location: ["assertions", "item", "nodes", "item"] }] } };
  assert.deepEqual(projectConceptFailureDiagnostic(scoped, { taskId, operationId: key }), scoped.failure);
  assert.equal(projectConceptFailureDiagnostic({ ...scoped, failure: { ...scoped.failure, validationStage: "private" } },
    { taskId, operationId: key }), null);
  for (const changed of [{ taskId: "foreign" }, { operationId: "foreign" }, { failure: { ...document.failure, failureClass: "private" } },
    { failure: { ...document.failure, violations: [{ keyword: "private", location: [] }] } },
    { failure: { ...document.failure, violations: [{ keyword: "type", location: ["private"] }] } }]) {
    assert.equal(projectConceptFailureDiagnostic({ ...document, ...changed }, { taskId, operationId: key }), null);
  }
});

const finishDiagnosticVersion = "navia-private-concept-failure/v2";
const finishFacts = { validationStage: "response_unpack", failureClass: "finish_incomplete",
  finishCategory: "output_limit", nodeCount: null, edgeCount: null, violations: [] };

test("private finish v2 accepts only bound and exact closed diagnostics", () => {
  const document = { schemaVersion: finishDiagnosticVersion, taskId, operationId: key, failure: finishFacts };
  const project = value => projectConceptFailureDiagnostic(value, { taskId, operationId: key });
  for (const finishCategory of ["output_limit", "filtered", "provider_capacity", "aborted", "unknown"]) {
    const failure = { ...finishFacts, finishCategory };
    assert.deepEqual(project({ ...document, failure }), failure);
  }
  const { finishCategory, ...legacy } = finishFacts;
  assert.deepEqual(project({ ...document, schemaVersion: "navia-private-concept-failure/v1", failure: legacy }), legacy);
  for (const failure of [legacy, { ...finishFacts, finishCategory: "/private/raw-finish" },
    { ...finishFacts, rawResponse: "private response" }, { ...finishFacts, validationStage: "wire_validation" },
    { ...finishFacts, failureClass: "finish_absent" }, { ...finishFacts, nodeCount: 0 }, { ...finishFacts, edgeCount: 0 },
    { ...finishFacts, violations: [{ keyword: "required", location: [] }] }]) {
    assert.equal(project({ ...document, failure }), null);
  }
  for (const change of [{ schemaVersion: "navia-private-concept-failure/v1" }, { schemaVersion: null },
    { taskId: "foreign" }, { operationId: "foreign" }, { raw: "private response" }]) {
    assert.equal(project({ ...document, ...change }), null);
  }
});

test("concept entry projection retains only typed states and frozen failure codes", () => {
  const facts = projectConceptEntry({ state: "absent", availability: {
    canGenerate: false, failureCode: "CONCEPT_SOURCE_NOT_ELIGIBLE", detail: "private content" },
    recipient: { providerId: "private provider" } }, 200);
  assert.deepEqual(facts, { httpStatus: 200, state: "absent", canGenerate: false,
    failureCode: "CONCEPT_SOURCE_NOT_ELIGIBLE" });
  assert.deepEqual(projectConceptEntry({ state: "private content", availability: {
    canGenerate: "true", failureCode: "private content" } }, "200"),
  { httpStatus: null, state: "unknown", canGenerate: null, failureCode: "unknown" });
});

test("a bound terminal source refusal stops before synthesis accounting or send", () => {
  const refusals = { pending_proof: "pending_proof_observation_absent", mapping_finalization: "mapping_proof_failed",
    callback_dispatch: "callback_no_cache_provenance", qualification: "qualification_mapping_receipt_rejected",
    write_completion: "write_contract_rejected" };
  for (const [stage, refusal] of Object.entries(refusals)) {
    let calls = 0;
    const diagnostic = { schemaVersion: "navia-media-source-producer-diagnostic/v6",
      binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
      stages: Object.fromEntries(Object.keys(refusals).map(name => [name,
        name === stage ? { outcome: "refused", refusal } : { outcome: "reached", refusal: "none" }])) };
    assert.throws(() => { assertNoKnownPreviewSourceRefusal(diagnostic); calls += 1; },
      { code: "B6_DISPLAY_SOURCE_UNAVAILABLE" });
    assert.equal(calls, 0);
  }
});

test("unknown or foreign source observations are not treated as positive qualification", () => {
  for (const diagnostic of [null, {}, { schemaVersion: "foreign" },
    { schemaVersion: "navia-media-source-producer-diagnostic/v6", binding: { taskIdMatched: false },
      stages: { qualification: { outcome: "refused", refusal: "qualification_mapping_receipt_rejected" } } }]) {
    // This negative optimization grants nothing; the unchanged mandatory display checks remain.
    assert.equal(assertNoKnownPreviewSourceRefusal(diagnostic), undefined);
  }
});

test("each precise authority refusal still stops before synthesis", () => {
  for (const suffix of ["route", "identity", "adapter", "missing", "task", "source", "consent", "state"]) {
    assert.throws(() => assertNoKnownPreviewSourceRefusal({
      schemaVersion: "navia-media-source-producer-diagnostic/v6",
      binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
      stages: { qualification: { outcome: "refused", refusal: "qualification_authority_" + suffix } },
    }), { code: "B6_DISPLAY_SOURCE_UNAVAILABLE" });
  }
});

test("strict pre-synthesis source guard refuses missing unknown unbound or incomplete evidence", () => {
  const valid = { schemaVersion: "navia-media-source-producer-diagnostic/v6",
    binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
    stages: Object.fromEntries(["pending_proof", "mapping_finalization", "callback_dispatch", "qualification", "write_completion"]
      .map(stage => [stage, { outcome: "reached", refusal: "none" }])) };
  assert.doesNotThrow(() => assertNoKnownPreviewSourceRefusal(valid, { requireQualified: true }));
  const cases = [null, {}, { ...valid, schemaVersion: "unknown" },
    { ...valid, binding: { ...valid.binding, acquisitionMatched: false } }];
  for (const outcome of ["unreached", "refused", "unknown"]) {
    cases.push({ ...valid, stages: { ...valid.stages, qualification: { outcome, refusal: "none" } } });
  }
  cases.push({ ...valid, stages: { ...valid.stages, qualification: { outcome: "reached", refusal: "unknown" } } });
  cases.push({ ...valid, stages: {} });
  for (const diagnostic of cases) {
    let sends = 0;
    assert.throws(() => { assertNoKnownPreviewSourceRefusal(diagnostic, { requireQualified: true }); sends++; },
      { code: "B6_DISPLAY_SOURCE_UNAVAILABLE" });
    assert.equal(sends, 0);
  }
  // This guard is negative-only; it never grants the later display prerequisite.
  assert.throws(() => assertHumanPreviewPrerequisites({ disposition: "complete", displayCaptured: false,
    displayAccountingKnown: true, cleanupFailure: null }));
});

test("nonrefused source does not remove the later display/accounting prerequisite", () => {
  assertNoKnownPreviewSourceRefusal({ schemaVersion: "navia-media-source-producer-diagnostic/v6",
    binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
    stages: { qualification: { outcome: "reached", refusal: "none" } } });
  assert.throws(() => assertHumanPreviewPrerequisites({ disposition: "complete", displayCaptured: false,
    displayAccountingKnown: true, cleanupFailure: null }));
});

test("only the exact sealed order5 noncandidate preview is admitted", () => {
  assert.doesNotThrow(() => assertHumanPreviewIdentity(valid));
  for (const changed of [{ order: 2 }, { bvid: "BV1QcYx6VEAj" }, { displayMode: "v1" },
    { canaryMode: "order2-diagnostic" }, { sealed: false }]) {
    assert.throws(() => assertHumanPreviewIdentity({ ...valid, ...changed }));
  }
});

test("durable graph admission is spent before forwarding and never reset", () => {
  const writes = [];
  const admission = createGraphAdmission({ taskId, persist: (record) => writes.push(record) });
  admission.claim({ taskId, idempotencyKey: key });
  assert.deepEqual(writes, [{ taskId, idempotencyKey: key }]);
  assert.throws(() => admission.claim({ taskId, idempotencyKey: key }));
  assert.equal(admission.matches({ taskId, idempotencyKey: key }), true);
  assert.equal(admission.matches({ taskId: "foreign", idempotencyKey: key }), false);
  admission.close();
  assert.throws(() => admission.claim({ taskId, idempotencyKey: key }));
});

test("stopped or expired admission refuses before persistence or forwarding", () => {
  for (const condition of ["stopped", "expired"]) {
    let persisted = 0;
    let forwarded = 0;
    const admission = createGraphAdmission({ taskId, canForward: () => false,
      persist: () => { persisted += 1; } });
    assert.throws(() => { admission.claim({ taskId, idempotencyKey: key }); forwarded += 1; }, condition);
    assert.equal(persisted, 0);
    assert.equal(forwarded, 0);
  }
});

test("stop during persistence closes the final pre-forward boundary without a retry", () => {
  let active = true;
  let persisted = 0;
  let forwarded = 0;
  const admission = createGraphAdmission({ taskId, canForward: () => active,
    persist: () => { persisted += 1; active = false; } });
  assert.throws(() => { admission.claim({ taskId, idempotencyKey: key }); admission.assertOpen(); forwarded += 1; });
  assert.equal(admission.spent, true);
  assert.equal(persisted, 1);
  assert.equal(forwarded, 0);
  active = true;
  assert.throws(() => admission.claim({ taskId, idempotencyKey: key }));
  assert.equal(persisted, 1);
});

test("unknown display accounting or failed cleanup cannot enter preview or spend a graph", () => {
  const closed = { disposition: "complete", displayCaptured: true, displayAccountingKnown: true, cleanupFailure: null };
  assert.doesNotThrow(() => assertHumanPreviewPrerequisites(closed));
  assert.doesNotThrow(() => assertHumanPreviewPrerequisites({ ...closed, disposition: "limited" }));
  assert.doesNotThrow(() => assertHumanPreviewPrerequisites({ ...closed, requireComplete: true }));
  assert.throws(() => assertHumanPreviewPrerequisites({ ...closed, disposition: "limited", requireComplete: true }));
  for (const changed of [{ disposition: "failed" }, { disposition: "blocked" }, { displayCaptured: false },
    { displayAccountingKnown: false }, { displayAccountingKnown: null }, { displayAccountingKnown: "true" },
    { cleanupFailure: "synthetic_cleanup_failure" }]) {
    let spent = 0;
    assert.throws(() => { assertHumanPreviewPrerequisites({ ...closed, ...changed }); spent += 1; });
    assert.equal(spent, 0);
  }
});

test("failed persistence cannot grant a graph retry", () => {
  let writes = 0;
  const admission = createGraphAdmission({ taskId, persist: () => { writes += 1; throw Error("synthetic refusal"); } });
  assert.throws(() => admission.claim({ taskId, idempotencyKey: key }));
  assert.equal(admission.spent, true);
  assert.throws(() => admission.claim({ taskId, idempotencyKey: key }));
  assert.equal(writes, 1);
});

test("foreign task and malformed idempotency keys never persist or forward", () => {
  let writes = 0;
  const admission = createGraphAdmission({ taskId, persist: () => { writes += 1; } });
  for (const request of [{ taskId: "foreign", idempotencyKey: key }, { taskId },
    { taskId, idempotencyKey: "------------------------------------" }]) {
    assert.throws(() => admission.claim(request));
  }
  assert.equal(writes, 0);
  assert.equal(admission.spent, false);
});

test("human end, resource loss, abort and nonrenewable expiry remain distinct", async () => {
  for (const expected of ["human-ended", "resource-unavailable", "stopped", "expired"]) {
    let now = 0;
    const controller = new AbortController();
    if (expected === "stopped") controller.abort();
    const result = await waitForHumanEnd({ deadline: 25, signal: controller.signal,
      endRequested: () => expected === "human-ended", checkAlive: async () => expected !== "resource-unavailable",
      now: () => now, sleep: async (ms) => { now += ms; },
    });
    assert.equal(result, expected);
    if (expected === "expired") assert.equal(now, 25);
  }
});

/** Only filesystem, UI and HTTP boundaries are doubled; the full owner runs. */
async function scenario(t, { stopAfterPost = false, stopBeforePost = false, expireBeforePost = false,
  loseIdentity = false, extraGraphPost = false, entryUnavailable = false, graphFailed = false, arrayOperationId = false,
  cleanupAfterPolls = 0, cleanupWrongIdentity = false, cleanupWrongOperation = false, cleanupFailed = false,
  cleanupLateComplete = false, previewMode = "full", coreGraphClick = false, foreignSource = false, loseViewOnFocus = false,
  noUserConfirmation = false, badProductBinding = false, badGraphRequest = false,
  cleanupFirstRefusal = null, lateFailureDiagnostic = false } = {}) {
  const writes = new Map();
  const events = [];
  const controller = new AbortController();
  let guard;
  let admitted = false;
  let cancelled = false;
  let deleted = 0;
  let headersIssued = 0;
  let reconciled = 0;
  let clockOffset = 0;
  let cleanupPolls = 0;
  let focused = false;
  const realNow = performance.now.bind(performance);
  t.mock.method(performance, "now", () => realNow() + clockOffset);
  const root = "/synthetic-current-preview";
  t.mock.method(fs, "writeFileSync", (file, bytes, options) => {
    if (options?.flag === "wx" && writes.has(file)) throw Error("synthetic already exists");
    writes.set(file, String(bytes));
  });
  t.mock.method(fs, "renameSync", (from, to) => { writes.set(to, writes.get(from)); writes.delete(from); });
  t.mock.method(fs, "unlinkSync", (file) => writes.delete(file));
  t.mock.method(fs, "existsSync", (file) => file.endsWith("human-preview-end.json") || writes.has(file));
  const operation = () => !admitted || loseIdentity ? null : {
    taskId, idempotencyKey: key, operationId: arrayOperationId ? [key] : graphOperationId, graphGenerationId: "synthetic-generation",
    state: cancelled ? "cancelled" : graphFailed ? "failed" : stopAfterPost ? "running" : "published",
    failureCode: graphFailed ? "CONCEPT_GRAPH_INVALID" : null,
    cleanupState: graphFailed ? cleanupFailed && cleanupPolls ? "failed"
      : cleanupAfterPolls > 0 && cleanupPolls >= cleanupAfterPolls ? "complete" : "pending"
      : cancelled || !stopAfterPost ? "complete" : "pending",
  };
  t.mock.method(globalThis, "fetch", async (url, init) => {
    events.push(init.method + " " + new URL(url).pathname);
    if (init.method === "DELETE") { deleted += 1; cancelled = true; }
    if (init.method === "GET" && String(url).includes("/concept-operations/")) {
      cleanupPolls += 1;
      if (graphFailed && !cleanupAfterPolls && !cleanupFailed) clockOffset += 20_001;
    }
    let current = operation();
    if (current && cleanupFirstRefusal && String(url).includes("/concept-operations/")) {
      current = init.method === "DELETE" && cleanupFirstRefusal === "get"
        ? { ...current, state: "running", cleanupState: "pending" }
        : { ...current, state: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" };
    }
    if (cleanupPolls && current && cleanupWrongIdentity) current = { ...current, taskId: "foreign" };
    if (cleanupPolls && current && cleanupWrongOperation) current = { ...current, operationId: "foreign" };
    const data = String(url).endsWith("/layout") ? { layout: { layoutPayloadSha256: "synthetic-stable-layout" } }
      : String(url).includes("/concept-operations/") ? { operation: current }
        : { status: { ...graphStatus,
          expectedInput: badProductBinding ? { ...graphExpected, sourceIdentity: "portal:bilibili:BV11t8w6oEtP:unit:1" } : graphExpected,
          operation: current, state: admitted ? "published" : "absent",
          availability: { canGenerate: !admitted && !entryUnavailable,
            failureCode: entryUnavailable ? "CONCEPT_SOURCE_NOT_ELIGIBLE" : null } } };
    return { ok: true, status: 200, json: async () => {
      if (cleanupPolls && cleanupLateComplete) clockOffset += 20_001;
      return { data };
    } };
  });
  const request = { method: () => "POST", url: () => `http://127.0.0.1:17861/v2/media/tasks/${taskId}/concept-representations`,
    postDataJSON: () => badGraphRequest ? { ...graphRequest, confirmation: {
      ...graphRequest.confirmation, recipientConfigSha256: "f".repeat(64) } } : graphRequest };
  const interception = {
    request: () => request,
    continue: async () => { admitted = true; events.push("graph-forwarded"); if (stopAfterPost) controller.abort(); },
    abort: async () => { events.push("graph-blocked"); },
  };
  let seekObservedAt = "old";
  const locator = (label) => ({
    count: async () => 1, isVisible: async () => true, isEnabled: async () => true,
    first() { return this; }, filter() { return this; },
    getByRole: (_role, options) => locator(options.name), locator: child => locator(child),
    getAttribute: async name => ({ "data-seek-ms": "1000", "data-seek-observed-at": seekObservedAt,
      "data-seek-requested-ms": "1000", "data-seek-outcome": "located" })[name] ?? null,
    async waitFor() { events.push("visible:" + label); },
    async click() {
      events.push("click:" + label);
      if (label.includes("data-seek-ms")) seekObservedAt = "fresh";
    },
  });
  const cdp = new EventEmitter();
  let cdpBinding = null;
  cdp.send = async (method, params = {}) => {
    if (method === "Page.getFrameTree") return { frameTree: { frame: { id: "synthetic-main-frame" } } };
    if (method === "Page.createIsolatedWorld") return { executionContextId: 77 };
    if (method === "Runtime.addBinding") { cdpBinding = params.name; return {}; }
    if (method === "Runtime.evaluate" && !noUserConfirmation) {
      const token = /\]\(("[^"]+")\)/.exec(params.expression)?.[1];
      queueMicrotask(async () => {
        cdp.emit("Runtime.bindingCalled", { name: cdpBinding, executionContextId: 77, payload: JSON.parse(token) });
        if (stopBeforePost) controller.abort();
        if (expireBeforePost) clockOffset = HUMAN_PREVIEW_MAX_MS + 1;
        await guard(interception);
        if (extraGraphPost) await guard(interception);
      });
    }
    return {};
  };
  cdp.detach = async () => {};
  const page = {
    goto: async (url) => events.push("navigate:" + new URL(url).hash),
    getByTestId: locator, locator, getByText: locator,
    getByRole: (_role, options) => locator(options.name),
    waitForFunction: async () => {},
    screenshot: async () => {}, reload: async () => {}, evaluate: async () => {},
    url: () => `chrome-extension://synthetic-extension/workspace.html#/media/tasks/${loseViewOnFocus && focused ? "foreign" : taskId}/outline`,
    close: async () => { events.push("owned-preview-page-closed"); },
    bringToFront: async () => { focused = true; if (coreGraphClick) await guard(interception); }, isClosed: () => false,
  };
  const reports = [];
  let error = null;
  let result = null;
  try {
    result = await runHumanPreview({
      previewMode,
      context: { route: async (_matcher, callback) => { guard = callback; }, on: () => {},
        newPage: async () => page, newCDPSession: async () => cdp },
      sourcePage: { url: () => foreignSource ? "https://www.bilibili.com/video/BV11t8w6oEtP/"
        : "https://www.bilibili.com/video/BV1HTbi6LERi/", isClosed: () => false },
      extensionId: "synthetic-extension", taskId, runId, privateRoot: root,
      runBindingReceipt, registrySha256: ACTIVE_REGISTRY_SHA256, derivativeSha256,
      primaryDisposition: "complete", primaryArtifactPublishedAndBound: true,
      readPrimaryRequestCount: () => 3,
      expectedSourceIdentity: graphExpected.sourceIdentity, expectedTaskRevision: 2,
      confirmationTimeoutMs: noUserConfirmation ? 5 : null,
      runtimePort: 17861, signal: controller.signal, sessionStartedAt: performance.now(),
      requestSessionHeaders: async () => { headersIssued += 1; return { origin: "synthetic-exact-origin" }; },
      readFailureDiagnostic: operationId => {
        events.push("graph-diagnostic-read");
        if (lateFailureDiagnostic) clockOffset += 20_001;
        return { schemaVersion: "navia-private-concept-failure/v1", taskId, operationId,
          failure: { failureClass: "choice_count", nodeCount: null, edgeCount: null, violations: [],
            validationStage: "response_unpack" } };
      },
      reconcileProviderAttempts: () => { reconciled += 1; }, report: (facts) => reports.push(facts),
    });
  } catch (caught) { error = caught; }
  const state = JSON.parse(writes.get(root + "/human-preview.json"));
  return { result, error, state, events, reports, deleted, headersIssued, reconciled, guard, interception };
}

test("a late diagnostic cannot upgrade cleanup finality or erase the matched failure", async t => {
  const facts = await scenario(t, { stopAfterPost: true, cleanupFirstRefusal: "delete", lateFailureDiagnostic: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphFailureCode, "CONCEPT_GRAPH_INVALID");
  assert.equal(facts.state.graphCleanupKnown, false);
  assert.equal(facts.state.everReady, false);
  assert.equal(facts.reconciled, 0);
});

test("ordinary preview uses consent once, same-task seek, layout reopen and human end", async (t) => {
  const facts = await scenario(t);
  assert.equal(facts.error, null);
  assert.equal(facts.state.candidate, false);
  assert.equal(facts.state.stagePass, false);
  assert.equal(facts.state.semanticReviewPerformed, false);
  assert.equal(facts.state.graphPostsAdmitted, 1);
  assert.equal(facts.state.seekLocated, true);
  assert.equal(facts.state.layoutReopened, true);
  assert.equal(facts.state.everReady, true);
  assert.equal(facts.state.ready, false);
  assert.equal(facts.state.phase, "ended");
  assert.equal(facts.state.endReason, "human-ended");
  assert.equal(facts.state.graphCleanupKnown, true);
  assert.equal(facts.deleted, 0);
  assert.equal(facts.reports.length, 1);
  assert.ok(facts.reconciled >= 2);
  assert.equal(facts.headersIssued, 2, "cleanup renews through normal same-origin issuance");
  assert.equal(facts.events.includes("click:media-concept-confirm-send"), false, "the harness never clicks the paid confirmation");
  assert.ok(facts.events.indexOf("click:取消") < facts.events.indexOf("graph-forwarded"));
  assert.equal(facts.events.filter((entry) => entry === "graph-forwarded").length, 1);
  await facts.guard(facts.interception);
  assert.equal(facts.events.at(-1), "graph-blocked", "admission stays closed until browser-owner teardown");
});

test("the full preview never sends graph work without a trusted product confirmation", async (t) => {
  const facts = await scenario(t, { noUserConfirmation: true });
  assert.equal(facts.error?.code, "B6_PREVIEW_PRODUCT_CONFIRMATION_REQUIRED");
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.equal(facts.events.includes("graph-forwarded"), false);
  await facts.guard(facts.interception);
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.equal(facts.events.includes("graph-forwarded"), false);
});

test("a source-mismatched product confirmation is rejected before graph admission", async (t) => {
  const facts = await scenario(t, { badProductBinding: true });
  assert.equal(facts.error?.code, "B6_PREVIEW_PRODUCT_CONFIRMATION_INVALID");
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.equal(facts.state.graphPostsBlocked, 0, "invalid discovery is rejected before any graph POST exists");
  assert.equal(facts.events.includes("graph-forwarded"), false);
});

test("a trusted click cannot authorize a request with a changed recipient digest", async (t) => {
  const facts = await scenario(t, { badGraphRequest: true });
  assert.equal(facts.error?.code, "B6_PREVIEW_PRODUCT_CONFIRMATION_INVALID");
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.ok(facts.state.graphPostsBlocked > 0);
  assert.equal(facts.events.includes("graph-forwarded"), false);
});

test("core preview closes graph admission without spending or pretending full readiness", async (t) => {
  const facts = await scenario(t, { previewMode: "core" });
  assert.equal(facts.error, null);
  assert.equal(facts.state.schemaVersion, "navia-human-preview/v2");
  assert.equal(facts.state.previewMode, "core");
  assert.equal(facts.state.graphRequestMaximum, 0);
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.equal(facts.state.graphOperationId, null);
  assert.equal(facts.state.graphCleanupKnown, true);
  assert.equal(facts.state.seekLocated, true);
  assert.equal(facts.state.layoutReopened, false);
  assert.equal(facts.state.coreEverReady, true);
  for (const field of ["ready", "everReady", "fullReady", "coreReady", "candidate", "stagePass", "semanticReviewPerformed"]) {
    assert.equal(facts.state[field], false, field);
  }
  assert.equal(facts.reports[0].coreReady, true);
  assert.equal(facts.reports[0].fullReady, false);
  assert.equal(facts.reports[0].phase, "awaiting-human-core");
  assert.equal(facts.events.some(value => /concept|layout|graph-forwarded/.test(value)), false);
  assert.ok(facts.events.some(value => value.includes("/timeline")));
  assert.equal(facts.state.endReason, "human-ended");
  await facts.guard(facts.interception);
  assert.equal(facts.events.at(-1), "graph-blocked");
});

test("a core-session graph click is blocked while the usable core remains available", async (t) => {
  const facts = await scenario(t, { previewMode: "core", coreGraphClick: true });
  assert.equal(facts.error, null);
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.ok(facts.state.graphPostsBlocked >= 1);
  assert.equal(facts.state.coreEverReady, true);
  assert.equal(facts.state.everReady, false);
  assert.equal(facts.events.includes("graph-forwarded"), false);
  assert.equal(facts.events.includes("graph-blocked"), true);
});

test("core preview does not waive the same-video seek identity", async (t) => {
  const facts = await scenario(t, { previewMode: "core", foreignSource: true });
  assert.match(facts.error.message, /changed source/);
  assert.equal(facts.state.coreEverReady, false);
  assert.equal(facts.reports.length, 0);
  assert.equal(facts.events.includes("graph-forwarded"), false);
});

test("core readiness is rechecked after asynchronous focus before its first report", async t => {
  const facts = await scenario(t, { previewMode: "core", loseViewOnFocus: true });
  assert.match(facts.error.message, /no bound core view/);
  assert.equal(facts.state.coreEverReady, false);
  assert.equal(facts.reports.length, 0);
  assert.equal(facts.state.graphPostsAdmitted, 0);
});

test("zero graph allowance refuses even its first request without persistence", () => {
  let writes = 0;
  const admission = createGraphAdmission({ taskId, maximum: 0, persist: () => { writes++; } });
  assert.throws(() => admission.claim({ taskId, idempotencyKey: key }));
  assert.equal(admission.spent, false);
  assert.equal(writes, 0);
  for (const maximum of [-1, 2, null, "0"]) {
    assert.throws(() => createGraphAdmission({ taskId, maximum, persist: () => {} }));
  }
});

test("runner explicitly forwards opt-in core scope and never counts preview as a candidate", () => {
  const source = fs.readFileSync(new URL("../run_one_bvid.mjs", import.meta.url), "utf8");
  assert.match(source, /human-preview-scope=/);
  assert.match(source, /await runHumanPreview\(\{\s*previewMode: humanPreviewScope,/);
  assert.match(source, /expectedSourceIdentity: observed\.sourceIdentity/);
  assert.match(source, /expectedTaskRevision: convergence\.revision/);
  assert.match(source, /sourceReadyForCompletion = !canaryMode && !humanPreviewMode;/);
  const grantBoundary = source.indexOf("verifyChildGrant({");
  assert.ok(grantBoundary > 0);
  assert.ok(source.indexOf("invalid human preview scope") < grantBoundary);
});

test("actual runner counts durable attempts per task without resetting or double counting", () => {
  const source = fs.readFileSync(new URL("../run_one_bvid.mjs", import.meta.url), "utf8");
  const match = /const reconcilePreviewAttempts = \(\) => \{([\s\S]*?)\n    \};/.exec(source);
  assert.ok(match);
  const counts = new Map([["primary", 3], ["secondary", 4]]), observed = { providerOutboundHttpAttempts: 3 };
  const additionalTasks = new Map([["secondary", 0]]), recorded = [];
  const reconcile = new Function("readDurableProviderState", "path", "mediaTaskRoot", "synthesizeTaskId", "observed", "ledger", "additionalTasks",
    "let primaryTotalRequests = observed.providerOutboundHttpAttempts; const humanPreviewScope = 'full_primary_core_secondary'; return () => {"
    + match[1] + "};")(({ taskId }) => ({ state: "valid", count: counts.get(taskId) }),
    path, "/synthetic-owned", "primary", observed, { record: (_event, count) => recorded.push(count) }, additionalTasks);
  reconcile(); reconcile();
  assert.deepEqual(recorded, [4]);
  counts.set("primary", 4); counts.set("secondary", 5);
  reconcile(); reconcile();
  assert.deepEqual(recorded, [4, 1, 1]);
  assert.equal(observed.providerOutboundHttpAttempts, 3);
  assert.equal(additionalTasks.get("secondary"), 5);
  for (const bad of [undefined, 4, 9]) {
    counts.set("secondary", bad);
    assert.throws(reconcile);
    assert.equal(additionalTasks.get("secondary"), 5);
    assert.deepEqual(recorded, [4, 1, 1]);
  }
});

test("core graph guard rejects a different task as well as its primary task", async t => {
  const facts = await scenario(t, { previewMode: "core" });
  facts.interception.request = () => ({ method: () => "POST",
    url: () => "http://127.0.0.1:17861/v2/media/tasks/media_task_secondary/concept-representations",
    postDataJSON: () => ({ idempotencyKey: key }) });
  await facts.guard(facts.interception);
  assert.equal(facts.events.at(-1), "graph-blocked");
  assert.equal(facts.events.includes("graph-forwarded"), false);
});

test("a refused concept discovery is retained before any UI send or graph admission", async (t) => {
  const facts = await scenario(t, { entryUnavailable: true });
  assert.match(facts.error.message, /read-only concept entry is not eligible/);
  assert.equal(facts.state.conceptEntry.failureCode, "CONCEPT_SOURCE_NOT_ELIGIBLE");
  assert.equal(facts.state.conceptEntry.httpStatus, 200);
  assert.equal(facts.state.conceptEntry.canGenerate, false);
  assert.equal(facts.state.conceptEntryUi.surfacePresent, true);
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.equal(facts.events.includes("click:media-concept-request"), false);
  assert.equal(facts.events.includes("graph-forwarded"), false);
  assert.equal(facts.state.everReady, false);
  assert.equal(facts.state.graphCleanupKnown, true);
});

test("stop after accepted request cancels the exact operation before returning to cleanup owner", async (t) => {
  const facts = await scenario(t, { stopAfterPost: true });
  assert.ok(facts.error);
  assert.equal(facts.deleted, 1);
  assert.equal(facts.state.graphTerminal, "cancelled");
  assert.equal(facts.state.graphCleanupKnown, true);
  assert.equal(facts.state.everReady, false);
  assert.equal(facts.reports.length, 0);
  assert.ok(facts.events.some((entry) => entry === `DELETE /v2/media/tasks/${taskId}/concept-operations/${graphOperationId}`));
});

test("the actual POST guard blocks owner stop before admission", async (t) => {
  const facts = await scenario(t, { stopBeforePost: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.equal(facts.events.includes("graph-forwarded"), false);
  assert.equal(facts.events.includes("graph-blocked"), true);
  assert.equal(facts.reports.length, 0);
});

test("the actual POST guard blocks monotonic expiry before admission", async (t) => {
  const facts = await scenario(t, { expireBeforePost: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphPostsAdmitted, 0);
  assert.equal(facts.events.includes("graph-forwarded"), false);
  assert.equal(facts.events.includes("graph-blocked"), true);
  assert.equal(facts.reports.length, 0);
});

test("lost operation identity remains UNKNOWN, never ready or clean", async (t) => {
  const facts = await scenario(t, { stopAfterPost: true, loseIdentity: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphCleanupKnown, false);
  assert.equal(facts.state.graphTerminal, null);
  assert.equal(facts.state.ready, false);
  assert.equal(facts.deleted, 0);
  assert.equal(facts.reports.length, 0);
});

test("a failed graph retains its exact code and pending cleanup without becoming ready", async (t) => {
  const facts = await scenario(t, { graphFailed: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphState, "failed");
  assert.equal(facts.state.graphTerminal, "failed");
  assert.equal(facts.state.graphFailureCode, "CONCEPT_GRAPH_INVALID");
  assert.equal(facts.state.graphCleanupState, "pending");
  assert.equal(facts.state.graphCleanupKnown, false);
  assert.equal(facts.state.everReady, false);
  assert.equal(facts.reports.length, 0);
  assert.equal(facts.deleted, 0);
  assert.ok(facts.events.some(entry => entry.includes("GET /v2/media/tasks/" + taskId + "/concept-operations/")));
});

test("terminal failure waits for its exact asynchronous cleanup but never becomes ready", async (t) => {
  const facts = await scenario(t, { graphFailed: true, cleanupAfterPolls: 2 });
  assert.match(facts.error.message, /single preview graph did not publish/);
  assert.equal(facts.state.graphCleanupKnown, true);
  assert.equal(facts.state.graphCleanupState, "complete");
  assert.equal(facts.state.graphState, "failed");
  assert.equal(facts.state.graphFailureCode, "CONCEPT_GRAPH_INVALID");
  assert.equal(facts.state.everReady, false);
  assert.equal(facts.deleted, 0);
  assert.equal(facts.reconciled, 2, "only successful cleanup adds the final reconciliation");
  assert.equal(facts.events.filter(entry => entry.includes("GET /v2/media/tasks/" + taskId + "/concept-operations/")).length, 2);
});

for (const defect of ["cleanupWrongIdentity", "cleanupWrongOperation", "cleanupFailed", "cleanupLateComplete"]) {
  test(`terminal cleanup refuses ${defect} without clearing the initiating graph failure`, async (t) => {
    const facts = await scenario(t, { graphFailed: true, cleanupAfterPolls: 1, [defect]: true });
    assert.match(facts.error.message, /single preview graph did not publish/);
    assert.equal(facts.state.graphCleanupKnown, false);
    assert.equal(facts.state.graphFailureCode, "CONCEPT_GRAPH_INVALID");
    assert.equal(facts.state.everReady, false);
    assert.equal(facts.deleted, 0);
    assert.equal(facts.reconciled, 1, "failed cleanup cannot add a final reconciliation");
  });
}

test("an array that stringifies to a UUID is not recorded as the operation identity", async (t) => {
  const facts = await scenario(t, { graphFailed: true, arrayOperationId: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphOperationId, null);
  assert.equal(facts.state.everReady, false);
});

for (const route of ["delete", "get"]) {
  test(`first graph refusal from cleanup ${route} retains a bound diagnostic without readiness`, async t => {
    const facts = await scenario(t, { stopAfterPost: true, cleanupFirstRefusal: route });
    assert.ok(facts.error);
    assert.equal(facts.state.graphOperationId, graphOperationId);
    assert.equal(facts.state.graphFailureCode, "CONCEPT_GRAPH_INVALID");
    assert.equal(facts.state.graphCleanupKnown, true);
    assert.equal(facts.state.everReady, false);
    assert.equal(facts.deleted, 1);
    assert.equal(facts.events.filter(entry => entry === "graph-diagnostic-read").length, 1);
    assert.equal(facts.state.graphPostsAdmitted, 1);
  });
}

test("a second graph POST is blocked and cannot become a positive preview", async (t) => {
  const facts = await scenario(t, { extraGraphPost: true });
  assert.ok(facts.error);
  assert.equal(facts.events.filter((entry) => entry === "graph-forwarded").length, 1);
  assert.ok(facts.events.includes("graph-blocked"));
  assert.equal(facts.state.ready, false);
  assert.equal(facts.reports.length, 0);
  assert.equal(HUMAN_PREVIEW_MAX_MS, 7_200_000);
});

// The typed Provider transport of the TERMINAL stage of the machine
// receipt of the owned run.  The expectation is INDEPENDENT of the
// record and the projection never guesses a status.
const OWNED_REGISTRY_SHA256 = "c".repeat(64);
const OWNED_TASK_ID = "media_task_" + "1".repeat(32);
const OWNED_SOURCE_IDENTITY = "portal:bilibili:BV1HTbi6LERi:unit:1";
const OWNED_EXPECTED = {
  runId: "synthetic-core-run", order: 5, bvid: "BV1HTbi6LERi", registrySha256: OWNED_REGISTRY_SHA256,
};

function ownedTransport({ status = 502, family = "http_error", known = true } = {}) {
  return {
    schemaVersion: "navia-private-provider-transport/v1",
    attemptCountKnown: known,
    attempts: known ? [{ upstreamHttpStatus: status, errorFamily: family }] : [],
  };
}

function ownedStage({ transport = ownedTransport(), rawCount = 1 } = {}) {
  return {
    schemaVersion: "v3-media-grounded-chapter-diagnostic/v2",
    stage: "provider_attempt",
    failureCode: "V3510B_PROVIDER_UNAVAILABLE",
    providerOutboundHttpAttempts: rawCount,
    providerTransport: transport,
  };
}

function ownedMachine({ stages = [ownedStage()], requestCount = 1, taskId = OWNED_TASK_ID,
  sourceIdentity = OWNED_SOURCE_IDENTITY, runId = OWNED_EXPECTED.runId, order = OWNED_EXPECTED.order,
  bvid = OWNED_EXPECTED.bvid, registrySha256 = OWNED_EXPECTED.registrySha256,
  schemaVersion = "v3-5.10-b5-3-source-receipt/v3",
  setSchema = "v3-media-grounded-chapter-diagnostic-set/v2", diagnostic } = {}) {
  return {
    schemaVersion, runId, order, bvid, registrySha256, taskId, sourceIdentity,
    provider: { attempted: { requestCount } },
    chapterDiagnostic: diagnostic === undefined ? { schemaVersion: setSchema, stages } : diagnostic,
  };
}

test("the terminal Provider transport is projected from the owned machine receipt", () => {
  for (const [status, family] of [[502, "http_error"], [429, "http_error"], [null, "timeout"], [200, "none"]]) {
    const machine = ownedMachine({ stages: [ownedStage({ transport: ownedTransport({ status, family }) })] });
    assert.deepEqual(projectPreviewProviderTransport(machine, OWNED_EXPECTED), {
      schemaVersion: "navia-private-provider-transport/v1",
      attemptCountKnown: true,
      attempts: [{ upstreamHttpStatus: status, errorFamily: family }],
    });
  }
  // The projection is a FRESH copy: the record is never shared and never
  // changed by the reader.
  const machine = ownedMachine();
  const projected = projectPreviewProviderTransport(machine, OWNED_EXPECTED);
  const source = machine.chapterDiagnostic.stages[0].providerTransport;
  assert.notEqual(projected, source);
  assert.notEqual(projected.attempts[0], source.attempts[0]);
  projected.attempts[0].upstreamHttpStatus = 599;
  assert.equal(source.attempts[0].upstreamHttpStatus, 502);
  // Only the status and the family cross: no text, no id, no Provider, no
  // model, no endpoint, no path and no stage key.
  assert.deepEqual(Object.keys(projected).sort(), ["attemptCountKnown", "attempts", "schemaVersion"]);
  assert.deepEqual(Object.keys(projected.attempts[0]).sort(), ["errorFamily", "upstreamHttpStatus"]);
  const serialized = JSON.stringify(projected);
  for (const forbidden of [OWNED_TASK_ID, OWNED_SOURCE_IDENTITY, "BV1HTbi6LERi", "minimax",
    "provider_attempt", "V3510B", "/home/", "/mnt/"]) {
    assert.ok(!serialized.includes(forbidden), forbidden);
  }
});

test("a missing, historical or malformed Provider transport is never projected", () => {
  const unknown = { schemaVersion: "navia-private-provider-transport/v1", attemptCountKnown: false, attempts: [] };
  const malformed = [
    ownedMachine({ diagnostic: null }),
    ownedMachine({ diagnostic: { schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v1", stages: [ownedStage()] } }),
    ownedMachine({ diagnostic: { schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v2", stages: [] } }),
    ownedMachine({ schemaVersion: "v3-5.10-b5-3-source-receipt/v2" }),
    ownedMachine({ stages: [ownedStage({ transport: { ...ownedTransport(), extra: "private" } })] }),
    ownedMachine({ stages: [ownedStage({ transport: { ...ownedTransport(), schemaVersion: "foreign" } })] }),
    ownedMachine({ stages: [ownedStage({ transport: { ...ownedTransport(), attemptCountKnown: "true" } })] }),
    ownedMachine({ stages: [ownedStage({ transport: { ...unknown, attempts: [{ upstreamHttpStatus: 502, errorFamily: "http_error" }] } })] }),
    ownedMachine({ stages: [ownedStage({ transport: ownedTransport({ family: "guessed" }) })] }),
    ownedMachine({ stages: [ownedStage({ transport: ownedTransport({ status: true }) })] }),
    ownedMachine({ stages: [ownedStage({ transport: ownedTransport({ status: 99 }) })] }),
    ownedMachine({ stages: [ownedStage({ transport: ownedTransport({ status: 600 }) })] }),
    ownedMachine({ stages: [ownedStage({ transport: ownedTransport({ status: null, family: "none" }) })] }),
    ownedMachine({ stages: [ownedStage({ transport: { ...ownedTransport(), attempts: Array.from({ length: 9 },
      () => ({ upstreamHttpStatus: 502, errorFamily: "http_error" })) } })] }),
    ownedMachine({ stages: [ownedStage({ transport: { ...ownedTransport(), attempts: [{ upstreamHttpStatus: 502,
      errorFamily: "http_error", extra: true }] } })] }),
    ownedMachine({ stages: [{ ...ownedStage(), providerTransport: undefined }] }),
    ownedMachine({ stages: [ownedStage({ rawCount: "1" })] }),
    ownedMachine({ stages: [ownedStage({ rawCount: null })] }),
  ];
  for (const machine of malformed) {
    assert.equal(projectPreviewProviderTransport(machine, OWNED_EXPECTED), null, JSON.stringify(machine).slice(0, 160));
  }
});

test("a disagreeing Provider attempt count is never projected", () => {
  const cases = [
    ownedMachine({ stages: [ownedStage({ rawCount: 2 })], requestCount: 2 }),
    ownedMachine({ stages: [ownedStage()], requestCount: 2 }),
    ownedMachine({ stages: [ownedStage()], requestCount: null }),
    ownedMachine({ stages: [ownedStage()], requestCount: 0 }),
    ownedMachine({ stages: [ownedStage()], requestCount: true }),
  ];
  for (const machine of cases) {
    assert.equal(projectPreviewProviderTransport(machine, OWNED_EXPECTED), null);
  }
  // The machine receipt without the attempted facts is a refusal as well.
  const withoutProvider = ownedMachine();
  delete withoutProvider.provider;
  assert.equal(projectPreviewProviderTransport(withoutProvider, OWNED_EXPECTED), null);
  const withEmptyProvider = ownedMachine();
  withEmptyProvider.provider = { attempted: {} };
  assert.equal(projectPreviewProviderTransport(withEmptyProvider, OWNED_EXPECTED), null);
});

test("a foreign run, order, bvid, registry, task or source is never projected", () => {
  const foreign = [
    ownedMachine({ runId: "foreign-run" }),
    ownedMachine({ order: 6 }),
    ownedMachine({ bvid: "BV1qM9fB8Eb2" }),
    ownedMachine({ registrySha256: "d".repeat(64) }),
    ownedMachine({ taskId: "media_task_foreign" }),
    ownedMachine({ taskId: "media_task_" + "Z".repeat(32) }),
    ownedMachine({ sourceIdentity: "portal:attacker:BV1HTbi6LERi:unit:1" }),
    ownedMachine({ sourceIdentity: "portal:bilibili:BV1qM9fB8Eb2:unit:1" }),
    ownedMachine({ sourceIdentity: "portal:bilibili:BV1HTbiERi:unit:1" }),
    ownedMachine({ sourceIdentity: "portal:bilibili:BV1HTbi6LERi:unit" }),
    ownedMachine({ sourceIdentity: "" }),
    ownedMachine({ sourceIdentity: null }),
  ];
  for (const machine of foreign) {
    assert.equal(projectPreviewProviderTransport(machine, OWNED_EXPECTED), null);
  }
  // The expectation is INDEPENDENT: it is never taken from the record.
  for (const expectation of [null, undefined, {}, { runId: OWNED_EXPECTED.runId },
    { ...OWNED_EXPECTED, registrySha256: "not-a-digest" }, { ...OWNED_EXPECTED, order: null }]) {
    assert.equal(projectPreviewProviderTransport(ownedMachine(), expectation), null);
  }
  // The string order of the operation is the same order of the record.
  assert.ok(projectPreviewProviderTransport(ownedMachine(), { ...OWNED_EXPECTED, order: "5" }));
});

test("the terminal UNKNOWN transport is never replaced by an earlier known status", () => {
  const machine = ownedMachine({ stages: [
    ownedStage({ transport: ownedTransport({ status: 502 }) }),
    ownedStage({ transport: ownedTransport({ known: false }), rawCount: null }),
  ] });
  assert.deepEqual(projectPreviewProviderTransport(machine, OWNED_EXPECTED), {
    schemaVersion: "navia-private-provider-transport/v1", attemptCountKnown: false, attempts: [],
  });
  // An UNKNOWN terminal stage with a POSITIVE raw count is a
  // contradiction and it is refused.
  const contradicted = ownedMachine({ stages: [
    ownedStage({ transport: ownedTransport({ status: 502 }) }),
    ownedStage({ transport: ownedTransport({ known: false }), rawCount: 1 }),
  ] });
  assert.equal(projectPreviewProviderTransport(contradicted, OWNED_EXPECTED), null);
});

test("the Provider transport projection reads nothing, sends nothing and never throws", (t) => {
  const originalRead = fs.readFileSync;
  const originalWrite = fs.writeFileSync;
  const originalFetch = globalThis.fetch;
  let reads = 0;
  let writes = 0;
  let sends = 0;
  t.mock.method(fs, "readFileSync", (...args) => { reads += 1; return originalRead(...args); });
  t.mock.method(fs, "writeFileSync", (...args) => { writes += 1; return originalWrite(...args); });
  t.mock.method(globalThis, "fetch", async (...args) => { sends += 1; return originalFetch(...args); });
  const machine = ownedMachine();
  const before = JSON.stringify(machine);
  const readsBefore = reads;
  const writesBefore = writes;
  const sendsBefore = sends;
  assert.ok(projectPreviewProviderTransport(machine, OWNED_EXPECTED));
  assert.equal(reads, readsBefore);
  assert.equal(writes, writesBefore);
  assert.equal(sends, sendsBefore);
  assert.equal(JSON.stringify(machine), before);
  for (const value of [null, undefined, 0, "", "text", [], {},
    { provider: { attempted: { requestCount: true } } },
    { schemaVersion: "v3-5.10-b5-3-source-receipt/v3",
      chapterDiagnostic: { schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v2", stages: [null] } }]) {
    assert.equal(projectPreviewProviderTransport(value, OWNED_EXPECTED), null);
    assert.equal(projectPreviewProviderTransport(machine, value), null);
  }
});

// The A-B-A switching of the bound core views.  The doubles are the
// bound page handles and the authenticated workspace route only.
function switchingScenario({ shellTaskId = null, workspaceState = "current", bindingTaskId = null,
  displayState = "committed", playerBvid = null, views = 2, seek = "located" } = {}) {
  const events = [];
  const rows = [
    { order: "5", bvid: "BV1HTbi6LERi", taskId: "media_task_" + "1".repeat(32) },
    { order: "6", bvid: "BV1qM9fB8Eb2", taskId: "media_task_" + "2".repeat(32) },
  ].slice(0, views);
  const viewBindings = rows.map(view => {
    // The SEEK receipt of the clicked control.  It starts as the stale
    // located receipt of an EARLIER seek.
    let clicks = 0;
    let alerted = false;
    const receiptState = {
      "data-seek-observed-at": "2026-01-01T00:00:00.000Z",
      "data-seek-requested-ms": "1000",
      "data-seek-outcome": "located",
    };
    const receipt = {
      first() { return this; },
      count: async () => 1,
      getAttribute: async (name) => (name in receiptState ? receiptState[name] : null),
    };
    const button = {
      first() { return this; },
      getAttribute: async (name) => (name === "data-seek-ms" ? "1000" : null),
      click: async () => {
        clicks += 1;
        events.push("seek-click:" + view.order);
        if (seek === "stale") return;
        if (seek === "alert") { alerted = true; return; }
        // The NEW receipt of THIS seek carries a NEW observed instant.
        receiptState["data-seek-observed-at"] = "2026-01-01T00:00:0" + clicks + ".000Z";
        if (seek === "pending") { receiptState["data-seek-outcome"] = "pending"; return; }
        if (seek === "failure") { receiptState["data-seek-outcome"] = "failed"; return; }
        if (seek === "mismatch") { receiptState["data-seek-requested-ms"] = "2000"; return; }
        receiptState["data-seek-requested-ms"] = "1000";
        receiptState["data-seek-outcome"] = "located";
        events.push("seek-located:" + view.order);
      },
    };
    const control = {
      filter: () => control,
      first() { return this; },
      locator: (child) => {
        if (child.includes("data-seek-outcome")) return receipt;
        if (child.includes("role=\"alert\"")) return { first: () => ({ count: async () => (alerted ? 1 : 0) }) };
        return { first: () => ({}) };
      },
    };
    return {
      facts: view,
      workspace: {
        bringToFront: async () => { events.push("workspace-focus:" + view.order); },
        locator: (selector) => {
          if (selector.includes("media-product-shell")) {
            return { getAttribute: async (name) => {
              if (name !== "data-task-id") return null;
              events.push("shell-task-id:" + view.order);
              return shellTaskId === null ? view.taskId : shellTaskId;
            } };
          }
          if (selector.includes("button[data-seek-ms]")) return button;
          if (selector === ".media-seek-control") return control;
          return { first: () => ({}) };
        },
      },
      player: {
        bringToFront: async () => { events.push("player-focus:" + view.order); },
        url: () => "https://www.bilibili.com/video/" + (playerBvid === null ? view.bvid : playerBvid),
      },
    };
  });
  const api = async (route) => {
    events.push("workspace-route:" + route);
    const taskId = route.split("/")[4];
    return { data: { workspace: { semanticState: workspaceState,
      binding: { taskId: bindingTaskId === null ? taskId : bindingTaskId },
      display: { state: displayState } } } };
  };
  return { events, viewBindings, api, rows };
}

test("the core A-B-A switching proves each bound view keeps its own task, workspace and source", async () => {
  const scenario = switchingScenario();
  let focused = 0;
  const facts = await verifyCoreViewSwitching({ ...scenario, onFocus: () => { focused += 1; } });
  assert.equal(facts.length, 3);
  assert.deepEqual(facts.map(row => row.order), ["5", "6", "5"]);
  for (const row of facts) {
    assert.equal(row.shellTaskIdMatched, true);
    assert.equal(row.workspaceCurrent, true);
    assert.equal(row.workspaceCommitted, true);
    assert.equal(row.seekLocated, true);
    assert.equal(row.playerSourceMatched, true);
  }
  // The focus really moved A -> B -> A and the seek really ran in every
  // visited view.
  assert.deepEqual(scenario.events.filter(event => event.startsWith("workspace-focus")),
    ["workspace-focus:5", "workspace-focus:6", "workspace-focus:5"]);
  assert.deepEqual(scenario.events.filter(event => event.startsWith("seek-located")),
    ["seek-located:5", "seek-located:6", "seek-located:5"]);
  // The OWNED focus of the result tab is recorded exactly once per
  // switch and the player is never focused.
  assert.equal(focused, 3);
  assert.equal(scenario.events.filter(event => event.startsWith("player-focus")).length, 0);
  // Only the authenticated workspace route is read: the verification never
  // synthesizes and never opens a page.
  assert.equal(scenario.events.filter(event => event.includes("synthesize")).length, 0);
  assert.equal(scenario.events.filter(event => event.startsWith("workspace-route")).length, 3);
});

test("the core switching refuses a task, workspace, commitment or source drift", async () => {
  const cases = [
    [{ shellTaskId: "media_task_" + "9".repeat(32) }, /the core view shows another task/],
    [{ workspaceState: "stale" }, /the core view workspace is not current/],
    [{ bindingTaskId: "media_task_" + "9".repeat(32) }, /the core view workspace is not current/],
    [{ displayState: "pending" }, /the core view workspace is not current/],
    [{ playerBvid: "BV1qM9fB8Eb2" }, /the core view player shows another source/],
  ];
  for (const [options, message] of cases) {
    const scenario = switchingScenario(options);
    await assert.rejects(() => verifyCoreViewSwitching(scenario), message);
  }
});

test("the core switching refuses a stale, a pending, a failed and a mismatched evidence seek", async () => {
  const cases = [
    ["stale", /evidence seek receipt was not observed/],
    ["pending", /evidence seek was not located/],
    ["failure", /evidence seek was not located/],
    ["mismatch", /evidence seek receipt was not observed/],
    ["alert", /evidence seek failed/],
  ];
  for (const [seek, message] of cases) {
    const scenario = switchingScenario({ seek });
    let clock = 0;
    await assert.rejects(() => verifyCoreViewSwitching({ ...scenario, now: () => clock,
      sleep: async () => { clock += 100; } }), message);
  }
});

test("a new located receipt cannot cross cancellation or a deadline during property reads", async () => {
  for (const mode of ["global", "local", "cancelled"]) {
    const scenario = switchingScenario();
    const receipt = scenario.viewBindings[0].workspace.locator(".media-seek-control")
      .locator("small[data-seek-outcome]").first();
    const read = receipt.getAttribute;
    let clock = 0;
    const signal = { aborted: false };
    receipt.getAttribute = async name => {
      const value = await read(name);
      if (name === "data-seek-outcome") {
        if (mode === "cancelled") signal.aborted = true;
        else clock = mode === "global" ? 101 : 30001;
      }
      return value;
    };
    await assert.rejects(() => verifyCoreViewSwitching({ ...scenario, signal,
      now: () => clock, deadline: mode === "global" ? 100 : 60000 }),
    /stopped|deadline|not located|receipt was not observed/);
  }
});

test("the core switching is absent without two bound views and refuses an aborted or expired switch", async () => {
  const single = switchingScenario({ views: 1 });
  assert.equal(await verifyCoreViewSwitching(single), null);
  const unbound = switchingScenario();
  unbound.viewBindings[1] = { facts: unbound.viewBindings[1].facts };
  assert.equal(await verifyCoreViewSwitching(unbound), null);
  const aborted = switchingScenario();
  await assert.rejects(() => verifyCoreViewSwitching({ ...aborted, signal: { aborted: true } }),
    /the core switching stopped/);
  const expired = switchingScenario();
  await assert.rejects(() => verifyCoreViewSwitching({ ...expired, deadline: 10, now: () => 100 }),
    /the core switching exceeded its deadline/);
});

test("the core switching is verified before the both-ready declaration", () => {
  const source = fs.readFileSync(new URL("../lib/human_preview.mjs", import.meta.url), "utf8");
  const switchAt = source.indexOf("await verifyCoreViewSwitching({ viewBindings, api, signal, deadline, remaining, onFocus, capture });");
  const readyAt = source.indexOf("state.allRequestedViewsReady = current.readyViews === state.requestedViews;");
  assert.ok(switchAt > 0);
  assert.ok(readyAt > 0);
  assert.ok(switchAt < readyAt, "the switching is verified before the readiness is declared");
});

test("the secondary view carries its own publication proof and never an upstream transport", async () => {
  const facts = await additionalScenario();
  assert.equal(facts.error, null);
  assert.equal(facts.result.publication.artifactBound, true);
  assert.equal(facts.result.publication.displayCleanupKnown, true);
  assert.equal(facts.result.publication.displayAccountingKnown, true);
  // The PER-VIDEO facts of the SECONDARY source reach the view record.
  assert.equal(facts.result.publication.requestCount, 3);
  assert.equal(facts.result.publication.qualityStatus, "complete");
  assert.equal(facts.result.publication.taskRevision, 2);
  // The secondary view never inherits a Provider transport or a primary
  // receipt: its upstream stays absent.
  assert.equal("providerTransport" in facts.result.publication, false);
  assert.equal(JSON.stringify(facts.result).includes("upstreamHttpStatus"), false);
  assert.equal(JSON.stringify(facts.result).includes("providerTransport"), false);
});

const ADDITIONAL_TASK_ID = "media_task_" + "2".repeat(32);
const ADDITIONAL_SOURCE_IDENTITY = "portal:bilibili:BV1qM9fB8Eb2:unit:1";
const ADDITIONAL_ARTIFACT_SHA256 = "a".repeat(64);

/** The ACTUAL additional publication callback of the runner, with doubles. */
function additionalPublicationCallback({ requestCount = 3, qualityStatus = "complete", taskRevision = 2 } = {}) {
  const artifact = {
    schemaVersion: "v3-media-grounded-comprehension/v2.1",
    binding: { taskId: ADDITIONAL_TASK_ID, taskRevision, sourceIdentity: ADDITIONAL_SOURCE_IDENTITY },
    quality: { status: qualityStatus },
    receipt: { requestCount },
  };
  const operation = {
    operationId: "11111111-2222-3333-4444-555555555555",
    state: "committed",
    cleanupState: "complete",
    binding: { taskId: ADDITIONAL_TASK_ID },
    displayGenerationId: "synthetic-generation",
    manifestSha256: "b".repeat(64),
  };
  const workspace = {
    binding: { taskId: ADDITIONAL_TASK_ID, taskRevision, sourceIdentity: ADDITIONAL_SOURCE_IDENTITY,
      semanticGenerationId: "synthetic-generation", derivativeSha256: ADDITIONAL_ARTIFACT_SHA256 },
    display: { operationId: operation.operationId, generationId: "synthetic-generation",
      manifestSha256: "b".repeat(64) },
  };
  operation.binding = workspace.binding;
  return { artifact, operation, workspace };
}

test("the additional publication callback returns its own receipt count, quality status and revision", async () => {
  const source = fs.readFileSync(new URL("../run_one_bvid.mjs", import.meta.url), "utf8");
  const match = /verifyAdditionalPublication: async \(\{ taskId, sourceIdentity, workspace \}\) => \{([\s\S]*?)\n        \},/.exec(source);
  assert.ok(match, "the additional publication callback must exist");
  const build = (options, { bounded = false, durable = 3 } = {}) => {
    const built = additionalPublicationCallback(options);
    const writes = [];
    const callback = new Function("renewPreviewHeaders", "cancellableFetch", "runtimePort",
      "readSemanticDerivative", "validateV21Artifact", "canonicalJson", "dispositionForQualityStatus",
      "readDisplayJournal", "mediaTaskRoot", "projectDisplayLedgerEvents", "ledger", "ensure", "path",
      "LEDGER_SCHEMA_V3", "parseStrictJson", "humanPreviewScope", "reconcilePreviewAttempts",
      "additionalTasks", "fs", "b6PrivateRoot", "args", "additionalCoreSource", "ACTIVE_REGISTRY_SHA256",
      "return async ({ taskId, sourceIdentity, workspace }) => {" + match[1] + "};")(
      async () => ({ origin: "synthetic-origin" }),
      async () => ({ ok: true, json: async () => ({ data: { operation: built.operation } }) }),
      17861,
      async () => ({ bytes: Buffer.from(JSON.stringify(built.artifact)), sha256: ADDITIONAL_ARTIFACT_SHA256 }),
      () => ({ ok: true }),
      (value) => JSON.stringify(value),
      dispositionForQualityStatus,
      () => ({}),
      "/synthetic-owned",
      () => [],
      { record: () => {} },
      (cond, message) => { if (!cond) throw new Error(message); },
      path,
      "navia-stage-actions/v3",
      parseStrictJson, bounded ? "full_primary_core_secondary" : "core", () => {},
      new Map([[ADDITIONAL_TASK_ID, durable]]), { writeFileSync: (...args) => writes.push(args) },
      "/synthetic-private", { "run-id": runId }, { bvid: "BV1qM9fB8Eb2" }, ACTIVE_REGISTRY_SHA256);
    return { callback, built, writes };
  };
  const positive = build({});
  const proof = await positive.callback({ taskId: ADDITIONAL_TASK_ID,
    sourceIdentity: ADDITIONAL_SOURCE_IDENTITY, workspace: positive.built.workspace });
  assert.equal(proof.artifactBound, true);
  assert.equal(proof.displayCleanupKnown, true);
  assert.equal(proof.displayAccountingKnown, true);
  assert.equal(proof.requestCount, 3);
  assert.equal(proof.qualityStatus, "complete");
  assert.equal(proof.taskRevision, 2);
  const bounded = build({}, { bounded: true });
  assert.deepEqual(await bounded.callback({ taskId: ADDITIONAL_TASK_ID,
    sourceIdentity: ADDITIONAL_SOURCE_IDENTITY, workspace: bounded.built.workspace }), proof);
  assert.equal(bounded.writes.length, 1);
  assert.equal(path.basename(bounded.writes[0][0]), "secondary-publication-observation.json");
  const observation = JSON.parse(bounded.writes[0][1]);
  assert.equal(observation.registrySha256, ACTIVE_REGISTRY_SHA256);
  assert.equal(observation.taskId, ADDITIONAL_TASK_ID);
  assert.deepEqual(observation.provider.attempted, { attemptCount: 1, requestCount: 3 });
  const mismatch = build({}, { bounded: true, durable: 4 });
  await assert.rejects(mismatch.callback({ taskId: ADDITIONAL_TASK_ID,
    sourceIdentity: ADDITIONAL_SOURCE_IDENTITY, workspace: mismatch.built.workspace }), /outbound accounting/);
  assert.equal(mismatch.writes.length, 0);
  // The count, the status and the revision are validated: an absent, a
  // zero, a fractional, an over-budget and a foreign value are refusals.
  for (const options of [{ requestCount: 0 }, { requestCount: 9 }, { requestCount: 1.5 },
    { requestCount: null }, { qualityStatus: "unknown" }, { qualityStatus: null },
    { qualityStatus: "rejected" }, { taskRevision: 0 }, { taskRevision: null }]) {
    const invalid = build(options);
    await assert.rejects(() => invalid.callback({ taskId: ADDITIONAL_TASK_ID,
      sourceIdentity: ADDITIONAL_SOURCE_IDENTITY, workspace: invalid.built.workspace }));
  }
});

// ---------------------------------------------------------------------------
// The COMBINATION profile: the primary source runs the FULL flow and the
// secondary source runs the CORE flow in the SAME browser, sequentially.
//
// The doubles are the bound page handles, the authenticated Runtime routes
// and the local fetch only: no browser, no Provider, no media, no network.
// The concept node really MOVES only when a real drag (mouse down, move,
// up) arrives, so a preview that merely clicks "save" can never pass.
async function combinationScenario(t, { layoutConflict = false, reopenDifferent = false,
  fractionalDrag = false, wrongLayoutNode = false, unmovedSavedNode = false, wrongLayoutGeneration = false,
  wrongRenderedNode = false, lateHydration = false, foreignLayoutResponse = false, duplicateLayout = false,
  onlyForeignLayoutResponse = false,
  abortNodeRead = false, malformedLayout = false, malformedLayoutRequest = false, timeoutDragMove = false,
  dragMoves = true, secondaryFails = false, foreignGraph = false, graphFailed = false,
  cleanupFailed = false, switchBroken = false, secondaryRevisionMismatch = false,
  closeSecondaryAfterLiveness = false, proveGraphAccounting, observeState, graphCounters,
  loseFinalGraph = false, driftGraphBeforeSecondary = false, driftWorkspaceAtHandoff = false,
  driftBeforeInitialHandoff = false, delegated = false, wrongRecipient = false,
  wrongDelegatedRun = false, duplicateDelegatedPost = false, recipientConfigDrift = false,
  routeA = false, wrongApproval = false, cleanupFirstRefusal = null, wireFailure = false, finishFailure = false,
  postDisplayFault = null } = {}) {
  const writes = new Map();
  const events = [];
  const failPostDisplay = fault => {
    if (postDisplayFault !== fault) return;
    events.push("fault:" + fault);
    throw new Error("synthetic preview interaction failure");
  };
  const controller = new AbortController();
  const primaryTaskId = "media_task_" + "5".repeat(32);
  const secondaryTaskId = "media_task_" + "6".repeat(32);
  const primaryIdentity = "portal:bilibili:BV1HTbi6LERi:unit:1";
  const secondaryIdentity = "portal:bilibili:BV1qM9fB8Eb2:unit:1";
  const extensionId = observeState ? "a".repeat(32) : "synthetic-extension";
  const routes = [];
  const listeners = new Set();
  const nodePosition = { x: 120, y: 80 };
  const layoutNodeId = "concept_" + "1".repeat(16);
  const otherNodeId = "concept_" + "2".repeat(16);
  const layoutRoute = `/v2/media/tasks/${primaryTaskId}/concept-generations/synthetic-generation/layout`;
  let durableLayout = null;
  const pointer = { x: 0, y: 0, down: false };
  let finishLateMove;
  if (timeoutDragMove) {
    const timer = globalThis.setTimeout;
    t.mock.method(globalThis, "setTimeout", (fn, delay, ...args) => timer(fn, pointer.down && delay === 30_000 ? 0 : delay, ...args));
  }
  let admitted = false, graphForwarded = 0, synthesisForwarded = 0, layoutReads = 0, cleanupPolls = 0;
  // The liveness rounds of the REAL human window.
  let healthCalls = 0;
  let secondaryWorkspaceReads = 0;
  const emit = async value => { for (const listener of listeners) await listener(value); };
  const response = (route, body, status = 200) => ({ url: () => "http://127.0.0.1:17861" + route,
    request: () => ({ method: () => "POST" }), status: () => status, ok: () => status === 200, json: async () => body });

  const makeLocator = (page, label) => ({
    count: async () => 1, isVisible: async () => true, isEnabled: async () => true,
    first() { return this; }, filter() { return this; },
    getByRole: (_role, options) => makeLocator(page, options.name),
    locator: (child) => makeLocator(page, child),
    getAttribute: async (name) => {
      if (name === "data-task-id") return page.crossTask ? "media_task_" + "9".repeat(32) : page.boundTaskId;
      if (name === "data-id") return layoutNodeId;
      if (name === "data-task-revision") return "2";
      if (name === "data-seek-ms") return "1000";
      if (name === "data-seek-observed-at") return page.seekObservedAt;
      if (name === "data-seek-requested-ms") return "1000";
      if (name === "data-seek-outcome") return page.primary && postDisplayFault === "typed-seek" ? "fallback" : "located";
      return null;
    },
    waitFor: async () => {
      events.push("visible:" + label);
      if (page.primary && label === "media-semantic-outline") failPostDisplay("workspace");
      if (page.primary && label === "media-interactive-timeline") failPostDisplay("timeline");
      if (label === "布局已保存" && page.layoutConflict) throw Error("Timeout 30000ms exceeded");
    },
    click: async () => { events.push("click:" + label); await handleClick(page, label); },
    press: async () => { events.push("press:" + label); },
    evaluate: async (fn, _arg, options) => {
      if (abortNodeRead && label.includes("react-flow__node")) {
        assert.ok(options?.timeout > 0 && options.timeout <= 30_000);
        controller.abort();
        return new Promise(() => {});
      }
      return fn({ style: { transform: `translate(${page.nodePosition.x}px, ${page.nodePosition.y}px)` } });
    },
    boundingBox: async () => ({ x: 200, y: 300, width: 160, height: 40 }),
  });

  const makePage = ({ boundTaskId, bvid, isWorkspace, primary, closable = false }) => {
    const layoutEvents = new EventEmitter();
    const page = {
      boundTaskId, bvid, isWorkspace, primary,
      crossTask: !primary && switchBroken,
      nodePosition: primary ? nodePosition : { x: 0, y: 0 },
      seeks: 0, seekObservedAt: "2026-01-01T00:00:00.000Z",
      layoutConflict: primary && layoutConflict,
      goto: async (url) => { page.currentUrl = url; events.push("navigate:" + url); },
      context: () => context, mainFrame: () => page,
      on: layoutEvents.on.bind(layoutEvents), off: layoutEvents.off.bind(layoutEvents),
      frameLocator: () => ({ locator: (selector) => makeLocator(page, selector) }),
      locator: (selector) => makeLocator(page, selector),
      getByTestId: (id) => makeLocator(page, id),
      getByText: (text) => makeLocator(page, text),
      getByRole: (_role, options) => makeLocator(page, options.name),
      waitForFunction: async (predicate, arg) => {
        if (!arg?.selector?.includes("react-flow__node")) return;
        assert.ok(arg.selector.endsWith(`[data-id="${layoutNodeId}"]`));
        const transforms = () => `translate(${page.nodePosition.x}px,${page.nodePosition.y}px)`;
        const dom = {
          querySelectorAll: () => wrongRenderedNode ? [] : [{ getClientRects: () => [{}], style: { transform: transforms() } }],
          createElement: () => ({ style: {} }),
        };
        const read = () => new Function("document", "getComputedStyle", "arg",
          `return (${predicate})(arg)`)(dom, () => ({ visibility: "visible" }), arg);
        if (lateHydration) {
          assert.equal(read(), false);
          page.nodePosition = { ...durableLayout.nodes[layoutNodeId] };
          events.push("layout-hydrated");
        }
        if (!read()) throw Error("did not observe expected node");
      },
      screenshot: async () => {},
      reload: async () => {
        events.push("reload:" + boundTaskId);
        page.nodePosition = lateHydration ? { x: 120, y: 80 } : { ...durableLayout?.nodes[layoutNodeId] };
      },
      evaluate: async (fn, arg) => { if (arg !== undefined) return; return fn({ style: { transform: `translate(${page.nodePosition.x}px, ${page.nodePosition.y}px)` } }); },
      url: () => isWorkspace
        ? page.currentUrl ?? `chrome-extension://${extensionId}/workspace.html#/media/tasks/${boundTaskId}/outline`
        : `https://www.bilibili.com/video/${bvid}/`,
      close: async () => { events.push("closed:" + boundTaskId); },
      bringToFront: async () => {
        if (primary) failPostDisplay("bring-to-front");
        events.push("focus:" + boundTaskId);
      },
      // The SECONDARY view can really close during the human window.
      isClosed: () => closable && closeSecondaryAfterLiveness && healthCalls >= 1,
      mouse: {
        move: async (x, y) => {
          if (pointer.down && timeoutDragMove) {
            await new Promise(resolve => { finishLateMove = resolve; });
            events.push("late-drag-move-completed");
          }
          if (pointer.down && dragMoves) {
            nodePosition.x += x - pointer.x;
            nodePosition.y += y - pointer.y;
            if (fractionalDrag) Object.assign(nodePosition, { x: 66.6667, y: -44.4444 });
          }
          pointer.x = x; pointer.y = y;
        },
        down: async () => { pointer.down = true; events.push("drag-down"); },
        up: async () => {
          pointer.down = false;
          events.push("drag-up");
          if (!dragMoves) return;
          const nodes = { [layoutNodeId]: { ...nodePosition } };
          const payload = { schemaVersion: "navia-concept-layout-request/v1", taskId: primaryTaskId,
            graphGenerationId: "synthetic-generation", nodes, expectedLayoutPayloadSha256: null,
            viewport: { x: 36, y: 52, zoom: 0.72 } };
          if (malformedLayoutRequest) delete payload.viewport;
          const item = frame => ({ url: () => "http://127.0.0.1:17861" + layoutRoute, method: () => "PATCH",
            frame: () => frame, postDataJSON: () => payload });
          const emitted = (request, ok, layout = null) => {
            layoutEvents.emit("request", request);
            layoutEvents.emit("response", { request: () => request, ok: () => ok,
              json: async () => ({ ok, data: { layout } }) });
          };
          if (foreignLayoutResponse) emitted(item({}), false);
          if (onlyForeignLayoutResponse) {
            emitted(item({}), true);
            controller.abort();
            return;
          }
          const savedNode = unmovedSavedNode ? { x: 120, y: 80 }
            : fractionalDrag ? { x: 66.667, y: -44.444 } : { ...nodePosition };
          if (!layoutConflict) durableLayout = {
            schemaVersion: "navia-concept-layout/v1", taskId: primaryTaskId,
            graphGenerationId: wrongLayoutGeneration ? "foreign-generation" : "synthetic-generation",
            layoutPayloadSha256: "a".repeat(64), nodes: { [wrongLayoutNode ? otherNodeId : layoutNodeId]: savedNode },
            viewport: { x: 36, y: 52, zoom: 0.72 }, updatedAt: "2026-01-01T00:00:00.123456Z",
          };
          if (malformedLayout) {
            delete durableLayout.viewport;
            delete durableLayout.updatedAt;
          }
          events.push("layout-autosave");
          emitted(item(page), !layoutConflict, durableLayout);
          if (duplicateLayout) emitted(item(page), true, durableLayout);
        },
      },
    };
    return page;
  };

  const graphInterception = (target, page = null) => {
    events.push("graph-post-attempted");
    const targetTaskId = target.includes(primaryTaskId) ? primaryTaskId : secondaryTaskId;
    const expected = { ...graphExpected, taskId: primaryTaskId, sourceIdentity: primaryIdentity };
    const body = { ...graphRequest, expected };
    return {
      request: () => ({ method: () => "POST", url: () => target, frame: () => page,
        postDataJSON: () => targetTaskId === primaryTaskId ? body : { ...body, expected: { ...expected, taskId: secondaryTaskId } } }),
      continue: async () => {
        admitted = true; graphForwarded += 1; events.push("graph-forwarded");
        if (cleanupFirstRefusal) controller.abort();
      },
      abort: async () => { events.push("graph-blocked"); },
    };
  };
  const synthesisInterception = () => ({
    request: () => ({ method: () => "POST",
      url: () => `http://127.0.0.1:17861/v1/media/tasks/${secondaryTaskId}/comprehension/synthesize`,
      postDataJSON: () => ({ expectedRevision: 1, consent: true, style: "structured" }) }),
    continue: async () => { synthesisForwarded += 1; events.push("synthesis-forwarded"); },
    abort: async () => { events.push("synthesis-blocked"); },
  });

  const handleClick = async (page, label) => {
    if (label.includes("data-seek-ms")) {
      if (page.primary) failPostDisplay("seek-interaction");
      page.seeks += 1;
      page.seekObservedAt = "2026-01-01T00:00:0" + page.seeks + ".000Z";
      if (page.primary && postDisplayFault === "typed-seek") events.push("fault:typed-seek");
      return;
    }
    if (page.primary && label === "media-concept-request") failPostDisplay("confirm-preparation");
    if (label.includes("navia-floating-launcher")) {
      await emit(response("/v1/media/acquisitions/resolve", { data: { disposition: "created", authoritativeTaskId: secondaryTaskId } }, 201));
      return;
    }
    if (label === "允许并生成") {
      const interception = synthesisInterception();
      for (const { matcher, handler } of routes) {
        if (matcher(new URL(`http://127.0.0.1:17861/v1/media/tasks/${secondaryTaskId}/comprehension/synthesize`))) {
          await handler(interception);
          break;
        }
      }
      await emit(response(`/v1/media/tasks/${secondaryTaskId}/comprehension/synthesize`,
        { data: { projection: { task: { taskId: secondaryTaskId } } } }, 200));
      return;
    }
    if (label === "media-concept-confirm-send") {
      const interception = graphInterception(`http://127.0.0.1:17861/v2/media/tasks/${primaryTaskId}/concept-representations`, page);
      for (const { matcher, handler } of routes) {
        if (matcher(new URL(interception.request().url()))) {
          await handler(interception);
          if (duplicateDelegatedPost) await handler(interception);
          break;
        }
      }
      if (foreignGraph) {
        const foreign = graphInterception(`http://127.0.0.1:17861/v2/media/tasks/${secondaryTaskId}/concept-representations`);
        for (const { matcher, handler } of routes) {
          if (matcher(new URL(foreign.request().url()))) { await handler(foreign); break; }
        }
      }
      return;
    }
  };

  const operation = () => admitted ? {
    taskId: primaryTaskId, idempotencyKey: key, operationId: graphOperationId,
    graphGenerationId: "synthetic-generation", state: cleanupFirstRefusal ? "running" : graphFailed ? "failed" : "published",
    failureCode: graphFailed ? "CONCEPT_GRAPH_INVALID" : null,
    cleanupState: cleanupFirstRefusal ? "pending" : cleanupFailed ? "failed" : "complete",
    ...(graphCounters === undefined ? {} : {
      counters: driftGraphBeforeSecondary && layoutReads >= 2 ? { ...graphCounters, taskAdmissions: 4 } : graphCounters,
    }),
  } : null;

  t.mock.method(fs, "writeFileSync", (file, bytes, options) => {
    if (options?.flag === "wx" && writes.has(file)) throw Error("synthetic already exists");
    writes.set(file, String(bytes));
  });
  t.mock.method(fs, "renameSync", (from, to) => {
    writes.set(to, writes.get(from)); writes.delete(from);
    if (observeState && to.endsWith("/human-preview.json")) observeState(writes.get(to));
  });
  const unlink = fs.unlinkSync.bind(fs);
  t.mock.method(fs, "unlinkSync", (file) => String(file).startsWith("/synthetic-combination-preview/")
    ? writes.delete(file) : unlink(file));
  const exists = fs.existsSync.bind(fs);
  t.mock.method(fs, "existsSync", (file) => String(file).startsWith("/synthetic-combination-preview/")
    ? (file.endsWith("human-preview-end.json") ? (closeSecondaryAfterLiveness ? healthCalls >= 2 : true) : writes.has(file))
    : exists(file));
  t.mock.method(globalThis, "fetch", async (url, init) => {
    const route = new URL(url).pathname;
    events.push((init.method ?? "GET") + " " + route);
    if (route === "/v1/health") healthCalls += 1;
    if (route.includes("/concept-operations/")) cleanupPolls += 1;
    if (route.endsWith("/layout")) {
      layoutReads += 1;
      let readback = durableLayout;
      if (readback && layoutReads > 2) {
        // Key order is incidental and must not change a durable layout's identity.
        readback = Object.fromEntries(Object.entries(readback).reverse());
        if (reopenDifferent) readback.layoutPayloadSha256 = "b".repeat(64);
      }
      return { ok: true, status: 200, json: async () => ({ data: { layout: readback } }) };
    }
    if (route.includes("/concept-operations/")) {
      const current = operation();
      const refused = cleanupFirstRefusal && init.method === cleanupFirstRefusal
        ? { ...current, state: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" }
        : current;
      return { ok: true, status: 200, json: async () => ({ data: { operation: refused } }) };
    }
    if (route.endsWith("/workspace")) {
      const bound = route.split("/")[4];
      if (bound === secondaryTaskId) secondaryWorkspaceReads += 1;
      return { ok: true, status: 200, json: async () => ({ data: { workspace: { semanticState: "current",
        binding: { taskId: bound, taskRevision: driftWorkspaceAtHandoff && healthCalls >= 1 ? 3 : 2,
          sourceIdentity: bound === primaryTaskId ? primaryIdentity : secondaryIdentity,
          derivativeSha256: bound === primaryTaskId ? derivativeSha256 : "6".repeat(64) },
        display: { state: "committed", generationId: bound === primaryTaskId ? "primary-display"
          : driftBeforeInitialHandoff && secondaryWorkspaceReads >= 3 ? "foreign-display" : "secondary-display" } } } }) };
    }
    if (route.includes("/acquisitions/")) {
      return { ok: true, status: 200, json: async () => ({ data: { task: { taskId: secondaryTaskId, sourceIdentity: secondaryIdentity } } }) };
    }
    if (route === "/v1/media/outline-tasks") {
      return { ok: true, status: 200, json: async () => ({ data: { task: { taskId: secondaryTaskId, sourceIdentity: secondaryIdentity } } }) };
    }
    if (route.includes("/outline-tasks/")) {
      return { ok: true, status: 200, json: async () => ({ data: { task: { taskId: secondaryTaskId,
        sourceIdentity: secondaryIdentity, state: "ready", revision: 1 } } }) };
    }
    if (route.endsWith("/concept-representations")) {
      if (postDisplayFault === "concept-entry" && init.method === "GET" && route.includes(primaryTaskId)) {
        events.push("fault:concept-entry");
        return { ok: false, status: 409, json: async () => ({
          error: { code: "CONCEPT_SOURCE_NOT_ELIGIBLE", message: "synthetic concept entry refusal" },
        }) };
      }
      return { ok: true, status: 200, json: async () => ({ data: { status: { ...graphStatus,
        taskId: primaryTaskId, expectedInput: { ...graphExpected, taskId: primaryTaskId, sourceIdentity: primaryIdentity },
        recipient: delegated ? { ...graphStatus.recipient,
          providerId: wrongRecipient ? "foreign-provider" : "minimax-cn-openai-vision",
          endpointClass: "minimax_chat_completions" } : graphStatus.recipient,
        operation: loseFinalGraph && healthCalls >= 1 ? null : operation(), state: admitted ? "published" : "absent",
        availability: { canGenerate: true, failureCode: null } } } }) };
    }
    return { ok: true, status: 200, json: async () => ({ data: { status: "ok" } }) };
  });

  const pages = [];
  const context = {
    newPage: async () => {
      const page = pages.length === 0
        ? makePage({ boundTaskId: primaryTaskId, bvid: "BV1HTbi6LERi", isWorkspace: true, primary: true })
        : pages.length === 1
          ? makePage({ boundTaskId: secondaryTaskId, bvid: "BV1qM9fB8Eb2", isWorkspace: false, primary: false, closable: true })
          : makePage({ boundTaskId: secondaryTaskId, bvid: "BV1qM9fB8Eb2", isWorkspace: true, primary: false });
      pages.push(page);
      return page;
    },
    on: (_name, fn) => listeners.add(fn),
    off: (_name, fn) => listeners.delete(fn),
    route: async (matcher, handler) => { routes.push({ matcher, handler }); },
    newCDPSession: async page => {
      const session = new EventEmitter();
      let bindingName = null;
      session.send = async (method, params = {}) => {
        if (method === "Page.getFrameTree") return { frameTree: { frame: { id: "primary-frame" } } };
        if (method === "Page.createIsolatedWorld") return { executionContextId: 77 };
        if (method === "Runtime.addBinding") { bindingName = params.name; return {}; }
        if (method === "Runtime.evaluate") {
          const token = /\]\(("[^"]+")\)/.exec(params.expression)?.[1];
          queueMicrotask(async () => {
            session.emit("Runtime.bindingCalled", { name: bindingName, executionContextId: 77, payload: JSON.parse(token) });
            await handleClick(page, "media-concept-confirm-send");
          });
        }
        return {};
      };
      session.detach = async () => {};
      return session;
    },
  };
  const sourcePage = makePage({ boundTaskId: primaryTaskId, bvid: "BV1HTbi6LERi", isWorkspace: false, primary: false });
  const reports = [];
  let error = null, result = null;
  try {
    result = await runHumanPreview({
      previewMode: "full_primary_core_secondary",
      delegatedGraphAuthority: delegated ? { profile: routeA ? ROUTE_A_GRAPH_APPROVAL.profile : "codex_delegated_292_once",
        runId: wrongDelegatedRun ? "other" : runId,
        approvalSha256: routeA && !wrongApproval ? ROUTE_A_GRAPH_APPROVAL.sha256 : "f".repeat(64),
        recipientConfigSha256: (recipientConfigDrift ? "e" : "c").repeat(64),
        stopAtMs: Date.now() + 20_000 } : null,
      context, sourcePage, extensionId, taskId: primaryTaskId,
      runId, privateRoot: "/synthetic-combination-preview",
      runBindingReceipt: { ...runBindingReceipt, taskId: primaryTaskId, sourceIdentity: primaryIdentity },
      registrySha256: ACTIVE_REGISTRY_SHA256, derivativeSha256,
      primaryDisposition: "complete", primaryArtifactPublishedAndBound: true,
      readPrimaryRequestCount: () => 3,
      expectedDisplayGenerationId: "primary-display",
      expectedSourceIdentity: primaryIdentity, expectedTaskRevision: 2,
      runtimePort: 17861, signal: controller.signal, sessionStartedAt: performance.now(),
      requestSessionHeaders: async () => ({ origin: "synthetic-exact-origin" }),
      onFocus: () => failPostDisplay("on-focus"),
      readFailureDiagnostic: operationId => {
        events.push("graph-diagnostic-read");
        if (finishFailure) return { schemaVersion: finishDiagnosticVersion, taskId: primaryTaskId, operationId, failure: finishFacts };
        return { schemaVersion: "navia-private-concept-failure/v1", taskId: primaryTaskId, operationId,
          failure: wireFailure ? { failureClass: "candidate_schema", nodeCount: null, edgeCount: null,
            violations: [{ keyword: "required", location: ["assertions", "item", "nodes", "item"] }],
            validationStage: "wire_validation" } : { failureClass: "choice_count", nodeCount: null, edgeCount: null,
            violations: [], validationStage: "response_unpack" } };
      },
      reconcileProviderAttempts: () => {}, report: (facts) => reports.push(facts), proveGraphAccounting,
      additionalSource: { order: "6", bvid: "BV1qM9fB8Eb2" },
      beforeAdditionalSource: () => { events.push("grant"); },
      qualifyAdditionalSource: () => { events.push("qualified"); },
      additionalTaskCreated: () => events.push("task-created"),
      additionalSynthesisAdmitted: () => events.push("synthesis-admitted"),
      verifyAdditionalPublication: () => {
        if (secondaryFails) throw Error("unproved");
        return { artifactBound: true, artifactSha256: "6".repeat(64), displayCleanupKnown: true,
          displayGenerationId: "secondary-display",
          displayAccountingKnown: true, requestCount: 3, qualityStatus: "complete",
          taskRevision: secondaryRevisionMismatch ? 3 : 2 };
      },
    });
  } catch (caught) { error = caught; }
  const state = JSON.parse(writes.get("/synthetic-combination-preview/human-preview.json"));
  return { result, error, state, events, reports, graphForwarded, synthesisForwarded, writes,
    nodePosition, primaryTaskId, secondaryTaskId, pages, routes, healthCalls, finishLateMove };
}

test("delegated graph uses the product UI exactly once and records the operator, not user input", async t => {
  const x = await combinationScenario(t, { delegated: true });
  assert.equal(x.error, null);
  assert.equal(x.graphForwarded, 1);
  assert.equal(x.synthesisForwarded, 1);
  assert.deepEqual(x.state.graphConfirmation, { source: "reviewed_delegation_292", actor: "Codex", humanProductClick: false });
});

test("Route A graph uses the product UI and records its own delegation provenance", async t => {
  const x = await combinationScenario(t, { delegated: true, routeA: true });
  assert.equal(x.error, null);
  assert.equal(x.graphForwarded, 1);
  assert.equal(x.synthesisForwarded, 1);
  assert.deepEqual(x.state.graphConfirmation,
    { source: "reviewed_delegation_route_a", actor: "Codex", humanProductClick: false });
});

test("Route A graph refuses the wrong approval digest before forwarding or opening order 6", async t => {
  const x = await combinationScenario(t, { delegated: true, routeA: true, wrongApproval: true });
  assert.ok(x.error);
  assert.equal(x.graphForwarded, 0);
  assert.equal(x.synthesisForwarded, 0);
});

for (const selected of ["wrongRecipient", "wrongDelegatedRun", "duplicateDelegatedPost", "recipientConfigDrift"]) {
  test(`delegated graph refuses ${selected} without admitting order 6`, async t => {
    const x = await combinationScenario(t, { delegated: true, [selected]: true });
    assert.ok(x.error);
    assert.equal(x.graphForwarded, selected === "duplicateDelegatedPost" ? 1 : 0);
    assert.equal(x.synthesisForwarded, 0);
  });
}

test("owned preview producer state reaches the real watcher before close and a private-link-free v6 terminal after exit", async t => {
  const root = makeTempRoot("navia-v6-handoff-");
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const stageRoot = path.join(root, "stage");
  const privateRoot = path.join(root, "private");
  const primaryDir = path.join(root, "evidence/bvid-5-BV1HTbi6LERi");
  for (const dir of [stageRoot, privateRoot, primaryDir]) fs.mkdirSync(dir, { recursive: true });
  const write = fs.writeFileSync.bind(fs);
  const primaryTask = "media_task_" + "5".repeat(32), secondaryTask = "media_task_" + "6".repeat(32);
  const primaryIdentity = "portal:bilibili:BV1HTbi6LERi:unit:1";
  const diagnostic = { schemaVersion: "navia-media-source-producer-diagnostic/v6",
    binding: { taskIdMatched: true, sourceIdentityMatched: true, acquisitionMatched: true },
    stages: Object.fromEntries(SOURCE_PRODUCER_STAGES.map(stage => [stage, { outcome: "reached", refusal: "none" }])),
    observation: { descriptorState: "ready", lastObservationPhase: "video_observation",
      exceptionFamily: "none", causeClass: "none", enteredCount: 1, completedCount: 1,
      transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null } } };
  const artifact = JSON.stringify({ binding: { taskId: primaryTask, sourceIdentity: primaryIdentity, taskRevision: 2 },
    quality: { status: "complete" }, receipt: { requestCount: 2 } });
  const primary = { schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, registrySha256: ACTIVE_REGISTRY_SHA256,
    order: 5, bvid: "BV1HTbi6LERi", taskId: primaryTask, sourceIdentity: primaryIdentity, taskRevision: 2,
    disposition: "complete", failureCode: null, derivativeSha256: createHash("sha256").update(artifact).digest("hex"),
    provider: { attempted: { attemptCount: 1, requestCount: 2 } }, sourceProducerDiagnostic: diagnostic,
    reviewDisplay: { status: "captured" }, reviewDisplayAccountingKnown: true,
    executionClosure: { toolIdentityDiagnostics: ["node", "python", "platform", "playwright",
      "extensionDependencyTreeSha256", "extensionDependencyCount", "runtimeDependencyTreeSha256", "runtimeDependencyCount"]
      .map(field => ({ field, outcome: "match" })) } };
  const persisted = (name, value) => write(path.join(privateRoot, name), JSON.stringify(value));
  write(path.join(primaryDir, "derivative-v2.1.json"), artifact);
  persisted("primary-publication-observation.json", primary);
  persisted("secondary-publication-observation.json", { runId, registrySha256: ACTIVE_REGISTRY_SHA256,
    order: 6, bvid: "BV1qM9fB8Eb2", taskId: secondaryTask, sourceIdentity: "portal:bilibili:BV1qM9fB8Eb2:unit:1",
    taskRevision: 2, derivativeSha256: "6".repeat(64), disposition: "complete",
    provider: { attempted: { attemptCount: 1, requestCount: 3 } } });
  persisted("secondary-source-qualification.json", secondaryQualification({ runId, taskId: secondaryTask, diagnostic }));
  for (const [event, count] of Object.entries({ browserLaunchAttempt: 1, chromeLaunch: 1, visibleWindow: 1,
    runtimeStart: 1, mediaTask: 2, runtimeSynthesize: 2, providerCall: 6 })) {
    appendLedgerEvent({ stageRoot, event, candidateRunId: runId, count });
  }
  for (const order of ["5", "6"]) {
    appendLedgerEvent({ stageRoot, event: "displayOperation", candidateRunId: runId, schemaVersion: LEDGER_SCHEMA_V3,
      detail: { stage: "display_operation_reserved", order,
        operationId: "33333333-4444-4555-8666-77777777777" + order, sequence: 1 } });
  }
  const deadlineUtc = new Date(Date.now() + 120_000).toISOString().replace(/\.\d{3}Z$/, "Z");
  const child = new EventEmitter();
  let inspect, delivered, liveFacts;
  const read = allowLivePrimary => readBoundPreviewCloseout({ root, stageRoot, runId, allowLivePrimary });
  const ready = waitForPreviewReady({ root, runId, child, deliveryV6: true, deadlineUtc,
    readCloseout: () => read(true), timeoutMs: 3000, setIntervalImpl: fn => { inspect = fn; return 1; },
    clearIntervalImpl: () => {}, onReady: handoff => { assert.equal(child.exitCode, undefined); delivered = handoff; } });
  const facts = await combinationScenario(t, {
    graphCounters: { httpAttempts: 1, durableAdmissions: 1, taskAdmissions: 3 },
    proveGraphAccounting: operation => provePreviewGraphOutbound({
      operation, primarySynthesisRequests: 2, primaryTotalRequests: 3,
    }),
    observeState: value => {
      write(path.join(privateRoot, "human-preview.json"), value);
      if (JSON.parse(value).phase === "awaiting-human-media") liveFacts = read(true);
      inspect();
    },
  });
  assert.equal(facts.error, null);
  assert.equal((await ready).ready, true, JSON.stringify({
    defects: previewReadinessDefects(liveFacts, { deliveryV6: true, expectedRunId: runId }),
    availability: liveFacts?.diagnosticAvailability, links: liveFacts?.preview?.workspaceLinks,
  }));
  assert.equal(delivered.workspaceLinks.length, 2);
  assert.equal(delivered.workspaceLinks[0].endsWith(primaryTask + "/outline"), true);
  assert.equal(delivered.workspaceLinks[1].endsWith(secondaryTask + "/outline"), true);
  assert.ok(Date.parse(delivered.expiresAtUtc) <= Date.parse(deadlineUtc));
  const observed = Date.parse(liveFacts.preview.liveObservedAtUtc);
  assert.equal(projectLivePreviewHandoff(liveFacts, { runId, deadlineUtc, now: observed + 26_000 }), null);
  for (const poison of [
    copy => { copy.secondaryIdentityBinding = false; },
    copy => { copy.actionLedger.totals.integrityOk = false; },
    copy => { copy.preview.views[1].publication.requestCount = null; },
    copy => { copy.preview.pairReady = false; },
    copy => { copy.preview.workspaceLinks.reverse(); },
  ]) {
    const copy = structuredClone(liveFacts);
    poison(copy);
    assert.equal(projectLivePreviewHandoff(copy, { runId, deadlineUtc, now: observed }), null);
  }
  const revoked = await monitorCompletePreviewWindow({ child, runId, deliveryV6: true, deadlineUtc,
    emittedHandoff: delivered, now: () => observed, readCloseout: () => ({ ...liveFacts, secondaryIdentityBinding: false }),
    requestStop: async reason => {
      assert.equal(reason, "preview_integrity_lost");
      return { terminalObserved: true, runnerOwnershipVerified: true };
    },
  });
  assert.deepEqual(revoked, { intact: false, exitObserved: true, ownershipVerified: true });
  const closed = await monitorCompletePreviewWindow({ child, readCloseout: () => read(true), runId,
    deadlineUtc, deliveryV6: true, emittedHandoff: delivered, sleep: async () => { child.exitCode = 0; } });
  assert.deepEqual(closed, { intact: true, exitObserved: true });
  assert.equal(projectLivePreviewHandoff(read(true), { runId, deadlineUtc }), null);
  write(path.join(primaryDir, "b5-source-receipt.json"), JSON.stringify(primary));
  const ledger = readStageAccounting({ stageRoot, candidateRunId: runId });
  assert.equal(ledger.totals.candidate.sourceCompletion, 0);
  const terminal = buildPublicPreviewTerminal({ operation: { runId, authorizationId: "authorization-hpreview-c3b-fixture" },
    deliveryV6: true, planSha256: "1".repeat(64), reviewSha256: "2".repeat(64), closeout: read(false),
    ledger, previewReady: true, rootRemoved: true, browserIdentityVerified: true,
    flow: { ok: true, exitCode: 0, preflightReceipt: { passed: true }, cleanup: { ok: true, removed: true },
      previewWindowIntact: closed.intact },
    resourceFacts: { observed: true, checks: 1, initialAvailableBytes: 20_000_000_000,
      minimumAvailableBytes: 18_000_000_000, reserveBreached: false, deadlineExceeded: false,
      runnerOwnershipVerified: true, sigtermSent: false, sigkillSent: false, terminalObserved: closed.exitObserved,
      browserIdentityVerified: true } });
  assert.equal(terminal.operationSucceeded, true);
  assert.equal(validatePublicPreviewTerminal(terminal), true);
  assert.equal(JSON.stringify(terminal).includes("chrome-extension"), false);
  const negative = buildPublicPreviewTerminal({ operation: { runId, authorizationId: "authorization-hpreview-c3b-fixture" },
    deliveryV6: true, planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    closeout: { machine: { disposition: "blocked", failureCode: "B6_STAGE_A_MEDIA_TASK_BLOCKED",
      mediaTaskTerminal: { state: "blocked", reason: "unknown" } } },
    flow: { ok: false }, previewReady: false });
  assert.deepEqual(negative.mediaTaskTerminal, { state: "blocked", reason: "unknown" });
  assert.equal(validatePublicPreviewTerminal(negative), true);
  const failedGraph = buildPublicPreviewTerminal({ operation: { runId, authorizationId: "authorization-hpreview-c3b-fixture" },
    deliveryV6: true, planSha256: "1".repeat(64), reviewSha256: "2".repeat(64),
    closeout: { preview: { graphTerminal: "failed", graphFailureCode: "CONCEPT_GRAPH_INVALID",
      graphCleanupState: "complete", graphPostsAdmitted: 1, graphOutboundRequests: 1 } },
    flow: { ok: false }, previewReady: false });
  assert.equal(failedGraph.graphOutboundRequests, 1);
  assert.equal(failedGraph.previewPredicate.graphCompletions, 0);
  assert.equal(validatePublicPreviewTerminal(failedGraph), true);
  negative.mediaTaskTerminal.reason = "raw secret reason";
  assert.equal(validatePublicPreviewTerminal(negative), false);
});

test("an admitted graph without reconciled outbound facts never starts order 6", async t => {
  const facts = await combinationScenario(t, {
    graphCounters: { httpAttempts: null, durableAdmissions: 1, taskAdmissions: 3 },
    proveGraphAccounting: operation => provePreviewGraphOutbound({
      operation, primarySynthesisRequests: 2, primaryTotalRequests: 3,
    }),
  });
  assert.match(facts.error?.message ?? "", /outbound accounting/);
  assert.equal(facts.events.includes("grant"), false);
  assert.equal(facts.synthesisForwarded, 0);
  const operation = { state: "published", cleanupState: "complete",
    counters: { httpAttempts: 1, durableAdmissions: 1, taskAdmissions: 9 } };
  assert.throws(() => provePreviewGraphOutbound({ operation, primarySynthesisRequests: 8, primaryTotalRequests: 9 }));
  assert.throws(() => provePreviewGraphOutbound({ operation, primarySynthesisRequests: 2, primaryTotalRequests: 3 }));
});

test("graph accounting drift at the last order-6 boundary refuses the second source", async t => {
  const facts = await combinationScenario(t, {
    driftGraphBeforeSecondary: true,
    graphCounters: { httpAttempts: 1, durableAdmissions: 1, taskAdmissions: 3 },
    proveGraphAccounting: operation => provePreviewGraphOutbound({
      operation, primarySynthesisRequests: 2, primaryTotalRequests: 3,
    }),
  });
  assert.equal(facts.events.includes("grant"), false);
  assert.equal(facts.synthesisForwarded, 0);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("missing fresh graph terminal at shutdown invalidates an earlier human window", async t => {
  const facts = await combinationScenario(t, {
    loseFinalGraph: true,
    graphCounters: { httpAttempts: 1, durableAdmissions: 1, taskAdmissions: 3 },
    proveGraphAccounting: operation => provePreviewGraphOutbound({
      operation, primarySynthesisRequests: 2, primaryTotalRequests: 3,
    }),
  });
  assert.ok(facts.events.includes("grant"));
  assert.ok(facts.error);
  assert.equal(facts.state.graphCleanupKnown, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("same workspace URL cannot renew or close a publication with a changed revision", async t => {
  const facts = await combinationScenario(t, {
    driftWorkspaceAtHandoff: true,
    graphCounters: { httpAttempts: 1, durableAdmissions: 1, taskAdmissions: 3 },
    proveGraphAccounting: operation => provePreviewGraphOutbound({
      operation, primarySynthesisRequests: 2, primaryTotalRequests: 3,
    }),
  });
  assert.ok(facts.events.includes("grant"));
  assert.match(facts.error?.message ?? "", /workspace publication changed/);
  assert.equal(facts.state.phase, "failed");
});

test("initial handoff does not emit ready before verifying each committed display generation", async t => {
  const observed = [];
  const facts = await combinationScenario(t, {
    driftBeforeInitialHandoff: true,
    graphCounters: { httpAttempts: 1, durableAdmissions: 1, taskAdmissions: 3 },
    proveGraphAccounting: operation => provePreviewGraphOutbound({
      operation, primarySynthesisRequests: 2, primaryTotalRequests: 3,
    }),
    observeState: value => observed.push(JSON.parse(value)),
  });
  assert.match(facts.error?.message ?? "", /workspace publication changed/);
  assert.equal(observed.some(state => state.phase === "awaiting-human-media" && state.liveObservedAtUtc), false);
});

test("the combination profile runs the full primary flow and the secondary core flow in one browser", async (t) => {
  const facts = await combinationScenario(t);
  assert.equal(facts.error, null);
  assert.equal(facts.state.schemaVersion, "navia-human-preview/v3");
  assert.equal(facts.state.previewMode, "full_primary_core_secondary");
  assert.equal(facts.state.graphRequestMaximum, 1);
  assert.equal(facts.state.graphPostsAdmitted, 1);
  assert.equal(facts.graphForwarded, 1);
  assert.equal(facts.synthesisForwarded, 1);
  // The layout really MOVED before the original save path ran.
  assert.equal(facts.state.layoutDragged, true);
  assert.equal(facts.state.layoutReopened, true);
  assert.notEqual(facts.nodePosition.x, 120);
  assert.equal(facts.events.includes("drag-down"), true);
  assert.equal(facts.events.includes("drag-up"), true);
  // Both views are bound with their EXACT task, revision and source.
  assert.equal(facts.state.views.length, 2);
  assert.equal(facts.state.views[0].taskId, facts.primaryTaskId);
  assert.equal(facts.state.views[0].taskRevision, 2);
  assert.equal(facts.state.views[0].sourceIdentity, "portal:bilibili:BV1HTbi6LERi:unit:1");
  assert.equal(facts.state.views[1].taskId, facts.secondaryTaskId);
  assert.equal(facts.state.views[1].publication.artifactBound, true);
  // The A-B-A switching proved BOTH views.
  assert.equal(facts.state.switchVerification.length, 3);
  assert.deepEqual(facts.state.switchVerification.map(row => row.order), ["5", "6", "5"]);
  // The SEPARATED readiness of the window.
  assert.equal(facts.state.primaryCoreEverReady, true);
  assert.equal(facts.state.primaryFullEverReady, true);
  assert.equal(facts.state.secondaryCoreEverReady, true);
  assert.equal(facts.state.pairEverReady, true);
  assert.equal(facts.state.completeMediaFeedbackEverReady, true);
  assert.equal(facts.reports[0].completeMediaFeedbackReady, true);
  assert.equal(facts.state.graphCleanupKnown, true);
  // The CLOSED window is never an experienceable one: no CURRENT readiness
  // survives it and the proven HISTORICAL facts do.
  for (const field of ["primaryCoreReady", "primaryFullReady", "secondaryCoreReady", "pairReady",
    "completeMediaFeedbackReady"]) {
    assert.equal(facts.state[field], false, field);
  }
  // The switching and the views carry the REGISTERED revision and source
  // identity of each view.
  assert.equal(facts.state.views[0].taskRevision, 2);
  assert.equal(facts.state.views[1].taskRevision, 2);
  assert.equal(facts.state.views[1].sourceIdentity, "portal:bilibili:BV1qM9fB8Eb2:unit:1");
  for (const row of facts.state.switchVerification) {
    assert.equal(row.taskRevision, 2);
    assert.ok(typeof row.sourceIdentity === "string" && row.sourceIdentity.length > 0);
  }
});

for (const [fault, expectedCode, seekLocated] of [
  ["workspace", HUMAN_PREVIEW_FAILURE.PRIMARY_WORKSPACE_UNAVAILABLE, false],
  ["timeline", HUMAN_PREVIEW_FAILURE.PRIMARY_WORKSPACE_UNAVAILABLE, true],
  ["seek-interaction", HUMAN_PREVIEW_FAILURE.PRIMARY_SEEK_INTERACTION_FAILED, false],
  ["typed-seek", HUMAN_PREVIEW_FAILURE.SEEK_FALLBACK, false],
  ["concept-entry", HUMAN_PREVIEW_FAILURE.CONCEPT_ENTRY_REFUSED, true],
  ["confirm-preparation", HUMAN_PREVIEW_FAILURE.CONCEPT_CONFIRM_PREPARATION_FAILED, true],
  ["bring-to-front", HUMAN_PREVIEW_FAILURE.CONCEPT_CONFIRM_PREPARATION_FAILED, true],
  ["on-focus", HUMAN_PREVIEW_FAILURE.CONCEPT_CONFIRM_PREPARATION_FAILED, true],
]) {
  test(`V101 post-display combination stops before Send and order 6: ${fault}`, async t => {
    const facts = await combinationScenario(t, { delegated: true, postDisplayFault: fault });
    assert.equal(typeof expectedCode, "string");
    assert.equal(facts.error?.code, expectedCode);
    assert.equal(facts.state.phase, "failed");
    assert.equal(facts.state.seekLocated, seekLocated);
    assert.equal(facts.events.filter(event => event === `fault:${fault}`).length, 1);

    if (fault === "concept-entry") {
      assert.deepEqual(facts.state.conceptEntry, {
        httpStatus: 409, state: "unknown", canGenerate: null, failureCode: "CONCEPT_SOURCE_NOT_ELIGIBLE",
      });
      assert.equal(facts.events.includes("click:media-concept-request"), false);
    }
    if (fault === "on-focus") {
      const at = facts.events.indexOf("fault:on-focus");
      assert.deepEqual(facts.events.slice(at - 3, at), [
        "click:取消", "click:media-concept-request", "focus:" + facts.primaryTaskId,
      ]);
    }
    assert.equal(facts.events.includes("click:media-concept-confirm-send"), false);
    assert.equal(facts.events.includes("graph-post-attempted"), false);
    assert.equal(facts.events.some(event => /^POST .*\/concept-representations$/.test(event)), false);
    assert.equal(facts.state.graphPostsAdmitted, 0);
    assert.equal(facts.graphForwarded, 0);
    assert.equal(facts.writes.has("/synthetic-combination-preview/human-preview-graph-spent.json"), false);
    assert.equal(facts.events.includes("grant"), false);
    assert.equal(facts.synthesisForwarded, 0);
    assert.equal(facts.pages.length, 1);
  });
}

test("V101 runner cleanup readback does not replace a typed preview refusal", async t => {
  const facts = await combinationScenario(t, { delegated: true, postDisplayFault: "typed-seek" });
  assert.equal(facts.error?.code, HUMAN_PREVIEW_FAILURE.SEEK_FALLBACK);
  const root = "/synthetic-combination-preview";
  const receipt = root + "/human-preview.json";
  const read = fs.readFileSync.bind(fs);
  let receiptBytes = '{"graphCleanupKnown":true}';
  t.mock.method(fs, "readFileSync", (file, ...args) => {
    if (file !== receipt) return read(file, ...args);
    if (receiptBytes === null) throw Object.assign(new Error("unreadable test receipt"), { code: "EACCES" });
    return receiptBytes;
  });
  assert.equal(readHumanPreviewGraphCleanupKnown(root), true);
  for (const badReceipt of [null, "{", '{"graphCleanupKnown":1}']) {
    receiptBytes = badReceipt;
    let cleanupKnown = true;
    assert.throws(() => {
      try { throw facts.error; }
      finally { cleanupKnown = readHumanPreviewGraphCleanupKnown(root); }
    }, error => error === facts.error);
    assert.equal(cleanupKnown, false);
  }
});

test("a secondary publication of another revision is refused by the owner", async (t) => {
  const facts = await combinationScenario(t, { secondaryRevisionMismatch: true });
  assert.ok(facts.error);
  assert.equal(facts.state.views.length, 1);
  assert.equal(facts.state.secondaryCoreEverReady, false);
  assert.equal(facts.state.pairEverReady, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("a foreign task graph request is refused before it is sent", async (t) => {
  const facts = await combinationScenario(t, { foreignGraph: true });
  assert.equal(facts.state.graphPostsAdmitted, 1);
  assert.equal(facts.state.foreignGraphPostsBlocked, 1);
  assert.equal(facts.state.graphPostsBlocked, 1);
  assert.equal(facts.graphForwarded, 1);
  assert.equal(facts.error !== null, true);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("a primary graph failure never becomes a ready window", async (t) => {
  const facts = await combinationScenario(t, { graphFailed: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphTerminal, "failed");
  assert.equal(facts.state.primaryFullEverReady, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

for (const [method, kind] of [["DELETE", "unpack"], ["GET", "unpack"], ["GET", "wire"], ["GET", "finish"]]) {
  test(`combination cleanup ${method} binds the public refusal without admitting order 6 (${kind})`, async t => {
    const facts = await combinationScenario(t, { cleanupFirstRefusal: method, wireFailure: kind === "wire", finishFailure: kind === "finish" });
    const read = name => JSON.parse(facts.writes.get("/synthetic-combination-preview/" + name));
    assert.ok(facts.error);
    assert.equal(facts.graphForwarded, 1);
    assert.equal(facts.synthesisForwarded, 0);
    assert.equal(facts.events.includes("grant"), false);
    assert.equal(facts.state.graphCleanupKnown, true);
    assert.equal(facts.state.primaryFullEverReady, false);
    assert.equal(facts.events.filter(event => event === "graph-diagnostic-read").length, 1);
    const custody = { runId,
      machine: { runId, disposition: "failed", taskId: facts.primaryTaskId,
        sourceProducerDiagnostic: {}, attempted: { requestCount: 3 } },
      primaryProof: { artifactBound: true, sourceQualified: true, qualityStatus: "complete" },
      spent: read("human-preview-graph-spent.json"),
      refusalAuthority: read("human-preview-graph-refusal-authority.json"),
    };
    const sidecar = projectPreviewGraphRefusal(facts.state, custody);
    assert.deepEqual(sidecar, {
      bindingSha256: createHash("sha256").update(JSON.stringify([runId, facts.primaryTaskId, graphOperationId])).digest("hex"),
      ...(kind === "wire" ? { validationStage: "wire_validation", failureClass: "candidate_schema",
        wireViolations: [{ keyword: "required", location: ["assertions", "item", "nodes", "item"] }] }
        : kind === "finish" ? { validationStage: "response_unpack", failureClass: "finish_incomplete", finishCategory: "output_limit" }
          : { validationStage: "response_unpack", failureClass: "choice_count" }),
    });
    if (kind !== "finish") {
      assert.equal(Object.hasOwn(facts.state, "graphFailureDiagnosticSchemaVersion"), false);
      return;
    }
    assert.equal(facts.state.graphFailureDiagnosticSchemaVersion, finishDiagnosticVersion);
    assert.deepEqual(facts.state.graphFailureDiagnostic, finishFacts);
    const unmarked = { ...facts.state };
    delete unmarked.graphFailureDiagnosticSchemaVersion;
    const { finishCategory, ...withoutCategory } = finishFacts;
    for (const invalid of [unmarked, { ...facts.state, graphFailureDiagnosticSchemaVersion: undefined },
      { ...facts.state, graphFailureDiagnosticSchemaVersion: null },
      { ...facts.state, graphFailureDiagnosticSchemaVersion: "navia-private-concept-failure/v1" },
      { ...facts.state, graphFailureDiagnostic: withoutCategory },
      { ...facts.state, graphFailureDiagnostic: { ...finishFacts, finishCategory: "unlisted" } },
      { ...facts.state, graphFailureBinding: { ...facts.state.graphFailureBinding, operationId: key } }]) {
      const rejected = projectCombinationRecord(invalid);
      assert.equal(rejected.graphTerminal, "failed");
      assert.equal(rejected.graphFailureCode, "CONCEPT_GRAPH_INVALID");
      assert.equal(Object.hasOwn(rejected, "graphFailureDiagnostic"), false);
      assert.equal(Object.hasOwn(rejected, "graphFailureDiagnosticSchemaVersion"), false);
      assert.equal(projectPreviewGraphRefusal(invalid, custody), null);
    }
  });
}

test("a missing secondary never becomes a pair", async (t) => {
  const facts = await combinationScenario(t, { secondaryFails: true });
  assert.equal(facts.state.views.length, 1);
  assert.equal(facts.state.secondaryCoreEverReady, false);
  assert.equal(facts.state.pairEverReady, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
  // The refusal of the publication callback is opaque to the preview: it is
  // an UNKNOWN attribution and never a positive one.  The secondary
  // operation stops and the window never becomes a pair.
  assert.equal(facts.state.additionalViewFailure, "unknown");
  assert.equal(facts.state.additionalViewFailureStage, "publication");
  assert.equal(facts.state.additionalViewCritical, true);
  assert.ok(facts.error);
});

test("a really closed secondary keeps its history and the window is never a current pair", async (t) => {
  const facts = await combinationScenario(t, { closeSecondaryAfterLiveness: true });
  assert.equal(facts.error, null);
  // The REAL refresh helper moved the closed secondary view to not-ready.
  assert.equal(facts.state.views[0].coreReady, true);
  assert.equal(facts.state.views[1].coreReady, false);
  // The historical proof of the pair survives the close.
  assert.equal(facts.state.pairEverReady, true);
  assert.equal(facts.state.secondaryCoreEverReady, true);
  assert.equal(facts.state.completeMediaFeedbackEverReady, true);
  // The CURRENT pair is not ready and the closed window keeps no current readiness.
  assert.equal(facts.state.pairReady, false);
  assert.equal(facts.state.secondaryCoreReady, false);
  assert.equal(facts.state.completeMediaFeedbackReady, false);
  assert.equal(facts.state.allRequestedViewsReady, false);
  // The ACTUAL written private v3 record is consumed by the REAL projection.
  const machine = projectPreviewMachine({
    schemaVersion: "v3-5.10-b5-3-source-receipt/v3", runId, order: 5, bvid: "BV1HTbi6LERi",
    registrySha256: ACTIVE_REGISTRY_SHA256, taskId: facts.primaryTaskId,
    sourceIdentity: "portal:bilibili:BV1HTbi6LERi:unit:1", disposition: "complete",
    provider: { attempted: { attemptCount: 1, requestCount: 1 } },
    chapterDiagnostic: { schemaVersion: "v3-media-grounded-chapter-diagnostic-set/v2", stages: [{
      providerOutboundHttpAttempts: 1, providerTransport: { schemaVersion: "navia-private-provider-transport/v1",
        attemptCountKnown: true, attempts: [{ upstreamHttpStatus: 200, errorFamily: "none" }] } }] },
  }, { runId });
  assert.notEqual(machine, null);
  const projected = projectPreviewMetadata(facts.state, { runId, machine,
    primaryProof: { artifactBound: true, taskRevision: 2, sourceQualified: true } });
  assert.notEqual(projected, null);
  assert.equal(projected.pairEverReady, true);
  assert.equal(projected.completeMediaFeedbackEverReady, true);
  assert.equal(projected.secondaryCoreEverReady, true);
  // The history never promises a current experience.
  assert.equal(projected.pairReady, false);
  assert.equal(projected.secondaryCoreReady, false);
  assert.equal(projected.allRequestedViewsReady, false);
});

test("a cross-task view never becomes a pair", async (t) => {
  const facts = await combinationScenario(t, { switchBroken: true });
  assert.ok(facts.error);
  assert.match(facts.error.message, /another task/);
  assert.equal(facts.state.pairEverReady, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
  // The A-B-A proof is missing: the window is never a pair.
  assert.equal(facts.state.switchVerification, null);
});

test("the layout proof needs a real drag and not only a save click", async (t) => {
  const facts = await combinationScenario(t, { dragMoves: false });
  assert.match(facts.error?.message ?? "", /drag did not move a node/);
  assert.equal(facts.state.layoutDragged, false);
  assert.equal(facts.state.layoutReopened, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("fractional layout autosave reopens the same node after hydration", async (t) => {
  const facts = await combinationScenario(t, { fractionalDrag: true, lateHydration: true, foreignLayoutResponse: true });
  assert.equal(facts.error, null);
  assert.equal(facts.state.layoutReopened, true);
  assert.equal(facts.state.completeMediaFeedbackEverReady, true);
  assert.equal(facts.events.filter(event => event === "layout-autosave").length, 1);
  assert.ok(facts.events.includes("layout-hydrated"));
  assert.ok(!facts.events.includes("click:media-concept-save-layout"));
});

for (const option of ["wrongLayoutNode", "unmovedSavedNode", "wrongLayoutGeneration", "duplicateLayout", "wrongRenderedNode",
  "onlyForeignLayoutResponse", "abortNodeRead", "malformedLayout", "malformedLayoutRequest"]) {
  test(`layout proof fails closed for ${option}`, async (t) => {
    const facts = await combinationScenario(t, { [option]: true });
    assert.ok(facts.error);
    assert.equal(facts.state.layoutReopened, false);
    assert.equal(facts.state.completeMediaFeedbackEverReady, false);
    assert.equal(facts.state.views.length, 0);
    assert.ok(!facts.events.includes("click:media-concept-save-layout"));
    if (option === "abortNodeRead") assert.ok(!facts.events.includes("layout-autosave"));
    assert.equal(facts.error.code, ["wrongRenderedNode", "abortNodeRead", "onlyForeignLayoutResponse"].includes(option)
      ? HUMAN_PREVIEW_FAILURE.LAYOUT_RENDER_UNPROVED : HUMAN_PREVIEW_FAILURE.LAYOUT_SAVE_UNPROVED);
  });
}

test("a timed-out drag cannot release the pointer or autosave when it completes late", async (t) => {
  const facts = await combinationScenario(t, { timeoutDragMove: true });
  assert.equal(facts.error?.code, HUMAN_PREVIEW_FAILURE.LAYOUT_RENDER_UNPROVED);
  assert.equal(facts.state.layoutReopened, false);
  assert.ok(facts.finishLateMove);
  facts.finishLateMove();
  await new Promise(resolve => setImmediate(resolve));
  assert.ok(facts.events.includes("late-drag-move-completed"));
  assert.ok(!facts.events.includes("drag-up"));
  assert.ok(!facts.events.includes("layout-autosave"));
  assert.equal(facts.state.views.length, 0);
});

test("an expired generation never reopens unchanged", async (t) => {
  const facts = await combinationScenario(t, { reopenDifferent: true });
  assert.match(facts.error?.message ?? "", /did not reopen unchanged/);
  assert.equal(facts.state.layoutReopened, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("a layout save conflict never becomes a ready window", async (t) => {
  const facts = await combinationScenario(t, { layoutConflict: true });
  assert.ok(facts.error);
  assert.equal(facts.state.layoutReopened, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("a cleanup failure is stronger than an earlier success", async (t) => {
  const facts = await combinationScenario(t, { cleanupFailed: true });
  assert.ok(facts.error);
  assert.equal(facts.state.graphCleanupKnown, false);
  assert.equal(facts.state.primaryFullEverReady, false);
  assert.equal(facts.state.pairEverReady, false);
  assert.equal(facts.state.completeMediaFeedbackEverReady, false);
});

test("the historical core and full defaults keep their own record and scope", async (t) => {
  const core = await scenario(t, { previewMode: "core" });
  assert.equal(core.state.schemaVersion, "navia-human-preview/v2");
  assert.equal(core.state.previewMode, "core");
  assert.equal(core.state.layoutDragged, undefined);
  assert.equal(core.state.pairEverReady, undefined);
  const full = await scenario(t);
  assert.equal(full.state.schemaVersion, "navia-human-preview/v2");
  assert.equal(full.state.previewMode, "full");
  assert.equal(full.state.layoutDragged, undefined);
});
