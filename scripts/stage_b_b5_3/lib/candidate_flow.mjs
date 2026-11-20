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
// is consumed, before a Cookie is read, before a Chrome starts, before a
// Runtime starts and before a Provider is called.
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
} = {}) {
  const script = scriptPath
    ?? path.join(path.resolve(snapshotRoot), "scripts/stage_b_b5_3/production_preflight.mjs");
  if (!fs.existsSync(script)) {
    return {
      ok: false,
      code: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
      exitCode: null,
      receipt: null,
      receiptPath: null,
      reason: "the production preflight script is absent from the sealed snapshot",
    };
  }
  fs.mkdirSync(path.resolve(evidenceRoot), { recursive: true, mode: 0o700 });
  const childEnvironment = {
    ...environment,
  };
  if (environment[BROWSER_SCRATCH_ENV]) {
    childEnvironment[BROWSER_SCRATCH_CHILD_ENV] = childId;
  } else {
    delete childEnvironment[BROWSER_SCRATCH_CHILD_ENV];
  }
  return new Promise((resolve) => {
    const child = spawn(nodeExecutable, [script, `--evidence-root=${path.resolve(evidenceRoot)}`], {
      cwd: path.resolve(snapshotRoot),
      env: childEnvironment,
      stdio: ["ignore", "pipe", "pipe"],
    });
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
      settle({
        ok: false,
        code: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
        exitCode: null,
        receipt: null,
        receiptPath: null,
        reason: "the production preflight could not be started",
      });
    });
    child.on("exit", (code) => {
      const receiptPath = path.join(path.resolve(evidenceRoot), "production-preflight-receipt.json");
      let receipt = null;
      try {
        receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
      } catch { /* the receipt is absent: the validation refuses it */ }
      settle({
        ok: code === 0 && Boolean(receipt),
        code: code === 0 ? null : CANDIDATE_FLOW_FAILURE.PREFLIGHT,
        exitCode: code,
        receipt,
        receiptPath,
        reason: code === 0 ? null : "the production preflight did not exit zero",
      });
    });
  });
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
export function validatePreflightReceipt({ receipt } = {}) {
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
  onSpawn = null,
} = {}) {
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const settle = (facts) => {
      if (settled) return;
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      resolve(facts);
    };
    child.once("error", (error) => {
      settle({
        code: null,
        signal: null,
        spawnError: true,
        spawnFailed: true,
        timedOut: false,
        errorName: typeof error?.name === "string" ? error.name : "Error",
      });
    });
    child.once("spawn", () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      if (typeof onSpawn === "function") onSpawn();
    });
    child.once("exit", (code, signal) => {
      settle({
        code: typeof code === "number" ? code : null,
        signal: typeof signal === "string" ? signal : null,
        spawnError: false,
        spawnFailed: false,
        timedOut: false,
        errorName: null,
      });
    });
    timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
      settle({
        code: null,
        signal: "SIGKILL",
        spawnError: false,
        spawnFailed: false,
        timedOut: true,
        errorName: null,
      });
    }, startupDeadlineMs);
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
  launchSequencer = null,
  closeBatch = null,
  onPrepared = null,
  onStep = null,
  startupDeadlineMs = SEQUENCER_STARTUP_DEADLINE_MS,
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
  const signalHandlers = [];

  const closeBatchOnce = async () => {
    if (!batch || batchClosed) {
      return { ok: true, removed: true, reason: null, code: null };
    }
    batchClosed = true;
    // GC-B6M: the BATCH-SCRATCH cleanup bucket. It is an allowlisted enum:
    // no path, no argv, no stderr and no process name is ever recorded.
    const started = Date.now();
    const removal = closeBatchRoot(batch);
    const verdict = {
      ok: removal?.ok === true,
      removed: removal?.removed === true,
      reason: removal?.reason ?? null,
      code: removal?.ok === true ? null : CANDIDATE_FLOW_FAILURE.CLEANUP,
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
    const preflightEnvironment = {
      ...candidateEnv,
      [BROWSER_SCRATCH_CHILD_ENV]: "preflight",
    };
    const preflightResult = (runPreflight ?? spawnProductionPreflight)({
      snapshotRoot: prepared.snapshotRoot,
      environment: preflightEnvironment,
      evidenceRoot: path.join(path.resolve(privateRoot), "production-preflight"),
      childId: "preflight",
    });
    const preflight = await preflightResult;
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
        failureCode: CANDIDATE_FLOW_FAILURE.PREFLIGHT,
      };
    }
    const receiptVerdict = validatePreflightReceipt({ receipt: preflight.receipt });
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

    // --- 3. the SEQUENCER, AWAITED -------------------------------------
    const launched = (launchSequencer ?? launchSequencerFromSnapshot)({
      snapshotRoot: prepared.snapshotRoot,
      environment: candidateEnv,
      args: [`--run-id=${runId}`, `--evidence-root=${path.resolve(evidenceRoot)}`],
      stdio: "inherit",
      nodeExecutable,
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
    for (const signal of ["SIGINT", "SIGTERM"]) {
      const handler = () => {
        signalReceived = signal;
        try { sequencerChild?.kill(signal); } catch { /* the child is already gone */ }
      };
      signalHandlers.push({ signal, handler });
      process.on(signal, handler);
    }
    // The SETTLE-ONCE owner: the spawn error, the exit, the signal and the
    // startup timeout of the child are ONE state machine.
    const sequencerExit = await settleChildProcess({
      child: sequencerChild,
      startupDeadlineMs,
    });
    if (sequencerExit.spawnFailed || sequencerExit.timedOut) {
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
    record("sequencer", true);

    // --- 4. the batch closeout -----------------------------------------
    const cleanup = await closeBatchOnce();
    const sequencerOk = sequencerExit.code === 0 && !signalReceived;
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
        ? (sequencerOk ? "sequencer_completed" : "sequencer_failed")
        : "batch_cleanup_failed",
      failureCode: cleanup.ok
        ? (sequencerOk ? null : CANDIDATE_FLOW_FAILURE.SEQUENCER)
        : CANDIDATE_FLOW_FAILURE.CLEANUP,
    };
  } catch (error) {
    // An UNEXPECTED exception still retains a cleanup receipt, and a
    // cleanup failure is STRONGER than the preceding terminal state.
    unexpectedError = {
      name: typeof error?.name === "string" ? error.name : "Error",
      message: typeof error?.message === "string" ? error.message.slice(0, 200) : "",
    };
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
