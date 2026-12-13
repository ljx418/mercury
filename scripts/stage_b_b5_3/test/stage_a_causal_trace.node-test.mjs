import assert from "node:assert/strict";
import test from "node:test";
import { createStageACausalTrace, projectStageACancelObservation, readRefreshedStageACancelObservation,
  readStageACancelInitiator } from "../lib/stage_a_causal_trace.mjs";

const taskId = `media_task_${"a".repeat(32)}`;
const sourceIdentity = "portal:bilibili:BV1HTbi6LERi:synthetic:p1";
const origin = "http://127.0.0.1:17861";
const url = `${origin}/v1/media/task-projections/${taskId}`;

test("first worker projection category is allowlisted and read for the exact requested task", async () => {
  const worker = { evaluate: async (_expression, id) => {
    assert.equal(id, taskId);
    return "cookie-changed";
  } };
  const options = { worker, taskId, timeoutMs: 50 };
  const observed = { requestMask: 2, http2xxMask: 0 };
  assert.deepEqual(await readStageACancelInitiator(observed, options), { ...observed, initiator: "cookie-changed" });
  const pageOnly = { requestMask: 1, http2xxMask: 0 };
  let reads = 0;
  const otherWorker = { evaluate: async () => { reads += 1; return "unknown/path"; } };
  assert.strictEqual(await readStageACancelInitiator(pageOnly, { ...options, worker: otherWorker }), pageOnly);
  assert.equal(reads, 0);
  assert.strictEqual(await readStageACancelInitiator(observed, { ...options, worker: otherWorker }), observed);
  assert.equal(reads, 1);
  assert.strictEqual(await readStageACancelInitiator(observed, {
    ...options, timeoutMs: 5, worker: { evaluate: () => new Promise(() => {}) },
  }), observed);
  assert.equal(projectStageACancelObservation({ ...pageOnly, initiator: "cookie-changed" }), null);
});

test("source-change classification is attached only to worker source cancellation and is closed", async () => {
  const worker = (sourceChange, initiator = "source-changed") => ({
    evaluate: async () => ({ initiator, sourceChange }),
  });
  const observed = { requestMask: 2, http2xxMask: 2 };
  const options = { taskId, timeoutMs: 50 };
  for (const sourceChange of ["non-media", "ambiguous-part", "different-video", "different-part", "invalid-part"]) {
    assert.deepEqual(await readStageACancelInitiator(observed, { ...options, worker: worker(sourceChange) }),
      { ...observed, initiator: "source-changed", sourceChange });
  }
  assert.deepEqual(await readStageACancelInitiator(observed, { ...options, worker: worker("https://private.invalid") }),
    { ...observed, initiator: "source-changed" });
  assert.deepEqual(await readStageACancelInitiator(observed, { ...options, worker: worker("non-media", "cookie-changed") }),
    { ...observed, initiator: "cookie-changed" });
  assert.equal(projectStageACancelObservation({ requestMask: 1, http2xxMask: 1,
    initiator: "source-changed", sourceChange: "non-media" }), null);
});
const fixture = (options = {}) => createStageACausalTrace({ origin,
  identity: () => ({ taskId, sourceIdentity }), ...options });
const body = (change = {}) => ({ data: { projection: { schemaVersion: "v3-media-transcript-projection/v1",
  taskId, sourceIdentity, state: "cancelled", terminal: true, cleanupStatus: "complete",
  failureCode: "V3_MEDIA_TASK_CANCELLED", ...change } } });
const projection = (trace, value = body(), change = {}) => trace.projection({
  url, method: "GET", status: 200, body: value, ...change,
});

test("cancellation starts are captured without any completed HTTP response", () => {
  const trace = fixture();
  trace.request({ url, method: "DELETE", actor: "worker" });
  trace.request({ url: `${origin}/v1/media/outline-tasks/${taskId}/cancel`, method: "POST", actor: "page" });
  assert.equal(trace.snapshot().cancellationStarts, 2);
  assert.deepEqual(trace.snapshot().events.map(row => row.actor), ["worker", "page"]);
});

test("foreign origin, port, task, suffix and noncancel operations are ignored", () => {
  const trace = fixture();
  for (const foreign of [url.replace("127.0.0.1", "attacker.example"),
    url.replace("17861", "17862"), url.replace(taskId, `media_task_${"b".repeat(32)}`),
    `${url}/foreign`, url.replace("http://", "http://user:secret@")]) {
    trace.request({ url: foreign, method: "DELETE", actor: "worker" });
    projection(trace, body(), { url: foreign });
  }
  trace.request({ url, method: "GET", actor: "page" });
  assert.equal(trace.snapshot().totalEvents, 0);
});

test("projection requires exact identity, version, state and typed closed facts", () => {
  const trace = fixture();
  for (const changed of [{ taskId: "foreign" }, { sourceIdentity: "foreign" },
    { schemaVersion: "foreign" }, { state: "secret-body" }, { terminal: "true" },
    { cleanupStatus: "private-path" }]) projection(trace, body(changed));
  projection(trace, body(), { status: 500 });
  projection(trace, body(), { method: "POST" });
  projection(trace, { data: body().data.projection });
  assert.equal(trace.snapshot().totalEvents, 0);
  projection(trace);
  assert.equal(trace.snapshot().events[0].failureClass, "cancelled");
});

test("failure classification retains no code, text, segments, path or credentials", () => {
  const trace = fixture();
  for (const failureCode of [null, "V3_ASR_SYNTHETIC_SECRET", "V3_MEDIA_CREDENTIAL_SYNTHETIC_SECRET",
    "V3_MEDIA_CLEANUP_INCOMPLETE", "Bearer synthetic-secret /private/path"]) {
    projection(trace, body({ failureCode, segments: ["private transcript"], token: "synthetic-token" }));
  }
  assert.deepEqual(trace.snapshot().events.map(row => row.failureClass),
    ["absent", "asr", "credential", "cleanup-incomplete", "other"]);
  const encoded = JSON.stringify(trace.snapshot());
  for (const value of ["synthetic-secret", "synthetic-token", "private transcript", "/private/path", taskId, sourceIdentity]) {
    assert.equal(encoded.includes(value), false);
  }
});

test("ring overflow cannot erase cancellation sighting, snapshots cannot mutate owner", () => {
  const trace = fixture({ limit: 2 });
  trace.request({ url, method: "DELETE", actor: "arbitrary private text" });
  assert.equal(trace.snapshot().events[0].actor, "unknown");
  for (let i = 0; i < 4; i += 1) projection(trace);
  const snapshot = trace.snapshot();
  assert.equal(snapshot.cancellationStarts, 1);
  assert.equal(snapshot.totalEvents, 5);
  assert.equal(snapshot.dropped, 3);
  snapshot.events[0].state = "changed";
  assert.equal(trace.snapshot().events[0].state, "cancelled");
});

test("unbound task and malformed setup do not create evidence", () => {
  const trace = fixture({ identity: () => ({ taskId: null, sourceIdentity }) });
  trace.request({ url, method: "DELETE", actor: "page" });
  projection(trace);
  assert.equal(trace.snapshot().totalEvents, 0);
  for (const invalid of [{ origin: "https://127.0.0.1" }, { origin: "http://localhost:17861" },
    { origin: `${origin}/private` }, { limit: 0 }, { limit: 300 }]) {
    assert.throws(() => fixture(invalid));
  }
});

test("only matching request objects and exact task routes count a 2xx response", () => {
  const trace = fixture();
  const worker = {}, page = {}, acquisition = {};
  const outline = `${origin}/v1/media/outline-tasks/${taskId}/cancel`;
  const acquisitionRoute = `${origin}/v1/media/acquisitions/${taskId}`;
  trace.request({ url, method: "DELETE", actor: "worker", requestKey: worker });
  trace.request({ url: outline, method: "POST", actor: "page", requestKey: page });
  trace.request({ url: acquisitionRoute, method: "DELETE", actor: "unknown", requestKey: acquisition });
  trace.response({ url, status: 200, requestKey: {} });
  trace.response({ url: outline, status: 200, requestKey: worker });
  trace.response({ url, status: 200, requestKey: worker });
  trace.response({ url: outline, status: 403, requestKey: page });
  trace.response({ url: acquisitionRoute, status: 204, requestKey: acquisition });
  assert.deepEqual(projectStageACancelObservation(trace.cancelObservation()), [
    { route: "projection", actor: "worker", http2xxObserved: false },
    { route: "outline-cancel", actor: "page", http2xxObserved: false },
    { route: "acquisition-cancel", actor: "unknown", http2xxObserved: true },
  ]);
  assert.equal(projectStageACancelObservation({ requestMask: 0, http2xxMask: 1 }), null);
  assert.equal(projectStageACancelObservation({ requestMask: 0, http2xxMask: 0, url }), null);
});

test("a new task or source cannot inherit a prior task's cancellation observations", () => {
  let identity = { taskId, sourceIdentity };
  const trace = fixture({ identity: () => identity });
  const requestKey = {};
  trace.request({ url, method: "DELETE", actor: "worker", requestKey });
  identity = { taskId, sourceIdentity: `${sourceIdentity}-different` };
  trace.response({ url, status: 200, requestKey });
  assert.equal(trace.cancelObservation(), null);
  identity = { ...identity, taskId: `media_task_${"b".repeat(32)}` };
  trace.request({ url: url.replace(taskId, identity.taskId), method: "DELETE", actor: "worker", requestKey });
  assert.equal(trace.cancelObservation(), null);
});

test("a snapshot excludes requests before binding and acknowledgements after the observed cutoff", () => {
  let task = null;
  const trace = fixture({ identity: () => ({ taskId: task, sourceIdentity }) });
  const early = {}, late = {};
  trace.request({ url, method: "DELETE", actor: "page", requestKey: early });
  assert.equal(trace.canReadProjection({ url, method: "GET", status: 200 }), false);
  task = taskId;
  trace.response({ url, status: 200, requestKey: early });
  assert.deepEqual(projectStageACancelObservation(trace.cancelObservation()), []);
  assert.equal(trace.canReadProjection({ url, method: "GET", status: 200 }), true);
  assert.equal(trace.canReadProjection({ url: url.replace(taskId, "foreign"), method: "GET", status: 200 }), false);
  trace.request({ url, method: "DELETE", actor: "page", requestKey: late });
  const cutoff = trace.cancelObservation();
  trace.response({ url, status: 200, requestKey: late });
  assert.equal(projectStageACancelObservation(cutoff)[0].http2xxObserved, false);
  assert.equal(projectStageACancelObservation(trace.cancelObservation())[0].http2xxObserved, true);
});

const boundPageUrl = "https://www.bilibili.com/video/BV1HTbi6LERi?p=1&track=private-query#private-fragment";
const otherPageUrl = "https://www.bilibili.com/video/BV1HTbi6LERi?p=2";
const ambiguousPageUrl = "https://www.bilibili.com/video/BV1HTbi6LERi?p=1&p=2";
const unknownNavigation = {
  runnerMainFrame: "unknown", guardFrameBinding: "unknown",
  relationAtWorkerRequest: "unknown", returnedBeforeWorkerRequest: null,
};
const observedNavigation = (relationAtWorkerRequest, returnedBeforeWorkerRequest) => ({
  runnerMainFrame: "observed", guardFrameBinding: "unknown", relationAtWorkerRequest, returnedBeforeWorkerRequest,
});

function navigationFixture(options) {
  const trace = fixture(options);
  const frame = {};
  return {
    trace,
    arm: (overrides = {}) => trace.armNavigation({ taskId, sourceIdentity, frame, url: boundPageUrl, ...overrides }),
    navigate: (url, observedFrame = frame) => trace.observeNavigation({ frame: observedFrame, url }),
    workerRequest: (overrides = {}) => trace.request({ url, method: "DELETE", actor: "worker",
      requestKey: {}, ownedWorker: true, ...overrides }),
    result: () => trace.cancelObservation()?.navObservation,
  };
}

test("a bound frame snapshot and pre-arm callbacks do not count as navigation observations", () => {
  const nav = navigationFixture();
  nav.navigate(otherPageUrl);
  assert.equal(nav.arm(), true);
  nav.workerRequest();
  assert.deepEqual(nav.result(), unknownNavigation);

  const noObserver = navigationFixture();
  noObserver.workerRequest();
  assert.equal(noObserver.arm(), false);
  noObserver.navigate(otherPageUrl);
  noObserver.workerRequest();
  assert.deepEqual(noObserver.result(), unknownNavigation);
  assert.deepEqual(projectStageACancelObservation(noObserver.trace.cancelObservation()), [
    { route: "projection", actor: "worker", http2xxObserved: false },
  ]);
});

test("wrong frame and mismatched task, source, or initial URL cannot supply navigation evidence", () => {
  const wrongFrame = navigationFixture();
  assert.equal(wrongFrame.arm(), true);
  wrongFrame.navigate(otherPageUrl, {});
  wrongFrame.workerRequest();
  assert.deepEqual(wrongFrame.result(), unknownNavigation);

  for (const overrides of [{ taskId: `media_task_${"b".repeat(32)}` },
    { sourceIdentity: sourceIdentity.replace(":p1", ":p2") }, { url: otherPageUrl }, { frame: null }]) {
    const nav = navigationFixture();
    assert.equal(nav.arm(overrides), false);
    nav.navigate(otherPageUrl);
    nav.workerRequest();
    assert.deepEqual(nav.result(), unknownNavigation);
  }
});

for (const [name, callbacks, expected] of [
  ["same", [boundPageUrl], observedNavigation("same", null)],
  ["persistent other", [otherPageUrl], observedNavigation("different", false)],
  ["returned before the worker request", [otherPageUrl, boundPageUrl], observedNavigation("same", true)],
  ["unknown before a different route", [ambiguousPageUrl, otherPageUrl], observedNavigation("different", null)],
  ["ambiguous callback interrupts a claimed return", [otherPageUrl, ambiguousPageUrl, boundPageUrl],
    observedNavigation("same", null)],
  ["unknown at the request after a previously observed return", [otherPageUrl, boundPageUrl, ambiguousPageUrl],
    observedNavigation("unknown", null)],
]) test(`captures only closed callback facts: ${name}`, () => {
  const nav = navigationFixture({ limit: 1 });
  assert.equal(nav.arm(), true);
  for (const url of callbacks) nav.navigate(url);
  nav.workerRequest();
  assert.deepEqual(nav.result(), expected);
  const serialized = JSON.stringify([nav.trace.snapshot(), nav.trace.cancelObservation()]);
  for (const privateValue of ["https://", "private-query", "private-fragment", "BV1HTbi6LERi", sourceIdentity, taskId]) {
    assert.equal(serialized.includes(privateValue), false);
  }
});

test("only the first owned worker projection DELETE for this task freezes callback order", () => {
  const nav = navigationFixture();
  nav.arm();
  nav.navigate(boundPageUrl);
  nav.workerRequest({ ownedWorker: false });
  nav.workerRequest({ actor: "page" });
  nav.workerRequest({ url: url.replace(taskId, `media_task_${"b".repeat(32)}`) });
  nav.workerRequest({ method: "GET" });
  assert.deepEqual(nav.result(), unknownNavigation);
  nav.navigate(otherPageUrl);
  nav.workerRequest();
  assert.deepEqual(nav.result(), observedNavigation("different", false));
  nav.navigate(boundPageUrl);
  nav.workerRequest();
  assert.deepEqual(nav.result(), observedNavigation("different", false));
});

test("losing capture scope cannot be repaired by a later matching callback", () => {
  let identity = { taskId, sourceIdentity };
  const nav = navigationFixture({ identity: () => identity });
  nav.arm();
  nav.navigate(otherPageUrl);
  identity = { taskId, sourceIdentity: sourceIdentity.replace(":p1", ":p2") };
  nav.navigate(boundPageUrl);
  identity = { taskId, sourceIdentity };
  nav.navigate(boundPageUrl);
  nav.workerRequest();
  assert.deepEqual(nav.result(), unknownNavigation);

  const invalidated = navigationFixture();
  invalidated.arm();
  invalidated.navigate(otherPageUrl);
  invalidated.trace.invalidateNavigation();
  invalidated.navigate(boundPageUrl);
  invalidated.workerRequest();
  assert.deepEqual(invalidated.result(), unknownNavigation);
});

for (const transition of ["frame invalidated", "source changed", "scope stable"]) {
  test(`worker detail revalidates after its await: ${transition}`, { timeout: 2000 }, async () => {
    let identity = { taskId, sourceIdentity };
    const nav = navigationFixture({ identity: () => identity });
    assert.equal(nav.arm(), true);
    nav.navigate(otherPageUrl);
    const requestKey = {};
    nav.workerRequest({ requestKey });
    const priorNavigation = observedNavigation("different", false);
    assert.deepEqual(nav.result(), priorNavigation);

    let started;
    const evaluating = new Promise(resolve => { started = resolve; });
    let finish;
    const response = new Promise(resolve => { finish = resolve; });
    const worker = { evaluate: (_expression, id) => {
      started(id);
      return response;
    } };
    const pending = readRefreshedStageACancelObservation(nav.trace, { worker, taskId, sourceIdentity, timeoutMs: 500 });
    assert.equal(await evaluating, taskId);
    if (transition === "frame invalidated") nav.trace.invalidateNavigation();
    if (transition === "source changed") identity = { taskId, sourceIdentity: sourceIdentity.replace(":p1", ":p2") };
    if (transition === "scope stable") nav.trace.response({ url, status: 204, requestKey });
    const detail = { initiator: "source-changed", sourceChange: "different-part" };
    finish(detail);

    const result = await pending;
    assert.deepEqual(result, transition === "source changed" ? null : {
      requestMask: 2, http2xxMask: transition === "scope stable" ? 2 : 0, ...detail,
      navObservation: transition === "scope stable" ? priorNavigation : unknownNavigation,
    });
  });
}
