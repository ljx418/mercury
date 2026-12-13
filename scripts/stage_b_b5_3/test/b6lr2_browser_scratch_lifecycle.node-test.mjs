// GC-B6L-R2 — the browser-scratch LIFECYCLE corrective matrix.
//
// The eight required groups:
//
//   S1  the six-source lifecycle: six distinct children, the exact sibling
//       and batch survival until their owner closes them;
//   S2  the batch closeout matrix: prepare-only, dependency failure,
//       preflight failure, spawn failure, signal, source failure, sequencer
//       failure and success;
//   S3  the real path-adapter boundary: PowerShell receives a canonical
//       drive path, never a WSL path and never a UNC path, and the current
//       "null" principal reproduction is refused;
//   S4  the ACL, reparse, marker, run/order/BVID, reuse and sibling
//       mutations;
//   S5  the official prepare composition: the production preflight runs
//       after the scratch creation and before the authorization, with every
//       external counter at zero;
//   S6  the launch plan against an EXTANT fixture path;
//   S7  the terminal cleanup failure: an otherwise successful row becomes
//       `failed` and exits non-zero;
//   S8  the existing production-composition regressions: there is still
//       exactly ONE owner of every browser-plane rule.
//
// No Chrome, no Cookie, no Runtime media work, no Provider, no download, no
// real BVID, no review and no authorization is created or consumed.

import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  BROWSER_SCRATCH_CHILD_ENV,
  BROWSER_SCRATCH_ENV,
  BROWSER_SCRATCH_FAILURE,
  BROWSER_SCRATCH_IDENTITY_ENV,
  BROWSER_SCRATCH_KIND,
  beginScratchChildConsumption,
  browserScratchBindingFromEnvironment,
  browserScratchChildId,
  completeScratchChildConsumption,
  createBrowserScratchBatch,
  defaultAclInspector,
  describeScratchChild,
  removeScratchBatch,
  removeScratchChild,
  resolveScratchBaseRoot,
  scratchCleanupDisposition,
  validateScratchAcl,
  verifyScratchChild,
} from "../lib/browser_scratch.mjs";
import {
  BROWSER_FAILURE,
  resolveBrowserLaunchPlan,
  resolveBrowserTransportAuthority,
} from "../lib/browser_launch.mjs";
import { runOfficialCandidateFlow, settleChildProcess, spawnProductionPreflight,
  validatePreflightReceipt } from "../lib/candidate_flow.mjs";
import { createOwnedPreviewPreflight, previewRootRemovalAllowed,
  startOperationDiskReserveWatchdog } from "../bounded_human_preview_operation.mjs";
import { launchSequencerFromSnapshot } from "../lib/candidate_prepare.mjs";
import { buildPregrantedFixture, inspectPregrantedManifest } from "../lib/extension_fixture.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import {
  SCRATCH_TEST_USER,
  scratchAclFacts,
  scratchAccessEntries,
} from "./_fixtures/b6lr3_scratch_facts.mjs";
import {
  isCanonicalWindowsDrivePath,
  toWindowsPath,
} from "../../../apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const harnessDir = path.join(repoRoot, "scripts/stage_b_b5_3");
const runnerPath = path.join(harnessDir, "run_one_bvid.mjs");
const flowScenarioPath = path.join(__dirname, "_fixtures", "b6lr2_flow_scenario.mjs");
const scratchAdaptersPath = path.join(__dirname, "_fixtures", "b6lr2_scratch_adapters.mjs");
const browserScratchPath = path.join(harnessDir, "lib", "browser_scratch.mjs");

const SIX = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const ACL_FACTS = Object.freeze(scratchAclFacts());
const SYNTHETIC_ADAPTER = (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`;

/** The batch of a case: a fresh, dedicated base under a temp root. */
function makeBatch({
  sources = SIX,
  runId = "b6lr2-run",
  registrySha256 = ACTIVE_REGISTRY_SHA256,
  baseRoot = null,
  aclFacts = ACL_FACTS,
  applyAcl = () => true,
  randomSuffix = null,
} = {}) {
  const base = baseRoot ?? makeTempRoot("navia-b6lr2-batch-");
  const created = createBrowserScratchBatch({
    runId,
    registrySha256,
    sources,
    baseRoot: base,
    platform: "linux",
    mountDetector: () => true,
    toWindowsPath: SYNTHETIC_ADAPTER,
    applyAcl,
    inspectAcl: () => ({ ...aclFacts }),
    randomSuffix,
  });
  return { ...created, base };
}

/** The environment that binds ONE child of a batch. */
function childEnvironment(batch, childId) {
  return {
    [BROWSER_SCRATCH_ENV]: batch.root,
    [BROWSER_SCRATCH_IDENTITY_ENV]: batch.pathDigest,
    [BROWSER_SCRATCH_CHILD_ENV]: childId,
  };
}

/** The descriptor of a child of a batch, as a source runner builds it. */
function childDescriptor(batch, childId, { order = null, bvid = null } = {}) {
  return {
    ...describeScratchChild({ batchRoot: batch.root, childId }),
    kind: order === null ? BROWSER_SCRATCH_KIND.PREFLIGHT : BROWSER_SCRATCH_KIND.SOURCE,
    order,
    bvid,
  };
}

// ---------------------------------------------------------------------------
// S1 — the six-source lifecycle
// ---------------------------------------------------------------------------

test("S1: the batch owns EXACTLY six source children and one preflight child", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const sourceChildren = Object.values(batch.children).filter((child) => child.kind === "source");
  const preflightChildren = Object.values(batch.children).filter((child) => child.kind === "preflight");
  assert.equal(sourceChildren.length, 6);
  assert.equal(preflightChildren.length, 1);
  assert.equal(batch.childIds.length, 7);
  assert.equal(new Set(sourceChildren.map((child) => child.root)).size, 6, "every child owns a distinct directory");
  // Every child is bound to its run, its registry, its order and its BVID.
  for (const source of SIX) {
    const childId = browserScratchChildId({ kind: "source", order: source.order, bvid: source.bvid });
    const child = batch.children[childId];
    assert.ok(child, `the child of ${source.order}/${source.bvid} must be declared`);
    assert.equal(child.order, source.order);
    assert.equal(child.bvid, source.bvid);
    const marker = JSON.parse(fs.readFileSync(child.markerPath, "utf8"));
    assert.equal(marker.runId, "b6lr2-run");
    assert.equal(marker.registrySha256, ACTIVE_REGISTRY_SHA256);
    assert.equal(marker.order, source.order);
    assert.equal(marker.bvid, source.bvid);
  }
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("S1: a source runner removes ONLY its own child and every sibling survives", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const removed = [];
  for (const source of SIX) {
    const childId = browserScratchChildId({ kind: "source", order: source.order, bvid: source.bvid });
    const binding = browserScratchBindingFromEnvironment({
      environment: childEnvironment(batch, childId),
    });
    assert.ok(binding.ok, `the binding of ${childId} must succeed: ${binding.reason}`);
    const child = childDescriptor(batch, childId, { order: source.order, bvid: source.bvid });
    const verdict = verifyScratchChild({
      child,
      expected: {
        runId: "b6lr2-run",
        registrySha256: ACTIVE_REGISTRY_SHA256,
        order: source.order,
        bvid: source.bvid,
      },
      inspectAcl: () => ({ ...ACL_FACTS }),
      toWindowsPath: SYNTHETIC_ADAPTER,
    });
    assert.ok(verdict.ok, `the child of ${source.order} must verify: ${verdict.reason}`);
    // The private browser state of THIS source.
    fs.writeFileSync(path.join(child.profileDir, "private-state"), "owned");
    // The PRODUCTION source closeout: the lifecycle transition happens
    // BEFORE the removal and the completion only after the absence is
    // proved.
    const begun = beginScratchChildConsumption({
      batchRoot: batch.root,
      childId,
      runId: "b6lr2-run",
      registrySha256: ACTIVE_REGISTRY_SHA256,
    });
    assert.ok(begun.ok, `the consumption of ${childId} must begin: ${begun.reason}`);
    const removal = removeScratchChild({ child });
    assert.ok(removal.ok, "the owned child must be removed");
    assert.equal(fs.existsSync(child.root), false, "the own child is gone");
    const completed = completeScratchChildConsumption({
      batchRoot: batch.root,
      childId,
      runId: "b6lr2-run",
      registrySha256: ACTIVE_REGISTRY_SHA256,
      removed: true,
    });
    assert.ok(completed.ok, `the consumption of ${childId} must complete: ${completed.reason}`);
    removed.push(childId);
    // Every sibling that still owns its state and the batch root survive
    // until their own owner closes them.
    for (const other of Object.values(batch.children)) {
      if (other.childId === childId || removed.includes(other.childId)) continue;
      assert.equal(
        fs.existsSync(other.root),
        true,
        `the sibling ${other.childId} may never be removed by another source`,
      );
    }
    assert.equal(fs.existsSync(batch.root), true, "the batch root belongs to the preparation");
  }
  assert.equal(removed.length, 6);
  // The preflight child survives every source.
  assert.equal(fs.existsSync(batch.children.preflight.root), true);
  // The preparation closes the batch root.
  const close = removeScratchBatch({ batch });
  assert.ok(close.ok);
  assert.equal(fs.existsSync(batch.root), false, "the batch root is closed by its owner");
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("S1: the base of the batch is explicit and dedicated, never a drive root", () => {
  const base = resolveScratchBaseRoot({
    environment: {},
    repositoryRoot: "/mnt/c/workSpace/navia",
  });
  assert.equal(base, path.join("/mnt/c/workSpace/navia", ".navia", "owned-browser-scratch"));
  const configured = resolveScratchBaseRoot({
    environment: { NAVIA_B6_BROWSER_SCRATCH_BASE: "/mnt/c/explicit-base" },
    repositoryRoot: "/mnt/c/workSpace/navia",
  });
  assert.equal(configured, "/mnt/c/explicit-base");
});

// ---------------------------------------------------------------------------
// S2 — the batch closeout matrix
// ---------------------------------------------------------------------------

/** A valid preflight receipt: green and with every external counter at zero. */
function greenReceipt() {
  const browserAuthority = resolveBrowserTransportAuthority({
    environment: { NAVIA_BROWSER_EXECUTABLE: "/mnt/c/synthetic/chrome.exe" },
    platform: "linux",
  }).authority;
  const actions = {
    chromeLaunchCount: 0,
    visibleWindowCount: 0,
    runtimeMediaWorkCount: 0,
    providerCallCount: 0,
    downloadCount: 0,
    importCount: 0,
    mediaTaskCount: 0,
    cookieInjectionCount: 0,
    audioOutputCount: 0,
    tabCaptureCount: 0,
    focusEventCount: 0,
    realSourceCompletionCount: 0,
  };
  return {
    schemaVersion: "v3-5.10-b5-production-preflight/v1",
    passed: true,
    failedChecks: [],
    checks: [{ id: "chrome.launchPlan", ok: true }],
    browserTransportAuthority: browserAuthority,
    browserScratchChild: { bound: true, removed: true, cleanupOk: true },
    // Modeled OS boundary: this unit receipt represents a reaped Runtime.
    runtimeTerminal: { observed: true, exitCode: 0, signal: null, spawned: true },
    actions,
    browserLaunch: { transportClass: "windows_cdp" },
    dependencies: { schemaVersion: "v3-5.10-b6-candidate-dependencies/v1", identities: {} },
    activeRegistrySha256: ACTIVE_REGISTRY_SHA256,
    frozenSix: SIX.map((entry) => entry.bvid),
  };
}

/** The flow of a case: the real closeout, the doubled boundaries. */
async function runFlow({
  prepareOnly = false,
  prepareFails = false,
  preparedHookFails = false,
  preflightFails = false,
  preflightReceiptMissing = false,
  runtimeTerminalMissing = false,
  receiptFails = false,
  spawnFails = false,
  sequencerExit = 0,
  terminalDeadlineMs = null,
  sequencerNeverExits = false,
  sequencerNeverSpawns = false,
  startupDeadlineMs = undefined,
  stopActiveChild = null,
  cleanupFails = false,
} = {}) {
  const created = makeBatch();
  const events = [];
  const flow = await runOfficialCandidateFlow({
    repoRoot: harnessDir,
    toolRoot: harnessDir,
    privateRoot: created.base,
    evidenceRoot: path.join(created.base, "evidence"),
    stageRoot: path.join(created.base, "stage"),
    runId: "b6lr2-flow",
    sources: SIX,
    environment: { PATH: process.env.PATH ?? "" },
    prepareOnly,
    terminalDeadlineMs,
    startupDeadlineMs,
    stopActiveChild,
    prepare: () => {
      events.push("prepare");
      if (prepareFails) return { ok: false, codes: ["B6_CANDIDATE_PREPARE_FAILED"], batch: null };
      return {
        ok: true,
        codes: [],
        snapshotRoot: path.join(created.base, "snapshot"),
        manifestPath: path.join(created.base, "execution-closure.manifest.json"),
        dependencies: null,
        dependencyFile: null,
        browserAuthority: greenReceipt().browserTransportAuthority,
        batch: created.batch,
      };
    },
    onPrepared: () => {
      events.push("prepared-hook");
      if (preparedHookFails) throw new Error("the prepared hook failed");
    },
    runPreflight: async () => {
      events.push("preflight");
      if (preflightReceiptMissing) return { ok: false, receipt: null };
      if (preflightFails) return {
        ok: false,
        code: "B6_CANDIDATE_PREFLIGHT_FAILED",
        receipt: { ...greenReceipt(), passed: false },
      };
      const receipt = receiptFails ? { ...greenReceipt(), passed: false } : greenReceipt();
      if (runtimeTerminalMissing) delete receipt.runtimeTerminal;
      return {
        ok: true,
        code: null,
        exitCode: 0,
        receipt,
      };
    },
    launchSequencer: () => {
      events.push("sequencer");
      if (spawnFails) return { ok: false, child: null };
      if (sequencerNeverExits) {
        const child = new EventEmitter();
        child.pid = 987654;
        child.killedSignals = [];
        child.kill = signal => { child.killedSignals.push(signal); return true; };
        child.unref = () => {};
        if (!sequencerNeverSpawns) setImmediate(() => child.emit("spawn"));
        return { ok: true, child };
      }
      const child = spawn(process.execPath, ["-e", `process.exit(${sequencerExit})`], { stdio: "ignore" });
      return { ok: true, child };
    },
    closeBatch: cleanupFails
      ? () => ({ ok: false, removed: false, reason: "the injected cleanup failure" })
      : undefined,
  });
  return {
    flow,
    events,
    batch: created.batch,
    batchRootPresent: fs.existsSync(created.batch.root),
    base: created.base,
  };
}

test("S2: an unobserved runner terminal returns bounded no-go and retains scratch", async () => {
  const result = await runFlow({ terminalDeadlineMs: 30, sequencerNeverExits: true });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "sequencer_terminal_unconfirmed");
  assert.equal(result.flow.sequencerExit.exitObserved, false);
  assert.equal(result.flow.cleanup.ok, false);
  assert.equal(result.flow.cleanup.removed, false);
  assert.equal(result.batchRootPresent, true, "possibly occupied scratch must be retained");
  removeScratchBatch({ batch: result.batch });
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: startup timeout delegates termination to the shared stop owner", async () => {
  const requests = [];
  const result = await runFlow({ terminalDeadlineMs: 100, sequencerNeverExits: true, sequencerNeverSpawns: true,
    startupDeadlineMs: 10,
    stopActiveChild: ({ child, reason }) => {
      requests.push(reason);
      child.signalCode = "SIGTERM";
      child.emit("exit", null, "SIGTERM");
    } });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "sequencer_startup_timeout");
  assert.deepEqual(requests, ["sequencer_startup_deadline"]);
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: the prepare-only path closes the batch and exits zero", async () => {
  const result = await runFlow({ prepareOnly: true });
  assert.equal(result.flow.exitCode, 0);
  assert.equal(result.flow.cleanup.ok, true);
  assert.equal(result.batchRootPresent, false, "the batch root is closed on the prepare-only path");
  assert.equal(result.events.includes("sequencer"), false, "no sequencer runs in prepare-only mode");
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: a preparation failure stops with the batch closed and a non-zero exit", async () => {
  const result = await runFlow({ prepareFails: true });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "candidate_prepare_failed");
  assert.equal(result.events.includes("preflight"), false, "the preflight may never run after a failed preparation");
  assert.equal(result.events.includes("sequencer"), false, "the sequencer may never run after a failed preparation");
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: a dependency failure stops before the preflight and before the authorization", async () => {
  const result = await runFlow({ preparedHookFails: true });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "candidate_prepared_hook_failed");
  assert.equal(result.events.includes("preflight"), false);
  assert.equal(result.events.includes("sequencer"), false);
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: a preflight failure stops before the sequencer and closes the batch", async () => {
  const result = await runFlow({ preflightFails: true });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "production_preflight_failed");
  assert.equal(result.events.includes("sequencer"), false, "the authorization is never consumed");
  assert.equal(result.batchRootPresent, false, "the batch root is closed on the preflight failure");
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: an invalid preflight receipt stops the batch", async () => {
  const result = await runFlow({ receiptFails: true });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "production_preflight_receipt_invalid");
  assert.equal(result.events.includes("sequencer"), false);
  assert.equal(result.batchRootPresent, false);
  fs.rmSync(result.base, { recursive: true, force: true });
});

for (const missing of ["preflightReceiptMissing", "runtimeTerminalMissing"]) {
  test(`S2: ${missing} retains custody and never launches a sequencer`, async () => {
    const result = await runFlow({ [missing]: true });
    try {
      assert.notEqual(result.flow.exitCode, 0);
      assert.equal(result.flow.stopReason, missing === "preflightReceiptMissing"
        ? "production_preflight_failed" : "preflight_runtime_terminal_unknown");
      assert.equal(result.flow.cleanup.ok, false);
      assert.equal(result.flow.cleanup.removed, false);
      assert.equal(result.events.includes("sequencer"), false);
      assert.equal(result.batchRootPresent, true, "unknown custody forbids destructive closeout");
    } finally {
      // This injected boundary spawned no Runtime; only the fixture owner
      // may remove its exact root after preserving the flow's refusal facts.
      fs.rmSync(result.base, { recursive: true, force: true });
    }
  });
}

test("S2: a spawn failure stops the batch and closes the batch root", async () => {
  const result = await runFlow({ spawnFails: true });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "sequencer_spawn_failed");
  assert.equal(result.batchRootPresent, false, "the batch root is closed on the spawn failure");
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: a source failure closes the batch and leaves a non-zero exit", async () => {
  const result = await runFlow({ sequencerExit: 1 });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "sequencer_failed");
  assert.equal(result.batchRootPresent, false, "the batch root is closed after a failed source");
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: a sequencer failure closes the batch and leaves a non-zero exit", async () => {
  const result = await runFlow({ sequencerExit: 2 });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.batchRootPresent, false);
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: the successful path closes the batch and exits zero", async () => {
  const result = await runFlow({ sequencerExit: 0 });
  assert.equal(result.flow.exitCode, 0);
  assert.equal(result.flow.stopReason, "sequencer_completed");
  assert.equal(result.batchRootPresent, false, "the batch root is closed after the sequencer");
  assert.deepEqual(
    result.events.filter((event) => event === "prepare" || event === "preflight" || event === "sequencer"),
    ["prepare", "preflight", "sequencer"],
    "the order is the seal, the preflight and then the sequencer",
  );
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: a cleanup failure is TERMINAL: a non-zero exit and the canonical code", async () => {
  const result = await runFlow({ cleanupFails: true });
  assert.equal(result.flow.exitCode, 1);
  assert.equal(result.flow.stopReason, "batch_cleanup_failed");
  assert.equal(result.flow.cleanup.ok, false);
  assert.equal(result.flow.cleanup.code, BROWSER_SCRATCH_FAILURE.CLEANUP);
  fs.rmSync(result.base, { recursive: true, force: true });
});

test("S2: a signal closes the batch root and leaves a non-zero exit", async () => {
  const batchRoot = makeTempRoot("navia-b6lr2-signal-");
  const child = spawn(process.execPath, [flowScenarioPath, "signal", batchRoot], {
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let stdout = "";
  let readyResolve = null;
  const ready = new Promise((resolve) => { readyResolve = resolve; });
  child.stdout.on("data", (chunk) => {
    stdout += String(chunk);
    if (stdout.split("\n").includes("READY")) readyResolve();
  });
  // The CLOSE of the child is the finality record of its stdio: the exit
  // event may fire before the last stdout line is delivered, and the
  // actual code AND the actual signal are both part of the record.
  const closed = new Promise((resolve) => {
    child.on("close", (code, signal) => resolve({ code, signal }));
  });
  // The signal arrives while the sequencer child is alive.
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("the signal scenario did not become ready")),
      15_000,
    );
    ready.then(() => {
      clearTimeout(timer);
      resolve();
    }, reject);
  });
  child.kill("SIGTERM");
  const { code, signal } = await closed;
  // The final facts line is REQUIRED: a missing or a malformed line is
  // an EXPLICIT failure with a bounded private diagnostic and it is
  // never a parse error object, a default object or an absent fact.
  const line = String(stdout).trim().split("\n").filter(Boolean).pop() ?? "";
  let facts = null;
  try {
    facts = JSON.parse(line);
  } catch {
    facts = null;
  }
  assert.ok(
    facts && typeof facts === "object" && !Array.isArray(facts),
    `the final facts line is missing or malformed: ${String(line).slice(0, 400)}`,
  );
  // The scenario leaves the ACTUAL non-zero code and it is never killed
  // by a default signal: a signal death is a DIFFERENT failure.
  assert.equal(code, 1, "a signalled batch leaves the actual non-zero code");
  assert.equal(signal, null, "a signalled batch never dies by a default signal");
  assert.equal(facts.cleanupOk, true, "the batch root is closed on a signal");
  assert.equal(facts.batchRootPresent, false, "the batch root is absent after the signal");
  // The PRODUCTION ownership facts: the received signal and the actual
  // terminal facts of the owned sequencer child.
  assert.equal(facts.signalReceived, "SIGTERM", "the production flow received SIGTERM");
  const sequencerExit = facts.sequencerExit;
  assert.ok(
    sequencerExit && typeof sequencerExit === "object" && !Array.isArray(sequencerExit),
    "the actual sequencer exit facts are required",
  );
  assert.equal(sequencerExit.code, null, "the owned sequencer child died by the signal");
  assert.equal(sequencerExit.signal, "SIGTERM", "the owned sequencer child died by SIGTERM");
  assert.equal(sequencerExit.spawnFailed, false, "the owned sequencer child did not fail to spawn");
  assert.equal(sequencerExit.timedOut, false, "the owned sequencer child did not time out");
  // The PID is an OWNERSHIP record and never a liveness gate: a reused
  // PID is not a new failure and no process is ever swept by its PID, by
  // its name or by a prefix.
  assert.equal(
    Number.isInteger(facts.sequencerChildPid),
    true,
    "the owned child PID is an ownership record",
  );
  assert.ok(facts.sequencerChildPid > 0, "the owned child PID is a positive process identity");
  // The real events and the signal-driven refusal of the sequencer.
  assert.ok(Array.isArray(facts.events), "the real scenario events are required");
  assert.ok(facts.events.includes("sequencer"), "the sequencer step really ran");
  assert.equal(facts.exitCode, 1, "the flow reports the actual non-zero exit");
  assert.equal(facts.stopReason, "stopped_by_SIGTERM_during_sequencer", "the signal-driven sequencer refusal is retained");
  fs.rmSync(batchRoot, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// S3 — the real path-adapter boundary
// ---------------------------------------------------------------------------

test("S3: the REAL adapter converts a WSL drive path to a canonical drive path", () => {
  const converted = toWindowsPath("/mnt/c/workSpace/navia/.navia/owned-browser-scratch");
  assert.equal(converted.startsWith("C:/"), true, `the converted path must be a drive path: ${converted}`);
  assert.equal(isCanonicalWindowsDrivePath(converted), true);
  assert.equal(converted.includes("/mnt/"), false, "the WSL path never reaches the Windows host");
  assert.equal(converted.startsWith("//"), false, "a UNC path is never a canonical drive path");
});

test("S3: a WSL-native path converts to a UNC path and is refused", () => {
  const converted = toWindowsPath("/tmp/navia-b6lr2");
  assert.equal(isCanonicalWindowsDrivePath(converted), false, "a UNC path may never carry an owned scratch");
  assert.equal(isCanonicalWindowsDrivePath("/mnt/c/workSpace/navia"), false, "a WSL path is not a Windows path");
  assert.equal(isCanonicalWindowsDrivePath("null"), false, "a null-like value is no path");
  assert.equal(isCanonicalWindowsDrivePath(""), false);
});

test("S3: the scratch owner hands the Windows host the CONVERTED path", () => {
  const recorded = [];
  const base = path.join("/mnt/c/workSpace/navia/.navia", `owned-browser-scratch-test-${Date.now()}`);
  const created = createBrowserScratchBatch({
    runId: "b6lr2-real-path",
    registrySha256: ACTIVE_REGISTRY_SHA256,
    sources: SIX,
    baseRoot: base,
    platform: "linux",
    mountDetector: (value) => /^\/mnt\/[a-z]\//i.test(String(value)),
    // The REAL adapter and the REAL mount detection.
    toWindowsPath,
    applyAcl: () => true,
    inspectAcl: ({ root }) => {
      recorded.push(root);
      return { ...ACL_FACTS };
    },
  });
  try {
    assert.ok(created.ok, `the batch must be created: ${created.reason}`);
    assert.ok(recorded.length >= 1, "the ACL authority runs");
    for (const root of recorded) {
      assert.equal(isCanonicalWindowsDrivePath(root), true, `PowerShell received ${root}`);
      assert.equal(root.startsWith("/mnt"), false, "PowerShell never receives a WSL path");
      assert.equal(root.startsWith("//"), false, "PowerShell never receives a UNC path");
    }
  } finally {
    removeScratchBatch({ batch: created.batch });
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("S3: the default inspector refuses a WSL path, a UNC path and a null-like value", () => {
  // The refusals happen BEFORE any Windows process is started.
  assert.equal(defaultAclInspector({ root: "/mnt/c/workSpace/navia" }), null);
  assert.equal(defaultAclInspector({ root: "//wsl.localhost/Ubuntu/tmp/x" }), null);
  assert.equal(defaultAclInspector({ root: "null" }), null);
  assert.equal(defaultAclInspector({ root: "" }), null);
  assert.equal(defaultAclInspector({ root: undefined }), null);
  // The default inspector passes EXACTLY the converted root to PowerShell
  // THROUGH the ONE WSL-to-Windows bridge owner (GC-B6L-R6): the target is
  // declared in WSLENV, so the Windows host really receives it.
  const source = fs.readFileSync(browserScratchPath, "utf8");
  assert.match(source, /buildWindowsChildEnvironment\(\{ target: root \}\)/);
});

test("S3: the null principal of the current reproduction is refused", () => {
  const verdict = validateScratchAcl({
    ...scratchAclFacts(),
    access: [{
      principal: "null",
      type: "Allow",
      rights: "FullControl",
      inheritanceFlags: "ContainerInherit,ObjectInherit",
      propagationFlags: "None",
      isInherited: false,
    }],
  });
  assert.equal(verdict.ok, false, "the null-like principal of the reproduction must be refused");
  assert.equal(
    verdict.reasons.some((reason) => reason.includes("null-like")),
    true,
    `the refusal must name the null-like principal: ${verdict.reasons.join(",")}`,
  );
});

test("S3: a malformed, duplicated and unexpected principal is refused", () => {
  assert.equal(validateScratchAcl({ access: [], owner: SCRATCH_TEST_USER }).ok, false);
  assert.equal(validateScratchAcl({ access: null, owner: SCRATCH_TEST_USER }).ok, false);
  assert.equal(
    validateScratchAcl({
      ...scratchAclFacts(),
      access: [
        ...scratchAccessEntries(),
        scratchAccessEntries()[0],
      ],
    }).ok,
    false,
    "a duplicated principal is refused",
  );
  assert.equal(
    validateScratchAcl({
      ...scratchAclFacts(),
      access: [{
        principal: "Everyone",
        type: "Allow",
        rights: "FullControl",
        inheritanceFlags: "ContainerInherit,ObjectInherit",
        propagationFlags: "None",
        isInherited: false,
      }],
    }).ok,
    false,
    "an unexpected principal is refused",
  );
  assert.equal(
    validateScratchAcl(scratchAclFacts()).ok,
    true,
    "the current user and SYSTEM are the allowed principals",
  );
});

// ---------------------------------------------------------------------------
// S4 — the mutations
// ---------------------------------------------------------------------------

test("S4: an ACL drift and a reparse point are refused", () => {
  const drifted = makeBatch({
    aclFacts: scratchAclFacts({
      owner: "Everyone",
      access: [{
        principal: "Everyone",
        type: "Allow",
        rights: "FullControl",
        inheritanceFlags: "ContainerInherit,ObjectInherit",
        propagationFlags: "None",
        isInherited: false,
      }],
    }),
  });
  assert.equal(drifted.ok, false);
  assert.deepEqual(drifted.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
  fs.rmSync(drifted.base, { recursive: true, force: true });

  const reparse = makeBatch({
    aclFacts: scratchAclFacts({ reparse: true }),
  });
  assert.equal(reparse.ok, false);
  assert.deepEqual(reparse.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
  fs.rmSync(reparse.base, { recursive: true, force: true });
});

test("S4: a REUSED batch is refused", () => {
  const base = makeTempRoot("navia-b6lr2-reuse-");
  const created = makeBatch({ baseRoot: base, randomSuffix: "fixed" });
  assert.ok(created.ok, created.reason);
  const reused = makeBatch({ baseRoot: base, randomSuffix: "fixed" });
  assert.equal(reused.ok, false);
  assert.deepEqual(reused.codes, [BROWSER_SCRATCH_FAILURE.REUSED]);
  removeScratchBatch({ batch: created.batch });
  fs.rmSync(base, { recursive: true, force: true });
});

test("S4: a stale marker, a foreign run and a foreign registry are refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const child = childDescriptor(batch, childId, { order: SIX[0].order, bvid: SIX[0].bvid });
  const markerPath = child.markerPath;
  const original = fs.readFileSync(markerPath, "utf8");

  // A STALE marker.
  fs.writeFileSync(markerPath, JSON.stringify({ ...JSON.parse(original), schemaVersion: "v3-5.10-b6-browser-scratch/v1" }));
  const stale = verifyScratchChild({
    child,
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(stale.ok, false);
  assert.deepEqual(stale.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  // A FOREIGN run.
  fs.writeFileSync(markerPath, JSON.stringify({ ...JSON.parse(original), runId: "another-run" }));
  const foreignRun = verifyScratchChild({
    child,
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(foreignRun.ok, false);
  assert.deepEqual(foreignRun.codes, [BROWSER_SCRATCH_FAILURE.DRIFTED]);

  // A FOREIGN registry.
  fs.writeFileSync(markerPath, JSON.stringify({ ...JSON.parse(original), registrySha256: "another-registry" }));
  const foreignRegistry = verifyScratchChild({
    child,
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(foreignRegistry.ok, false);
  assert.deepEqual(foreignRegistry.codes, [BROWSER_SCRATCH_FAILURE.DRIFTED]);

  fs.writeFileSync(markerPath, original);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("S4: a WRONG order and a WRONG BVID are refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const child = childDescriptor(batch, childId, { order: SIX[0].order, bvid: SIX[0].bvid });
  const wrongOrder = verifyScratchChild({
    child,
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[1].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(wrongOrder.ok, false);
  assert.deepEqual(wrongOrder.codes, [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE]);
  const wrongBvid = verifyScratchChild({
    child,
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[1].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(wrongBvid.ok, false);
  assert.deepEqual(wrongBvid.codes, [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("S4: a CROSS-SOURCE consumption is refused at the binding and at the child", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const firstId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const secondId = browserScratchChildId({ kind: "source", order: SIX[1].order, bvid: SIX[1].bvid });

  // The BINDING of another source's child is accepted as a path...
  const binding = browserScratchBindingFromEnvironment({
    environment: childEnvironment(batch, secondId),
  });
  assert.ok(binding.ok);
  assert.equal(binding.binding.childId, secondId);
  // ... but the CHILD VERIFICATION of the first source's identity refuses it.
  const cross = verifyScratchChild({
    child: childDescriptor(batch, secondId, { order: SIX[1].order, bvid: SIX[1].bvid }),
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(cross.ok, false);
  assert.deepEqual(cross.codes, [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE]);

  // An UNDECLARED child is refused by the binding itself.
  const undeclared = browserScratchBindingFromEnvironment({
    environment: childEnvironment(batch, "source-9-BV9NOPE"),
  });
  assert.equal(undeclared.ok, false);
  assert.deepEqual(undeclared.codes, [BROWSER_SCRATCH_FAILURE.UNKNOWN_CHILD]);

  // The preflight child may never be consumed by a source.
  const preflight = verifyScratchChild({
    child: childDescriptor(batch, "preflight", { order: null, bvid: null }),
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(preflight.ok, false);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("S4: a SYMLINKED child and a MISSING child are refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const child = childDescriptor(batch, childId, { order: SIX[0].order, bvid: SIX[0].bvid });

  // The child is REPLACED by a symbolic link.
  fs.rmSync(child.root, { recursive: true, force: true });
  fs.symlinkSync(path.join(batch.root, "preflight"), child.root);
  const symlinked = verifyScratchChild({
    child,
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(symlinked.ok, false);
  assert.deepEqual(symlinked.codes, [BROWSER_SCRATCH_FAILURE.SYMLINK]);
  fs.rmSync(child.root, { recursive: true, force: true });

  // The child is ABSENT.
  const missing = verifyScratchChild({
    child,
    expected: { runId: "b6lr2-run", registrySha256: ACTIVE_REGISTRY_SHA256, order: SIX[0].order, bvid: SIX[0].bvid },
    inspectAcl: () => ({ ...ACL_FACTS }),
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.codes, [BROWSER_SCRATCH_FAILURE.MISSING]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// S5 — the official prepare composition
// ---------------------------------------------------------------------------

test("S5: the official flow seals, creates the scratch, runs the preflight and only then the sequencer", async () => {
  const created = makeBatch();
  const events = [];
  let supervisedChild = null;
  let launchedChild = null;
  const flow = await runOfficialCandidateFlow({
    repoRoot: harnessDir,
    toolRoot: harnessDir,
    privateRoot: created.base,
    evidenceRoot: path.join(created.base, "evidence"),
    stageRoot: path.join(created.base, "stage"),
    runId: "b6lr2-flow",
    sources: SIX,
    environment: { PATH: process.env.PATH ?? "" },
    onChild: (child) => { supervisedChild = child; events.push("child-supervised"); },
    prepare: () => {
      events.push("prepare");
      return {
        ok: true,
        codes: [],
        snapshotRoot: path.join(created.base, "snapshot"),
        manifestPath: path.join(created.base, "execution-closure.manifest.json"),
        dependencies: null,
        dependencyFile: null,
        batch: created.batch,
      };
    },
    runPreflight: async ({ environment, childId }) => {
      events.push("preflight");
      // The preflight receives the PREPARED environment and the PREFLIGHT
      // child, and NOTHING else.
      assert.equal(childId, "preflight");
      assert.equal(environment[BROWSER_SCRATCH_ENV], created.batch.root);
      assert.equal(environment[BROWSER_SCRATCH_IDENTITY_ENV], created.batch.pathDigest);
      assert.equal(environment[BROWSER_SCRATCH_CHILD_ENV], "preflight");
      assert.equal(environment.NAVIA_B6_REQUIRE_SNAPSHOT, "1");
      return { ok: true, code: null, exitCode: 0, receipt: greenReceipt() };
    },
    launchSequencer: ({ environment, onChild }) => {
      events.push("sequencer");
      // The sequencer knows the BATCH and NO child: it binds the matching
      // child per source.
      assert.equal(environment[BROWSER_SCRATCH_ENV], created.batch.root);
      assert.equal(environment[BROWSER_SCRATCH_CHILD_ENV], undefined);
      const child = spawn(process.execPath, ["-e", "process.exit(0)"], { stdio: "ignore" });
      launchedChild = child;
      onChild(child);
      return { ok: true, child };
    },
  });
  assert.equal(flow.exitCode, 0);
  assert.deepEqual(events, ["prepare", "preflight", "sequencer", "child-supervised"], "the order and child custody are the security property");
  assert.equal(supervisedChild, launchedChild);
  // Every external counter of the preflight receipt is zero.
  const verdict = validatePreflightReceipt({ receipt: greenReceipt() });
  assert.equal(verdict.ok, true);
  for (const value of Object.values(verdict.projection.actions)) {
    assert.equal(value, 0, "the preflight performs no external action");
  }
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("a fractional monotonic deadline bounds even a runner with no exit event", async () => {
  const child = new EventEmitter();
  const result = await settleChildProcess({ child, terminalDeadlineAtMonotonicMs: performance.now() + 5.5 });
  assert.equal(result.terminalUnconfirmed, true);
  assert.equal(result.exitObserved, false);
});

test("a post-spawn preflight error is not treated as an observed exit", async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preflight-process-error-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const script = path.join(root, "synthetic-preflight.mjs");
  fs.writeFileSync(script, "setTimeout(() => process.exit(17), 50);\n");
  const result = await spawnProductionPreflight({ snapshotRoot: root, scriptPath: script, evidenceRoot: root,
    onChild(child) { child.once("spawn", () => child.emit("error", new Error("synthetic signal failure"))); } });
  assert.equal(result.exitCode, 17);
  assert.equal(result.childExitObserved, true);
});

test("preview flow binds cutoff, disconnect and preflight custody to the same dispatch", async t => {
  for (const mode of ["late_prepare", "late_at_preflight_spawn", "late_after_preflight", "controller_disconnect",
    "hung_preflight", "late_terminal_proved", "preflight_exception", "missing_runtime_terminal",
    "missing_phase_closure", "disposal_expired"]) {
    await t.test(mode, async () => {
      const created = makeBatch();
      const operationRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preflight-custody-"));
      const registrySha256 = ACTIVE_REGISTRY_SHA256;
      const events = [], timers = new Map();
      let custody = "not_dispatched", clock = 0, disconnected = false, watchdog = null, outsideReason = null;
      const child = new EventEmitter();
      child.kill = signal => events.push(signal);
      child.unref = () => events.push("release-wait");
      let settle;
      const owner = createOwnedPreviewPreflight({ stopAt: 20, cleanupBy: 30, disposeBy: 40, now: () => clock,
        schedule: (fn, delay) => { timers.set(delay, fn); return delay; }, cancel: id => timers.delete(id),
        spawnPreflight(options) {
          const { onChild } = options;
          if (mode === "late_at_preflight_spawn") {
            clock = 10;
            return spawnProductionPreflight({ ...options, scriptPath: fileURLToPath(import.meta.url),
              nodeExecutable: path.join(operationRoot, "nonexistent-node"),
              onChild: () => events.push("unexpected-spawn") });
          }
          events.push("preflight");
          onChild(child);
          if (mode === "preflight_exception") throw new Error("synthetic preflight exception");
          return new Promise(resolve => {
            settle = () => {
              child.exitCode = mode === "controller_disconnect" ? 1 : 0;
              resolve({ ok: child.exitCode === 0, exitCode: child.exitCode, childExitObserved: true,
                receipt: { ...greenReceipt(), activeRegistrySha256: registrySha256,
                  runtimeTerminal: mode === "missing_runtime_terminal" ? null
                    : { observed: true, spawned: true, exitCode: 0, signal: null } } });
            };
          });
        },
      });
      try {
        const flow = await runOfficialCandidateFlow({
          repoRoot: harnessDir, toolRoot: harnessDir, privateRoot: created.base,
          evidenceRoot: path.join(created.base, "evidence"), stageRoot: path.join(created.base, "stage"),
          runId: "b6lr2-flow", registrySha256, sources: SIX, environment: { PATH: process.env.PATH ?? "" },
          prepare() {
            if (mode === "late_prepare") clock = 10;
            return { ok: true, codes: [], snapshotRoot: path.join(created.base, "snapshot"),
              manifestPath: path.join(created.base, "closure.json"), batch: created.batch };
          },
          beforePreflight: () => clock < 10,
          beforeBatchRemoval: () => clock < 40,
          runPreflight(options) {
            const pending = owner.run(options);
            if (mode === "late_after_preflight") { clock = 10; settle(); }
            if (["missing_runtime_terminal", "missing_phase_closure"].includes(mode)) settle();
            if (mode === "hung_preflight" || mode === "late_terminal_proved" || mode === "disposal_expired") {
              clock = 20;
              timers.get(20)();
              clock = 30;
              timers.get(30)();
              if (mode === "hung_preflight") {
                clock = 40;
                timers.get(40)();
              } else {
                clock = mode === "late_terminal_proved" ? 35 : 40;
                settle();
              }
            }
            if (mode === "controller_disconnect") {
              watchdog = startOperationDiskReserveWatchdog({ filesystemPath: "/unused", initialAvailableBytes: 100,
                reserveBytes: 1, statfsImpl: () => ({ bsize: 1, bavail: 100 }),
                sleep: async () => { disconnected = true; },
                pollAbortReason: () => disconnected ? "controller_disconnect" : null,
                onBreach: reason => { outsideReason = reason; owner.stop(); owner.stop(); settle(); } });
            }
            return pending;
          },
          onPreflightCustody: state => { custody = state; },
          provePreflightPhaseClosed: () => mode !== "missing_phase_closure",
          stopActiveChild: args => { assert.equal(args.child, child); owner.stop(); },
          resourceAbortReason: () => outsideReason ?? (clock >= 10 ? "latest_start_elapsed" : null),
          launchSequencer: () => assert.fail("late, stopped or unproved preflight cannot launch the runner"),
        });
        await watchdog?.stop();
        assert.equal(flow.ok, false);
        const proved = ["late_prepare", "late_at_preflight_spawn", "late_after_preflight",
          "controller_disconnect", "late_terminal_proved"].includes(mode);
        assert.equal(flow.cleanup.removed, proved);
        assert.equal(fs.existsSync(created.batch.root), !proved);
        const mayRemove = previewRootRemovalAllowed({
          browserScratchCleanupOk: flow.cleanup.ok && flow.cleanup.removed,
          runnerDispatched: false, preflightCustody: custody,
        });
        assert.equal(mayRemove, proved);
        if (mayRemove) fs.rmdirSync(operationRoot);
        assert.equal(fs.existsSync(operationRoot), !proved);
        assert.equal(events.includes("unexpected-spawn"), false);
        assert.equal(events.filter(x => x === "preflight").length, mode.startsWith("late_pre") || mode === "late_at_preflight_spawn" ? 0 : 1);
        assert.equal(events.filter(x => x === "SIGTERM").length,
          ["controller_disconnect", "hung_preflight", "late_terminal_proved", "preflight_exception", "disposal_expired"].includes(mode) ? 1 : 0);
        if (mode === "hung_preflight") assert.ok(events.includes("release-wait"));
      } finally {
        fs.rmSync(created.base, { recursive: true, force: true });
        fs.rmSync(operationRoot, { recursive: true, force: true });
      }
    });
  }
});

test("S5: the sequencer injects ONLY the matching child into each source process", () => {
  const sequencer = fs.readFileSync(path.join(harnessDir, "sequencer.mjs"), "utf8");
  assert.match(sequencer, /browserScratchChildId\(/);
  assert.match(sequencer, /childEnvironment\[BROWSER_SCRATCH_CHILD_ENV\] = childId/);
  // The sequencer never binds a child of its own.
  assert.equal(/BROWSER_SCRATCH_CHILD_ENV\]\s*=\s*["']preflight["']/.test(sequencer), false);
});

test("S5: the default snapshot launcher registers its real child exactly once", async (t) => {
  const snapshotRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6l-default-launch-"));
  t.after(() => fs.rmSync(snapshotRoot, { recursive: true, force: true }));
  const script = path.join(snapshotRoot, "scripts/stage_b_b5_3/sequencer.mjs");
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.writeFileSync(script, "process.exit(0);\n");
  let registeredChild = null;
  let registrations = 0;
  let exitPromise;
  const launched = launchSequencerFromSnapshot({
    snapshotRoot,
    environment: process.env,
    onChild: (child) => {
      registrations += 1;
      registeredChild = child;
      exitPromise = new Promise((resolve) => child.once("exit", (code, signal) => resolve({ code, signal })));
    },
  });
  assert.equal(launched.ok, true);
  assert.equal(registeredChild, launched.child);
  assert.equal(registrations, 1);
  assert.deepEqual(await exitPromise, { code: 0, signal: null });
});

test("S5: the receipt projection carries no path, no cookie and no key", () => {
  const verdict = validatePreflightReceipt({ receipt: greenReceipt() });
  const serialized = JSON.stringify(verdict.projection);
  for (const forbidden of ["/mnt/c", "/tmp/", "SESSDATA", "chrome.exe", "http://"]) {
    assert.equal(serialized.includes(forbidden), false, `the projection may not carry ${forbidden}`);
  }
});

// ---------------------------------------------------------------------------
// S6 — the launch plan against an EXTANT fixture
// ---------------------------------------------------------------------------

const WINDOWS_EXECUTABLE = "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe";

test("S6: the launch plan points at the EXTANT fixture and never at its parent", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const child = childDescriptor(batch, childId, { order: SIX[0].order, bvid: SIX[0].bvid });
  const built = buildPregrantedFixture(
    path.join(repoRoot, "apps/chrome-extension/chrome-mv3-unpacked"),
    child.fixtureDir,
  );
  try {
    const manifest = inspectPregrantedManifest(path.join(built.fixturePath, "manifest.json"));
    assert.equal(manifest.cookiesRequired, true, "the real fixture is built");
    const plan = resolveBrowserLaunchPlan({
      environment: { NAVIA_BROWSER_EXECUTABLE: WINDOWS_EXECUTABLE },
      platform: "linux",
      repositoryRoot: repoRoot,
      profileDir: child.profileDir,
      extensionRoot: built.fixturePath,
      browserScratch: {
        root: child.root,
        profileDir: child.profileDir,
        fixtureDir: child.fixtureDir,
        identityDigest: "digest",
      },
      headless: false,
      adapters: {
        process: { spawnBrowser: () => ({}), terminateBrowserTree: async () => {} },
        browser: { connectOverCDP: async () => ({}) },
        context: { create: async () => ({}) },
        fetch: async () => ({ ok: true }),
        readDevToolsActivePort: () => "9222\n/devtools/browser/b6lr2\n",
      },
      buildArgs: ({ cdpPort, profileDir }) => [
        "--mute-audio",
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${profileDir}`,
      ],
      toWindowsPath: SYNTHETIC_ADAPTER,
    });
    assert.ok(plan.ok, `the plan must be constructible: ${plan.codes.join(",")}`);
    assert.equal(plan.plan.extensionRoot, built.fixturePath, "the plan carries the real fixture");
    assert.equal(plan.plan.windowsExtensionRoot, SYNTHETIC_ADAPTER(built.fixturePath));
    assert.notEqual(
      plan.plan.windowsExtensionRoot,
      SYNTHETIC_ADAPTER(child.fixtureDir),
      "the parent of the fixture is never the extension root",
    );
  } finally {
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  }
});

test("S6: the profile path may NEVER be passed as the extension root", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const child = childDescriptor(batch, childId, { order: SIX[0].order, bvid: SIX[0].bvid });
  const plan = resolveBrowserLaunchPlan({
    environment: { NAVIA_BROWSER_EXECUTABLE: WINDOWS_EXECUTABLE },
    platform: "linux",
    repositoryRoot: repoRoot,
    profileDir: child.profileDir,
    extensionRoot: child.profileDir,
    browserScratch: {
      root: child.root,
      profileDir: child.profileDir,
      fixtureDir: child.fixtureDir,
      identityDigest: "digest",
    },
    headless: false,
    adapters: {
      process: { spawnBrowser: () => ({}), terminateBrowserTree: async () => {} },
      browser: { connectOverCDP: async () => ({}) },
      context: { create: async () => ({}) },
      fetch: async () => ({ ok: true }),
      readDevToolsActivePort: () => "9222\n/devtools/browser/b6lr2\n",
    },
    buildArgs: ({ cdpPort, profileDir }) => [
      "--mute-audio",
      `--remote-debugging-port=${cdpPort}`,
      `--user-data-dir=${profileDir}`,
    ],
    toWindowsPath: SYNTHETIC_ADAPTER,
  });
  assert.equal(plan.ok, false);
  assert.deepEqual(plan.codes, [BROWSER_FAILURE.EXTENSION_ROOT_INVALID]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// S7 — the terminal cleanup failure
// ---------------------------------------------------------------------------

test("S7: the terminal cleanup decision has ONE owner", () => {
  const ok = scratchCleanupDisposition({ removal: { ok: true, removed: true } });
  assert.deepEqual(ok, { ok: true, disposition: null, failureCode: null, exitCode: 0 });
  const failed = scratchCleanupDisposition({ removal: { ok: false, removed: false } });
  assert.deepEqual(failed, {
    ok: false,
    disposition: "failed",
    failureCode: BROWSER_SCRATCH_FAILURE.CLEANUP,
    exitCode: 1,
  });
  // The runner uses the owner.
  const runner = fs.readFileSync(runnerPath, "utf8");
  assert.match(runner, /scratchCleanupDisposition\(/);
});

test("S7: an otherwise successful row becomes failed and exits non-zero when the cleanup fails", async () => {
  const { driveRunner } = await import("./_fixtures/b6lr2_runner_driver.mjs");
  const run = await driveRunner({ scratchCleanupFault: true });
  assert.notEqual(run.completed.status, 0, "the cleanup failure is a non-zero exit");
  assert.ok(run.receipt, "the machine receipt must exist");
  assert.equal(run.receipt.disposition, "failed", "the row becomes failed");
  assert.equal(
    run.receipt.failureCode,
    BROWSER_SCRATCH_FAILURE.CLEANUP,
    "the row carries the canonical scratch cleanup code",
  );
  assert.equal(run.receipt.cleanup.cleanupFailure, "browser_scratch_cleanup_failed");
  const disposition = fs.readFileSync(path.join(run.bvidDir, "final_disposition.txt"), "utf8");
  assert.equal(disposition.split("\n")[0], "failed", "the durable disposition is failed");
  // The cleanup evidence is RETAINED: the durable machine receipt keeps the
  // cleanup failure and the cleanup receipt keeps the removal facts.
  const cleanup = JSON.parse(fs.readFileSync(path.join(run.bvidDir, "cleanup.json"), "utf8"));
  assert.equal(cleanup.runtimeScratchDeleted, true);
  assert.equal(cleanup.profileRootDeleted, true);
  assert.equal(run.receipt.browserScratchCleanup.ok, false);
  assert.equal(run.receipt.browserScratchCleanup.removed, false);
});

test("S7: the same row succeeds when the cleanup succeeds", async () => {
  const { driveRunner } = await import("./_fixtures/b6lr2_runner_driver.mjs");
  const run = await driveRunner({ scratchCleanupFault: false });
  assert.equal(run.completed.status, 0, `the runner must succeed: ${run.completed.stderr}`);
  assert.ok(run.receipt);
  assert.equal(run.receipt.disposition, "complete", "the row is complete");
  assert.equal(run.receipt.browserScratchCleanup.ok, true);
  assert.equal(fs.existsSync(run.scratchChildRoot), false, "the own child is removed");
});

// ---------------------------------------------------------------------------
// S8 — the existing production-composition regressions
// ---------------------------------------------------------------------------

test("S8: there is still exactly ONE owner of every browser-plane rule", () => {
  const libDir = path.join(harnessDir, "lib");
  const owners = (needle) => fs.readdirSync(libDir)
    .filter((name) => name.endsWith(".mjs"))
    .filter((name) => fs.readFileSync(path.join(libDir, name), "utf8").includes(needle));
  assert.deepEqual(owners("export function resolveBrowserLaunchPlan"), ["browser_launch.mjs"]);
  assert.deepEqual(owners("function launchOwnedBrowser"), ["browser_launch.mjs"]);
  assert.deepEqual(owners("export function createBrowserScratchBatch"), ["browser_scratch.mjs"]);
  assert.deepEqual(owners("export function removeScratchChild"), ["browser_scratch.mjs"]);
  assert.deepEqual(owners("export function removeScratchBatch"), ["browser_scratch.mjs"]);
  assert.deepEqual(owners("export function verifyScratchChild"), ["browser_scratch.mjs"]);
  assert.deepEqual(owners("function runOfficialCandidateFlow"), ["candidate_flow.mjs"]);
});

test("S8: the runner still drives the NATIVE context and never the control wrapper", () => {
  const runner = fs.readFileSync(runnerPath, "utf8");
  assert.match(runner, /context = browserHandle\?\.nativeContext/);
  assert.equal(/context = browserHandle\?\.context/.test(runner), false);
  // The attempt flag is declared and never cleared.
  assert.equal(
    runner.split("browserLaunchAttempted = false").length - 1,
    1,
    "the attempt flag may only be declared",
  );
  // The Windows CDP state machine is not duplicated.
  const owner = fs.readFileSync(path.join(harnessDir, "lib", "browser_launch.mjs"), "utf8");
  assert.equal(owner.includes("waitForCdp("), false);
  assert.match(owner, /launchOwnedChrome\(/);
});

test("S8: the operator entrypoint is the ONLY entrypoint and it runs the official flow", () => {
  const entry = fs.readFileSync(path.join(harnessDir, "prepare_candidate.mjs"), "utf8");
  assert.match(entry, /runOfficialCandidateFlow\(/);
  assert.equal(/sequencer\.mjs/.test(entry), false, "the operator may never invoke the sequencer directly");
  assert.equal(/run_one_bvid\.mjs/.test(entry), false, "the operator may never invoke the runner directly");
});
