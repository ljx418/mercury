import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import test from "node:test";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";

const source = fs.readFileSync(new URL("../webpage_preview.mjs", import.meta.url), "utf8");
const ast = ts.createSourceFile("preview.mjs", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
function initializer(name) {
  let found;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) found = node.initializer.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(found, name);
  return found;
}
function observer(files = {}) {
  return new Function("fs", "root", "plan", `let sends=0,paidStopped=false,chatRefusal=null;const errors=[],chatFacts=new Map();
    const readChatFact=${initializer("readChatFact")};
    return n=>({fact:readChatFact(n),sends,paidStopped,errors,chatRefusal,facts:[...chatFacts.values()]});`)(
    { existsSync: p => p in files, readFileSync: p => Buffer.from(JSON.stringify(files[p])) },
    "/synthetic", { runId: "synthetic-run" });
}
const fact = { schemaVersion: "navia-web-chat-observation/v2", runId: "synthetic-run", sequence: 1,
  phase: "finished", httpStatus: 200, done: true, error: false, fallback: false, deferredStatus: null,
  deltaCharacters: 18, invalidStream: false, paidStopped: false };
test("current consumer requires completed nonempty original model stream", () => {
  const x = observer({ "/synthetic/private/chat-observation-1.json": fact })(1);
  assert.equal(x.fact.state, "model_stream_complete");
  assert.equal(x.sends, 1);
  for (const delta of [{ error: true }, { invalidStream: true }, { httpStatus: 503 }, { paidStopped: true }]) {
    assert.equal(observer({ "/synthetic/private/chat-observation-1.json": { ...fact, ...delta } })(1).fact.state, "failed");
  }
});
test("fallback and incomplete observations never become model success", () => {
  for (const [delta, expected] of [[{ fallback: true }, "local_fallback"],
    [{ deltaCharacters: 0 }, "unknown"], [{ phase: "forwarded" }, "pending"],
    [{ phase: "forwarded", paidStopped: true }, "unknown"]]) {
    assert.equal(observer({ "/synthetic/private/chat-observation-1.json": { ...fact, ...delta } })(1).fact.state, expected);
  }
});
test("closed refusal is attributed and stops paid lane without inventing admission", () => {
  const x = observer({ "/synthetic/private/chat-observation-refusal.json": {
    schemaVersion: "navia-web-chat-refusal/v1", runId: "synthetic-run", sequence: 1,
    code: "chat_request_mismatch", count: 1, checks: null } })(1);
  assert.equal(x.fact.code, "chat_request_mismatch");
  assert.equal(x.sends, 0);
  assert.equal(x.paidStopped, true);
});
test("a local capability boundary is never a model stream and closes the paid lane", () => {
  const x = observer({ "/synthetic/private/chat-observation-1.json": { ...fact, deferredStatus: "deferred" } })(1);
  assert.equal(x.fact.state, "local_deferred");
  assert.notEqual(x.fact.state, "model_stream_complete");
  assert.equal(x.paidStopped, true);
  assert.equal(x.facts[0].deferredStatus, "deferred");
});
test("an unknown attribution fails closed instead of claiming a model stream", () => {
  const x = observer({ "/synthetic/private/chat-observation-1.json": { ...fact, deferredStatus: "unknown_attribution" } })(1);
  assert.equal(x.fact.state, "failed");
  assert.notEqual(x.fact.state, "model_stream_complete");
  assert.equal(x.paidStopped, true);
});
test("the current consumer refuses an observation without the deferred attribution field", () => {
  assert.throws(() => observer({ "/synthetic/private/chat-observation-1.json": { ...fact, deferredStatus: undefined } })(1));
  assert.throws(() => observer({ "/synthetic/private/chat-observation-1.json": { ...fact, deferredStatus: "other" } })(1));
  // The v1 receipt of the earlier runs never qualifies a NEW run.
  assert.throws(() => observer({ "/synthetic/private/chat-observation-1.json": { ...fact, schemaVersion: "navia-web-chat-observation/v1" } })(1));
});
test("the terminal receipt of the deferred capable consumer states its own version", () => {
  assert.ok(source.includes("schemaVersion:\"navia-webpage-core-terminal/v3\""));
});
test("foreign observation cannot count and absent observation stays pending", () => {
  assert.equal(observer()(1).fact.state, "pending");
  assert.throws(() => observer({ "/synthetic/private/chat-observation-1.json": { ...fact, runId: "foreign" } })(1));
});
test("refusal is preserved even when original observation also exists", () => {
  const x = observer({ "/synthetic/private/chat-observation-1.json": fact,
    "/synthetic/private/chat-observation-refusal.json": { schemaVersion: "navia-web-chat-refusal/v1",
      runId: "synthetic-run", sequence: 2, code: "chat_stopped", count: 1,
      checks: { contextMatched: false, profileMatched: true, selectionMatched: true } } })(1);
  assert.equal(x.paidStopped, true);
  assert.equal(x.chatRefusal.code, "chat_stopped");
  assert.equal(x.facts.length, 1);
  assert.equal(x.facts[0].done, true);
});
test("current consumer preserves closed error code and rejects arbitrary values", () => {
  const x = observer({ "/synthetic/private/chat-observation-1.json": {
    ...fact, error: true, paidStopped: true, errorCode: "llm_provider_missing" } })(1);
  assert.equal(x.facts[0].errorCode, "llm_provider_missing");
  assert.throws(() => observer({ "/synthetic/private/chat-observation-1.json": {
    ...fact, errorCode: "Bearer synthetic /private/forbidden" } })(1));
});
test("actual run-level diagnostic consumer rejects malformed status, category or extra content", () => {
  let block;
  function visit(node) {
    if (ts.isTryStatement(node) && node.tryBlock.getText(ast).includes('"/private/chat-observation-runtime-signals.json"')) block = node.tryBlock.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.ok(block);
  const inspect = value => new Function("fs", "root", "plan", `const runtimeLogSignals={available:false,source:"run_level_original_logger",requestBinding:"not_proven",signals:[]};${block};return runtimeLogSignals;`)(
    { existsSync: () => true, readFileSync: () => Buffer.from(JSON.stringify(value)) }, "/synthetic", { runId: "synthetic" });
  const value = { schemaVersion: "navia-preview-runtime-log-signals/v1", runId: "synthetic", signals: [{ httpStatus: 429, errorFamily: null }] };
  assert.equal(inspect(value).signals[0].httpStatus, 429);
  assert.equal(inspect(value).requestBinding, "not_proven");
  for (const signal of [{ httpStatus: true, errorFamily: null }, { httpStatus: 999, errorFamily: null },
    { httpStatus: null, errorFamily: "Bearer synthetic /private/forbidden" },
    { httpStatus: 429, errorFamily: null, response: "not allowed" }]) {
    assert.throws(() => inspect({ ...value, signals: [signal] }));
  }
});
test("aborted effect escapes a permanently pending browser operation", async () => {
  const stop = new AbortController();
  const effect = new Function("stop", "return " + initializer("effect"))(stop);
  const pending = effect(new Promise(() => {}));
  stop.abort();
  await assert.rejects(pending, /web_deadline/);
});
test("current bridge preserves ordinary result and snapshot wrappers", async () => {
  const value = { ok: true, result: { status: "located" }, snapshot: { marker: true } };
  const command = new Function("worker", "remaining", "effect", "return " + initializer("command"))(
    { evaluate: async () => value }, () => 1, x => x);
  assert.deepEqual(await command({ action: "source_cards_snapshot" }), value.result);
  assert.deepEqual(await command({ action: "snapshot" }), value.snapshot);
});
test("human ready requires complete content path, not merely a native panel", () => {
  let predicate;
  function visit(node) {
    if (ts.isBinaryExpression(node) && node.left.getText(ast) === "ready"
        && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) predicate = node.right.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  const check = new Function("rows", "return " + predicate);
  const row = { submitted: true, isolation: true, summary: "model_stream_complete",
    question: "model_stream_complete", sourceReturn: { status: "returned" } };
  assert.equal(check([row]), true);
  for (const field of Object.keys(row)) assert.equal(check([{ ...row, [field]: null }]), false);
});
test("partial feedback needs actual bound summary and QA but never changes complete readiness", () => {
  const check = new Function("rows", "return " + initializer("feedbackCandidate"));
  const row = { submitted: true, isolation: true, summary: "model_stream_complete",
    question: "model_stream_complete", sourceReturn: { status: "not_returned" } };
  assert.equal(check([row]), true);
  for (const key of ["submitted", "isolation", "summary", "question"]) assert.equal(check([{ ...row, [key]: null }]), false);
  assert.equal(check([{ ...row, summary: "local_fallback" }]), false);
});
test("the Mindmap source card count never substitutes the ordinary source return", () => {
  let predicate;
  function visit(node) {
    if (ts.isBinaryExpression(node) && node.left.getText(ast) === "ready"
        && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) predicate = node.right.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  const check = new Function("rows", "return " + predicate);
  const row = { submitted: true, isolation: true, summary: "model_stream_complete",
    question: "model_stream_complete", sourceJumpback: "located", sourceReturn: { status: "not_returned" } };
  assert.equal(check([row]), false);
  assert.equal(check([{ ...row, sourceJumpback: "no_source_card", sourceReturn: { status: "returned" } }]), true);
});
test("ordinary source return verification confirms the exact reported tab and window", async () => {
  const boundedAwait = new Function("effect", "promise", "limitMs", "return " + initializer("boundedAwait"))();
  const verify = new Function("deps", "boundUrl", "return " + initializer("verifyOrdinarySourceReturn"))();
  const source = "https://example.com/article";
  const other = "https://other.example/";
  const clean = { highlighted: 0, marker: false };
  const dirty = { highlighted: 2, marker: true };
  const documentOf = (href, observed = clean) => ({ href, ...observed });
  const makeDeps = ({ outcome, facts, commandImpl }) => {
    const calls = [];
    const worker = { evaluate: async (_fn, arg) => {
      calls.push(arg);
      return facts;
    } };
    return {
      calls,
      deps: {
        command: commandImpl ?? (async () => outcome),
        worker,
        bounded: (promise) => boundedAwait((value) => value, promise, 50)
      }
    };
  };
  const oneWindow = [{ id: 3, focused: true }];
  const positive = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: { windows: oneWindow, tab: { id: 7, url: source, active: true, windowId: 3 }, document: documentOf(source) }
  });
  const ok = await verify(positive.deps, source);
  assert.equal(ok.status, "returned");
  assert.equal(ok.documentUrlMatched, true);
  assert.equal(ok.tabActive, true);
  assert.equal(ok.windowProof, "observed_focused");
  assert.equal(ok.pageUnmodified, true);
  // The observation targets the EXACT reported tab.
  assert.deepEqual(positive.calls, [7]);

  // The document navigated AFTER the tab facts were read. The tab facts
  // still show the bound source, the document does not, and the two must
  // never be spliced into a returned proof.
  const navigated = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: { windows: oneWindow, tab: { id: 7, url: source, active: true, windowId: 3 }, document: documentOf(other) }
  });
  const navigatedResult = await verify(navigated.deps, source);
  assert.equal(navigatedResult.status, "not_returned");
  assert.equal(navigatedResult.documentUrlMatched, false);
  // The DOM of the other document is unmodified, but its identity is not the
  // bound source, so the two facts must never be spliced into a proof.
  assert.equal(navigatedResult.pageUnmodified, true);

  // Another tab with the same URL is dirty. The reported tab is clean.
  const duplicate = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: { windows: oneWindow, tab: { id: 7, url: source, active: true, windowId: 3 }, document: documentOf(source) }
  });
  assert.equal((await verify(duplicate.deps, source)).status, "returned");

  // The reported tab itself is dirty.
  const reportedIsDirty = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: { windows: oneWindow, tab: { id: 7, url: source, active: true, windowId: 3 }, document: documentOf(source, dirty) }
  });
  const dirtyResult = await verify(reportedIsDirty.deps, source);
  assert.equal(dirtyResult.status, "not_returned");
  assert.equal(dirtyResult.pageUnmodified, false);

  // A focused window exists and the reported tab is in another one.
  const wrongWindow = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: {
      windows: [{ id: 3, focused: true }, { id: 4, focused: false }],
      tab: { id: 7, url: source, active: true, windowId: 4 },
      document: documentOf(source)
    }
  });
  const wrongWindowResult = await verify(wrongWindow.deps, source);
  assert.equal(wrongWindowResult.status, "not_returned");
  assert.equal(wrongWindowResult.windowProof, "rejected");

  // No window is reported focused and the browser has more than one window.
  // The focus stays unknown and the proof is not eligible.
  const unknownFocus = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: {
      windows: [{ id: 3, focused: false }, { id: 4, focused: false }],
      tab: { id: 7, url: source, active: true, windowId: 3 },
      document: documentOf(source)
    }
  });
  const unknownResult = await verify(unknownFocus.deps, source);
  assert.equal(unknownResult.status, "not_returned");
  assert.equal(unknownResult.windowProof, "unknown");

  // No window is reported focused and the browser has exactly one window.
  // The unique window strategy is eligible but is never called focused.
  const singleWindow = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: {
      windows: [{ id: 3, focused: false }],
      tab: { id: 7, url: source, active: true, windowId: 3 },
      document: documentOf(source)
    }
  });
  const singleResult = await verify(singleWindow.deps, source);
  assert.equal(singleResult.status, "returned");
  assert.equal(singleResult.windowProof, "single_window_fallback");

  // The reported tab is not in the tab list at all.
  const unknownTab = makeDeps({
    outcome: { status: "returned_to_existing_source_tab", tabId: 7 },
    facts: { windows: oneWindow, tab: null, document: documentOf(source) }
  });
  assert.equal((await verify(unknownTab.deps, source)).status, "not_returned");

  // The product refused.
  const refused = makeDeps({
    outcome: { status: "refused_source_mismatch", tabId: null },
    facts: { windows: oneWindow, tab: null, document: null }
  });
  const refusedResult = await verify(refused.deps, source);
  assert.equal(refusedResult.status, "not_returned");
  assert.equal(refusedResult.reason, "source_return_refused");

  for (const illegal of ["chrome://extensions", "file:///tmp/a.html", "javascript:alert(1)"]) {
    const illegalResult = await verify(refused.deps, illegal);
    assert.equal(illegalResult.status, "not_returned");
    assert.equal(illegalResult.reason, "source_not_bound");
  }
});
test("a never settling source return observation is bounded and reaches a terminal outcome", async () => {
  const boundedAwait = new Function("effect", "promise", "limitMs", "return " + initializer("boundedAwait"))();
  const verify = new Function("deps", "boundUrl", "return " + initializer("verifyOrdinarySourceReturn"))();
  const never = new Promise(() => {});
  const bounded = (promise) => boundedAwait((value) => value, promise, 50);
  const hanging = await verify({
    command: async () => never,
    worker: { evaluate: async () => never },
    bounded
  }, "https://example.com/article");
  assert.equal(hanging.status, "not_returned");
  assert.equal(hanging.reason, "source_return_observation_failed");

  const aborted = await verify({
    command: async () => never,
    worker: { evaluate: async () => never },
    bounded: (promise) => boundedAwait(() => Promise.reject(new Error("web_deadline")), promise, 5000)
  }, "https://example.com/article");
  assert.equal(aborted.status, "not_returned");
  assert.equal(aborted.reason, "source_return_observation_failed");
});

for (const fault of ["privacy", "write"]) test(`actual final persistence ${fault} failure still disposes owned DATA and writes cleanup receipt`, () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "navia-web-final-"));
  const root = path.join(directory, "owned"), output = path.join(directory, "terminal.json");
  fs.mkdirSync(root, { mode: 0o700 });
  fs.writeFileSync(path.join(root, "synthetic.txt"), "synthetic payload");
  const start = source.indexOf(" let terminalWritten=false"), end = source.indexOf(' process.removeListener("SIGTERM"', start);
  assert.ok(start > 0 && end > start);
  const mockedFs = { ...fs, openSync: (...args) => {
    if (fault === "write" && args[0] === output) throw Error("synthetic failure");
    return fs.openSync(...args);
  } };
  try {
    const result = new Function("fs", "root", "output", "process", "crypto", "plan", "detectSecretHits", "detectAbsolutePaths",
      `let reason=null;const bytes="{}",cleanupGate=true;${source.slice(start, end)};return {reason,terminalWritten,removed,disposalWritten};`)(
      mockedFs, root, output, process, crypto, { runId: "synthetic", deleteByUtc: new Date(Date.now() + 60000).toISOString() },
      () => fault === "privacy" ? [1] : [], () => []);
    assert.equal(result.terminalWritten, false);
    assert.equal(result.removed, true);
    assert.equal(result.disposalWritten, true);
    assert.equal(fs.existsSync(root), false);
    assert.equal(JSON.parse(fs.readFileSync(output + ".cleanup.json")).terminalWritten, false);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
