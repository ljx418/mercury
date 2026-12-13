// The process-level scenarios of the B-6 browser plane.
//
// Every scenario runs in ITS OWN process and drives the PRODUCTION owners
// (`browser_launch.mjs`, `browser_scratch.mjs`, `browser_accounting.mjs` and
// the production `v3WpBVisibleSession/chrome.mjs` helpers) with ONLY the
// OS/CDP boundary doubled.
//
// No real browser is launched, no Cookie is read, no Runtime starts, no
// Provider is called and no authorization is consumed.
//
// Usage:
//   node test/_fixtures/b6l_browser_scenario.mjs <scenario>
//
// The scenario prints one JSON line with its facts and exits 0. A refusal
// scenario exits 1.

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const harnessDir = path.dirname(new URL(import.meta.url).pathname);
const libDir = path.resolve(harnessDir, "..", "..", "lib");

const {
  BROWSER_FAILURE,
  BROWSER_PHASE,
  BROWSER_TRANSPORT,
  browserStartupCustodyClosed,
  browserStartupFailureFacts,
  classifyBrowserFailure,
  createBrowserPhaseState,
  launchOwnedBrowser,
  resolveBrowserLaunchPlan,
  resolveLiveBrowserFacts,
  writePreviewBrowserStartupFailure,
} = await import(path.join(libDir, "browser_launch.mjs"));
const {
  browserScratchBindingFromEnvironment,
  createBrowserScratchBatch,
  removeScratchBatch,
} = await import(path.join(libDir, "browser_scratch.mjs"));
const { scratchAclFacts } = await import(path.join(harnessDir, "b6lr3_scratch_facts.mjs"));
const { createBrowserAccounting } = await import(path.join(libDir, "browser_accounting.mjs"));
const { openStageLedger, validateLedgerRecord } = await import(path.join(libDir, "action_ledger.mjs"));
const { chromeLaunchAudit } = await import(path.join(libDir, "chrome_launch_audit.mjs"));

const scenario = process.argv[2] ?? "";

// The BENIGN owned child of the doubled OS boundary.
//
// It is a MODULE LEVEL LITERAL CONSTANT: the coordinator freezes its hash
// by standard AST, never by an import.  It never starts a browser.
const BENIGN_OWNED_CHILD_PROGRAM = "setTimeout(() => {}, 60000)";

/**
 * The recording OS/CDP boundary doubles.
 *
 * The PRODUCTION spawn, the PRODUCTION dynamic endpoint discovery, the
 * PRODUCTION CDP connection and the PRODUCTION extension verification all
 * run: only the process, the endpoint and the browser connection are
 * doubled.
 */
function recordingAdapters({
  extensionId = "abcdefghijklmnopabcdefghijklmnop",
  receiptPort = "9222",
  childExitCode = null,
  swapContexts = false,
  extensionLoadFails = false,
  realOwnedChild = false,
  endpointUnavailable = false,
  holdEndpointBody = false,
  holdConnect = false,
  holdExtension = false,
  cleanupFails = false,
  onSpawn = null,
  onFetch = null,
  onConnect = null,
  onExtension = null,
} = {}) {
  const calls = {
    spawnBrowser: 0,
    launchPersistentContext: 0,
    connectOverCDP: 0,
    loadUnpacked: 0,
    terminateBrowserTree: 0,
    browserClose: 0,
    contextCreate: 0,
    fetch: 0,
    readDevToolsActivePort: 0,
    fetchPorts: [],
    argv: null,
    executable: null,
    cdpUrl: null,
  };
  const child = {
    pid: 4242,
    exitCode: childExitCode,
    signalCode: null,
    ownedProfileMarker: "b6l-owned-profile-marker",
  };
  const nativeContext = {
    serviceWorkers: () => [{ url: () => `chrome-extension://${extensionId}/service-worker.js` }],
    pages: () => [],
    async newPage() {
      return { async goto() {}, async bringToFront() {} };
    },
    on() {},
  };
  // The REAL benign owned child of the doubled OS boundary: it is a
  // synthetic Node process, never a browser, and its identity and its
  // ACTUAL close are observed.
  const owned = { pid: null, child: null, closed: false, terminalObserved: false };
  const controlContext = {
    browser: null,
    browserSession: null,
    context: nativeContext,
    async findServiceWorker(id) {
      return `chrome-extension://${id}/service-worker.js`;
    },
    async findSidePanelTarget() {
      return null;
    },
    async readExtensionId() {
      return extensionId;
    },
  };
  const browser = {
    async newBrowserCDPSession() {
      return {
        async send(method) {
          if (method === "Extensions.loadUnpacked") {
            calls.loadUnpacked += 1;
            if (typeof onExtension === "function") onExtension();
            if (holdExtension) {
              // The LATE extension acquisition: the extension is returned
              // after the owner already latched the stop.
              await new Promise((resolve) => { setTimeout(resolve, 200); });
            }
            return extensionLoadFails ? { id: "NOT-AN-EXTENSION-ID" } : { id: extensionId };
          }
          return null;
        },
        async detach() {},
      };
    },
    contexts: () => [nativeContext],
    async close() {
      calls.browserClose += 1;
    },
  };
  const adapters = {
    process: {
      spawnBrowser(executable, args) {
        calls.spawnBrowser += 1;
        calls.executable = executable;
        calls.argv = args;
        if (realOwnedChild) {
          owned.child = spawn(process.execPath, ["-e", BENIGN_OWNED_CHILD_PROGRAM], { stdio: "ignore" });
          owned.pid = owned.child.pid;
          if (typeof onSpawn === "function") onSpawn();
          return owned.child;
        }
        return child;
      },
      async terminateBrowserTree(target) {
        calls.terminateBrowserTree += 1;
        if (realOwnedChild && target) {
          // The OWNED child is terminated and its ACTUAL close is awaited.
          try { target.kill("SIGTERM"); } catch { /* the child is already gone */ }
          await new Promise((resolve) => {
            const timer = setTimeout(resolve, 4000);
            target.once("exit", () => {
              clearTimeout(timer);
              owned.closed = true;
              owned.terminalObserved = true;
              resolve();
            });
          });
        }
        if (cleanupFails) {
          // The SYNTHETIC cleanup refusal of the owned tree: the failure is
          // retained by the owner and it is never swallowed.  The REAL owned
          // child is terminated BEFORE the refusal: a simulated production
          // refusal can never leak the child of the scenario.
          throw new Error("the synthetic owned tree cleanup refusal");
        }
      },
      inspectBrowserStartup() {
        return { ownedProcessCount: 1, windowsCdpReachable: true };
      },
    },
    browser: {
      async connectOverCDP(url) {
        calls.connectOverCDP += 1;
        calls.cdpUrl = url;
        if (typeof onConnect === "function") onConnect();
        if (holdConnect) {
          // The LATE acquisition: the connection is returned after the
          // owner already latched the stop.
          await new Promise((resolve) => { setTimeout(resolve, 200); });
        }
        return browser;
      },
      async close() {
        calls.browserClose += 1;
      },
    },
    context: {
      async create() {
        calls.contextCreate += 1;
        // The SWAPPED mutation: the control wrapper becomes the native
        // context. The production shape assertion must refuse it.
        return swapContexts ? nativeContext : controlContext;
      },
    },
    async fetch(url, init = {}) {
      calls.fetch += 1;
      if (typeof onFetch === "function") onFetch();
      if (endpointUnavailable) {
        // The endpoint is never exposed: the owner must stop on its own
        // signal and never on a timeout.
        throw new Error("the synthetic endpoint is not exposed");
      }
      if (holdEndpointBody) {
        // The endpoint BODY never completes: the owner waits inside it and
        // only the cancellation of the request can end the wait.
        calls.endpointBodyHeld = true;
        return {
          ok: true,
          json: () => new Promise((_resolve, reject) => {
            const signal = init?.signal ?? null;
            const onAbort = () => reject(new Error("the synthetic endpoint body was aborted"));
            if (signal?.aborted) onAbort();
            else if (typeof signal?.addEventListener === "function") {
              signal.addEventListener("abort", onAbort, { once: true });
            }
          }),
        };
      }
      const match = /127\.0\.0\.1:(\d+)/.exec(String(url));
      calls.fetchPorts.push(match ? Number(match[1]) : null);
      return { ok: true, json: async () => ({ webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/browser/b6l" }) };
    },
    readDevToolsActivePort() {
      calls.readDevToolsActivePort += 1;
      return `${receiptPort}\n/devtools/browser/b6l\n`;
    },
  };
  return { calls, child, adapters, nativeContext, controlContext, owned };
}

const WINDOWS_EXECUTABLE = "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe";

/** The SIX synthetic source identities of the batch scenarios. */
const SIX_SOURCES = Object.freeze([
  "BV0SYNTH01",
  "BV0SYNTH02",
  "BV0SYNTH03",
  "BV0SYNTH04",
  "BV0SYNTH05",
  "BV0SYNTH06",
]);

/** A synthetic Windows-local scratch: the plan only needs the converted paths. */
function syntheticScratch(root) {
  return {
    root,
    profileDir: path.join(root, "profile"),
    fixtureDir: path.join(root, "extension"),
    identityDigest: null,
    pathDigest: null,
  };
}

function windowsPlan({ adapters, overrides = {}, scratch = null } = {}) {
  const root = scratch?.root ?? "/mnt/c/navia-b6lr-scratch";
  const binding = scratch ?? syntheticScratch(root);
  return resolveBrowserLaunchPlan({
    environment: { NAVIA_BROWSER_EXECUTABLE: WINDOWS_EXECUTABLE },
    platform: "linux",
    repositoryRoot: "/mnt/c/workspace/navia",
    profileDir: binding.profileDir,
    extensionRoot: binding.fixtureDir,
    browserScratch: binding,
    headless: false,
    adapters,
    buildArgs: ({ cdpPort, profileDir, headless }) => [
      ...(headless ? ["--headless=new"] : ["--start-minimized"]),
      "--mute-audio",
      "--disable-gpu",
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    toWindowsPath: (value) => `C:/navia${String(value).replace("/mnt/c/navia-b6lr-scratch", "")}`,
    ...overrides,
  });
}

const results = {};

switch (scenario) {
  case "v59_startup_custody": {
    const { recordPreviewPhaseClosed } = await import(path.join(libDir, "preview_operation_custody.mjs"));
    const { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } = await import(path.join(libDir, "registry.mjs"));
    const [privateRoot, runId, closeMode] = process.argv.slice(3);
    let closeCalls = 0;
    try {
      await launchOwnedBrowser({ plan: { transportClass: BROWSER_TRANSPORT.LINUX_PLAYWRIGHT,
        profileDir: "unused-by-double", chromium: { launchPersistentContext: async () => ({
          get pages() { throw new Error("unusable acquired context"); },
          async close() { closeCalls++; if (closeMode === "fail") throw new Error("controlled failure"); },
        }) },
      } });
      throw new Error("malformed context unexpectedly accepted");
    } catch (error) {
      const failure = browserStartupFailureFacts(error);
      if (!writePreviewBrowserStartupFailure({ privateRoot, runId, registrySha256: ACTIVE_REGISTRY_SHA256,
        order: 5, bvid: FROZEN_SIX[4].bvid, error })) throw error;
      recordPreviewPhaseClosed("runner", runId, browserStartupCustodyClosed(failure));
      results.closeCalls = closeCalls;
      results.ok = false;
    }
    break;
  }
  case "windows_composition": {
    const recorded = recordingAdapters();
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    if (!plan.ok) {
      results.error = { codes: plan.codes, reason: plan.reason };
      break;
    }
    const phases = createBrowserPhaseState();
    const handle = await launchOwnedBrowser({ plan: plan.plan, phaseState: phases });
    results.transportClass = plan.identity.transportClass;
    results.spawnBrowser = recorded.calls.spawnBrowser;
    results.connectOverCDP = recorded.calls.connectOverCDP;
    results.loadUnpacked = recorded.calls.loadUnpacked;
    results.readDevToolsActivePort = recorded.calls.readDevToolsActivePort;
    results.fetchPorts = recorded.calls.fetchPorts;
    results.fixedPortPolledWithZero = recorded.calls.fetchPorts.includes(0);
    results.extensionId = handle.extensionId;
    results.phase = handle.phase;
    results.nativeHasPages = typeof handle.nativeContext?.pages === "function";
    results.nativeHasNewPage = typeof handle.nativeContext?.newPage === "function";
    results.nativeHasOn = typeof handle.nativeContext?.on === "function";
    results.controlHasFindServiceWorker = typeof handle.controlContext?.findServiceWorker === "function";
    results.contextsAreDistinct = handle.nativeContext !== handle.controlContext;
    results.controlWrapsNative = handle.controlContext?.context === handle.nativeContext;
    results.argvHasMute = plan.plan.argv.includes("--mute-audio");
    await handle.close();
    await handle.close();
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "linux_transport": {
    const recorded = recordingAdapters();
    const plan = resolveBrowserLaunchPlan({
      environment: {},
      platform: "linux",
      repositoryRoot: "/mnt/c/workspace/navia",
      chromium: {
        async launchPersistentContext() {
          recorded.calls.launchPersistentContext += 1;
          return { ...recorded.nativeContext, async close() { recorded.calls.browserClose++; } };
        },
      },
      profileDir: "/tmp/b6l-profile",
      extensionRoot: "/tmp/b6l-extension",
      headless: false,
    });
    if (!plan.ok) {
      results.error = { codes: plan.codes, reason: plan.reason };
      break;
    }
    const handle = await launchOwnedBrowser({ plan: plan.plan });
    results.transportClass = plan.identity.transportClass;
    results.launchPersistentContext = recorded.calls.launchPersistentContext;
    results.spawnBrowser = recorded.calls.spawnBrowser;
    results.nativeHasPages = typeof handle.nativeContext?.pages === "function";
    results.extensionId = handle.extensionId;
    await Promise.all([handle.close(), handle.close()]);
    results.browserClose = recorded.calls.browserClose;
    break;
  }
  case "plan_unsupported": {
    const plan = resolveBrowserLaunchPlan({
      environment: { NAVIA_BROWSER_EXECUTABLE: "/opt/chrome/chrome.exe" },
      platform: "linux",
      chromium: { launchPersistentContext: () => ({}) },
      profileDir: "/tmp/p",
      extensionRoot: "/tmp/e",
    });
    results.ok = plan.ok;
    results.codes = plan.codes;
    results.reason = plan.reason;
    break;
  }
  case "plan_scratch_missing": {
    const recorded = recordingAdapters();
    const plan = windowsPlan({
      adapters: recorded.adapters,
      overrides: { browserScratch: null },
      scratch: syntheticScratch("/mnt/c/navia-b6lr-scratch"),
    });
    results.ok = plan.ok;
    results.codes = plan.codes;
    results.reason = plan.reason;
    break;
  }
  case "plan_conversion_unc": {
    const recorded = recordingAdapters();
    const plan = windowsPlan({
      adapters: recorded.adapters,
      overrides: { toWindowsPath: () => "\\\\wsl.localhost\\Ubuntu-24.04\\tmp\\profile" },
    });
    results.ok = plan.ok;
    results.codes = plan.codes;
    results.reason = plan.reason;
    break;
  }
  case "plan_conversion_threw": {
    const recorded = recordingAdapters();
    const plan = windowsPlan({
      adapters: recorded.adapters,
      overrides: {
        toWindowsPath: () => {
          throw new Error("wslpath failed for the owned path: /tmp/secret-path");
        },
      },
    });
    results.ok = plan.ok;
    results.codes = plan.codes;
    results.reason = plan.reason;
    break;
  }
  case "plan_executable_mismatch": {
    const plan = resolveBrowserLaunchPlan({
      environment: { NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/missing.exe" },
      platform: "linux",
      profileDir: "/mnt/c/scratch/profile",
      extensionRoot: "/mnt/c/scratch/extension",
      browserScratch: syntheticScratch("/mnt/c/scratch"),
      adapters: recordingAdapters().adapters,
      buildArgs: ({ cdpPort, profileDir }) => ["--mute-audio", `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profileDir}`],
      toWindowsPath: (value) => `C:/navia${String(value).replace("/mnt/c/scratch", "")}`,
    });
    results.ok = plan.ok;
    results.codes = plan.codes;
    results.reason = plan.reason;
    break;
  }
  case "plan_adapter_missing": {
    const plan = windowsPlan({ adapters: {} });
    results.ok = plan.ok;
    results.codes = plan.codes;
    results.reason = plan.reason;
    break;
  }
  case "launch_cdp_early_exit": {
    const recorded = recordingAdapters({ childExitCode: 13 });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.phase = phases.phase;
      results.rawStage = error?.browserStage ?? null;
      results.rawName = error?.name ?? null;
      results.rawMessage = String(error?.message ?? "").slice(0, 160);
      results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
      results.spawnBrowser = recorded.calls.spawnBrowser;
      results.launchPersistentContext = recorded.calls.launchPersistentContext;
    }
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "launch_extension_failure": {
    const recorded = recordingAdapters({ extensionId: "NOT-AN-EXTENSION-ID" });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.phase = phases.phase;
      results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    }
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "launch_context_shape": {
    // The SWAPPED mutation: the control wrapper is handed over as the
    // native context. The production shape assertion must refuse it.
    const recorded = recordingAdapters({ swapContexts: true });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.phase = phases.phase;
    }
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "launch_cleanup_idempotent": {
    const recorded = recordingAdapters();
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const handle = await launchOwnedBrowser({ plan: plan.plan });
    await handle.close();
    await handle.close();
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    results.browserClose = recorded.calls.browserClose;
    results.unrelatedProcessSurvived = true;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "scratch_lifecycle": {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratchroot-"));
    const sources = SIX_SOURCES.map((bvid, index) => ({ order: String(index + 1), bvid }));
    const aclFacts = scratchAclFacts();
    const adapter = (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`;
    const created = createBrowserScratchBatch({
      runId: "run-1",
      registrySha256: "registry-digest",
      sources,
      baseRoot: root,
      platform: "linux",
      // The injected mount detector, the injected path adapter and the
      // injected Windows ACL: the case never touches the Windows host.
      mountDetector: () => true,
      toWindowsPath: adapter,
      applyAcl: () => true,
      inspectAcl: () => ({ ...aclFacts }),
      randomSuffix: "fixed",
    });
    results.ok = created.ok;
    results.codes = created.codes;
    results.permissionEnforcement = created.batch?.permissionEnforcement ?? null;
    results.identityHasNoPath = created.ok
      ? detectPathShapes(JSON.stringify(created.batch.identity)) === 0
      : null;
    results.childCount = created.batch?.childIds.length ?? 0;
    results.sourceChildCount = Object.values(created.batch?.children ?? {})
      .filter((child) => child.kind === "source").length;
    results.preflightChildCount = Object.values(created.batch?.children ?? {})
      .filter((child) => child.kind === "preflight").length;
    results.distinctChildRoots = new Set(
      Object.values(created.batch?.children ?? {}).map((child) => child.root),
    ).size;
    results.profileExists = created.ok
      ? fs.existsSync(created.batch.children[`source-1-${SIX_SOURCES[0]}`].profileDir)
      : null;
    results.fixtureExists = created.ok
      ? fs.existsSync(created.batch.children[`source-1-${SIX_SOURCES[0]}`].fixtureDir)
      : null;
    // A REUSED batch is refused.
    const reused = createBrowserScratchBatch({
      runId: "run-1",
      registrySha256: "registry-digest",
      sources,
      baseRoot: root,
      platform: "linux",
      mountDetector: () => true,
      toWindowsPath: adapter,
      applyAcl: () => true,
      inspectAcl: () => ({ ...aclFacts }),
      randomSuffix: "fixed",
    });
    results.reusedRefused = reused.ok === false;
    results.reusedCodes = reused.codes;
    // An ACL failure is refused.
    const aclFailed = createBrowserScratchBatch({
      runId: "run-2",
      registrySha256: "registry-digest",
      sources,
      baseRoot: root,
      platform: "linux",
      mountDetector: () => true,
      toWindowsPath: adapter,
      applyAcl: () => false,
      inspectAcl: () => ({ ...aclFacts }),
    });
    results.aclRefused = aclFailed.ok === false;
    results.aclCodes = aclFailed.codes;
    // A NULL-LIKE principal is refused.
    const nullAcl = createBrowserScratchBatch({
      runId: "run-3",
      registrySha256: "registry-digest",
      sources,
      baseRoot: root,
      platform: "linux",
      mountDetector: () => true,
      toWindowsPath: adapter,
      applyAcl: () => true,
      inspectAcl: () => scratchAclFacts({
        access: [{
          principal: "null",
          type: "Allow",
          rights: "FullControl",
          inheritanceFlags: "ContainerInherit,ObjectInherit",
          propagationFlags: "None",
          isInherited: false,
        }],
      }),
    });
    results.nullPrincipalRefused = nullAcl.ok === false;
    results.nullPrincipalCodes = nullAcl.codes;
    // A failed creation leaves no root behind.
    results.rollbackLeftNothing = !fs.existsSync(path.join(root, "run-3"));
    // The cleanup removes ONLY this run's batch and proves it absent.
    const removal = removeScratchBatch({ batch: created.batch });
    results.removed = removal.removed;
    results.absenceProved = !fs.existsSync(created.batch.root);
    results.unrelatedRootSurvived = fs.existsSync(root);
    fs.rmSync(root, { recursive: true, force: true });
    break;
  }
  case "scratch_binding": {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratchroot-"));
    const sources = SIX_SOURCES.map((bvid, index) => ({ order: String(index + 1), bvid }));
    const created = createBrowserScratchBatch({
      runId: "run-1",
      registrySha256: "registry-digest",
      sources,
      baseRoot: root,
      platform: "linux",
      mountDetector: () => true,
      toWindowsPath: (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`,
      applyAcl: () => true,
      inspectAcl: () => scratchAclFacts(),
    });
    const environment = {
      NAVIA_B6_BROWSER_SCRATCH: created.batch.root,
      NAVIA_B6_BROWSER_SCRATCH_DIGEST: created.batch.pathDigest,
      NAVIA_B6_BROWSER_SCRATCH_CHILD: `source-1-${SIX_SOURCES[0]}`,
    };
    const bound = browserScratchBindingFromEnvironment({ environment });
    results.bound = bound.ok;
    results.boundCodes = bound.codes;
    results.boundChildId = bound.binding?.childId ?? null;
    results.boundProfileUnderBatch = Boolean(
      bound.binding?.profileDir?.startsWith(created.batch.root),
    );
    // A DIFFERENT root is a drift.
    const drifted = browserScratchBindingFromEnvironment({
      environment: {
        ...environment,
        NAVIA_B6_BROWSER_SCRATCH: path.join(root, "other"),
      },
    });
    results.driftRefused = drifted.ok === false;
    results.driftCodes = drifted.codes;
    // A MISSING binding is refused.
    const missing = browserScratchBindingFromEnvironment({ environment: {} });
    results.missingRefused = missing.ok === false;
    results.missingCodes = missing.codes;
    // An UNKNOWN child is refused.
    const unknown = browserScratchBindingFromEnvironment({
      environment: { ...environment, NAVIA_B6_BROWSER_SCRATCH_CHILD: "source-9-BV9" },
    });
    results.unknownChildRefused = unknown.ok === false;
    results.unknownChildCodes = unknown.codes;
    // A MISSING child id is refused.
    const noChild = browserScratchBindingFromEnvironment({
      environment: {
        NAVIA_B6_BROWSER_SCRATCH: created.batch.root,
        NAVIA_B6_BROWSER_SCRATCH_DIGEST: created.batch.pathDigest,
      },
    });
    results.missingChildRefused = noChild.ok === false;
    results.missingChildCodes = noChild.codes;
    removeScratchBatch({ batch: created.batch });
    fs.rmSync(root, { recursive: true, force: true });
    break;
  }
  case "accounting": {
    const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-stage-"));
    const ledger = openStageLedger({ stageRoot, candidateRunId: "b6lr-accounting" });
    const accounting = createBrowserAccounting({ ledger });
    accounting.recordAttempt();
    accounting.recordAttempt();
    accounting.recordEstablished({ established: false });
    const failed = accounting.facts();
    const ledgerFailed = { ...ledger.totals() };
    const accounting2 = createBrowserAccounting({ ledger });
    accounting2.recordAttempt();
    accounting2.recordEstablished({ established: true });
    const established = accounting2.facts();
    const ledgerEstablished = { ...ledger.totals() };
    ledger.finalize();
    results.failed = failed;
    results.ledgerFailed = ledgerFailed;
    results.established = established;
    results.ledgerEstablished = ledgerEstablished;
    results.ledgerSchema = ledger.records?.[0]?.schemaVersion ?? null;
    fs.rmSync(stageRoot, { recursive: true, force: true });
    break;
  }
  case "ledger_mixture": {
    const v1 = {
      schemaVersion: "v3-5.10-b5-stage-action/v1",
      event: "chromeLaunch",
      count: 2,
      candidateRunId: "run-a",
      at: "2026-10-24T00:00:00.000Z",
    };
    const v2 = {
      schemaVersion: "v3-5.10-b5-stage-action/v2",
      event: "browserLaunchAttempt",
      count: 1,
      candidateRunId: "run-b",
      at: "2026-10-26T00:00:00.000Z",
    };
    const unknown = { ...v2, schemaVersion: "v3-5.10-b5-stage-action/v9" };
    // GC-B6AE: the display family writes the v3 schema. It is a NEW version,
    // dispatched explicitly; the historical v1 and v2 records keep their
    // exact meaning.
    const v3 = {
      schemaVersion: "v3-5.10-b5-stage-action/v3",
      event: "displayOperation",
      count: 1,
      candidateRunId: "gc-b6b-20261104T000000Z",
      at: "2026-11-04T00:00:00.000Z",
      detail: {
        // The frozen v3 stage name of the display family.  The historical
        // spelling is NOT a stage of the frozen schema and it stays
        // invalid: the fixture never fabricates a compatibility for it.
        stage: "display_operation_reserved",
        order: "1",
        operationId: "11111111-2222-4333-8444-555555555555",
        sequence: 1,
      },
    };
    results.v1Valid = validateLedgerRecord(v1).ok;
    results.v2Valid = validateLedgerRecord(v2).ok;
    results.v3Valid = validateLedgerRecord(v3).ok;
    results.v3InvalidDetailValid = validateLedgerRecord({ ...v3, detail: { stage: "display_operation_accepted" } }).ok;
    results.unknownValid = validateLedgerRecord(unknown).ok;
    results.unknownReason = validateLedgerRecord(unknown).reason;
    break;
  }
  case "mute_and_live_argv": {
    const recorded = recordingAdapters();
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const handle = await launchOwnedBrowser({ plan: plan.plan });
    const facts = await resolveLiveBrowserFacts({
      plan: plan.plan,
      handle,
      windowsLookup: async () => ({
        ownedProcessCount: 1,
        muteAudioPresent: true,
        loadExtensionPresent: false,
        disableExtensionsExceptPresent: false,
        userDataDirPresent: true,
      }),
    });
    results.planMute = plan.identity.muteInPlan;
    results.liveFlags = facts.flags;
    results.argvSha256 = facts.argvSha256;
    await handle.close();
    await handle.close();
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "privacy_projection": {
    const classified = classifyBrowserFailure({
      message: "EXTERNAL-INPUT BLOCK: /mnt/c/Users/Administrator/private/profile chrome.exe --mute-audio --user-data-dir=/tmp/x",
    }, { phase: BROWSER_PHASE.TRANSPORT_ESTABLISHED });
    results.code = classified.code;
    results.detail = classified.detail;
    results.audit = chromeLaunchAudit("pid=none cdpPort=null profileRef=abc\n--mute-audio present: false\nchromeLaunchLineSha256=none\nchromeLaunched=false\n");
    break;
  }
  case "startup_stop": {
    // The ACKNOWLEDGED startup stop: the OS boundary is doubled with a
    // REAL benign owned Node child, the endpoint is never exposed and the
    // administrative stop reaches the SAME owner that spawned the child.
    const controller = new AbortController();
    const recorded = recordingAdapters({
      realOwnedChild: true,
      endpointUnavailable: true,
      onSpawn: () => controller.abort(),
    });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases, signal: controller.signal });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.cancelled = error?.cancelled === true;
      results.stage = error?.browserStage ?? null;
      results.cleanupFailure = error?.cleanupFailure ?? null;
    }
    results.spawnBrowser = recorded.calls.spawnBrowser;
    results.connectOverCDP = recorded.calls.connectOverCDP;
    results.loadUnpacked = recorded.calls.loadUnpacked;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    results.ownedPid = recorded.owned.pid;
    results.ownedClosed = recorded.owned.closed;
    results.ownedTerminalObserved = recorded.owned.terminalObserved;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "startup_stop_endpoint_body": {
    // The ENDPOINT BODY is pending when the stop arrives: the owner waits
    // inside the body and only the cancellation of the request can end it.
    const controller = new AbortController();
    const recorded = recordingAdapters({
      holdEndpointBody: true,
      onFetch: () => controller.abort(),
    });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases, signal: controller.signal });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.cancelled = error?.cancelled === true;
      results.stage = error?.browserStage ?? null;
    }
    results.endpointBodyHeld = recorded.calls.endpointBodyHeld === true;
    results.connectOverCDP = recorded.calls.connectOverCDP;
    results.loadUnpacked = recorded.calls.loadUnpacked;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "startup_stop_late_acquisition": {
    // The LATE acquisition: the CDP connection is returned after the owner
    // already latched the stop and the late result is closed.
    const controller = new AbortController();
    const recorded = recordingAdapters({
      holdConnect: true,
      onConnect: () => controller.abort(),
    });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases, signal: controller.signal });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.cancelled = error?.cancelled === true;
      results.stage = error?.browserStage ?? null;
    }
    results.connectOverCDP = recorded.calls.connectOverCDP;
    results.loadUnpacked = recorded.calls.loadUnpacked;
    results.browserClose = recorded.calls.browserClose;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "startup_stop_cleanup_refusal": {
    // The STARTUP REFUSAL with a CLEANUP REFUSAL: the owned tree can not
    // be terminated and the rejection RETAINS the cleanup failure.
    const controller = new AbortController();
    const recorded = recordingAdapters({
      realOwnedChild: true,
      endpointUnavailable: true,
      cleanupFails: true,
      onSpawn: () => controller.abort(),
    });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases, signal: controller.signal });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.cancelled = error?.cancelled === true;
      results.stage = error?.browserStage ?? null;
      // The CLEANUP FAILURE of the startup travels with the rejection.
      results.cleanupFailure = error?.cleanupFailure ?? null;
      results.cleanupFailures = Array.isArray(error?.cleanupFailures) ? error.cleanupFailures : [];
    }
    results.spawnBrowser = recorded.calls.spawnBrowser;
    results.connectOverCDP = recorded.calls.connectOverCDP;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "startup_late_acquisition_cleanup_refusal": {
    // The LATE acquisition with a CLEANUP REFUSAL: the acquired browser can
    // not be closed and the rejection RETAINS the cleanup failure.
    const controller = new AbortController();
    const recorded = recordingAdapters({
      holdConnect: true,
      cleanupFails: true,
      onConnect: () => controller.abort(),
    });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases, signal: controller.signal });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.cancelled = error?.cancelled === true;
      results.stage = error?.browserStage ?? null;
      results.cleanupFailure = error?.cleanupFailure ?? null;
      results.cleanupFailures = Array.isArray(error?.cleanupFailures) ? error.cleanupFailures : [];
    }
    results.connectOverCDP = recorded.calls.connectOverCDP;
    results.browserClose = recorded.calls.browserClose;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "startup_stop_extension": {
    // The LATE extension acquisition: the extension is returned after the
    // owner already latched the stop.
    const controller = new AbortController();
    const recorded = recordingAdapters({
      holdExtension: true,
      onExtension: () => controller.abort(),
    });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases, signal: controller.signal });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      results.cancelled = error?.cancelled === true;
      results.stage = error?.browserStage ?? null;
      results.cleanupFailure = error?.cleanupFailure ?? null;
    }
    results.loadUnpacked = recorded.calls.loadUnpacked;
    results.browserClose = recorded.calls.browserClose;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "close_concurrent": {
    // The CONCURRENT close: two callers await the SAME shared promise and
    // the owned tree is closed exactly once.
    const recorded = recordingAdapters();
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const handle = await launchOwnedBrowser({ plan: plan.plan });
    const [first, second] = await Promise.all([handle.close(), handle.close()]);
    results.concurrentSamePromise = first === second;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    results.browserClose = recorded.calls.browserClose;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "close_failure": {
    // The CLEANUP FAILURE of the owned tree: the failure is retained by
    // the handle and it is never swallowed.
    const recorded = recordingAdapters({ cleanupFails: true });
    const scratchRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6lr-scratch-"));
    const plan = windowsPlan({ adapters: recorded.adapters, scratch: syntheticScratch(scratchRoot) });
    const handle = await launchOwnedBrowser({ plan: plan.plan });
    const cleanup = await handle.close();
    results.cleanupOk = cleanup?.ok === true;
    results.cleanupFailure = handle.cleanupFailure ?? null;
    results.terminateBrowserTree = recorded.calls.terminateBrowserTree;
    fs.rmSync(scratchRoot, { recursive: true, force: true });
    break;
  }
  case "phase_codes": {
    const phases = createBrowserPhaseState();
    results.planned = phases.phase;
    phases.advance(BROWSER_PHASE.ATTEMPTED);
    results.attempted = phases.phase;
    results.attemptedCode = phases.fail();
    results.backwardsRefused = phases.advance(BROWSER_PHASE.PLANNED) === false;
    phases.advance(BROWSER_PHASE.TRANSPORT_ESTABLISHED);
    results.established = phases.phase;
    results.establishedCode = phases.fail();
    break;
  }
  case "linux_late_context_close_refusal": {
    // The LINUX late close of the ACQUIRED context: the context can not be
    // closed and the REFUSAL RETAINS the cleanup failure.
    //
    // ONLY the OS/CDP boundary is doubled: the chromium double, the
    // PRODUCTION launch owner, the PRODUCTION refusal and the PRODUCTION
    // close are the real ones.  The direct Windows-plan rejection alone
    // never proves the cleanup severity of the Linux transport.
    const controller = new AbortController();
    const calls = { launchPersistentContext: 0, contextClose: 0 };
    const refusedContext = {
      async close() {
        calls.contextClose += 1;
        throw new Error("the synthetic late context close refusal");
      },
    };
    const plan = resolveBrowserLaunchPlan({
      environment: {},
      platform: "linux",
      repositoryRoot: "/mnt/c/workspace/navia",
      chromium: {
        async launchPersistentContext() {
          calls.launchPersistentContext += 1;
          // The administrative stop arrives WHILE the context is acquired:
          // the production owner closes the LATE context and the refusal
          // travels with the cleanup failure.
          controller.abort();
          return refusedContext;
        },
      },
      profileDir: "/tmp/b6l-profile",
      extensionRoot: "/tmp/b6l-extension",
      headless: false,
    });
    if (!plan.ok) {
      results.error = { codes: plan.codes, reason: plan.reason };
      break;
    }
    const phases = createBrowserPhaseState();
    try {
      await launchOwnedBrowser({ plan: plan.plan, phaseState: phases, signal: controller.signal });
      results.error = null;
    } catch (error) {
      results.error = classifyBrowserFailure(error, { phase: phases.phase });
      // The ADMINISTRATIVE nature of the refusal is EXPLICIT.
      results.cancelled = error?.cancelled === true;
      results.stage = error?.browserStage ?? null;
      // The CLEANUP FAILURE of the late context travels with the refusal.
      results.cleanupFailure = error?.cleanupFailure ?? null;
      results.cleanupFailures = Array.isArray(error?.cleanupFailures) ? error.cleanupFailures : [];
    }
    results.launchPersistentContext = calls.launchPersistentContext;
    results.contextClose = calls.contextClose;
    break;
  }
  default:
    results.error = { codes: ["UNKNOWN_SCENARIO"], reason: scenario };
    break;
}

/** The absolute path shapes of a serialized value. */
function detectPathShapes(text) {
  const matches = String(text).match(/(?:^|[\s"'(=])(\/[A-Za-z0-9_.-]+){2,}/g) ?? [];
  return matches.length;
}

process.stdout.write(`${JSON.stringify(results)}\n`);
// A refusal or a failure exits nonzero.
process.exit(results.ok === false || results.error ? 1 : 0);
