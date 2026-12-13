// The L1 core smoke of the P2 offline package.
//
// It covers the CHANGED owners of the SAME sixteen path package with the
// PRODUCTION owners and in-memory doubles only:
//
//   - scripts/stage_b_b5_3/lib/browser_launch.mjs          launchOwnedBrowser
//   - apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs
//                                                            launchOwnedChrome
//   - scripts/stage_b_b5_3/lib/action_ledger.mjs and
//     scripts/stage_b_b5_3/lib/display_v2.mjs              the v3 display ledger
//
// No real browser, no real process, no network, no Windows host, no Cookie,
// no key, no Runtime and no private qualification module is touched.  The
// only filesystem write of this module is the DISPOSABLE profile fixture of
// the Chrome owner case: a private directory of the system temporary root
// that the case owns, that carries no payload and that the case removes
// EXACTLY in its own finally.  No approved private root is referenced and
// no private payload is copied into the repository or into a fixture.
//
// The whole module is deterministic: no sleep, no poll loop, no wall clock
// and no external boundary.  It is a development L1 control and it is never
// a full acceptance.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  BROWSER_FAILURE,
  BROWSER_TRANSPORT,
  createBrowserPhaseState,
  launchOwnedBrowser,
} from "../lib/browser_launch.mjs";
import {
  LEDGER_SCHEMA_V3,
  validateLedgerRecord,
} from "../lib/action_ledger.mjs";
import { projectDisplayLedgerEvents } from "../lib/display_v2.mjs";
import { launchOwnedChrome } from "../../../apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs";
import { HarnessError } from "../../../apps/chrome-extension/e2e/lib/v3WpBVisibleSession/plan.mjs";

// The synthetic identities of the doubled boundaries.  They are literal
// constants: no credential, no path and no real identity is carried.
const SYNTHETIC_EXTENSION_ID = "abcdefghijklmnopabcdefghijklmnop";
const SYNTHETIC_OPERATION_ID = "11111111-2222-4333-8444-555555555555";
const SYNTHETIC_RUN_ID = "gc-b6b-20261121T000004Z";
const SYNTHETIC_AT = "2026-11-21T00:00:00.000Z";

/**
 * The DISPOSABLE profile fixture of the Chrome owner case.
 *
 * It is a standard L1 disposable DATA fixture: a private directory of the
 * system temporary root with mode 0700, owned by this case alone.  It never
 * carries a credential, a private payload or a copy of an approved private
 * root, and it is never referenced by a hard coded absolute path.
 */
function createProfileFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-p2-core-profile-"));
  fs.chmodSync(root, 0o700);
  return root;
}

/**
 * The CLEANUP of the disposable profile fixture.
 *
 * It removes EXACTLY this root and nothing else, and a refusal of the
 * removal is an explicit negative fact: it is never swallowed.
 */
function removeProfileFixture(root) {
  try {
    fs.rmSync(root, { recursive: true, force: true });
    return { removed: !fs.existsSync(root), failure: null };
  } catch (error) {
    return { removed: false, failure: String(error?.message ?? error) };
  }
}

/**
 * The NATIVE context double of the browser plane.
 *
 * It carries exactly the three methods that the production shape assertion
 * requires and it counts its own close.
 */
function nativeContextDouble({ closeFails = false } = {}) {
  const calls = { close: 0 };
  return {
    calls,
    serviceWorkers: () => [],
    pages: () => [],
    async newPage() {
      return { async goto() {}, async bringToFront() {} };
    },
    on() {},
    async close() {
      calls.close += 1;
      if (closeFails) throw new Error("the synthetic late context close refusal");
    },
  };
}

/**
 * The LINUX transport plan with a doubled chromium boundary.
 */
function linuxPlan(context, { onAcquire = null } = {}) {
  return {
    transportClass: BROWSER_TRANSPORT.LINUX_PLAYWRIGHT,
    chromium: {
      async launchPersistentContext() {
        if (typeof onAcquire === "function") onAcquire();
        return context;
      },
    },
    profileDir: "/nonexistent/synthetic/profile",
    extensionRoot: "/nonexistent/synthetic/extension",
    launchOptions: {},
  };
}

/**
 * The WINDOWS transport plan with a doubled process, CDP and extension
 * boundary.  The plan is an IN-MEMORY input of the production owner: the
 * owner under test is launchOwnedBrowser, not the plan resolver.
 */
function windowsPlan(overrides = {}) {
  return {
    transportClass: BROWSER_TRANSPORT.WINDOWS_CDP,
    dynamicCdp: false,
    cdpPort: 9222,
    browserExecutable: "/mnt/c/synthetic/chrome.exe",
    profileDir: "/mnt/c/synthetic/profile",
    browserProfileDir: "/mnt/c/synthetic/profile",
    extensionRoot: "/mnt/c/synthetic/extension",
    windowsExtensionRoot: "C:/navia/synthetic/extension",
    headless: false,
    environment: {},
    adapters: {},
    ...overrides,
  };
}

/**
 * The doubled WINDOWS helpers.
 *
 * They stand in for the production chrome helper and for the extension
 * verification: the OWNER under test is launchOwnedBrowser and the helpers
 * are its documented seam.
 */
function windowsHelpers({ abortAfterLaunch = null, abortAfterExtension = null, closeFails = false } = {}) {
  const calls = { launch: 0, extension: 0, close: 0 };
  const native = nativeContextDouble();
  const chrome = {
    pid: 4242,
    cdpPort: 9222,
    child: { pid: 4242, exitCode: null, signalCode: null },
    cleanupFailures: [],
    browser: { async close() {} },
    browserSession: {
      async send() { return { id: SYNTHETIC_EXTENSION_ID }; },
      async detach() {},
    },
    context: {
      context: native,
      async findServiceWorker() { return `chrome-extension://${SYNTHETIC_EXTENSION_ID}/service-worker.js`; },
      async findSidePanelTarget() { return null; },
    },
    async close() {
      calls.close += 1;
      if (closeFails) throw new Error("the synthetic owned tree cleanup refusal");
    },
  };
  return {
    calls,
    chrome,
    helpers: {
      async launchOwnedChrome() {
        calls.launch += 1;
        if (typeof abortAfterLaunch === "function") abortAfterLaunch();
        return chrome;
      },
      async loadAndVerifyExtension() {
        calls.extension += 1;
        if (typeof abortAfterExtension === "function") abortAfterExtension();
        return { extensionId: SYNTHETIC_EXTENSION_ID };
      },
    },
  };
}

test("the Linux transport returns the owned handle and closes the acquired context exactly once", async () => {
  const context = nativeContextDouble();
  const handle = await launchOwnedBrowser({
    plan: linuxPlan(context),
    phaseState: createBrowserPhaseState(),
  });
  assert.equal(handle.established, true, "the established handle must be established");
  assert.equal(handle.closed, false, "the handle is not closed before the close");
  assert.equal(handle.transportClass, BROWSER_TRANSPORT.LINUX_PLAYWRIGHT);
  assert.equal(handle.nativeContext, context, "the native context is the acquired one");
  // The SHARED close: the repeated callers await the SAME cleanup and the
  // acquired context is closed exactly once.
  const first = await handle.close();
  const second = await handle.close();
  assert.equal(first, second, "the shared close returns the same cleanup result");
  assert.equal(first.ok, true, "the ordinary close of the acquired context succeeds");
  assert.equal(context.calls.close, 1, "the acquired context is closed exactly once");
  assert.equal(handle.closed, true, "the handle is closed after the close");
});

test("the Linux late acquisition keeps the administrative cancellation and the cleanup failure", async () => {
  const controller = new AbortController();
  const context = nativeContextDouble({ closeFails: true });
  const refusal = await launchOwnedBrowser({
    plan: linuxPlan(context, { onAcquire: () => controller.abort() }),
    phaseState: createBrowserPhaseState(),
    signal: controller.signal,
  }).then(() => null, (error) => error);
  assert.ok(refusal, "the late acquisition must refuse");
  assert.equal(refusal.code, BROWSER_FAILURE.STARTUP_FAILED, "the refusal carries the stable code");
  assert.equal(refusal.cancelled, true, "the refusal keeps the administrative cancellation");
  assert.ok(refusal.cleanupFailure, "the refusal retains the cleanup failure of the late close");
  assert.equal(context.calls.close, 1, "the acquired context is closed exactly once");
});

test("the Windows late return keeps the administrative cancellation and closes the owned tree once", async () => {
  const controller = new AbortController();
  const doubled = windowsHelpers({ abortAfterLaunch: () => controller.abort() });
  const refusal = await launchOwnedBrowser({
    plan: windowsPlan(),
    helpers: doubled.helpers,
    phaseState: createBrowserPhaseState(),
    signal: controller.signal,
  }).then(() => null, (error) => error);
  assert.ok(refusal, "the late return must refuse");
  assert.equal(refusal.code, BROWSER_FAILURE.STARTUP_FAILED, "the refusal carries the stable code");
  assert.equal(refusal.cancelled, true, "the refusal keeps the administrative cancellation");
  assert.equal(doubled.calls.launch, 1, "the owned tree was launched exactly once");
  assert.equal(doubled.calls.close, 1, "the owned tree is closed exactly once");
  assert.equal(doubled.calls.extension, 0, "no extension is verified after the stop");
});

test("the Windows cancellation after the extension keeps the cancellation and cleans up once", async () => {
  const controller = new AbortController();
  const doubled = windowsHelpers({ abortAfterExtension: () => controller.abort() });
  const refusal = await launchOwnedBrowser({
    plan: windowsPlan(),
    helpers: doubled.helpers,
    phaseState: createBrowserPhaseState(),
    signal: controller.signal,
  }).then(() => null, (error) => error);
  assert.ok(refusal, "the cancellation after the extension must refuse");
  assert.equal(refusal.code, BROWSER_FAILURE.EXTENSION_LOAD_FAILED, "the refusal carries the stable code");
  assert.equal(refusal.cancelled, true, "the refusal keeps the administrative cancellation");
  assert.equal(doubled.calls.extension, 1, "the extension was verified exactly once");
  assert.equal(doubled.calls.close, 1, "the owned tree is closed exactly once");
});

test("the Windows cleanup refusal is retained by the refusal of the owner", async () => {
  const controller = new AbortController();
  const doubled = windowsHelpers({ abortAfterLaunch: () => controller.abort(), closeFails: true });
  const refusal = await launchOwnedBrowser({
    plan: windowsPlan(),
    helpers: doubled.helpers,
    phaseState: createBrowserPhaseState(),
    signal: controller.signal,
  }).then(() => null, (error) => error);
  assert.ok(refusal, "the late return must refuse");
  assert.equal(refusal.cancelled, true, "the refusal keeps the administrative cancellation");
  assert.ok(refusal.cleanupFailure, "the refusal retains the cleanup failure of the owned tree");
  assert.equal(doubled.calls.close, 1, "the owned tree is closed exactly once");
});

test("the product Chrome owner keeps the administrative cancellation through the startup diagnostic", async () => {
  const controller = new AbortController();
  const calls = { spawn: 0, connect: 0, terminateTree: 0, browserClose: 0 };
  const native = nativeContextDouble();
  const adapters = {
    process: {
      spawnBrowser() {
        calls.spawn += 1;
        return { pid: 4242, exitCode: null, signalCode: null };
      },
      async terminateBrowserTree() {
        calls.terminateTree += 1;
      },
      // The startup diagnostic is PRESENT: the owner wraps the failure with
      // it, and the administrative nature of the refusal must survive the
      // wrapping.
      inspectBrowserStartup() {
        return { ownedProcessCount: 1, windowsCdpReachable: false };
      },
    },
    browser: {
      async connectOverCDP() {
        calls.connect += 1;
        return { async newBrowserCDPSession() { return { async send() {}, async detach() {} }; } };
      },
      async close() {
        calls.browserClose += 1;
      },
    },
    context: {
      async create() {
        return {
          context: native,
          async findServiceWorker() { return null; },
          async findSidePanelTarget() { return null; },
        };
      },
    },
    async fetch() {
      throw new Error("the synthetic endpoint is never reachable");
    },
    readDevToolsActivePort() {
      return "9222\n/devtools/browser/synthetic\n";
    },
  };
  controller.abort();
  // The DISPOSABLE profile fixture of this case: it is created by the case,
  // it carries nothing and it is removed by the finally of this case.
  const profileRoot = createProfileFixture();
  let caseError = null;
  try {
    const refusal = await launchOwnedChrome({
      plan: {
        browserExecutable: "/mnt/c/synthetic/chrome.exe",
        profileDir: profileRoot,
        browserProfileDir: profileRoot,
        extensionRoot: "/mnt/c/synthetic/extension",
        headless: false,
        dynamicCdp: true,
        cdpPort: 0,
        environment: {},
      },
      adapters,
      signal: controller.signal,
    }).then(() => null, (error) => error);
    assert.ok(refusal, "the cancelled startup must refuse");
    assert.ok(refusal instanceof HarnessError, "the refusal is a harness error of the owner");
    assert.equal(refusal.cancelled, true,
      "the startup diagnostic must never erase the administrative cancellation");
    assert.equal(refusal.browserStage, "endpoint", "the stage marker of the owner is preserved");
    assert.equal(calls.connect, 0, "the cancelled startup never connects");
    assert.equal(calls.terminateTree, 1, "the owned tree is terminated exactly once");
  } catch (error) {
    caseError = error;
    throw error;
  } finally {
    // The CLEANUP of the disposable fixture removes EXACTLY its own root and
    // never another path.  A refusal of the removal is an explicit negative
    // fact of the case: it is asserted and it never hides the initiating
    // failure.
    const cleanup = removeProfileFixture(profileRoot);
    if (!cleanup.removed) {
      const failure = new Error(
        `the disposable profile fixture was not removed: ${cleanup.failure ?? "unknown"}`,
      );
      if (caseError) throw new AggregateError([caseError, failure], failure.message);
      throw failure;
    }
  }
});

test("the display journal projects the served frames and the v3 ledger demands a gc-b6b run id", () => {
  const rows = [
    { sequence: 1, event: "displayOperation", count: 1, stage: "display_operation_reserved" },
    { sequence: 2, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
    { sequence: 3, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
    { sequence: 4, event: "pngPublished", count: 2, stage: "display_png_published" },
  ];
  // The PRODUCTION projection of the durable journal: the counters of the
  // operation are the counters of the projected events.
  const events = projectDisplayLedgerEvents({
    journal: { state: "valid", rows },
    order: "1",
    operationId: SYNTHETIC_OPERATION_ID,
  });
  assert.equal(events.length, 4, "the journal projects one event per row");
  const counters = { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 };
  for (const event of events) counters[event.event] += Number(event.count);
  assert.deepEqual(counters,
    { displayOperation: 1, decodeAttempt: 2, pngPublished: 2 },
    "the projection charges one operation, two decode attempts and two published PNGs");
  // The PRODUCTION ledger schema: a v3 display record is valid ONLY with a
  // gc-b6b candidate run id.  The case fixtures of the package carry that
  // exact identity, because an ordinary run id would refuse the record.
  for (const event of events) {
    const record = {
      schemaVersion: LEDGER_SCHEMA_V3,
      event: event.event,
      count: event.count,
      candidateRunId: SYNTHETIC_RUN_ID,
      at: SYNTHETIC_AT,
      detail: event.detail,
    };
    assert.equal(validateLedgerRecord(record).ok, true,
      `the v3 display record of ${event.event} must be valid: ${JSON.stringify(record)}`);
    const refused = validateLedgerRecord({ ...record, candidateRunId: "p2-green-capture-run" });
    assert.equal(refused.ok, false, "a run id outside the gc-b6b family must be refused");
    assert.equal(refused.reason, "candidate_run_id_invalid");
  }
});
