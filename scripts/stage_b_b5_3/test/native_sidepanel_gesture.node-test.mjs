import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";
import ts from "../../../apps/chrome-extension/node_modules/typescript/lib/typescript.js";

const source = fs.readFileSync(new URL("../../../apps/chrome-extension/entrypoints/background/index.ts", import.meta.url), "utf8");
const ast = ts.createSourceFile("background.ts", source, ts.ScriptTarget.ESNext, true, ts.ScriptKind.TS);
const names = new Set(["configureSidePanel", "prepareSidePanelForTab", "openSidePanelForTab", "ensureContentBridgeForTab", "isInjectableUrl"]);
const functions = [];
let action, command, created, updated, activated, removed, startupTabs;
function visit(node) {
  if (ts.isFunctionDeclaration(node) && names.has(node.name?.text)) functions.push(node.getText(ast));
  if (ts.isCallExpression(node)) {
    const name = node.expression.getText(ast);
    if (name === "chrome.action.onClicked.addListener") action = node.arguments[0].getText(ast);
    if (name === "chrome.commands?.onCommand.addListener") command = node.arguments[0].getText(ast);
    if (name === "chrome.tabs.onCreated?.addListener") created = node.arguments[0].getText(ast);
    if (name === "chrome.tabs.onUpdated.addListener") updated = node.arguments[0].getText(ast);
    if (name === "chrome.tabs.onActivated.addListener") activated = node.arguments[0].getText(ast);
    if (name === "chrome.tabs.onRemoved.addListener") removed = node.arguments[0].getText(ast);
    if (name === "chrome.tabs.query" && node.arguments[0]?.getText(ast) === "{}" && node.arguments[1]?.getText(ast).includes("prepareSidePanelForTab")) startupTabs = node.arguments[1].getText(ast);
  }
  ts.forEachChild(node, visit);
}
visit(ast); assert.equal(functions.length, 5); assert.ok(action); assert.ok(command); assert.ok(startupTabs);
const compiled = ts.transpileModule(functions.join("\n") + "\nglobalThis.handlers={open:openSidePanelForTab,prepare:prepareSidePanelForTab,action:" + action + ",command:" + command + ",created:" + created + ",updated:" + updated + ",activated:" + activated + ",removed:" + removed + ",startupTabs:" + startupTabs + "};", { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.None } }).outputText;

function setup({ armed = false, noTab = false, rejectOpen = false, rejectConfigure = false, rejectInjection = false, deferConfigure = false } = {}) {
  const calls = [], tab = { id: 7, windowId: 3, url: "https://fixture.invalid/article" };
  let gesture = true, releaseCapture, releaseConfigure, queryTask;
  const captureGate = new Promise(resolve => { releaseCapture = resolve; });
  const configureGate = new Promise(resolve => { releaseConfigure = resolve; });
  const world = { Date, Error, URL, Set, __NAVIA_E2E_BRIDGE__: true, CONTENT_SCRIPT_FILE: "content-scripts/content.js",
    INJECTABLE_PROTOCOLS: new Set(["http:", "https:"]),
    sidePanelPreparations: new Map(),
    localImportNavigationGuard: { onTabRemoved() {}, onTabUpdated() {}, onTabActivated() {} },
    mediaProcessingOwnerGuard: { onTabRemoved() {}, onTabUpdated() {} }, bumpMediaProcessingTabEpoch() {},
    mediaCaptureController: { hasArmedCapture: () => armed, activeGrantId: () => null, startArmed: () => { calls.push("capture"); return captureGate; } },
    chrome: {
      sidePanel: {
        open: async value => { calls.push(["open", value, gesture]); if (rejectOpen || !gesture) throw Error("`sidePanel.open()` may only be called in response to a user gesture."); },
        setPanelBehavior: async () => { calls.push("behavior"); },
        setOptions: async value => { calls.push(["options", value]); if (rejectConfigure) throw Error("configuration rejected"); if (deferConfigure) await configureGate; },
      },
      tabs: { query: (value, callback) => { calls.push(["query", value]); assert.equal(typeof callback, "function"); queryTask = callback(noTab ? [] : [tab]); } },
      scripting: { executeScript: async value => { calls.push(["inject", value]); if (rejectInjection) throw Error("restricted page"); } },
    },
  };
  vm.runInNewContext(compiled, world);
  return { world, calls, tab, handlers: world.handlers, dropGesture: () => { gesture = false; }, releaseCapture, releaseConfigure, queryTask: () => queryTask };
}

test("actual normal action calls protected open in original stack before async preparation", async () => {
  const h = setup();
  await h.handlers.prepare(h.tab.id);
  assert.equal(h.calls[0][1].path, "sidepanel.html?naviaE2ETabId=7");
  h.calls.length = 0;
  const completion = h.handlers.action(h.tab);
  assert.equal(h.calls[0][0], "open"); assert.equal(h.calls[0][2], true);
  h.dropGesture(); await completion;
  assert.equal(h.world.__naviaActionInvocationCount, 1);
  assert.equal(h.world.__naviaE2ENativeSidePanelOpen.ok, true);
  assert.deepEqual(Array.from(h.calls, value => Array.isArray(value) ? value[0] : value), ["open", "inject"]);
});

test("actual command uses Chrome tab callback, not an intervening Promise continuation", async () => {
  const h = setup();
  h.handlers.command("open-navia-sidepanel"); h.dropGesture(); await h.queryTask();
  assert.equal(h.world.__naviaActionInvocationCount, 1);
  assert.equal(h.calls[1][0], "open"); assert.equal(h.calls[1][2], true);
  assert.equal(h.world.__naviaE2ENativeSidePanelOpen.tabId, 7);
});

test("unrelated command, absent active tab and absent sidePanel never open", async () => {
  const h = setup({ noTab: true });
  h.handlers.command("unrelated"); assert.equal(h.calls.length, 0);
  h.handlers.command("open-navia-sidepanel"); await h.queryTask();
  assert.equal(h.calls.some(value => value[0] === "open"), false);
  delete h.world.chrome.sidePanel;
  await h.handlers.open(h.tab);
  assert.equal(h.calls.some(value => value[0] === "open"), false);
});

test("armed capture retains priority and no extra open or automatic fallback is introduced", async () => {
  const h = setup({ armed: true });
  const completion = h.handlers.action(h.tab);
  assert.deepEqual(h.calls, ["capture"]);
  h.releaseCapture(); await completion;
  assert.equal(h.calls.filter(value => value[0] === "open").length, 1);
  assert.equal(h.calls[0], "capture");
});

test("actual Chrome rejection stays negative and never runs later preparation", async () => {
  const h = setup({ rejectOpen: true });
  await assert.rejects(h.handlers.action(h.tab), /user gesture/);
  assert.equal(h.calls.length, 1); assert.equal(h.world.__naviaE2ENativeSidePanelOpen.ok, false);
});

test("configuration rejection is caught and evicts only its own cached preparation", async () => {
  const h = setup({ rejectConfigure: true });
  await assert.rejects(h.handlers.prepare(h.tab.id), /configuration rejected/);
  assert.equal(h.world.sidePanelPreparations.has(h.tab.id), false);
  assert.equal(h.calls.some(value => value[0] === "open"), false);
});

test("restricted injection retains existing nonfatal policy after native open", async () => {
  const h = setup({ rejectInjection: true });
  await h.handlers.action(h.tab);
  assert.equal(h.world.__naviaE2ENativeSidePanelOpen.ok, true);
  assert.equal(h.calls.filter(value => value[0] === "open").length, 1);
});

test("actual startup and new-tab callbacks prime exact identities, repeated events are idempotent", async () => {
  const h = setup();
  h.handlers.startupTabs([h.tab, { id: 8 }, {}]);
  await h.world.sidePanelPreparations.get(7); await h.world.sidePanelPreparations.get(8);
  h.handlers.created({ id: 9 }); await h.world.sidePanelPreparations.get(9);
  h.handlers.created(h.tab); h.handlers.updated(7, { status: "loading" }); h.handlers.activated({ tabId: 7 });
  assert.deepEqual(h.calls.filter(value => value[0] === "options").map(value => value[1].tabId), [7, 8, 9]);
});

test("deleting a tab during preparation leaves no later reconfiguration or restored cache", async () => {
  const h = setup({ deferConfigure: true });
  h.handlers.created(h.tab);
  const pending = h.world.sidePanelPreparations.get(7);
  assert.equal(h.calls.length, 1);
  h.handlers.removed(7); h.releaseConfigure(); await pending;
  assert.equal(h.world.sidePanelPreparations.has(7), false);
  assert.equal(h.calls.length, 1);
});

test("an unresolved preparation never makes protected open wait across the gesture boundary", async () => {
  const h = setup({ deferConfigure: true });
  const preparing = h.handlers.prepare(7);
  const opening = h.handlers.action(h.tab);
  assert.equal(h.calls[1][0], "open"); assert.equal(h.calls[1][2], true);
  h.dropGesture(); h.releaseConfigure(); await preparing; await opening;
  assert.equal(h.calls.filter(value => value[0] === "options").length, 1);
});
