// The OFFICIAL CANDIDATE FLOW of the B-6 acceptance harness.
//
// ONE owner of the order of the external actions of a candidate:
//
//   1. the execution closure and the product dependencies are SEALED;
//   2. the OFFICIAL browser scratch BATCH is created (six predeclared source
//      children and one preflight child);
//   3. the PRODUCTION preflight runs with the prepared environment and the
//      PREFLIGHT child, and its receipt is validated and persisted;
//   4. the SEQUENCER is launched from the sealed snapshot and AWAITED;
//   5. the batch root is CLOSED.
//
// The order is the security property: a defect in the scratch, in the
// dependencies or in the preflight stops the batch BEFORE the authorization
// is consumed or Chrome starts. H-PREVIEW separately admits its single
// Cookie read before dispatching this preflight.

import { PREFLIGHT_FACT_RECEIVER_CHECKS, PREFLIGHT_FACT_SENDER_CHECKS,
  servePreviewCookieInput, withoutCookieFileInputs } from "./owned_session.mjs";
//
// The batch root is closed on EVERY exit path: the normal exit, the
// prepare-only exit, a dependency failure, a preflight failure, a spawn
// failure, a signal and an unexpected exception. A cleanup failure is
// TERMINAL and is STRONGER than the preceding terminal state: the
// disposition is `failed`, the code is `B6_BROWSER_SCRATCH_CLEANUP_FAILED`,
// the exit is non-zero and the cleanup evidence is retained.
//
// Every step is INJECTABLE, so the offline suite drives the PRODUCTION
// composition with the external boundaries doubled and with every external
// counter at zero.

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { performance } from "node:perf_hooks";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "./registry.mjs";

import {
  BROWSER_SCRATCH_CHILD_ENV,
  BROWSER_SCRATCH_ENV,
  BROWSER_SCRATCH_FAILURE,
  exactKeySet,
  removeScratchBatch,
} from "./browser_scratch.mjs";
import { cleanupDurationBucket } from "./stage_a_diagnostics.mjs";
import {
  browserTransportAuthorityDefects,
  publicBrowserTransportAuthority,
} from "./browser_launch.mjs";
import {
  candidateEnvironment,
  launchSequencerFromSnapshot,
  prepareCandidate,
} from "./candidate_prepare.mjs";

/** The stable codes of the official flow. */
export const CANDIDATE_FLOW_FAILURE = Object.freeze({
  PREPARE: "B6_CANDIDATE_PREPARE_FAILED",
  PREFLIGHT: "B6_CANDIDATE_PREFLIGHT_FAILED",
  PREFLIGHT_RECEIPT: "B6_CANDIDATE_PREFLIGHT_RECEIPT_INVALID",
  SPAWN: "B6_CANDIDATE_SEQUENCER_SPAWN_FAILED",
  SEQUENCER: "B6_CANDIDATE_SEQUENCER_FAILED",
  CLEANUP: BROWSER_SCRATCH_FAILURE.CLEANUP,
});

/** The EXACT key set of the browser scratch facts of a preflight receipt. */
export const PREFLIGHT_SCRATCH_KEYS = Object.freeze(["bound", "removed", "cleanupOk"]);

const PREVIEW_PREFLIGHT_SCOPE_KEYS = ["runId", "planSha256", "registrySha256", "sources"];
const PREVIEW_PREFLIGHT_SCOPE_REQUEST = "hpreview-preflight-scope-request";
const PREVIEW_PREFLIGHT_SCOPE_RESPONSE = "hpreview-preflight-scope-response";
const SCOPE_PARENT_FACTS = Object.freeze(["not_observed", "invalid_request", "guard_refused",
  "guard_error", "sent", "send_failed"]);
const SCOPE_CHILD_FACTS = Object.freeze(["not_observed", "precondition_failed", "accepted",
  "response_rejected", "ipc_disconnected", "ipc_timeout", "request_send_failed", "cancelled"]);

export function validPreviewScopeHandshake(value) {
  return exactKeySet(value, ["parent", "child", "scopeCheck"])
    && SCOPE_PARENT_FACTS.includes(value.parent)
    && ["passed", "failed", "not_observed"].includes(value.scopeCheck)
    && previewScopeChildAgrees(value.child, value.scopeCheck);
}

function previewScopeChildAgrees(outcome, check) {
  return outcome === "not_observed" || (SCOPE_CHILD_FACTS.includes(outcome)
    && (outcome === "accepted" ? check === "passed" : check === "failed"));
}

function scopeCheckOutcome(receipt) {
  if (!Array.isArray(receipt?.checks)) return "not_observed";
  const checks = receipt.checks.filter(check => check?.id === "metadata.previewScope");
  if (checks.length !== 1) return "not_observed";
  return checks[0].ok === true ? "passed" : checks[0].ok === false ? "failed" : "not_observed";
}

export function validPreviewPreflightScope(scope, { runId, planSha256, registrySha256 } = {}) {
  return exactKeySet(scope, PREVIEW_PREFLIGHT_SCOPE_KEYS)
    && typeof runId === "string" && /^gc-b6b-\d{8}T\d{6}Z$/.test(runId) && scope.runId === runId
    && typeof planSha256 === "string" && /^[a-f0-9]{64}$/.test(planSha256) && scope.planSha256 === planSha256
    && registrySha256 === ACTIVE_REGISTRY_SHA256 && scope.registrySha256 === registrySha256
    && Array.isArray(scope.sources) && scope.sources.length === 2
    && [0, 1].every(index => {
      const row = scope.sources[index];
      return exactKeySet(row, ["order", "bvid"])
        && row.order === FROZEN_SIX[index + 4].order && row.bvid === FROZEN_SIX[index + 4].bvid;
    });
}

export function receivePreviewPreflightScope(expected, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve({ scope: null, outcome: "cancelled" });
    if (!process.connected) return resolve({ scope: null, outcome: "ipc_disconnected" });
    let settled = false;
    const finish = (outcome, scope = null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      process.off("message", receive);
      process.off("disconnect", disconnect);
      signal?.removeEventListener("abort", cancel);
      resolve({ scope, outcome });
    };
    const disconnect = () => finish("ipc_disconnected");
    const cancel = () => finish("cancelled");
    const receive = (message) => {
      if (exactKeySet(message, ["type", "scope"]) && message.type === PREVIEW_PREFLIGHT_SCOPE_RESPONSE
          && validPreviewPreflightScope(message.scope, expected)) finish("accepted", message.scope);
      else finish("response_rejected");
    };
    const timer = setTimeout(() => finish("ipc_timeout"), 5000);
    process.once("message", receive);
    process.once("disconnect", disconnect);
    signal?.addEventListener("abort", cancel, { once: true });
    try {
      process.send({ type: PREVIEW_PREFLIGHT_SCOPE_REQUEST, runId: expected.runId },
        error => { if (error) finish("request_send_failed"); });
    } catch { finish("request_send_failed"); }
  });
}

/**
 * The ZERO-ACTION counters of a preflight receipt.
 *
 * Every one of them must be zero: the preflight proves the prerequisites
 * of the batch and it performs no external action of its own.
 */
export const PREFLIGHT_ZERO_ACTIONS = Object.freeze([
  "chromeLaunchCount",
  "visibleWindowCount",
  "runtimeMediaWorkCount",
  "providerCallCount",
  "downloadCount",
  "importCount",
  "mediaTaskCount",
  "cookieInjectionCount",
  "audioOutputCount",
  "tabCaptureCount",
  "focusEventCount",
  "realSourceCompletionCount",
]);

/**
 * The startup deadline of the sequencer.
 *
 * The deadline covers the SPAWN only: once the child is spawned, its own
 * runtime decides how long the batch runs.
 */
export const SEQUENCER_STARTUP_DEADLINE_MS = 90_000;

/**
 * The CATCHABLE stop signals of the official flow.
 *
 * A stop is an ADMINISTRATIVE interruption: it never becomes a product
 * failure code and it never invents a new vocabulary.  It retains the
 * observed signal name and the phase it interrupted, and the phase keeps
 * its EXISTING negative code.
 */
export const CANDIDATE_FLOW_STOP_SIGNALS = Object.freeze(["SIGINT", "SIGTERM", "SIGHUP"]);

/**
 * The EXISTING negative code of every phase the stop can interrupt.
 *
 * The vocabulary is NOT extended: the stop names the phase that could not
 * complete and that phase keeps its own code.
 */
const STOP_FAILURE_BY_PHASE = Object.freeze({
  start: CANDIDATE_FLOW_FAILURE.PREPARE,
  prepare: CANDIDATE_FLOW_FAILURE.PREPARE,
  preflight: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
  sequencer: CANDIDATE_FLOW_FAILURE.SEQUENCER,
  closeout: CANDIDATE_FLOW_FAILURE.SEQUENCER,
});

/**
 * Spawn the PRODUCTION preflight with the prepared environment and the
 * PREFLIGHT child.
 *
 * The preflight is the SEALED snapshot's own script: the child harness
 * executes the sealed bytes. Its evidence root is INSIDE the private root,
 * so nothing it writes can reach the public evidence tree.
 */
export function spawnProductionPreflight({
  snapshotRoot,
  environment = process.env,
  evidenceRoot,
  childId = "preflight",
  scriptPath = null,
  nodeExecutable = process.execPath,
  onChild = null,
  beforeSpawn = null,
  previewCookieInput = null,
} = {}) {
  const script = scriptPath
    ?? path.join(path.resolve(snapshotRoot), "scripts/stage_b_b5_3/production_preflight.mjs");
  const scope = previewCookieInput?.preflightScope;
  const productionScript = !scriptPath || (fs.existsSync(script) && path.basename(fs.realpathSync(script)) === "production_preflight.mjs");
  if ((scope !== undefined || (previewCookieInput && productionScript))
      && (!validPreviewPreflightScope(scope, {
        runId: previewCookieInput.runId, planSha256: scope?.planSha256,
        registrySha256: environment.NAVIA_B6_REGISTRY_SHA256,
      }) || environment.NAVIA_B6_RUN_ID !== scope?.runId)) {
    return { ok: false, dispatchRefused: true, code: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
      exitCode: null, receipt: null, receiptPath: null };
  }
  if (!fs.existsSync(script)) {
    return {
      ok: false,
      dispatchRefused: true,
      code: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
      exitCode: null,
      receipt: null,
      receiptPath: null,
      reason: "the production preflight script is absent from the sealed snapshot",
    };
  }
  fs.mkdirSync(path.resolve(evidenceRoot), { recursive: true, mode: 0o700 });
  const childEnvironment = {
    ...(previewCookieInput ? withoutCookieFileInputs(environment) : environment),
  };
  if (environment[BROWSER_SCRATCH_ENV]) {
    childEnvironment[BROWSER_SCRATCH_CHILD_ENV] = childId;
  } else {
    delete childEnvironment[BROWSER_SCRATCH_CHILD_ENV];
  }
  return new Promise((resolve) => {
    if (beforeSpawn && beforeSpawn() !== true) {
      resolve({ ok: false, dispatchRefused: true, exitCode: null, receipt: null,
        code: CANDIDATE_FLOW_FAILURE.PREFLIGHT });
      return;
    }
    const facts = previewCookieInput ? previewCookieInput.prepare() : null;
    const prepareFactsGuard = previewCookieInput?.prepareFactsGuard;
    let factsGuard = beforeSpawn;
    if (facts && prepareFactsGuard) {
      try { factsGuard = prepareFactsGuard(); }
      catch { factsGuard = null; }
    }
    if (previewCookieInput && (!facts || (prepareFactsGuard
      ? typeof factsGuard !== "function" : beforeSpawn?.() !== true))) {
      resolve({ ok: false, dispatchRefused: true, exitCode: null, receipt: null,
        code: CANDIDATE_FLOW_FAILURE.PREFLIGHT });
      return;
    }
    const args = [script, `--evidence-root=${path.resolve(evidenceRoot)}`];
    if (previewCookieInput) args.push("--preview-cookie-facts=1");
    if (scope) args.push(`--preview-plan-sha256=${scope.planSha256}`);
    const child = spawn(nodeExecutable, args, {
      cwd: path.resolve(snapshotRoot),
      env: childEnvironment,
      stdio: previewCookieInput ? ["ignore", "pipe", "pipe", "ipc"] : ["ignore", "pipe", "pipe"],
    });
    let previewFactsSender = null;
    const serveCookie = () => servePreviewCookieInput(child, {
      runId: previewCookieInput.runId, phase: "preflight", take: () => facts,
      maySend: () => factsGuard?.() === true,
      onOutcome: outcome => {
        previewFactsSender = outcome;
        previewCookieInput.onFactsClosed?.();
      },
    });
    let previewScopeParent = "not_observed";
    const rejectScope = outcome => {
      previewScopeParent = outcome;
      if (child.connected) { try { child.disconnect(); } catch { /* No fallback. */ } }
    };
    if (scope) {
      child.once("message", (message) => {
        if (!exactKeySet(message, ["type", "runId"]) || message.type !== PREVIEW_PREFLIGHT_SCOPE_REQUEST
            || message.runId !== scope.runId) return rejectScope("invalid_request");
        try {
          if (factsGuard?.() !== true) return rejectScope("guard_refused");
        } catch { return rejectScope("guard_error"); }
        serveCookie();
        try {
          child.send({ type: PREVIEW_PREFLIGHT_SCOPE_RESPONSE, scope }, error => {
            if (error) rejectScope("send_failed");
            else previewScopeParent = "sent";
          });
        } catch { rejectScope("send_failed"); }
      });
    } else if (previewCookieInput) serveCookie();
    // The ACTIVE OWNED CHILD identity: the owner of the flow retains it, so
    // a stop can terminate the child that is really running.
    const acquired = Number.isInteger(child.pid) && child.pid > 0;
    if (acquired && typeof onChild === "function") {
      try { onChild(child); } catch { /* the owner keeps no active child */ }
    }
    let stdout = "";
    let settled = false;
    const settle = (facts) => {
      if (settled) return;
      settled = true;
      resolve(facts);
    };
    child.stdout?.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr?.on("data", () => { /* the preflight's stderr is never published */ });
    child.on("error", () => {
      // A signal-delivery error on a spawned child is not a spawn failure.
      // Keep waiting for its exit or for the owning controller's deadline.
      if (acquired) return;
      settle({
        ok: false,
        dispatchRefused: true,
        code: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
        exitCode: null,
        receipt: null,
        receiptPath: null,
        reason: "the production preflight could not be started",
      });
    });
    child.on("exit", (code, signal) => {
      const receiptPath = path.join(path.resolve(evidenceRoot), "production-preflight-receipt.json");
      let receipt = null;
      let receiptState = "present";
      try {
        receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
      } catch (error) {
        receiptState = error?.code === "ENOENT" ? "missing" : "invalid";
      }
      settle({
        childExitObserved: true,
        ok: code === 0 && Boolean(receipt),
        code: code === 0 ? null : CANDIDATE_FLOW_FAILURE.PREFLIGHT,
        exitCode: code,
        exitSignal: signal,
        receiptState,
        receipt,
        receiptPath,
        ...(scope ? { previewScopeParent } : {}),
        ...(previewFactsSender === null ? {} : { previewFactsSender }),
        reason: code === 0 ? null : "the production preflight did not exit zero",
      });
    });
  });
}

const PREFLIGHT_CHILD_CHECK_IDS = Object.freeze([
  "budget.disk", "budget.execution", "budget.memory", "chrome.browserScratch",
  "chrome.browserScratchAuthority", "chrome.browserScratchChild", "chrome.browserScratchCleanup",
  "chrome.browserTransportAuthority", "chrome.configuredExecutable", "chrome.executable",
  "chrome.extensionBundle", "chrome.freeCdpPort", "chrome.freshProfile", "chrome.launchExecutable",
  "chrome.launchPlan", "chrome.launchTransport", "chrome.noNativeHostPrompt", "chrome.preflightFixture",
  "chrome.pregrantedFixture", "cleanup.handlers", "cleanup.ownedRoots", "cleanup.rootPlacement", "cookie.fileReadable",
  "cookie.requiredNames", "dependencies.digests", "dependencies.parity", "dependencies.resolved",
  "dependencies.senseVoice", "dependencies.toolPaths", "dependencies.toolsVerified", "dependencies.verified",
  "metadata.binding", "metadata.notPaywalled", "metadata.previewScope", "preflight.stopped",
  "preflight.unhandled", "provider.bootstrap", "provider.endpointClass", "provider.selectedId",
  "provider.single", "registry.digest", "registry.order", "registry.reserveProhibition", "runtime.freePort",
  "runtime.freshDatabase", "runtime.freshRoots", "runtime.freshTaskRoot", "runtime.healthy",
  "runtime.namespace", "runtime.session", "runtime.shutdown", "runtime.start", "runtime.stopped",
  "runtime.testDoubled",
  ...Object.values(PREFLIGHT_FACT_RECEIVER_CHECKS),
]);
export const PREFLIGHT_PUBLIC_CHECK_IDS = Object.freeze([
  ...PREFLIGHT_CHILD_CHECK_IDS,
  ...Object.values(PREFLIGHT_FACT_SENDER_CHECKS),
]);
export const PREFLIGHT_PUBLIC_SIGNALS = Object.freeze(["SIGHUP", "SIGINT", "SIGTERM", "SIGKILL", "SIGABRT", "SIGSEGV"]);
export const PREFLIGHT_PUBLIC_PHASES = Object.freeze(["scratch-authority", "prerequisites"]);

export function projectPreflightFailure(preflight, registrySha256) {
  const receipt = preflight?.receipt;
  let receiptStatus = receipt == null && !["invalid", "present"].includes(preflight?.receiptState) ? "missing" : "invalid";
  let phase = null;
  let failedCheckIds = [];
  if (receipt?.schemaVersion === "v3-5.10-b5-production-preflight/v1"
      && receipt.activeRegistrySha256 === registrySha256 && registrySha256 === ACTIVE_REGISTRY_SHA256
      && PREFLIGHT_PUBLIC_PHASES.includes(receipt.phase) && receipt.passed === false
      && Array.isArray(receipt.checks) && Array.isArray(receipt.failedChecks)) {
    const ids = receipt.checks.map(check => check?.id);
    const failed = receipt.checks.filter(check => check?.ok === false).map(check => check.id);
    if (new Set(ids).size === ids.length && ids.every(id => PREFLIGHT_CHILD_CHECK_IDS.includes(id))
        && receipt.checks.every(check => typeof check.ok === "boolean") && failed.length > 0
        && failed.length === receipt.failedChecks.length
        && failed.every((id, index) => id === receipt.failedChecks[index])) {
      receiptStatus = "failed_checks";
      phase = receipt.phase;
      failedCheckIds = failed;
    }
  }
  const exitCode = Number.isInteger(preflight?.exitCode) && preflight.exitCode >= 0 && preflight.exitCode <= 255
    ? preflight.exitCode : null;
  const exitSignal = PREFLIGHT_PUBLIC_SIGNALS.includes(preflight?.exitSignal) ? preflight.exitSignal : null;
  const childExitObserved = preflight?.childExitObserved === true && ((exitCode !== null) !== (exitSignal !== null));
  if (childExitObserved && receiptStatus === "failed_checks"
      && failedCheckIds.some(id => Object.values(PREFLIGHT_FACT_RECEIVER_CHECKS).includes(id))
      && Object.hasOwn(PREFLIGHT_FACT_SENDER_CHECKS, preflight?.previewFactsSender)) {
    const senderId = PREFLIGHT_FACT_SENDER_CHECKS[preflight.previewFactsSender];
    if (!failedCheckIds.includes(senderId)) failedCheckIds = [...failedCheckIds, senderId];
  }
  const handshake = Object.hasOwn(preflight ?? {}, "previewScopeParent")
    || (receiptStatus === "failed_checks" && Object.hasOwn(receipt, "previewScopeChild"))
    || failedCheckIds.includes("metadata.previewScope");
  const scopeCheck = receiptStatus === "failed_checks" && childExitObserved ? scopeCheckOutcome(receipt) : "not_observed";
  const scopeHandshake = {
    parent: SCOPE_PARENT_FACTS.includes(preflight?.previewScopeParent) ? preflight.previewScopeParent : "not_observed",
    child: scopeCheck !== "not_observed" && previewScopeChildAgrees(receipt.previewScopeChild, scopeCheck)
      ? receipt.previewScopeChild : "not_observed",
    scopeCheck,
  };
  return { receiptStatus, phase, failedCheckIds, childExitObserved,
    exitCode: childExitObserved ? exitCode : null, exitSignal: childExitObserved ? exitSignal : null,
    ...(handshake ? { scopeHandshake } : {}) };
}

/**
 * Validate the preflight receipt and project the SAFE facts.
 *
 * The validator is INDEPENDENT: it requires the exact browser scratch
 * receipt shape with a BOUND child that was REMOVED and whose cleanup was
 * OK. A receipt that carries a failed cleanup is never green, even when
 * every other check passed.
 *
 * The projection carries counts, enums, booleans and digests only: never a
 * path, a Cookie, a key or a Provider identity beyond the frozen id.
 */
export function validatePreflightReceipt({ receipt, previewScopeParent } = {}) {
  const codes = [];
  if (!receipt || typeof receipt !== "object") {
    return { ok: false, codes: [CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT], projection: null };
  }
  if (receipt.passed !== true) {
    codes.push(CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT);
  }
  const actions = receipt.actions ?? null;
  if (!actions || typeof actions !== "object") {
    codes.push(CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT);
  } else {
    for (const key of PREFLIGHT_ZERO_ACTIONS) {
      if (Number(actions[key]) !== 0) {
        codes.push(CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT);
        break;
      }
    }
  }
  const browserAuthority = receipt.browserTransportAuthority ?? null;
  const browserAuthorityVerdict = browserTransportAuthorityDefects(browserAuthority);
  if (!browserAuthorityVerdict.ok) {
    codes.push(CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT);
  }
  // The browser scratch facts are conditional on the sealed transport
  // authority: Windows CDP requires a bound and removed child; Linux
  // Playwright requires no child and still requires a successful no-op
  // cleanup fact.
  const scratch = receipt.browserScratchChild ?? null;
  if (!scratch || !exactKeySet(scratch, PREFLIGHT_SCRATCH_KEYS)) {
    codes.push(CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT);
  } else if (browserAuthority?.scratchRequired === true
    ? (scratch.bound !== true || scratch.removed !== true || scratch.cleanupOk !== true)
    : (scratch.bound !== false || scratch.removed !== true || scratch.cleanupOk !== true)) {
    codes.push(CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT);
  }
  const projection = {
    schemaVersion: "v3-5.10-b6-preflight-receipt/v1",
    passed: receipt.passed === true,
    failedCheckIds: Array.isArray(receipt.failedChecks) ? receipt.failedChecks.map(String) : [],
    checkIds: Array.isArray(receipt.checks)
      ? receipt.checks.map((check) => String(check?.id ?? "")).filter(Boolean)
      : [],
    actions: actions ?? null,
    browserLaunch: receipt.browserLaunch ?? null,
    browserTransportAuthority: browserAuthorityVerdict.ok
      ? publicBrowserTransportAuthority(browserAuthority)
      : null,
    browserScratchChild: scratch,
    failureCode: typeof receipt.failureCode === "string" ? receipt.failureCode : null,
    dependencySchemaVersion: receipt.dependencies?.schemaVersion ?? null,
    activeRegistrySha256: receipt.activeRegistrySha256 ?? null,
    frozenSixCount: Array.isArray(receipt.frozenSix) ? receipt.frozenSix.length : 0,
    ...(Object.hasOwn(receipt, "previewScopeChild") || previewScopeParent !== undefined ? {
      scopeHandshake: {
        parent: SCOPE_PARENT_FACTS.includes(previewScopeParent) ? previewScopeParent : "not_observed",
        child: scopeCheckOutcome(receipt) === "passed"
          && receipt.previewScopeChild === "accepted" ? "accepted" : "not_observed",
        scopeCheck: scopeCheckOutcome(receipt),
      },
    } : {}),
  };
  return { ok: codes.length === 0, codes, projection };
}

/**
 * The SETTLE-ONCE owner of a ChildProcess.
 *
 * The `error`, `exit`, `signal` and the startup timeout of the child are
 * ONE state machine: the first fact wins and every later fact is ignored.
 * The `error` listener is attached in the same turn as the spawn, so a real
 * asynchronous spawn failure never becomes an unhandled event.
 */
export function settleChildProcess({
  child,
  startupDeadlineMs = SEQUENCER_STARTUP_DEADLINE_MS,
  terminalDeadlineMs = null,
  terminalDeadlineAtMonotonicMs = null,
  requestStop = null,
  onSpawn = null,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    let terminalTimer = null;
    let timeoutFired = false;
    let didSpawn = false;
    let childError = null;
    const settle = (facts) => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (terminalTimer) {
        clearTimeout(terminalTimer);
        terminalTimer = null;
      }
      child.removeListener("error", onError);
      child.removeListener("spawn", onSpawnEvent);
      child.removeListener("exit", onExit);
      resolve(facts);
    };
    const onError = (error) => {
      childError = typeof error?.name === "string" ? error.name : "Error";
      // A post-spawn error can mean a signal/write operation failed while the
      // child is still alive. Keep owning it until the real exit event.
      if (!didSpawn && !Number.isInteger(child.pid)) {
        settle({
          code: null,
          signal: null,
          spawnError: true,
          spawnFailed: true,
          exitObserved: false,
          timedOut: false,
          errorName: childError,
        });
      }
    };
    const onSpawnEvent = () => {
      didSpawn = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (typeof onSpawn === "function") onSpawn();
    };
    const onExit = (code, signal) => {
      settle({
        code: typeof code === "number" ? code : null,
        signal: typeof signal === "string" ? signal : null,
        spawnError: childError !== null,
        spawnFailed: false,
        exitObserved: true,
        timedOut: timeoutFired,
        errorName: childError,
      });
    };
    child.once("error", onError);
    child.once("spawn", onSpawnEvent);
    child.once("exit", onExit);
    timer = setTimeout(() => {
      // The startup deadline: the child is terminated and its ACTUAL close
      // is AWAITED.  The flow never deletes the owned resources while the
      // child may still hold them, and the timeout stays a negative fact.
      timeoutFired = true;
      if (typeof requestStop === "function") {
        Promise.resolve(requestStop("sequencer_startup_deadline")).catch(() => {});
      } else {
        try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
      }
    }, startupDeadlineMs);
    const terminalAt = typeof terminalDeadlineAtMonotonicMs === "function"
      ? terminalDeadlineAtMonotonicMs() : terminalDeadlineAtMonotonicMs;
    const remainingTerminalMs = Number.isFinite(terminalAt)
      ? Math.max(1, Math.floor(terminalAt - performance.now())) : terminalDeadlineMs;
    if (Number.isSafeInteger(remainingTerminalMs) && remainingTerminalMs > 0) {
      terminalTimer = setTimeout(() => {
        // The operation owner already sent any permitted TERM/KILL. If the
        // OS still has not reported exit, settle only as an unconfirmed
        // negative and retain all resources that might still be in use.
        try { child.unref?.(); } catch { /* preserve the negative terminal */ }
        settle({
          code: null,
          signal: null,
          spawnError: childError !== null,
          spawnFailed: false,
          exitObserved: false,
          terminalUnconfirmed: true,
          timedOut: true,
          errorName: childError,
        });
      }, remainingTerminalMs);
    }
  });
}

/**
 * Run the OFFICIAL candidate flow.
 *
 * @returns {Promise<object>} the facts of the flow: the steps, the exit code
 *   and the cleanup verdict.
 */
export async function runOfficialCandidateFlow({
  repoRoot,
  toolRoot = null,
  privateRoot,
  evidenceRoot,
  stageRoot = null,
  runId = null,
  sources = [],
  registrySha256 = null,
  registryPath = null,
  reserves = [],
  environment = process.env,
  prepareOnly = false,
  prepare = null,
  runPreflight = null,
  beforePreflight = null,
  onPreflightCustody = null,
  provePreflightPhaseClosed = null,
  beforeBatchRemoval = null,
  launchSequencer = null,
  closeBatch = null,
  onPrepared = null,
  onChild = null,
  onStep = null,
  startupDeadlineMs = SEQUENCER_STARTUP_DEADLINE_MS,
  terminalDeadlineMs = null,
  terminalDeadlineAtMonotonicMs = null,
  stopActiveChild = null,
  onActiveChild = null,
  resourceAbortReason = null,
  applyAcl = null,
  inspectAcl = null,
  nodeExecutable = null,
} = {}) {
  const steps = [];
  const record = (step, ok, codes = []) => {
    const entry = { step, ok: Boolean(ok), codes: [...codes] };
    steps.push(entry);
    if (typeof onStep === "function") onStep(entry);
    return entry;
  };

  const closeBatchRoot = closeBatch ?? ((batch) => removeScratchBatch({ batch }));
  let batch = null;
  let batchClosed = false;
  let sequencerChild = null;
  let signalReceived = null;
  let unexpectedError = null;
  // The CUSTODY of the preflight: an owned Runtime whose terminal was NOT
  // observed may still hold the batch resources and the parent flow never
  // erases that custody through an unconditional batch removal.
  let retainedCustodyReason = null;
  const signalHandlers = [];

  // The STOP OWNER of the flow.
  //
  // The stop handling is registered BEFORE the preparation and BEFORE the
  // preflight: a signal that arrives during the preparation, during the
  // preflight or during the sequencer is LATCHED and never lost.  The
  // callback only LATCHES and forwards the signal to the ACTIVE OWNED
  // CHILD: it never throws, never exits and never starts a second state
  // machine.
  const stopState = { observed: false, signal: null, phase: null, count: 0 };
  let currentPhase = "start";
  let activeChild = null;
  const setActiveChild = (child) => {
    activeChild = child ?? null;
    if (typeof onActiveChild === "function") onActiveChild(activeChild);
  };
  const stopFacts = () => ({
    stopSignal: stopState.signal,
    stoppedAt: stopState.phase,
  });
  for (const signal of CANDIDATE_FLOW_STOP_SIGNALS) {
    const handler = () => {
      stopState.count += 1;
      if (!stopState.observed) {
        stopState.observed = true;
        stopState.signal = signal;
        stopState.phase = currentPhase;
        signalReceived = signal;
        // The stop is forwarded IDEMPOTENTLY: the FIRST cause owns the
        // termination of the active child.
        if (activeChild && typeof stopActiveChild === "function") {
          Promise.resolve(stopActiveChild({ child: activeChild, signal, reason: "parent_signal" })).catch(() => {});
        } else {
          try { activeChild?.kill(signal); } catch { /* the child is already gone */ }
        }
      }
    };
    signalHandlers.push({ signal, handler });
    process.on(signal, handler);
  }

  const closeBatchOnce = async () => {
    if (!batch || batchClosed) {
      return { ok: true, removed: true, reason: null, code: null };
    }
    batchClosed = true;
    if (beforeBatchRemoval && beforeBatchRemoval() !== true) {
      retainedCustodyReason ??= "batch disposal deadline reached";
    }
    if (retainedCustodyReason) {
      // The CUSTODY is RETAINED: the owned Runtime of the preflight did not
      // reach an observed terminal and the batch resources may still be in
      // use.  The removal is a NEGATIVE fact and it never erases them.
      record("batch-closeout", false, [CANDIDATE_FLOW_FAILURE.CLEANUP]);
      return {
        ok: false,
        removed: false,
        reason: retainedCustodyReason,
        code: CANDIDATE_FLOW_FAILURE.CLEANUP,
        batchScratchBucket: cleanupDurationBucket(0),
        batchScratchRunId: runId ?? null,
      };
    }
    // GC-B6M: the BATCH-SCRATCH cleanup bucket. It is an allowlisted enum:
    // no path, no argv, no stderr and no process name is ever recorded.
    const started = Date.now();
    const removal = closeBatchRoot(batch);
    const withinDisposalBound = !beforeBatchRemoval || beforeBatchRemoval() === true;
    const ok = removal?.ok === true && withinDisposalBound;
    const verdict = {
      ok,
      removed: removal?.removed === true,
      reason: withinDisposalBound ? removal?.reason ?? null : "batch removal finished after disposal deadline",
      code: ok ? null : CANDIDATE_FLOW_FAILURE.CLEANUP,
      // GC-B6M: the BATCH-SCRATCH phase is measured by its OWNER, the
      // official candidate flow, and it is bound to the run. A source runner
      // never claims it.
      batchScratchBucket: cleanupDurationBucket(Date.now() - started),
      batchScratchRunId: runId ?? null,
    };
    record("batch-closeout", verdict.ok, verdict.ok ? [] : [CANDIDATE_FLOW_FAILURE.CLEANUP]);
    return verdict;
  };

  try {
    // --- 1. the SEALED candidate ---------------------------------------
    currentPhase = "prepare";
    const prepared = (prepare ?? prepareCandidate)({
      repoRoot,
      toolRoot,
      privateRoot,
      runId,
      sources,
      registrySha256,
      environment,
      applyAcl,
      inspectAcl,
    });
    if (!prepared?.ok) {
      record("prepare", false, prepared?.codes ?? [CANDIDATE_FLOW_FAILURE.PREPARE]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: null,
        cleanup,
        batch: null,
        stopReason: "candidate_prepare_failed",
        // GC-B6O: the CAUSAL code of the preparation failure. A closure or a
        // probe refusal keeps its own stable code: it is never flattened
        // into a generic preparation code.
        failureCode: prepared?.codes?.[0] ?? CANDIDATE_FLOW_FAILURE.PREPARE,
      };
    }
    batch = prepared.batch ?? null;
    record("prepare", true);

    // The candidate lock is written HERE: after the seal and before the
    // preflight, so it is bound before any external action.
    if (typeof onPrepared === "function") {
      try {
        onPrepared({ prepared, batch });
      } catch (error) {
        record("prepared-hook", false, [CANDIDATE_FLOW_FAILURE.PREPARE]);
        const cleanup = await closeBatchOnce();
        return {
          ok: false,
          exitCode: 1,
          steps,
          prepared,
          preflightReceipt: null,
          cleanup,
          batch,
          stopReason: "candidate_prepared_hook_failed",
          failureCode: CANDIDATE_FLOW_FAILURE.PREPARE,
        };
      }
    }

    // A stop that arrived during the preparation NEVER reaches the
    // preflight: the batch is closed and the candidate stops here.
    if (stopState.observed) {
      record("preflight", false, [STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.PREFLIGHT]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: null,
        cleanup,
        batch,
        stopReason: `stopped_by_${stopState.signal}_before_preflight`,
        failureCode: STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.PREFLIGHT,
        ...stopFacts(),
      };
    }

    const abortBeforePreflight = typeof resourceAbortReason === "function" ? resourceAbortReason() : null;
    if (typeof abortBeforePreflight === "string" && abortBeforePreflight) {
      record("preflight", false, [CANDIDATE_FLOW_FAILURE.PREFLIGHT]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: null,
        cleanup,
        batch,
        stopReason: "operation_resource_guard_before_preflight",
        resourceAbortReason: abortBeforePreflight,
        failureCode: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
      };
    }

    // The candidate environment: the sealed snapshot, the durable state, the
    // BATCH binding and the EXACT run and registry authority. The CHILD is
    // bound per process.
    const candidateEnv = candidateEnvironment({
      environment,
      repoRoot,
      toolRoot: toolRoot ?? repoRoot,
      snapshotRoot: prepared.snapshotRoot,
      manifestPath: prepared.manifestPath,
      privateRoot,
      stageRoot,
      dependencies: prepared.dependencies,
      dependencyFile: prepared.dependencyFile,
      browserAuthority: prepared.browserAuthority,
      batch,
      runId,
      registrySha256,
    });

    // --- 2. the PRODUCTION preflight, BEFORE the authorization ----------
    // The preflight receives the PREPARED environment, the EXACT run and
    // registry authority and the PREFLIGHT child: the child id is injected
    // HERE, so no seam can forget it.
    currentPhase = "preflight";
    if (beforePreflight && beforePreflight() !== true) {
      record("preflight", false, [CANDIDATE_FLOW_FAILURE.PREFLIGHT]);
      const cleanup = await closeBatchOnce();
      return { ok: false, exitCode: 1, steps, prepared, batch, cleanup, preflightReceipt: null,
        preflightFailure: projectPreflightFailure(null, registrySha256),
        stopReason: "preflight_dispatch_not_admitted", failureCode: CANDIDATE_FLOW_FAILURE.PREFLIGHT };
    }
    const preflightEnvironment = {
      ...candidateEnv,
      [BROWSER_SCRATCH_CHILD_ENV]: "preflight",
    };
    if (onPreflightCustody) {
      retainedCustodyReason = "dispatched preflight custody is not yet proved";
      onPreflightCustody("dispatched");
    }
    const preflightResult = (runPreflight ?? spawnProductionPreflight)({
      snapshotRoot: prepared.snapshotRoot,
      environment: preflightEnvironment,
      evidenceRoot: path.join(path.resolve(privateRoot), "production-preflight"),
      childId: "preflight",
      beforeSpawn: beforePreflight,
      // The ACTIVE OWNED CHILD identity: a stop terminates the preflight
      // that is really running and the flow AWAITS its actual terminal.
      onChild: (child) => setActiveChild(child),
    });
    const preflight = await preflightResult;
    const preflightFailure = projectPreflightFailure(preflight, registrySha256);
    const preflightNeverStarted = preflight?.dispatchRefused === true && !activeChild;
    setActiveChild(null);
    // The ACTUAL terminal of the owned Runtime is inspected BEFORE every
    // branch of the flow and before any destructive cleanup.  A MISSING
    // receipt or a MISSING terminal is NOT proof that no process was
    // acquired: the custody of a possibly used resource is retained and
    // the sequencer is forbidden.
    const preflightRuntimeTerminal = preflight?.receipt?.runtimeTerminal ?? null;
    const phaseClosureProved = provePreflightPhaseClosed?.() === true;
    const runtimeExitProved = preflightRuntimeTerminal?.observed === true
      && preflightRuntimeTerminal?.spawned === true
      && (Number.isInteger(preflightRuntimeTerminal?.exitCode)
        || typeof preflightRuntimeTerminal?.signal === "string" && Boolean(preflightRuntimeTerminal.signal));
    const runtimeNeverStartedProved = phaseClosureProved
      && preflightRuntimeTerminal?.observed === false && preflightRuntimeTerminal?.spawned === false
      && preflightRuntimeTerminal.exitCode === null && preflightRuntimeTerminal.signal === null;
    const preflightCustodyRetained = !preflightNeverStarted && (!preflight?.receipt
      || !preflightRuntimeTerminal
      || (!onPreflightCustody && preflightRuntimeTerminal.observed !== true)
      || Boolean(onPreflightCustody && (!(runtimeExitProved || runtimeNeverStartedProved) || preflight.childExitObserved !== true
        || preflight.receipt.activeRegistrySha256 !== registrySha256
        || Boolean(provePreflightPhaseClosed && !phaseClosureProved))));
    if (preflightCustodyRetained) {
      retainedCustodyReason = "the owned Runtime of the preflight did not reach an observed terminal: the batch custody is retained";
    } else if (onPreflightCustody) {
      onPreflightCustody(preflightNeverStarted ? "not_dispatched" : "terminal_proved");
      retainedCustodyReason = null;
    }
    if (stopState.observed) {
      record("preflight", false, [STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.PREFLIGHT]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: null,
        cleanup,
        batch,
        stopReason: `stopped_by_${stopState.signal}_during_preflight`,
        preflightFailure,
        failureCode: STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.PREFLIGHT,
        ...stopFacts(),
      };
    }

    const receiptVerdict = validatePreflightReceipt(preflight ?? {});
    const abortBeforeSequencer = typeof resourceAbortReason === "function" ? resourceAbortReason() : null;
    if (typeof abortBeforeSequencer === "string" && abortBeforeSequencer) {
      const guardedFailure = !preflight?.ok ? CANDIDATE_FLOW_FAILURE.PREFLIGHT
        : !receiptVerdict.ok ? CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT : CANDIDATE_FLOW_FAILURE.SEQUENCER;
      record(guardedFailure === CANDIDATE_FLOW_FAILURE.SEQUENCER ? "sequencer" : "preflight", false, [guardedFailure]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: guardedFailure === CANDIDATE_FLOW_FAILURE.SEQUENCER ? receiptVerdict.projection : null,
        cleanup,
        batch,
        stopReason: "operation_resource_guard_before_sequencer",
        resourceAbortReason: abortBeforeSequencer,
        ...(guardedFailure === CANDIDATE_FLOW_FAILURE.SEQUENCER ? {} : { preflightFailure }),
        failureCode: guardedFailure,
      };
    }
    if (!preflight?.ok) {
      record("preflight", false, [CANDIDATE_FLOW_FAILURE.PREFLIGHT]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: null,
        cleanup,
        batch,
        stopReason: "production_preflight_failed",
        preflightFailure,
        failureCode: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
      };
    }
    if (!receiptVerdict.ok) {
      record("preflight-receipt", false, receiptVerdict.codes);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        stopReason: "production_preflight_receipt_invalid",
        preflightFailure,
        failureCode: CANDIDATE_FLOW_FAILURE.PREFLIGHT_RECEIPT,
      };
    }
    record("preflight", true);
    record("preflight-receipt", true);

    if (prepareOnly) {
      // The prepare-only path: the candidate is sealed, the scratch is
      // created, the preflight is green and the batch root is closed. The
      // sequencer never runs, so no authorization is ever consumed.
      const cleanup = await closeBatchOnce();
      return {
        ok: cleanup.ok,
        exitCode: cleanup.ok ? 0 : 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        stopReason: cleanup.ok ? "prepare_only" : "batch_cleanup_failed",
        failureCode: cleanup.ok ? null : CANDIDATE_FLOW_FAILURE.CLEANUP,
      };
    }

    // A stop that arrived during the preflight NEVER launches the
    // sequencer: no authorization is consumed and no source runs.
    if (stopState.observed) {
      record("sequencer", false, [STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.SEQUENCER]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        stopReason: `stopped_by_${stopState.signal}_before_sequencer`,
        failureCode: STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.SEQUENCER,
        ...stopFacts(),
      };
    }
    // An UNKNOWN terminal of the owned Runtime of the preflight FORBIDS the
    // sequencer: the flow never manufactures a clean state.
    if (preflightCustodyRetained) {
      record("sequencer", false, [CANDIDATE_FLOW_FAILURE.PREFLIGHT]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        stopReason: "preflight_runtime_terminal_unknown",
        failureCode: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
      };
    }

    // --- 3. the SEQUENCER, AWAITED -------------------------------------
    currentPhase = "sequencer";
    let supervisedSequencerChild = null;
    const registerSequencerChild = (child) => {
      if (!child || supervisedSequencerChild === child) return;
      supervisedSequencerChild = child;
      setActiveChild(child);
      if (typeof onChild === "function") onChild(child);
    };
    const abortAtSequencerBoundary = typeof resourceAbortReason === "function" ? resourceAbortReason() : null;
    if (typeof abortAtSequencerBoundary === "string" && abortAtSequencerBoundary) {
      record("sequencer", false, [CANDIDATE_FLOW_FAILURE.SEQUENCER]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        stopReason: "operation_resource_guard_at_sequencer_boundary",
        resourceAbortReason: abortAtSequencerBoundary,
        failureCode: CANDIDATE_FLOW_FAILURE.SEQUENCER,
      };
    }
    const launched = (launchSequencer ?? launchSequencerFromSnapshot)({
      snapshotRoot: prepared.snapshotRoot,
      environment: candidateEnv,
      args: [`--run-id=${runId}`, `--evidence-root=${path.resolve(evidenceRoot)}`],
      stdio: "inherit",
      nodeExecutable,
      onChild: registerSequencerChild,
    });
    if (!launched?.ok || !launched.child) {
      record("sequencer", false, [CANDIDATE_FLOW_FAILURE.SPAWN]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        stopReason: "sequencer_spawn_failed",
        failureCode: CANDIDATE_FLOW_FAILURE.SPAWN,
      };
    }
    sequencerChild = launched.child;
    registerSequencerChild(sequencerChild);
    // The SETTLE-ONCE owner: the spawn error, the exit, the signal and the
    // startup timeout of the child are ONE state machine.
    const sequencerExit = await settleChildProcess({
      child: sequencerChild,
      startupDeadlineMs,
      terminalDeadlineMs,
      terminalDeadlineAtMonotonicMs,
      requestStop: typeof stopActiveChild === "function"
        ? reason => stopActiveChild({ child: sequencerChild, signal: "SIGTERM", reason }) : null,
    });
    setActiveChild(null);
    if (sequencerExit.terminalUnconfirmed
        || (!sequencerExit.exitObserved && !sequencerExit.spawnFailed)) {
      retainedCustodyReason = "the sequencer process exit was not observed before the bounded terminal deadline: scratch custody is retained";
      record("sequencer", false, [CANDIDATE_FLOW_FAILURE.CLEANUP]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        sequencerExit,
        signalReceived,
        stopReason: "sequencer_terminal_unconfirmed",
        failureCode: CANDIDATE_FLOW_FAILURE.CLEANUP,
        ...stopFacts(),
      };
    }
    if (sequencerExit.spawnFailed || sequencerExit.spawnError || sequencerExit.timedOut) {
      record("sequencer", false, [CANDIDATE_FLOW_FAILURE.SPAWN]);
      const cleanup = await closeBatchOnce();
      return {
        ok: false,
        exitCode: 1,
        steps,
        prepared,
        preflightReceipt: receiptVerdict.projection,
        cleanup,
        batch,
        sequencerExit,
        signalReceived,
        stopReason: sequencerExit.timedOut
          ? "sequencer_startup_timeout"
          : "sequencer_spawn_failed",
        failureCode: CANDIDATE_FLOW_FAILURE.SPAWN,
      };
    }
    if (stopState.observed) {
      // The sequencer step is NOT green when it was stopped: the step
      // reflects the administrative interruption.
      record("sequencer", false, [STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.SEQUENCER]);
    } else {
      record("sequencer", true);
    }

    // --- 4. the batch closeout -----------------------------------------
    currentPhase = "closeout";
    const cleanup = await closeBatchOnce();
    const sequencerOk = sequencerExit.code === 0 && !signalReceived;
    const stopped = stopState.observed;
    return {
      ok: cleanup.ok && sequencerOk,
      exitCode: cleanup.ok ? (sequencerOk ? 0 : 1) : 1,
      steps,
      prepared,
      preflightReceipt: receiptVerdict.projection,
      cleanup,
      batch,
      sequencerExit,
      signalReceived,
      stopReason: cleanup.ok
        ? (sequencerOk ? "sequencer_completed" : (stopped ? `stopped_by_${stopState.signal}_during_sequencer` : "sequencer_failed"))
        : "batch_cleanup_failed",
      failureCode: cleanup.ok
        ? (sequencerOk ? null : (stopped
          ? (STOP_FAILURE_BY_PHASE[stopState.phase] ?? CANDIDATE_FLOW_FAILURE.SEQUENCER)
          : CANDIDATE_FLOW_FAILURE.SEQUENCER))
        : CANDIDATE_FLOW_FAILURE.CLEANUP,
      ...stopFacts(),
    };
  } catch (error) {
    // An UNEXPECTED exception still retains a cleanup receipt, and a
    // cleanup failure is STRONGER than the preceding terminal state.
    unexpectedError = {
      name: typeof error?.name === "string" ? error.name : "Error",
      message: typeof error?.message === "string" ? error.message.slice(0, 200) : "",
    };
    if (onPreflightCustody && activeChild) {
      retainedCustodyReason = "active child terminal is unconfirmed after flow failure";
      try { await stopActiveChild?.({ child: activeChild, signal: "SIGTERM", reason: "flow_exception" }); } catch { /* retain */ }
    }
    const cleanup = await closeBatchOnce();
    return {
      ok: false,
      exitCode: 1,
      steps,
      prepared: null,
      preflightReceipt: null,
      cleanup,
      batch,
      stopReason: cleanup.ok ? "unexpected_failure" : "batch_cleanup_failed",
      failureCode: cleanup.ok ? CANDIDATE_FLOW_FAILURE.PREPARE : CANDIDATE_FLOW_FAILURE.CLEANUP,
      unexpectedError,
      ...stopFacts(),
    };
  } finally {
    for (const { signal, handler } of signalHandlers) {
      process.removeListener(signal, handler);
    }
    // The batch root is closed on EVERY exit path, including an unexpected
    // failure of the flow itself.
    if (batch && !batchClosed) {
      await closeBatchOnce();
    }
  }
}
