// GC-B6L / GC-B6L-R — the browser-transport corrective matrix.
//
// Every case drives the PRODUCTION owners (`browser_launch.mjs`,
// `browser_scratch.mjs`, `browser_accounting.mjs` and the production
// `v3WpBVisibleSession/chrome.mjs` helpers) with ONLY the OS/CDP boundary
// doubled. The process-level cases run a scenario in ITS OWN process.
//
// No browser is launched, no Cookie is read, no Runtime starts, no Provider
// is called and no authorization is consumed or created.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  BROWSER_FAILURE,
  BROWSER_PHASE,
  BROWSER_TRANSPORT,
  browserStartupFailureFacts,
  classifyBrowserTransport,
  createBrowserPhaseState,
  executableIdentity,
  isWindowsDrivePath,
  launchOwnedBrowser,
  resolveBrowserLaunchPlan,
} from "../lib/browser_launch.mjs";
import { BROWSER_SCRATCH_FAILURE_CODES } from "../lib/browser_scratch.mjs";
import { isPublicFailureCode } from "../lib/stable_failure_codes.mjs";
import { LEDGER_READABLE_SCHEMAS, validateLedgerRecord } from "../lib/action_ledger.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const scenarioPath = path.join(__dirname, "_fixtures", "b6l_browser_scenario.mjs");
const runnerPath = path.join(repoRoot, "scripts/stage_b_b5_3/run_one_bvid.mjs");
const preflightPath = path.join(repoRoot, "scripts/stage_b_b5_3/production_preflight.mjs");
const launchOwnerPath = path.join(
  repoRoot,
  "apps/chrome-extension/e2e/lib/v3WpBVisibleSession/chrome.mjs",
);

function linuxPlan(launchPersistentContext) {
  return { transportClass: BROWSER_TRANSPORT.LINUX_PLAYWRIGHT,
    profileDir: "unused-by-double", chromium: { launchPersistentContext } };
}

test("v59 Linux: pre-start cancellation and opaque launch rejection have different custody", async () => {
  const stopped = AbortSignal.abort();
  let calls = 0;
  const plan = linuxPlan(async () => { calls++; throw new Error("unstructured rejection"); });
  const facts = options => launchOwnedBrowser({ plan, ...options }).catch(browserStartupFailureFacts);
  assert.deepEqual(await facts({ signal: stopped }),
    { code: BROWSER_FAILURE.STARTUP_FAILED, custody: "not_started", cleanupCode: null });
  assert.equal(calls, 0);
  assert.deepEqual(await facts({}),
    { code: BROWSER_FAILURE.STARTUP_FAILED, custody: "unknown", cleanupCode: null });
  assert.equal(calls, 1);
});

for (const closeFails of [false, true]) {
  test(`v59 Linux: malformed acquired context awaits exactly one close (fail=${closeFails})`, async () => {
    let release, resolveEntered, calls = 0, settled = false;
    const entered = new Promise(resolve => { resolveEntered = resolve; });
    const pendingClose = new Promise(resolve => { release = resolve; });
    const acquiring = launchOwnedBrowser({ plan: linuxPlan(async () => ({ close: async () => {
      calls++;
      resolveEntered();
      await pendingClose;
      if (closeFails) throw new Error("controlled cleanup failure");
    } })) }).catch(browserStartupFailureFacts).finally(() => { settled = true; });
    await entered;
    assert.equal(settled, false);
    release();
    assert.deepEqual(await acquiring, { code: BROWSER_FAILURE.CONTEXT_SHAPE_INVALID,
      custody: closeFails ? "unknown" : "closed", cleanupCode: closeFails ? BROWSER_FAILURE.CLEANUP_FAILED : null });
    assert.equal(calls, 1);
  });
}

test("v59 Linux: a context acquired after cancellation is closed once", async () => {
  const controller = new AbortController();
  let closed = 0;
  const plan = linuxPlan(async () => {
    controller.abort();
    return { close: async () => { closed++; } };
  });
  const facts = await launchOwnedBrowser({ plan, signal: controller.signal }).catch(browserStartupFailureFacts);
  assert.deepEqual(facts, { code: BROWSER_FAILURE.STARTUP_FAILED, custody: "closed", cleanupCode: null });
  assert.equal(closed, 1);
});

test("v59 Linux: interface methods do not compensate for a missing close operation", async () => {
  const plan = linuxPlan(async () => ({ pages() {}, newPage() {}, on() {} }));
  const facts = await launchOwnedBrowser({ plan }).catch(browserStartupFailureFacts);
  assert.deepEqual(facts, { code: BROWSER_FAILURE.CONTEXT_SHAPE_INVALID, custody: "unknown",
    cleanupCode: BROWSER_FAILURE.CLEANUP_FAILED });
});

/** Run one scenario in its OWN process. */
function runScenario(name) {
  const completed = spawnSync(process.execPath, [scenarioPath, name], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: 60_000,
  });
  const line = String(completed.stdout ?? "").trim().split("\n").filter(Boolean).pop() ?? "{}";
  let facts = {};
  try {
    facts = JSON.parse(line);
  } catch {
    facts = { parseError: true, stdout: String(completed.stdout ?? "").slice(0, 400) };
  }
  return { completed, facts };
}

// ---------------------------------------------------------------------------
// L1 — one launch-plan owner
// ---------------------------------------------------------------------------

test("L1: the runner and the preflight import the SAME launch-plan resolver", () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  const preflight = fs.readFileSync(preflightPath, "utf8");
  for (const source of [runner, preflight]) {
    assert.match(source, /from "\.\/lib\/browser_launch\.mjs"/, "the owner must be imported");
    assert.match(source, /resolveBrowserLaunchPlan\(/, "the owner must be used");
  }
  const libDir = path.join(repoRoot, "scripts/stage_b_b5_3/lib");
  const owners = fs.readdirSync(libDir)
    .filter((name) => name.endsWith(".mjs"))
    .filter((name) => fs.readFileSync(path.join(libDir, name), "utf8")
      .includes("export function resolveBrowserLaunchPlan"));
  assert.deepEqual(owners, ["browser_launch.mjs"]);
});

test("L1: the selected executable identity is a digest and an enum, never a path", () => {
  const identity = executableIdentity("/mnt/c/Program Files/Google/Chrome/Application/chrome.exe");
  assert.equal(identity.source, "configured");
  assert.match(identity.sha256, /^[0-9a-f]{64}$/);
  assert.equal(identity.basename, "chrome.exe");
  assert.equal(detectAbsolutePaths(JSON.stringify(identity)).length, 0);
});

// ---------------------------------------------------------------------------
// LR1 / LR2 — the existing Chrome owner and the dynamic endpoint
// ---------------------------------------------------------------------------

test("LR1: the windows branch DELEGATES to the production launchOwnedChrome owner", () => {
  const { completed, facts } = runScenario("windows_composition");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.transportClass, BROWSER_TRANSPORT.WINDOWS_CDP);
  assert.equal(facts.spawnBrowser, 1, "the production owner must spawn the owned process");
  assert.equal(facts.connectOverCDP, 1, "the production owner must connect over CDP");
  assert.equal(facts.loadUnpacked, 1, "the extension must be loaded with the browser command");
  // The duplicate state machine is gone: the module owns no CDP polling.
  const owner = fs.readFileSync(path.join(repoRoot, "scripts/stage_b_b5_3/lib/browser_launch.mjs"), "utf8");
  assert.equal(owner.includes("waitForCdp("), false, "the B-6 module may not own a fixed-port poll");
  assert.equal(owner.includes("waitForDevToolsActivePort("), false, "the B-6 module may not own the endpoint discovery");
  assert.match(owner, /launchOwnedChrome\(/, "the production owner must be used");
});

test("LR2: the dynamic endpoint consumes DevToolsActivePort and never polls port zero", () => {
  const { completed, facts } = runScenario("windows_composition");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.readDevToolsActivePort, 1, "the owned receipt must be consumed");
  assert.equal(facts.fixedPortPolledWithZero, false, "the fixed-port polling must never receive zero");
  assert.deepEqual(facts.fetchPorts, [9222], "the endpoint must come from the receipt");
  // The production owner keeps the dynamic branch.
  const owner = fs.readFileSync(launchOwnerPath, "utf8");
  assert.match(owner, /waitForDevToolsActivePort\(/, "the production owner must read the receipt");
});

// ---------------------------------------------------------------------------
// LR3 — the context shapes
// ---------------------------------------------------------------------------

test("LR3: the native runner context and the control wrapper are both bound", () => {
  const { completed, facts } = runScenario("windows_composition");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.nativeHasPages, true);
  assert.equal(facts.nativeHasNewPage, true);
  assert.equal(facts.nativeHasOn, true);
  assert.equal(facts.controlHasFindServiceWorker, true);
  assert.equal(facts.contextsAreDistinct, true, "the two shapes may never be the same object");
  assert.equal(facts.controlWrapsNative, true);
});

test("LR3: the SWAPPED context shapes are refused with the context code", () => {
  const { completed, facts } = runScenario("launch_context_shape");
  assert.notEqual(completed.status, 0);
  assert.equal(facts.error.code, BROWSER_FAILURE.CONTEXT_SHAPE_INVALID);
});

// ---------------------------------------------------------------------------
// L3 / LR2 — the Linux transport
// ---------------------------------------------------------------------------

test("L3: the linux chromium transport uses the persistent context", () => {
  const { completed, facts } = runScenario("linux_transport");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.transportClass, BROWSER_TRANSPORT.LINUX_PLAYWRIGHT);
  assert.equal(facts.launchPersistentContext, 1);
  assert.equal(facts.spawnBrowser, 0, "the linux transport must not spawn a browser process");
  assert.equal(facts.nativeHasPages, true);
  assert.equal(facts.browserClose, 1);
});

test("L3: the transport classification is explicit and never a trial-and-error fallback", () => {
  assert.equal(
    classifyBrowserTransport({
      executable: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
      platform: "linux",
    }).transportClass,
    BROWSER_TRANSPORT.WINDOWS_CDP,
  );
  assert.equal(
    classifyBrowserTransport({ executable: "/usr/bin/chromium", platform: "linux" }).transportClass,
    BROWSER_TRANSPORT.LINUX_PLAYWRIGHT,
  );
  assert.equal(
    classifyBrowserTransport({ executable: null, platform: "linux" }).transportClass,
    BROWSER_TRANSPORT.LINUX_PLAYWRIGHT,
  );
  const refused = classifyBrowserTransport({
    executable: "/opt/chrome/chrome.exe",
    platform: "linux",
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.code, BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE);
});

// ---------------------------------------------------------------------------
// L4 / LR6 — no silent fallback, the browser scratch
// ---------------------------------------------------------------------------

test("L4: an unsupported executable is refused and never replaced by another browser", () => {
  const { completed, facts } = runScenario("plan_unsupported");
  assert.notEqual(completed.status, 0);
  assert.deepEqual(facts.codes, [BROWSER_FAILURE.UNSUPPORTED_EXECUTABLE]);
});

test("L4: a configured executable that is absent is a mismatch, not a fallback", () => {
  const { completed, facts } = runScenario("plan_executable_mismatch");
  assert.notEqual(completed.status, 0);
  assert.deepEqual(facts.codes, [BROWSER_FAILURE.EXECUTABLE_MISMATCH]);
});

test("L4: a missing adapter is refused before any process action", () => {
  const { completed, facts } = runScenario("plan_adapter_missing");
  assert.notEqual(completed.status, 0);
  assert.deepEqual(facts.codes, [BROWSER_FAILURE.ADAPTER_MISSING]);
});

test("LR6: the windows transport REQUIRES the prepared browser scratch", () => {
  const { completed, facts } = runScenario("plan_scratch_missing");
  assert.notEqual(completed.status, 0);
  assert.deepEqual(facts.codes, [BROWSER_FAILURE.SCRATCH_MISSING]);
});

test("LR4: the official browser scratch is fresh, ACL-restricted and cleaned", () => {
  const { completed, facts } = runScenario("scratch_lifecycle");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.ok, true);
  assert.equal(facts.profileExists, true);
  assert.equal(facts.fixtureExists, true);
  assert.equal(facts.identityHasNoPath, true, "the scratch identity carries no path");
  assert.equal(facts.childCount, 7, "the batch owns six source children and one preflight child");
  assert.equal(facts.sourceChildCount, 6);
  assert.equal(facts.preflightChildCount, 1);
  assert.equal(facts.distinctChildRoots, 7, "every child owns a distinct directory");
  assert.equal(facts.reusedRefused, true, "a scratch is never reused");
  assert.equal(facts.aclRefused, true, "an ACL failure is refused");
  assert.equal(facts.nullPrincipalRefused, true, "a null-like principal is refused");
  assert.equal(facts.rollbackLeftNothing, true, "a failed creation leaves no root behind");
  assert.equal(facts.removed, true);
  assert.equal(facts.absenceProved, true, "the removal is proved");
  assert.equal(facts.unrelatedRootSurvived, true, "only this run's root is removed");
});

test("LR6: a missing, drifted or reused scratch binding fails closed", () => {
  const { completed, facts } = runScenario("scratch_binding");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.bound, true, "the prepared binding must be accepted");
  assert.equal(facts.boundChildId, "source-1-BV0SYNTH01", "only the matching child is bound");
  assert.equal(facts.boundProfileUnderBatch, true, "the child lives under the batch root");
  assert.equal(facts.driftRefused, true, "a different root is a drift");
  assert.equal(facts.missingRefused, true, "a missing binding is refused");
  assert.equal(facts.unknownChildRefused, true, "an unknown child is refused");
  assert.equal(facts.missingChildRefused, true, "a missing child id is refused");
});

test("LR4: a /tmp root converts to a UNC path and is refused", () => {
  const { completed, facts } = runScenario("plan_conversion_unc");
  assert.notEqual(completed.status, 0);
  assert.deepEqual(facts.codes, [BROWSER_FAILURE.PATH_CONVERSION]);
  assert.equal(isWindowsDrivePath("\\\\wsl.localhost\\Ubuntu-24.04\\tmp\\profile"), false);
  assert.equal(isWindowsDrivePath("C:/navia/profile"), true);
});

test("LR5: the preflight and the runner consume the SAME scratch root identity", () => {
  const preflight = fs.readFileSync(preflightPath, "utf8");
  const runner = fs.readFileSync(runnerPath, "utf8");
  for (const source of [preflight, runner]) {
    assert.match(source, /browserScratchBindingFromEnvironment\(/, "both must bind the same scratch");
  }
  // The preflight builds the REAL fixture shape under its own child of the
  // browser root and never passes the profile path as a fake extension root.
  assert.match(preflight, /buildPregrantedFixture\(/);
  assert.match(preflight, /preflightFixture/);
  assert.equal(
    /extensionRoot:\s*path\.join\(ownedRoot, "chrome-profile"\)/.test(preflight),
    false,
    "the profile path may never be the extension root",
  );
});

// ---------------------------------------------------------------------------
// L5 — the zero-action preflight parity
// ---------------------------------------------------------------------------

test("L5: the preflight resolves the launch plan BEFORE the cookie is read", () => {
  const preflight = fs.readFileSync(preflightPath, "utf8");
  const planIndex = preflight.indexOf("resolveBrowserLaunchPlan(");
  const cookieIndex = preflight.indexOf("inspectCookieFile(");
  assert.ok(planIndex > 0);
  assert.ok(cookieIndex > 0);
  assert.ok(planIndex < cookieIndex, "the plan must be resolved before the cookie is read");
  assert.equal(preflight.includes("consumeAuthorization("), false);
  assert.equal(preflight.includes("ledger.record("), false);
});

// ---------------------------------------------------------------------------
// L6 — the exact accounting
// ---------------------------------------------------------------------------

test("L6: an attempt that never establishes a browser is still counted", () => {
  const { completed, facts } = runScenario("accounting");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.failed.attemptCount, 1);
  assert.equal(facts.failed.established, false);
  assert.equal(facts.failed.browserCount, 0);
  assert.equal(facts.failed.windowCount, 0);
  assert.equal(facts.ledgerFailed.candidate.browserLaunchAttempt, 1);
  assert.equal(facts.ledgerFailed.candidate.chromeLaunch, 0);
  assert.equal(facts.ledgerFailed.candidate.visibleWindow, 0);
});

test("L6: an established browser and a visible window are separate facts from the attempt", () => {
  const { completed, facts } = runScenario("accounting");
  assert.equal(completed.status, 0);
  assert.equal(facts.established.attemptCount, 1);
  assert.equal(facts.established.browserCount, 1);
  assert.equal(facts.established.windowCount, 1);
  assert.equal(facts.ledgerEstablished.candidate.browserLaunchAttempt, 2);
  assert.equal(facts.ledgerEstablished.candidate.chromeLaunch, 1);
  assert.equal(facts.ledgerEstablished.candidate.visibleWindow, 1);
});

test("LR8: the ledger writer schema is explicit and the v1 history stays readable", () => {
  const { completed, facts } = runScenario("ledger_mixture");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.v1Valid, true, "the historical v1 record stays readable");
  assert.equal(facts.v2Valid, true, "the current v2 record is valid");
  assert.equal(facts.unknownValid, false, "an unknown schema is refused");
  assert.equal(facts.unknownReason, "schema_version_mismatch");
  // GC-B6AE: the ledger family gained the v3 schema for the LOCAL display
  // events. The v1 and v2 records keep their exact meaning and are never
  // rewritten; an unknown schema is still refused.
  assert.deepEqual([...LEDGER_READABLE_SCHEMAS].sort(), [
    "v3-5.10-b5-stage-action/v1",
    "v3-5.10-b5-stage-action/v2",
    "v3-5.10-b5-stage-action/v3",
  ]);
  assert.equal(facts.v3Valid, true, "the v3 display record is valid");
  assert.equal(facts.v3InvalidDetailValid, false, "a v3 display record needs the exact detail");
});

test("LR8: a malformed record shape is refused by the ledger validator", () => {
  const record = {
    schemaVersion: "v3-5.10-b5-stage-action/v2",
    event: "browserLaunchAttempt",
    count: 1,
    candidateRunId: "run-a",
    at: "2026-10-26T00:00:00.000Z",
    detail: { stage: "not_a_stage" },
  };
  assert.equal(validateLedgerRecord(record).ok, false);
  const good = { ...record, detail: { stage: "browser_launch_attempted" } };
  assert.equal(validateLedgerRecord(good).ok, true);
});

// ---------------------------------------------------------------------------
// L7 / LR7 — the stable phase codes
// ---------------------------------------------------------------------------

test("LR7: the phase state machine is monotonic and maps every phase to a code", () => {
  const { completed, facts } = runScenario("phase_codes");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.planned, BROWSER_PHASE.PLANNED);
  assert.equal(facts.attempted, BROWSER_PHASE.ATTEMPTED);
  assert.equal(facts.backwardsRefused, true, "a phase is never cleared");
  assert.equal(facts.established, BROWSER_PHASE.TRANSPORT_ESTABLISHED);
  assert.equal(facts.attemptedCode, BROWSER_FAILURE.STARTUP_FAILED);
  assert.equal(facts.establishedCode, BROWSER_FAILURE.CDP_UNREACHABLE);
});

test("LR7: a CDP early exit and an extension-load failure keep DISTINCT codes", () => {
  const cdp = runScenario("launch_cdp_early_exit");
  assert.equal(cdp.facts.error.code, BROWSER_FAILURE.CDP_UNREACHABLE);
  assert.equal(cdp.facts.terminateBrowserTree, 1, "the owned tree is terminated exactly once");
  assert.equal(cdp.facts.launchPersistentContext, 0);

  const extension = runScenario("launch_extension_failure");
  assert.equal(extension.facts.error.code, BROWSER_FAILURE.EXTENSION_LOAD_FAILED);
  assert.notEqual(extension.facts.error.code, cdp.facts.error.code);
});

test("LR7: a post-establishment failure never becomes the generic runner failure", () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  assert.match(runner, /browserPhases\.fail\(BROWSER_FAILURE\.MUTE_NOT_VERIFIED\)/);
  assert.match(runner, /browserPhases\.failureCode/);
  assert.equal(
    runner.split("browserLaunchAttempted = false").length - 1,
    1,
    "the attempt flag may only be declared: it is never cleared after the launch",
  );
});

// ---------------------------------------------------------------------------
// L7 / LR9 — the mute, the ownership and the cleanup
// ---------------------------------------------------------------------------

test("L7: the launch plan proves --mute-audio and the live argv verifies it afterwards", () => {
  const { completed, facts } = runScenario("mute_and_live_argv");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.planMute, true);
  assert.equal(facts.liveFlags.muteAudio, true);
  assert.equal(facts.liveFlags.userDataDir, true);
  assert.equal(facts.liveFlags.loadExtension, false);
  assert.equal(facts.terminateBrowserTree, 1);
});

test("LR9: the owned cleanup is idempotent and an unrelated process survives", () => {
  const { completed, facts } = runScenario("launch_cleanup_idempotent");
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be terminated exactly once");
  assert.equal(facts.unrelatedProcessSurvived, true);
});

test("L7: a process that never became live is never a mute violation", () => {
  const { completed, facts } = runScenario("privacy_projection");
  assert.equal(completed.status, 0);
  assert.equal(facts.audit.ok, true);
  assert.equal(facts.audit.launched, false);
  assert.equal(facts.audit.muted, null);
  assert.equal(facts.audit.code, null);
});

// ---------------------------------------------------------------------------
// L8 / LR11 — the stable diagnostics and the privacy
// ---------------------------------------------------------------------------

test("L8: a browser failure keeps an allowlisted code and no raw detail", () => {
  const { completed, facts } = runScenario("privacy_projection");
  assert.equal(completed.status, 0);
  assert.ok(isPublicFailureCode(facts.code), `the code must be allowlisted: ${facts.code}`);
  const serialized = JSON.stringify(facts);
  assert.equal(detectAbsolutePaths(serialized).length, 0, "the projection may never carry a path");
  for (const forbidden of ["chrome.exe", "--user-data-dir", "EXTERNAL-INPUT BLOCK", "/mnt/c", "/tmp/"]) {
    assert.equal(serialized.includes(forbidden), false, `the projection may not carry ${forbidden}`);
  }
});

test("LR11: every browser and scratch code is part of the publishable vocabulary", () => {
  for (const code of Object.values(BROWSER_FAILURE)) {
    assert.ok(isPublicFailureCode(code), `the code must be allowlisted: ${code}`);
  }
  for (const code of BROWSER_SCRATCH_FAILURE_CODES) {
    assert.ok(isPublicFailureCode(code), `the code must be allowlisted: ${code}`);
  }
});

test("L8: a path conversion failure is a stable refusal, not a leaked message", () => {
  const { completed, facts } = runScenario("plan_conversion_threw");
  assert.notEqual(completed.status, 0);
  assert.deepEqual(facts.codes, [BROWSER_FAILURE.PATH_CONVERSION]);
  assert.equal(String(facts.reason).includes("/tmp/secret-path"), false);
});

// ---------------------------------------------------------------------------
// LR10 — the production runner composition
// ---------------------------------------------------------------------------

test("LR10: the runner drives the NATIVE context and never the control wrapper", () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  assert.match(runner, /context = browserHandle\?\.nativeContext/);
  assert.equal(
    /context = browserHandle\?\.context/.test(runner),
    false,
    "the runner may never receive the control wrapper",
  );
  // The TEST-ONLY seam exists so the production composition can be driven
  // with only the OS/CDP boundary doubled.
  assert.match(runner, /NAVIA_B5_TEST_BROWSER_ADAPTERS/);
});

test("LR10: the runner removes only THIS source's browser scratch child in its finally path", () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  assert.match(runner, /removeScratchChild\(/);
  assert.match(runner, /browser_scratch_cleanup_failed/);
  // The BATCH root belongs to the preparation: a source runner may never
  // remove it.
  assert.equal(/removeScratchBatch\(/.test(runner), false);
});
