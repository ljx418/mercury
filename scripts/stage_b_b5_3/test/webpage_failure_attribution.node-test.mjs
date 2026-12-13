import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import vm from "node:vm";
import test from "node:test";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";
import { projectWebpageFailure } from "../lib/preview_closeout.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { detectSecretHits } from "../lib/contracts.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";

const sha = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const patch = JSON.parse(fs.readFileSync(new URL("../../../docs/active/project/design/gc-stage-c-visual-workspace/242-webpage-diagnostic-forward-patch.json", import.meta.url)));
const sourceFreeze = JSON.parse(fs.readFileSync(new URL("../../../docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2026-11-30.json", import.meta.url)));
const baselineBytes = fs.readFileSync(new URL("../../../" + patch.baselineFile, import.meta.url));
assert.equal(sha(baselineBytes), patch.baselineFileSha256);
assert.equal(patch.owner.sha256, "60874bfcbb23a96e14ccac4dada87fe45d8ac696132adab51edeb1c0e2c5055f");
assert.equal(sha(fs.readFileSync(new URL("../../../" + patch.owner.file, import.meta.url))), sourceFreeze.sourcePins[patch.owner.file]);
const baseline = JSON.parse(baselineBytes).controller.source;
assert.equal(sha(baseline), patch.baselineControllerSha256);
let source = baseline;
for (const replacement of patch.replacements) {
  assert.equal(source.split(replacement.old).length, 2, replacement.label);
  source = source.replace(replacement.old, replacement.new);
}
assert.equal(sha(source), patch.projectedControllerSha256);
const ast = ts.createSourceFile("future.mjs", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
let loop;
function visit(node) {
  if (ts.isForOfStatement(node) && node.expression.getText(ast) === "plan.samples.entries()") loop = node.getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast); assert.ok(loop);
const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
const execute = new AsyncFunction("plan", "rows", "state", "remaining", "persist", "page", "worker", "sleep", "command",
  "until", "fetch", "headers", "root", "sends", "paidStopped", "paidPermit", "streamFacts", "projectWebpageFailure", loop);

async function rowAtFailure(phase) {
  const rows = [], url = "https://fixture.invalid/page";
  const fault = () => { const error = new Error("Bearer synthetic-private /synthetic/private"); error.name = "TimeoutError"; throw error; };
  const world = { chrome: { tabs: { query: async () => [{ id: 7, url }] } }, __naviaActionInvocationCount: 0 };
  const page = { url: () => url, goto: async () => { if (phase === "navigation") fault(); },
    bringToFront: async () => { if (phase === "action_request") throw new Error("web_target_tab_missing"); },
    keyboard: { press: async () => {
      world.__naviaActionInvocationCount = 1;
      world.__naviaE2ENativeSidePanelOpen = { ok: phase !== "native_panel", tabId: 7, error: "never persist this text" };
    } }, screenshot: async () => { if (phase === "screenshot") fault(); } };
  const worker = { evaluate: (fn, value) => vm.runInNewContext("(" + fn.toString() + ")(__argument)", { ...world, __argument: value }) };
  const command = async value => {
    if (value.action === "panel_identity") return { hasNaviaRoot: phase !== "panel_identity" };
    if ({ session_setup: "check_runtime", capture: "capture", submit: "submit", source_jumpback: "source_cards_snapshot" }[phase] === value.action) fault();
    if (value.action === "new_session") return { sessionId: "sess_synthetic" };
    return { sourceCards: [] };
  };
  const until = async () => ({ pageContextState: "captured", sessionId: "sess_synthetic" });
  const fetch = async () => {
    if (phase === "source_binding") fault();
    return { json: async () => ({ data: { activePage: { url, content_hash: "f".repeat(64), perception: {} } } }) };
  };
  await execute({ samples: [{ kind: "synthetic", url, paid: false }] }, rows, {}, () => 2, () => {}, page,
    worker, async () => {}, command, until, fetch, {}, "synthetic-unused", 0, false, null, new Map(), projectWebpageFailure);
  return rows[0];
}

for (const phase of ["navigation", "action_request", "native_panel", "panel_identity", "session_setup", "capture", "submit", "source_binding", "source_jumpback", "screenshot"]) {
  test(`actual forward caller retains the attempted ${phase} effect`, async () => {
    const row = await rowAtFailure(phase);
    assert.equal(row.failureClass, "page_flow_refused");
    assert.equal(row.failureObservation.phase, phase);
    assert.equal(row.failureObservation.schemaVersion, "navia-webpage-failure-observation/v1");
    assert.equal(detectSecretHits(JSON.stringify(row)).length, 0);
    assert.equal(detectAbsolutePaths(JSON.stringify(row)).length, 0);
    assert.equal(JSON.stringify(row).includes("never persist"), false);
    if (phase === "native_panel") assert.deepEqual(row.nativeEntry, { actionInvocations: 1, nativeOpen: false, tabMatched: true, bridgeRoot: null });
    if (phase === "navigation") assert.deepEqual(row.nativeEntry, { actionInvocations: null, nativeOpen: null, tabMatched: null, bridgeRoot: null });
  });
}

test("closed failure projection does not guess from arbitrary text or getters", () => {
  const projected = projectWebpageFailure("private-phase", { name: "ArbitraryError", message: "web_bridge_refused plus private text" });
  assert.deepEqual(projected, { schemaVersion: "navia-webpage-failure-observation/v1", phase: "unknown", localCode: "unknown", exceptionFamily: "unknown" });
  assert.equal(projectWebpageFailure("capture", { get message() { throw new Error("private"); } }).localCode, "unknown");
  let messageReads = 0, nameReads = 0;
  const changing = projectWebpageFailure("capture", {
    get message() { return ++messageReads === 1 ? "web_deadline" : "Bearer synthetic-private"; },
    get name() { return ++nameReads === 1 ? "Error" : "constructor"; },
  });
  assert.equal(messageReads, 1); assert.equal(nameReads, 1);
  assert.equal(changing.localCode, "web_deadline"); assert.equal(changing.exceptionFamily, "error");
  assert.equal(JSON.stringify(changing).includes("synthetic-private"), false);
  let conversions = 0;
  const name = { [Symbol.toPrimitive]() { return ++conversions === 1 ? "Error" : "__proto__"; } };
  assert.equal(projectWebpageFailure("capture", { name }).exceptionFamily, "unknown");
  assert.equal(conversions, 0);
});

const writer = baseline.slice(baseline.indexOf("const output=plan.publicTerminal,bytes="), baseline.indexOf(" const disposal="));
for (const privacyFailure of [false, true]) {
  test(`actual existing writer persists the new row before cleanup: privacyFailure=${privacyFailure}`, async () => {
    const base = makeTempRoot("navia-web-failure-attribution-"), root = path.join(base, "owned");
    fs.mkdirSync(root, { mode: 0o700 });
    const output = path.join(base, "terminal.json"), row = await rowAtFailure("native_panel"), events = [];
    const io = { ...fs, rmSync: (file, ...args) => {
      assert.equal(file, root);
      if (!privacyFailure) {
        assert.deepEqual(JSON.parse(fs.readFileSync(output)).rows[0].failureObservation, row.failureObservation);
        events.push("persisted_before_disposal");
      }
      events.push("dispose"); return fs.rmSync(file, ...args);
    } };
    const run = new Function("fs", "plan", "report", "cleanupGate", "root", "detectSecretHits", "detectAbsolutePaths", "reason", writer);
    try {
      const action = () => run(io, { publicTerminal: output }, { rows: [row] }, true, root,
        privacyFailure ? () => ["controlled"] : detectSecretHits, detectAbsolutePaths, null);
      if (privacyFailure) assert.throws(action, /web_projection_privacy/); else action();
      assert.equal(fs.existsSync(root), false);
      assert.deepEqual(events, privacyFailure ? ["dispose"] : ["persisted_before_disposal", "dispose"]);
    } finally { fs.rmSync(base, { recursive: true, force: true }); }
  });
}
