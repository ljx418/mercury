import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";

const plan = JSON.parse(fs.readFileSync(new URL("../../../docs/active/project/design/gc-stage-c-visual-workspace/242-webpage-prelaunch-w1.json", import.meta.url)));
const source = plan.controller.source;
const ast = ts.createSourceFile("operator.mjs", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
function initializer(name) {
  let found;
  function visit(node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name) found = node.initializer.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.ok(found, name); return found;
}

const selectedChat = { providerId: "synthetic-provider", model: "synthetic-model" };
const permit = { sessionId: "sess_synthetic", intent: "summarize_page", message: "synthetic-message" };
const body = () => ({ profile: "chat", coreProvider: "llm_direct", llmProviderId: selectedChat.providerId,
  model: selectedChat.model, intentHint: permit.intent, session_id: permit.sessionId,
  message: permit.message, request_id: "req_synthetic" });
const routeStart = source.indexOf('  const req=route.request(),url=new URL(req.url());');
const routeEnd = source.indexOf('  return route.continue();', routeStart) + '  return route.continue();'.length;
assert.ok(routeStart >= 0 && routeEnd > routeStart);
function routeGuard({ automaticDone = false, sends = 0 } = {}) {
  const errors = [], requests = [], outcomes = [];
  const guard = new Function("selectedChat", "paidPermit", "automaticDone", "sends", "errors", "requests", "persist", "stop",
    `let paidStopped=false; return async route=>{${source.slice(routeStart, routeEnd)}}`)(
    selectedChat, { ...permit }, automaticDone, sends, errors, requests, () => {}, { signal: { aborted: false } });
  const call = value => guard({ request: () => ({ url: () => "http://127.0.0.1:17861/v1/chat/stream",
    method: () => "POST", postDataJSON: () => value }), abort: () => outcomes.push("abort"), continue: () => outcomes.push("continue") });
  return { call, errors, requests, outcomes };
}

test("actual paid route permits one exact turn and rejects replay", async () => {
  const x = routeGuard(); await x.call(body()); await x.call({ ...body(), request_id: "different" });
  assert.deepEqual(x.outcomes, ["continue", "abort"]); assert.equal(x.requests.length, 1);
});
for (const field of ["profile", "coreProvider", "llmProviderId", "model", "intentHint", "session_id", "message", "request_id"]) {
  test(`actual paid route rejects missing ${field}`, async () => {
    const x = routeGuard(), value = body(); delete value[field]; await x.call(value);
    assert.deepEqual(x.outcomes, ["abort"]); assert.equal(x.requests.length, 0);
  });
}
test("actual paid route closes unused allowance after automatic checks and at cap", async () => {
  for (const options of [{ automaticDone: true }, { sends: 6 }]) {
    const x = routeGuard(options); await x.call(body()); assert.deepEqual(x.outcomes, ["abort"]);
  }
});
test("actual bridge adapter preserves non-snapshot result", async () => {
  const value = { ok: true, snapshot: { marker: "old-snapshot" }, result: { sourceCards: [1], status: "located" } };
  const command = new Function("worker", "remaining", "return " + initializer("command"))({ evaluate: async () => value }, () => 1);
  assert.deepEqual(await command({ action: "source_cards_snapshot" }), value.result);
  assert.deepEqual(await command({ action: "snapshot" }), value.snapshot);
});
test("actual cleanup gate rejects unknown or failed ownership terminals", () => {
  const check = new Function("browserCleanup", "runtimeTerminal", "left", "return " + initializer("cleanupGate"));
  assert.equal(check(true, { observed: true, exitCode: 0, signal: null }, []), true);
  assert.equal(check(true, { observed: true, exitCode: null, signal: "SIGTERM" }, []), true);
  for (const value of [null, { observed: false }, { observed: true, exitCode: null, signal: null }, { observed: true, spawnError: true }]) assert.ok(!check(true, value, []));
  assert.equal(check(false, { observed: true, exitCode: 0 }, []), false);
  assert.equal(check(true, { observed: true, exitCode: 0 }, [1]), false);
});

test("actual browser close acceptance rejects ok:true with retained failures", () => {
  let predicate;
  function visit(node) {
    if (ts.isBinaryExpression(node) && node.left.getText(ast) === "browserCleanup"
        && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) predicate = node.right.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast); assert.ok(predicate);
  const check = new Function("closed", "browser", "return " + predicate);
  assert.equal(check({ ok: true, failures: [] }, { cleanupFailure: null }), true);
  assert.equal(check({ ok: true, failures: ["controlled"] }, { cleanupFailure: "controlled" }), false);
  assert.equal(check({ ok: true, failures: [] }, { cleanupFailure: "controlled" }), false);
  assert.equal(check(null, {}), false);
});
