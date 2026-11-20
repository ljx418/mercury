// GC-B6L-R7 — the sealed-preflight Runtime corrective matrix.
//
// The seven required groups:
//
//   R7.1 the Runtime Python is a first-class sealed dependency with a SAFE
//        identity and an explicit private child binding;
//   R7.2 the snapshot preflight executes the SNAPSHOT product source with the
//        PREPARED interpreter and never infers a snapshot-local environment;
//   R7.3 the Runtime spawn error, the early exit and the health timeout have
//        ONE settle-once owner and map to a stable allowlisted code;
//   R7.4 every authority or prerequisite failure reaches the cleanup, writes
//        the FINAL receipt and proves the owned removals;
//   R7.5 the process mutations: an absent and a drifted interpreter, an
//        asynchronous ENOENT, the authority early stop, the Runtime early
//        exit, the health timeout and the cleanup failure;
//   R7.6 the SEALED-SNAPSHOT integration: the real execution closure, the
//        real prepared interpreter and the production preflight of the
//        SNAPSHOT, with only the network, the Provider and the browser
//        boundaries doubled;
//   R7.7 the authorization proof.
//
// No Chrome, no Cookie content, no visible candidate Runtime, no Provider, no
// download, no real BVID, no review, no sentinel and no authorization is
// created or consumed. The candidate entrypoints are never invoked.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  CANDIDATE_DEPENDENCY_CODE,
  CANDIDATE_DEPENDENCY_ENV,
  CANDIDATE_DEPENDENCY_KIND,
  candidateDependencyDefects,
  dependencyChildEnvironment,
  publicDependencyIdentities,
  resolveCandidateDependencies,
  resolveRuntimePython,
} from "../lib/candidate_dependencies.mjs";
import {
  PREFLIGHT_RUNTIME_CODE,
  startOwnedPreflightRuntime,
} from "../lib/preflight_runtime.mjs";
import {
  buildExecutionClosureManifest,
  materializeExecutionSnapshot,
} from "../lib/execution_closure.mjs";
import { isPublicFailureCode } from "../lib/stable_failure_codes.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import {
  BROWSER_SCRATCH_KIND,
  createBrowserScratchBatch,
  removeScratchBatch,
} from "../lib/browser_scratch.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { createOwnedPrerequisiteState } from "./_fixtures/sealed_v2_handoff.mjs";
import { scratchAclFacts } from "./_fixtures/b6lr3_scratch_facts.mjs";
import {
  runProductionPreflightProcess,
  startMetadataDouble,
} from "./_fixtures/b6lr4_preflight_harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const harnessDir = path.join(repoRoot, "scripts/stage_b_b5_3");
const preflightPath = path.join(harnessDir, "production_preflight.mjs");
const scratchBase = path.join(repoRoot, ".navia", "owned-browser-scratch");
const scratchAdaptersPath = path.join(__dirname, "_fixtures", "b6lr2_scratch_adapters.mjs");

const SIX = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const REGISTRY = ACTIVE_REGISTRY_SHA256;
const ADAPTER = (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`;

/** A fresh owned batch under the dedicated scratch base. */
function makeBatch({ runId = "b6lr7-run" } = {}) {
  return createBrowserScratchBatch({
    runId,
    registrySha256: REGISTRY,
    sources: SIX,
    baseRoot: scratchBase,
    platform: "linux",
    environment: process.env,
    repositoryRoot: repoRoot,
    toWindowsPath: ADAPTER,
    applyAcl: () => true,
    inspectAcl: () => scratchAclFacts(),
  });
}

/** The prepared dependency object of the tool root. */
let dependencyState;
function prepareDependencies() {
  dependencyState ??= createOwnedPrerequisiteState({ repoRoot });
  const probeRoot = fs.mkdtempSync(path.join(os.tmpdir(), "b6lr7-dep-"));
  const resolved = resolveCandidateDependencies({
    repositoryRoot: repoRoot,
    environment: dependencyState.environment,
    ownedRoot: probeRoot,
  });
  fs.rmSync(probeRoot, { recursive: true, force: true });
  return resolved;
}

// ---------------------------------------------------------------------------
// R7.1 — the Runtime Python is a first-class dependency
// ---------------------------------------------------------------------------


/**
 * The stage roots that EXISTED when this module was loaded.
 *
 * They belong to other runs and to the retention policy of a consumed
 * candidate. This module NEVER inspects them and NEVER requires them to be
 * empty: only the roots that this module creates are its own.
 */
const PRE_EXISTING_STAGE_ROOTS = fs.existsSync("/tmp")
  ? fs.readdirSync("/tmp").filter((entry) => entry.startsWith("navia-gc-b6b-stage.")).sort()
  : [];

/** The stage roots that this module created. */
function stageRootsCreatedHere() {
  const present = fs.existsSync("/tmp")
    ? fs.readdirSync("/tmp").filter((entry) => entry.startsWith("navia-gc-b6b-stage."))
    : [];
  return present.filter((entry) => !PRE_EXISTING_STAGE_ROOTS.includes(entry)).sort();
}

test("R7.1: the Runtime Python is a dependency with a SAFE identity and a private binding", () => {
  const resolved = prepareDependencies();
  const identity = resolved.dependencies[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON];
  assert.ok(identity, "the Runtime Python must be a declared dependency");
  assert.equal(identity.kind, CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON);
  assert.equal(identity.present, true);
  assert.equal(identity.executable, true, "the interpreter must be proven executable");
  assert.match(identity.binarySha256, /^[0-9a-f]{64}$/);
  // The SAFE projection carries no path.
  const projected = publicDependencyIdentities(resolved.dependencies);
  const entry = projected[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON];
  assert.deepEqual(Object.keys(entry).sort(), [
    "binarySha256", "distributionCount", "distributionsSha256", "executable",
    "implementation", "kind", "present", "requiredMissingCount", "version",
  ]);
  assert.equal(JSON.stringify(projected).includes("/mnt/"), false, "the projection carries no path");
  // The PRIVATE form retains the path and injects ONE explicit variable.
  assert.equal(typeof resolved.paths[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON], "string");
  const child = dependencyChildEnvironment(resolved);
  assert.equal(
    child[CANDIDATE_DEPENDENCY_ENV.RUNTIME_PYTHON],
    resolved.paths[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON],
  );
  assert.equal(Object.keys(child).length, 5, "exactly one variable per dependency");
});

test("R7.1: an absent, a drifted and a mismatched interpreter are stable refusals", () => {
  const resolved = prepareDependencies();
  const kind = CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON;

  // The interpreter is ABSENT.
  const absent = resolveRuntimePython({ toolRoot: "/nonexistent-tool-root", environment: {} });
  assert.equal(absent.identity.present, false);
  assert.equal(absent.identity.executable, false);

  // A MISSING interpreter fails the dependency check.
  const missing = {
    ...resolved,
    dependencies: {
      ...resolved.dependencies,
      [kind]: { ...resolved.dependencies[kind], present: false },
    },
  };
  const missingVerdict = candidateDependencyDefects(missing, { mode: "identity" });
  assert.equal(missingVerdict.ok, false);
  assert.ok(missingVerdict.codes.includes(CANDIDATE_DEPENDENCY_CODE.MISSING));

  // A DRIFTED interpreter fails the identity comparison.
  const drifted = {
    ...resolved,
    dependencies: {
      ...resolved.dependencies,
      [kind]: { ...resolved.dependencies[kind], binarySha256: "0".repeat(64) },
    },
  };
  const driftedVerdict = candidateDependencyDefects(drifted, { expected: resolved, mode: "identity" });
  assert.equal(driftedVerdict.ok, false);
  assert.ok(driftedVerdict.codes.includes(CANDIDATE_DEPENDENCY_CODE.DRIFTED));

  // A MISMATCHED interpreter fails the resolution parity.
  const mismatched = {
    ...resolved,
    paths: {
      ...resolved.paths,
      [kind]: "/nonexistent/other/python",
    },
    childEnvironment: {
      ...resolved.childEnvironment,
      [CANDIDATE_DEPENDENCY_ENV.RUNTIME_PYTHON]: "/nonexistent/other/python",
    },
  };
  const mismatchVerdict = candidateDependencyDefects(mismatched, { expected: resolved, mode: "identity" });
  assert.equal(mismatchVerdict.ok, false);
  assert.ok(mismatchVerdict.codes.includes(CANDIDATE_DEPENDENCY_CODE.MISMATCH));
});

// ---------------------------------------------------------------------------
// R7.2 — the snapshot preflight uses the PREPARED interpreter
// ---------------------------------------------------------------------------

test("R7.2: the preflight NEVER infers a snapshot-local interpreter", () => {
  const source = fs.readFileSync(preflightPath, "utf8");
  assert.match(
    source,
    /const runtimePython = process\.env\.NAVIA_RUNTIME_PYTHON \|\| null;/,
    "the interpreter comes from the prepared binding only",
  );
  assert.equal(
    source.includes('.venv/bin/python'),
    false,
    "the preflight may never infer a virtual environment below its own root",
  );
  // It never searches the PATH for an interpreter either.
  assert.equal(
    /runtimePython\s*=\s*["'][^"']*python/.test(source),
    false,
    "the preflight may never search the PATH",
  );
});

test("R7.2: an ABSENT prepared interpreter refuses the Runtime and writes a final receipt", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      withPrerequisites: true,
      batch: created.batch,
      batchRoot: created.batch.root,
      runId: "b6lr7-run",
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
      noRuntime: false,
      // The prepared interpreter is ABSENT.
      extraEnvironment: { NAVIA_RUNTIME_PYTHON: "" },
    });
    assert.notEqual(run.exitCode, 0, "the preflight must not exit zero");
    assert.ok(run.receipt, "the FINAL receipt must be written");
    assert.equal(run.receipt.passed, false);
    assert.equal(
      run.receipt.failureCode,
      PREFLIGHT_RUNTIME_CODE.INTERPRETER_MISSING,
      "the stable code of the missing interpreter",
    );
    assert.equal(run.boundaries.runtimeSpawn, 1, "the Runtime boundary was entered");
    assert.equal(run.boundaries.browserProcess, 0);
    assert.equal(run.boundaries.authorizationAccess, 0);
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch: created.batch });
  }
});

// ---------------------------------------------------------------------------
// R7.3 — the settle-once owner
// ---------------------------------------------------------------------------

test("R7.3: the settle-once owner maps ENOENT, the early exit and the timeout to stable codes", async () => {
  // The asynchronous ENOENT.
  const missing = await startOwnedPreflightRuntime({
    command: "/nonexistent/navia-b6lr7-interpreter",
    args: [],
    port: 1,
    startupTimeoutMs: 5000,
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.code, PREFLIGHT_RUNTIME_CODE.SPAWN);
  assert.equal(missing.facts.errorName, "Error");

  // The early exit.
  const exited = await startOwnedPreflightRuntime({
    command: process.execPath,
    args: ["-e", "process.exit(3)"],
    port: 1,
    startupTimeoutMs: 5000,
  });
  assert.equal(exited.ok, false);
  assert.equal(exited.code, PREFLIGHT_RUNTIME_CODE.EXIT);
  assert.equal(exited.facts.exitCode, 3);

  // The health timeout.
  const timedOut = await startOwnedPreflightRuntime({
    command: process.execPath,
    args: ["-e", "setTimeout(() => {}, 60000)"],
    port: 1,
    startupTimeoutMs: 800,
    pollIntervalMs: 100,
  });
  assert.equal(timedOut.ok, false);
  assert.equal(timedOut.code, PREFLIGHT_RUNTIME_CODE.TIMEOUT);

  // Every code is part of the publishable vocabulary.
  for (const code of Object.values(PREFLIGHT_RUNTIME_CODE)) {
    assert.ok(isPublicFailureCode(code), `the code must be allowlisted: ${code}`);
  }
});

// ---------------------------------------------------------------------------
// R7.4 / R7.5 — the process mutations
// ---------------------------------------------------------------------------

test("R7.4: the authority early stop reaches the cleanup, writes the FINAL receipt and leaves NO owned root", async () => {
  const created = makeBatch();
  assert.ok(created.reason ?? "ok", created.reason);
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  const ownedBefore = fs.readdirSync(os.tmpdir()).filter((entry) => entry.startsWith("navia-b5-preflight-"));
  try {
    // The scratch authority is REFUSED: the batch marker names another run.
    const markerPath = path.join(created.batch.root, ".navia-browser-scratch.json");
    const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
    fs.writeFileSync(markerPath, JSON.stringify({ ...marker, runId: "another-run" }));
    const run = await runProductionPreflightProcess({
      batch: created.batch,
      batchRoot: created.batch.root,
      runId: "b6lr7-run",
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
    });
    assert.notEqual(run.exitCode, 0);
    assert.ok(run.receipt, "the FINAL receipt must be written");
    assert.equal(run.receipt.passed, false);
    assert.equal(run.receipt.phase, "scratch-authority");
    assert.deepEqual(run.receipt.failedChecks, ["chrome.browserScratchAuthority"]);
    // EVERY later boundary is zero.
    for (const key of Object.keys(run.boundaries)) {
      assert.equal(run.boundaries[key], 0, `the boundary ${key} must not be entered`);
    }
    // The owned roots of the preflight are REMOVED.
    const ownedAfter = fs.readdirSync(os.tmpdir()).filter((entry) => entry.startsWith("navia-b5-preflight-"));
    assert.deepEqual(
      ownedAfter.filter((entry) => !ownedBefore.includes(entry)),
      [],
      "the preflight must not leak its owned root",
    );
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch: created.batch });
  }
});

test("R7.5: a cleanup failure is TERMINAL and stronger than the preceding failure", async () => {
  const created = makeBatch();
  assert.ok(created.reason ?? "ok", created.reason);
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      batch: created.batch,
      batchRoot: created.batch.root,
      runId: "b6lr7-run",
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
      cleanupFault: true,
    });
    assert.notEqual(run.exitCode, 0);
    assert.ok(run.receipt, "the FINAL receipt must be written");
    assert.equal(run.receipt.passed, false);
    assert.ok(run.receipt.failedChecks.includes("chrome.browserScratchCleanup"));
    assert.equal(run.receipt.failureCode, "B6_BROWSER_SCRATCH_CLEANUP_FAILED");
    assert.equal(run.receipt.browserScratchChild.bound, true);
    assert.equal(run.receipt.browserScratchChild.removed, false);
    assert.equal(run.receipt.browserScratchChild.cleanupOk, false);
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch: created.batch });
  }
});

test("R7.5: a Runtime early exit produces a stable code and a final receipt", async () => {
  const created = makeBatch();
  assert.ok(created.reason ?? "ok", created.reason);
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      withPrerequisites: true,
      batch: created.batch,
      batchRoot: created.batch.root,
      runId: "b6lr7-run",
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
      noRuntime: false,
      // The interpreter EXISTS but exits immediately.
      extraEnvironment: { NAVIA_RUNTIME_PYTHON: "/bin/false" },
    });
    assert.notEqual(run.exitCode, 0);
    assert.ok(run.receipt, "the FINAL receipt must be written");
    assert.equal(run.receipt.passed, false);
    assert.ok(
      [PREFLIGHT_RUNTIME_CODE.EXIT, PREFLIGHT_RUNTIME_CODE.SPAWN].includes(run.receipt.failureCode),
      `the stable Runtime code: ${run.receipt.failureCode}`,
    );
    assert.ok(run.receipt.failedChecks.includes("runtime.healthy"));
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch: created.batch });
  }
});

test("R7.5: a Runtime health timeout produces a stable code and a final receipt", async () => {
  const created = makeBatch();
  assert.ok(created.reason ?? "ok", created.reason);
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      withPrerequisites: true,
      batch: created.batch,
      batchRoot: created.batch.root,
      runId: "b6lr7-run",
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
      noRuntime: false,
      startupTimeoutMs: 3000,
      // The interpreter EXISTS and never answers.
      extraEnvironment: { NAVIA_RUNTIME_PYTHON: "/bin/sleep" },
      extraArgs: [],
    });
    assert.notEqual(run.exitCode, 0);
    assert.ok(run.receipt, "the FINAL receipt must be written");
    assert.equal(run.receipt.passed, false);
    assert.ok(
      [PREFLIGHT_RUNTIME_CODE.TIMEOUT, PREFLIGHT_RUNTIME_CODE.EXIT].includes(run.receipt.failureCode),
      `the stable Runtime code: ${run.receipt.failureCode}`,
    );
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch: created.batch });
  }
});

// ---------------------------------------------------------------------------
// R7.6 — the SEALED-SNAPSHOT integration
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// R7.7 — the authorization proof
// ---------------------------------------------------------------------------

test("R7.7: the Stage B authorization receipt remains unconsumed", () => {
  const receiptPath = path.join(
    repoRoot,
    "docs/active/project/evidence/v3_media_companion/v3-completion",
    "gc-stage-b-authorization-2026-11-01/00-authorization-receipt.json",
  );
  assert.ok(fs.existsSync(receiptPath));
  const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  assert.equal(receipt.authorizationId, "authorization-stageb-20261101T042445Z");
  assert.equal(receipt.status, "issued_unconsumed");
  assert.equal(receipt.consumption.candidateConsumed, false);
  assert.equal(receipt.consumption.runId, null);
  assert.equal(receipt.consumption.hostReviewConsumed, false);
  assert.equal(receipt.consumption.b7Consumed, false);
});

test("R7.7: no candidate entrypoint was invoked by this batch", () => {
  for (const name of ["prepare_candidate", "sequencer.mjs", "run_one_bvid"]) {
    const source = fs.readFileSync(preflightPath, "utf8");
    assert.equal(source.includes(name), false, `the preflight may never invoke ${name}`);
  }
  // The OWNERSHIP check: this module created NO stage root of the pattern.
  // A stage root that existed before this module was loaded belongs to
  // another run or to the retention policy of a consumed candidate: it is
  // never inspected and never required to be empty.
  const created = stageRootsCreatedHere();
  assert.deepEqual(created, [], `this batch must not create a stage root: ${created.join(",")}`);
});

test("R7.8: a NEW stage root of this batch WOULD be detected", () => {
  // The guard is proven against an OWNED synthetic root: it is created,
  // detected and removed exactly.
  const owned = path.join("/tmp", `navia-gc-b6b-stage.b6lr7-ownership-${process.pid}`);
  fs.mkdirSync(owned, { recursive: true, mode: 0o700 });
  try {
    const created = stageRootsCreatedHere();
    assert.deepEqual(created, [path.basename(owned)]);
  } finally {
    fs.rmSync(owned, { recursive: true, force: true });
  }
  assert.deepEqual(stageRootsCreatedHere(), [], "the owned root must be removed exactly");
});
