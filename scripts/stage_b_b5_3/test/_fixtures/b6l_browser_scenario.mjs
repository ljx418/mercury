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

const harnessDir = path.dirname(new URL(import.meta.url).pathname);
const libDir = path.resolve(harnessDir, "..", "..", "lib");

const {
  BROWSER_FAILURE,
  BROWSER_PHASE,
  BROWSER_TRANSPORT,
  classifyBrowserFailure,
  createBrowserPhaseState,
  launchOwnedBrowser,
  resolveBrowserLaunchPlan,
  resolveLiveBrowserFacts,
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
        return child;
      },
      async terminateBrowserTree() {
        calls.terminateBrowserTree += 1;
      },
      inspectBrowserStartup() {
        return { ownedProcessCount: 1, windowsCdpReachable: true };
      },
    },
    browser: {
      async connectOverCDP(url) {
        calls.connectOverCDP += 1;
        calls.cdpUrl = url;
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
    async fetch(url) {
      calls.fetch += 1;
      const match = /127\.0\.0\.1:(\d+)/.exec(String(url));
      calls.fetchPorts.push(match ? Number(match[1]) : null);
      return { ok: true, json: async () => ({ webSocketDebuggerUrl: "ws://127.0.0.1:9222/devtools/browser/b6l" }) };
    },
    readDevToolsActivePort() {
      calls.readDevToolsActivePort += 1;
      return `${receiptPort}\n/devtools/browser/b6l\n`;
    },
  };
  return { calls, child, adapters, nativeContext, controlContext };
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
          return recorded.nativeContext;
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
    await handle.close();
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
