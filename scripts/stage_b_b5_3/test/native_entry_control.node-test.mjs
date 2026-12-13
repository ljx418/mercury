import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";
import { detectSecretHits } from "../lib/contracts.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";

const source = fs.readFileSync(new URL("../native_entry_control.mjs", import.meta.url), "utf8");
const ast = ts.createSourceFile("control.mjs", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.JS);
let observe;
let waitForEffect;
let abortHandler;
let bindTab;
let inspectConfiguration;
let inspectShortcut;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(ast) === "observe") observe = node.initializer.getText(ast);
  if (ts.isFunctionDeclaration(node) && node.name?.text === "waitForEffect") waitForEffect = node.getText(ast);
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "stop.signal.addEventListener" && node.arguments[0]?.getText(ast) === '"abort"') abortHandler = node.arguments[1].getText(ast);
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "worker.evaluate" && node.arguments[0]?.getText(ast).includes('tab.url === "about:blank" && tab.title === expected')) bindTab = node.arguments[0].getText(ast);
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "worker.evaluate" && node.arguments[0]?.getText(ast).includes("chrome.sidePanel.getOptions")) inspectConfiguration = node.arguments[0].getText(ast);
  if (ts.isCallExpression(node) && node.expression.getText(ast) === "worker.evaluate" && node.arguments[0]?.getText(ast).includes("chrome.commands.getAll")) inspectShortcut = node.arguments[0].getText(ast);
  ts.forEachChild(node, visit);
}
visit(ast); assert.ok(observe);

async function sample({ native = true, bridge = true, root = true, count = 1, nativeError = "Bearer private /private/hidden" } = {}) {
  const observations = [], written = [], printed = [];
  const world = {
    __naviaActionInvocationCount: count,
    __naviaE2ENativeSidePanelOpen: native === null ? null : { ok: native, tabId: 7, error: nativeError },
    __naviaE2EExecuteSidePanelCommand: async command => {
      assert.equal(command.action, "panel_identity");
      return { ok: bridge, result: { hasNaviaRoot: root, naviaRootVisible: root,
        locationHref: "chrome-extension://synthetic/sidepanel.html?naviaE2ETabId=7", visibleTextSample: "never persist" } };
    },
  };
  const scope = { worker: { evaluate: (fn, expected) => vm.runInNewContext("(" + fn.toString() + ")(__expected)", { ...world, URL, __expected: expected }) },
    targetTabId: 7, baseline: 0, actionExcess: false, observations, root: "synthetic-root",
    fs: { writeFileSync: (_, bytes) => written.push(JSON.parse(bytes)) },
    console: { log: bytes => printed.push(JSON.parse(bytes)) }, stop: { abort() { scope.aborted = true; } }, Date, Number };
  const result = await vm.runInNewContext("(" + observe + ")()", scope);
  return { result: JSON.parse(JSON.stringify(result)), written, printed, scope };
}

test("actual observation projects native identity and bridge root, never raw reply", async () => {
  const { result, written } = await sample();
  assert.equal(result.actionInvocations, 1); assert.equal(result.nativeOpen, true);
  assert.equal(result.tabMatched, true); assert.equal(result.bridgeResponded, true);
  assert.equal(result.bridgeRoot, true); assert.equal(result.identityTabMatched, true);
  assert.deepEqual(written, [result]);
  assert.equal(detectSecretHits(JSON.stringify(result)).length, 0);
  assert.equal(detectAbsolutePaths(JSON.stringify(result)).length, 0);
  assert.equal(JSON.stringify(result).includes("never persist"), false);
});

test("absent native result remains null and cannot manufacture bridge proof", async () => {
  const { result } = await sample({ native: null });
  assert.equal(result.nativeOpen, null); assert.equal(result.bridgeRoot, null);
  assert.equal(result.bridgeResponded, false);
});

test("bridge rejection or missing visible root is not success", async () => {
  assert.equal((await sample({ bridge: false })).result.bridgeResponded, false);
  assert.equal((await sample({ root: false })).result.rootVisible, false);
});

test("second action observation aborts rather than inflating allowance", async () => {
  const { result, scope } = await sample({ count: 2 });
  assert.equal(result.actionInvocations, 2); assert.equal(scope.aborted, true);
});

test("actual abort path escapes simultaneous hanging evaluate and browser close, independently escalates owned descendants", async () => {
  assert.ok(waitForEffect); assert.ok(abortHandler);
  const signal = new AbortController();
  let killed = 0, closes = 0, escalation;
  const world = { Error, Promise, browser: { close: () => { closes++; return new Promise(() => {}); } },
    tracker: { killOwnedLeaks: () => { killed++; } },
    setTimeout: fn => { escalation = fn; return 7; }, abortEscalation: null };
  const handler = vm.runInNewContext("(" + abortHandler + ")", world);
  signal.signal.addEventListener("abort", handler, { once: true });
  const wait = vm.runInNewContext("(" + waitForEffect.replace(/^function /, "function ") + ")", world);
  const pending = wait(new Promise(() => {}), signal.signal);
  signal.abort();
  await assert.rejects(pending, /native_deadline/);
  assert.equal(closes, 1); assert.equal(typeof escalation, "function");
  escalation(); assert.equal(killed, 1); assert.equal(world.abortEscalation, 7);
});

test("actual memory-fixture tab binding requires one exact title, no arbitrary blank fallback", async () => {
  assert.ok(bindTab);
  for (const tabs of [[], [{ id: 1, url: "about:blank", title: "foreign" }],
    [{ id: 1, url: "about:blank", title: "owned" }, { id: 2, url: "about:blank", title: "owned" }]]) {
    assert.equal(await vm.runInNewContext("(" + bindTab + ")('owned')", { chrome: { tabs: { query: async () => tabs } } }), null);
  }
  assert.equal(await vm.runInNewContext("(" + bindTab + ")('owned')", { chrome: { tabs: { query: async () => [{ id: 7, url: "about:blank", title: "owned" }] } } }), 7);
});

test("prospective native rejection retains only an exact allowlisted category, never raw text", async () => {
  for (const nativeError of ["`sidePanel.open()` may only be called in response to a user gesture.", "`sidePanel.open()` may only be called in response to a user gesture"]) {
    const { result } = await sample({ native: false, nativeError });
    assert.equal(result.nativeFailureCategory, "user_gesture_required");
    assert.equal(result.bridgeCheckPerformed, false);
    assert.equal(JSON.stringify(result).includes("sidePanel.open"), false);
  }
  const { result } = await sample({ native: false, nativeError: "user gesture Bearer private /private/hidden" });
  assert.equal(result.nativeFailureCategory, "unknown");
  assert.equal(detectSecretHits(JSON.stringify(result)).length, 0);
  assert.equal(detectAbsolutePaths(JSON.stringify(result)).length, 0);
});

test("bridge not exercised differs from attempted bridge rejection", async () => {
  assert.equal((await sample({ native: false })).result.bridgeCheckPerformed, false);
  assert.equal((await sample({ native: true, bridge: false })).result.bridgeCheckPerformed, true);
});

test("actual pre-click readback requires enabled exact tab-specific options, not an event or cached claim", async () => {
  assert.ok(inspectConfiguration);
  for (const options of [undefined, { enabled: false, path: "sidepanel.html?naviaE2ETabId=7" }, { enabled: true, path: "sidepanel.html" }, { enabled: true, path: "sidepanel.html?naviaE2ETabId=8" }]) {
    assert.equal(await vm.runInNewContext("(" + inspectConfiguration + ")(7)", { chrome: { sidePanel: { getOptions: async value => { assert.equal(value.tabId, 7); return options; } } } }), false);
  }
  assert.equal(await vm.runInNewContext("(" + inspectConfiguration + ")(7)", { chrome: { sidePanel: { getOptions: async () => ({ enabled: true, path: "sidepanel.html?naviaE2ETabId=7" }) } } }), true);
});

test("actual shortcut readback rejects missing, unbound, foreign or duplicate declarations", async () => {
  assert.ok(inspectShortcut);
  const expected = { name: "open-navia-sidepanel", key: "Ctrl+Shift+Y" };
  for (const commands of [[], [{ name: expected.name, shortcut: "" }], [{ name: "other", shortcut: expected.key }], [{ name: expected.name, shortcut: expected.key }, { name: expected.name, shortcut: expected.key }]]) {
    assert.equal(await vm.runInNewContext("(" + inspectShortcut + ")(__expected)", { __expected: expected, chrome: { commands: { getAll: async () => commands } } }), false);
  }
  assert.equal(await vm.runInNewContext("(" + inspectShortcut + ")(__expected)", { __expected: expected, chrome: { commands: { getAll: async () => [{ name: expected.name, shortcut: expected.key }] } } }), true);
});
