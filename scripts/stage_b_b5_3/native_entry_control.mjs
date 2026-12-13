// One local-only native-action diagnostic; no Runtime, credentials or model work.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import http from "node:http";
import readline from "node:readline";
import { chromium } from "../../apps/chrome-extension/node_modules/playwright/index.mjs";
import { resolveBrowserLaunchPlan, launchOwnedBrowser } from "./lib/browser_launch.mjs";
import { createOwnedProcessTracker } from "./lib/process_ownership.mjs";
import { projectWebpageFailure } from "./lib/preview_closeout.mjs";
import { detectSecretHits } from "./lib/contracts.mjs";
import { detectAbsolutePaths } from "./lib/privacy.mjs";

const planFile = process.argv[2];
function waitForEffect(promise, signal) {
  return new Promise((resolve, reject) => {
    const aborted = () => reject(Error("native_deadline"));
    if (signal.aborted) aborted();
    else signal.addEventListener("abort", aborted, { once: true });
    Promise.resolve(promise).then(resolve, reject).finally(() => signal.removeEventListener("abort", aborted));
  });
}
const sha = file => crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
const plan = JSON.parse(fs.readFileSync(planFile, "utf8"));
const review = JSON.parse(fs.readFileSync(planFile.replace(/\.json$/, "-review.json"), "utf8"));
if (plan.schemaVersion !== "navia-native-entry-plan/v1" || plan.foregroundConsent !== true
  || plan.actionMaximum !== 1 || plan.runtimeMaximum !== 0 || plan.providerMaximum !== 0
  || plan.cookieReadsMaximum !== 0 || plan.mediaTasksMaximum !== 0
  || review.result !== "READY" || review.independent !== true || review.planSha256 !== sha(planFile)
  || Date.now() > Date.parse(plan.latestStartAtUtc) || Date.parse(plan.stopAtUtc) <= Date.now()
  || ![plan.createdAtUtc, plan.latestStartAtUtc, plan.stopAtUtc].every(value => typeof value === "string" && Number.isFinite(Date.parse(value)))
  || Date.parse(plan.createdAtUtc) > Date.now() || Date.parse(plan.createdAtUtc) > Date.parse(plan.latestStartAtUtc)
  || Date.parse(plan.latestStartAtUtc) >= Date.parse(plan.stopAtUtc)
  || Date.parse(plan.stopAtUtc) - Date.parse(plan.createdAtUtc) > 30 * 60 * 1000
  || !/^native-entry-\d{8}T\d{6}Z$/.test(plan.runId)) throw Error("native_admission_refused");
for (const pin of plan.pins) if (sha(pin.file) !== pin.sha256) throw Error("native_source_drift");
if (sha(plan.browserExecutable) !== plan.browserSha256) throw Error("native_browser_drift");
if (fs.existsSync(plan.publicTerminal) || fs.existsSync(plan.publicTerminal + ".cleanup.json")) throw Error("native_identity_spent");
fs.writeFileSync(plan.publicTerminal + ".consumed.json", JSON.stringify({ runId: plan.runId, atUtc: new Date().toISOString() }) + "\n", { flag: "wx", mode: 0o600 });

const root = fs.mkdtempSync("/tmp/nv-N1-");
fs.chmodSync(root, 0o700);
const owner = { runId: plan.runId, root, stopAtUtc: plan.stopAtUtc };
fs.writeFileSync(root + "/owner.json", JSON.stringify(owner), { flag: "wx", mode: 0o600 });
const home = root + "/home", tmp = root + "/tmp";
for (const dir of [home, tmp]) fs.mkdirSync(dir, { mode: 0o700 });
const names = ["PATH", "LANG", "LC_ALL", "WSL_INTEROP", "WSL_DISTRO_NAME", "DISPLAY", "WAYLAND_DISPLAY", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS", "PULSE_SERVER"];
const env = Object.fromEntries(names.filter(key => process.env[key]).map(key => [key, process.env[key]]));
Object.assign(env, { HOME: home, TMPDIR: tmp, XDG_CACHE_HOME: home + "/cache", XDG_CONFIG_HOME: home + "/config", XDG_DATA_HOME: home + "/data", NAVIA_BROWSER_EXECUTABLE: plan.browserExecutable });
const tracker = createOwnedProcessTracker();
tracker.track(process.pid, { label: plan.runId });
const stop = new AbortController();
let browser = null, context = null, worker = null, server = null, lines = null;
let phase = "browser_launch", failure = null, targetTabId = null, baseline = null, observations = [], blockedRequests = 0;
let actionExcess = false, browserCleanup = false, serverClosed = false, sourceDrift = false, normalFinish = false, contextClosed = false, abortEscalation = null;
let targetConfigurationReady = null;
let shortcutBindingReady = null;
const signalStop = () => stop.abort();
process.once("SIGINT", signalStop); process.once("SIGTERM", signalStop);
// Reserve finality time inside the original cap, rather than extending the lease.
const deadline = setTimeout(signalStop, Math.max(1, Date.parse(plan.stopAtUtc) - Date.now() - 120000));
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
stop.signal.addEventListener("abort", () => {
  if (browser) void browser.close().catch(() => {});
  abortEscalation = setTimeout(() => tracker.killOwnedLeaks(), 8000);
}, { once: true });
const writeClosed = (file, value) => {
  const bytes = JSON.stringify(value, null, 2) + "\n";
  if (detectSecretHits(bytes).length || detectAbsolutePaths(bytes).length) throw Error("native_projection_privacy");
  const fd = fs.openSync(file, "wx", 0o600);
  try { fs.writeFileSync(fd, bytes); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
};
const observe = async () => {
  const facts = await worker.evaluate(async expected => {
    const n = globalThis.__naviaActionInvocationCount;
    const f = globalThis.__naviaE2ENativeSidePanelOpen;
    const count = n === undefined ? 0 : Number.isSafeInteger(n) && n >= 0 && n <= 1000000 ? n : null;
    const nativeOpen = typeof f?.ok === "boolean" ? f.ok : null;
    // Exact known Chrome literal only; arbitrary exception text never leaves SW.
    const rejection = nativeOpen === false && typeof f.error === "string" ? f.error : null;
    const nativeFailureCategory = nativeOpen !== false ? null
      : rejection === "`sidePanel.open()` may only be called in response to a user gesture."
        || rejection === "`sidePanel.open()` may only be called in response to a user gesture"
        ? "user_gesture_required" : "unknown";
    const tabMatched = Number.isInteger(f?.tabId) ? f.tabId === expected : null;
    const execute = globalThis.__naviaE2EExecuteSidePanelCommand;
    let bridgeCheckPerformed = false, bridgeResponded = false, bridgeRoot = null, rootVisible = null, identityTabMatched = null;
    if (typeof execute === "function" && nativeOpen === true) {
      bridgeCheckPerformed = true;
      try {
        const reply = await execute({ action: "panel_identity" });
        bridgeResponded = reply?.ok === true;
        const result = reply?.result;
        bridgeRoot = typeof result?.hasNaviaRoot === "boolean" ? result.hasNaviaRoot : null;
        rootVisible = typeof result?.naviaRootVisible === "boolean" ? result.naviaRootVisible : null;
        if (typeof result?.locationHref === "string") {
          const u = new URL(result.locationHref);
          identityTabMatched = u.searchParams.get("naviaE2ETabId") === String(expected);
        }
      } catch { /* Missing bridge stays unknown, never passes. */ }
    }
    return { count, nativeOpen, nativeFailureCategory, tabMatched, bridgeCheckPerformed, bridgeResponded, bridgeRoot, rootVisible, identityTabMatched };
  }, targetTabId);
  const delta = Number.isSafeInteger(facts.count) && Number.isSafeInteger(baseline) ? facts.count - baseline : null;
  actionExcess ||= delta !== null && delta > 1;
  const result = { atUtc: new Date().toISOString(), actionInvocations: delta, nativeOpen: facts.nativeOpen, nativeFailureCategory: facts.nativeFailureCategory, tabMatched: facts.tabMatched, bridgeCheckPerformed: facts.bridgeCheckPerformed, bridgeResponded: facts.bridgeResponded, bridgeRoot: facts.bridgeRoot, rootVisible: facts.rootVisible, identityTabMatched: facts.identityTabMatched };
  observations.push(result);
  fs.writeFileSync(root + "/observation.json", JSON.stringify(result), { mode: 0o600 });
  console.log(JSON.stringify({ phase: "observed", ...result }));
  if (actionExcess) stop.abort();
  return result;
};
try {
  // The fixture is in-memory about:blank, so even local HTTP is unnecessary.
  server = http.createServer((_request, response) => {
    blockedRequests++; response.writeHead(403); response.end();
  });
  server.on("connect", (_request, socket) => { blockedRequests++; socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n"); });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  const origin = "http://127.0.0.1:" + server.address().port;
  const resolved = resolveBrowserLaunchPlan({ environment: env, repositoryRoot: process.cwd(), chromium, profileDir: root + "/profile", extensionRoot: path.resolve("apps/chrome-extension/chrome-mv3-unpacked"), headless: false });
  if (!resolved.ok) throw Error("native_browser_plan_refused");
  resolved.plan.launchOptions.env = env;
  resolved.plan.launchOptions.viewport = null;
  resolved.plan.launchOptions.args.push("--window-size=1440,1000", "--window-position=80,80");
  resolved.plan.launchOptions.timeout = 30000;
  resolved.plan.launchOptions.args.push("--proxy-server=" + origin, "--proxy-bypass-list=<-loopback>", "--disable-background-networking", "--disable-quic");
  browser = await launchOwnedBrowser({ plan: resolved.plan, signal: stop.signal });
  context = browser.nativeContext;
  context.once("close", () => { contextClosed = true; });
  if (stop.signal.aborted) throw Error("native_deadline");
  await context.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.protocol === "chrome-extension:") return route.continue();
    blockedRequests++; return route.abort("blockedbyclient");
  });
  if (!context.serviceWorkers().length) await context.waitForEvent("serviceworker", { timeout: 15000 });
  worker = context.serviceWorkers()[0];
  if (!worker) throw Error("native_worker_missing");
  const page = await context.newPage();
  phase = "local_fixture";
  const title = "Navia Native Entry " + plan.runId;
  await page.setContent("<!doctype html><title>" + title + "</title><main><h1>Navia local entry control</h1><p>In-memory static content. No network, model or media operation.</p></main>", { timeout: 15000 });
  if (page.url() !== "about:blank") throw Error("native_fixture_identity_refused");
  phase = "target_binding";
  targetTabId = await waitForEffect(worker.evaluate(async expected => {
    const matches = (await chrome.tabs.query({})).filter(tab => tab.url === "about:blank" && tab.title === expected);
    return matches.length === 1 ? matches[0].id : null;
  }, title), stop.signal);
  if (!Number.isInteger(targetTabId)) throw Error("native_target_missing");
  if (plan.requirePreparedTab === true) {
    phase = "panel_configuration";
    const configurationDeadline = Date.now() + 5000;
    do {
      targetConfigurationReady = await waitForEffect(worker.evaluate(async id => {
        const options = await chrome.sidePanel.getOptions({ tabId: id });
        return options?.enabled === true && options.path === "sidepanel.html?naviaE2ETabId=" + id;
      }, targetTabId), stop.signal);
      if (targetConfigurationReady === true) break;
      await delay(100);
    } while (Date.now() < configurationDeadline && !stop.signal.aborted);
    if (targetConfigurationReady !== true) throw Error("native_panel_configuration_unready");
  }
  phase = "action_baseline";
  if (plan.gesture?.key) {
    phase = "gesture_binding";
    shortcutBindingReady = await waitForEffect(worker.evaluate(async expected => {
      const commands = (await chrome.commands.getAll()).filter(command => command.name === expected.name);
      return commands.length === 1 && commands[0].shortcut === expected.key;
    }, { name: plan.gesture.manifestCommand, key: plan.gesture.key }), stop.signal);
    if (shortcutBindingReady !== true) throw Error("native_shortcut_not_bound");
  }
  phase = "action_baseline";
  baseline = await waitForEffect(worker.evaluate(() => globalThis.__naviaActionInvocationCount ?? 0), stop.signal);
  if (baseline !== 0) throw Error("native_nonfresh_action_count");
  phase = "awaiting_one_foreground_action";
  console.log(JSON.stringify({ phase, runId: plan.runId, windowTitle: await page.title(), targetConfigurationReady, shortcutBindingReady, stopAtUtc: plan.stopAtUtc, rootRef: crypto.createHash("sha256").update(root).digest("hex") }));
  lines = readline.createInterface({ input: process.stdin });
  const pending = [];
  lines.on("line", line => pending.push(line.trim()));
  lines.once("close", signalStop);
  while (!stop.signal.aborted) {
    const command = pending.shift();
    if (command === "observe" || command === "finish") {
      phase = "panel_identity";
      await waitForEffect(observe(), stop.signal);
      if (command === "finish") { normalFinish = true; break; }
      phase = "awaiting_finish";
    } else if (command !== undefined) throw Error("native_command_refused");
    await delay(100);
  }
} catch (error) {
  failure = projectWebpageFailure(phase, error);
} finally {
  clearTimeout(deadline);
  lines?.close();
  if (browser) {
    try {
      const closed = await Promise.race([browser.close(), delay(8000).then(() => null)]);
      browserCleanup = closed?.ok === true && Array.isArray(closed.failures) && closed.failures.length === 0 && browser.cleanupFailure == null;
    } catch { browserCleanup = false; }
  }
  if (server) {
    const closed = new Promise(resolve => server.close(error => resolve(!error)));
    server.closeAllConnections();
    serverClosed = await Promise.race([closed, delay(3000).then(() => false)]);
  }
  await delay(500);
  const sightings = tracker.leaks();
  const killed = tracker.killOwnedLeaks();
  if (killed.length) await delay(500);
  if (browser && !browserCleanup) {
    try { const closed = await Promise.race([browser.close(), delay(3000).then(() => null)]); browserCleanup = closed?.ok === true && Array.isArray(closed.failures) && closed.failures.length === 0 && browser.cleanupFailure == null; } catch { /* Retain cleanup failure. */ }
  }
  const left = tracker.leaks(); tracker.stop();
  clearTimeout(abortEscalation);
  try { sourceDrift = plan.pins.some(pin => sha(pin.file) !== pin.sha256); } catch { sourceDrift = true; }
  const last = observations.at(-1) ?? null;
  const nativeEntryReady = normalFinish && failure === null && (!plan.gesture?.key || shortcutBindingReady === true) && (plan.requirePreparedTab !== true || targetConfigurationReady === true) && !actionExcess && !sourceDrift && last?.actionInvocations === 1 && last.nativeOpen === true && last.tabMatched === true && last.bridgeResponded === true && last.bridgeRoot === true && last.rootVisible === true && last.identityTabMatched === true;
  const cleanupGate = serverClosed && left.length === 0 && (browserCleanup || contextClosed);
  const terminal = { schemaVersion: "navia-native-entry-terminal/v2", runId: plan.runId, candidate: false, stagePass: false, nativeEntryReady, targetConfigurationReady, shortcutBindingReady, normalFinish, phase, failure, observations, actionExcess, sourceDrift, runtimeStarts: 0, providerRequestsIssuedByController: 0, cookieFileReads: 0, mediaTasks: 0, externalPageNavigations: 0, blockedBrowserRequests: blockedRequests, browserCleanup, contextClosed, serverClosed, cleanupGate, ownedLeakSightings: sightings.length, stillAliveAtCloseout: left.length, cleanupPending: true, atUtc: new Date().toISOString() };
  let terminalPersisted = false;
  try { writeClosed(plan.publicTerminal, terminal); terminalPersisted = true; }
  finally {
    let disposalFailed = false;
    try {
      const stored = JSON.parse(fs.readFileSync(root + "/owner.json", "utf8"));
      if (cleanupGate && stored.runId === owner.runId && stored.root === root && fs.realpathSync(root) === root && fs.lstatSync(root).uid === process.getuid()) fs.rmSync(root, { recursive: true });
      else disposalFailed = true;
    } catch { disposalFailed = true; }
    writeClosed(plan.publicTerminal + ".cleanup.json", { runId: plan.runId, terminalPersisted, disposalFailed, removed: !fs.existsSync(root), rootRef: crypto.createHash("sha256").update(root).digest("hex"), withinOriginalCap: Date.now() <= Date.parse(plan.stopAtUtc), atUtc: new Date().toISOString() });
  }
  process.removeListener("SIGINT", signalStop); process.removeListener("SIGTERM", signalStop);
  console.log(JSON.stringify({ phase: "terminal", nativeEntryReady, removed: !fs.existsSync(root), browserCleanup, ownedSurvivors: left.length }));
  process.exitCode = nativeEntryReady && browserCleanup && serverClosed && sightings.length === 0 && left.length === 0 && !fs.existsSync(root) ? 0 : 1;
}
