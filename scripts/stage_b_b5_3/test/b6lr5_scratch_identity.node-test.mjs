// GC-B6L-R5 — the browser-scratch IDENTITY corrective matrix.
//
// The five required groups:
//
//   R5.1 the child-marker mutations: the run, the registry, the child id,
//        the kind, the order, the BVID, the timestamp, a missing key and an
//        extra key;
//   R5.2 the transition identity mutations: a missing, a null, an empty and a
//        wrong run and registry, with the byte-for-byte unchanged state;
//   R5.3 the positive controls: the production preflight and the source
//        closeout still reach `consumed` with the exact identity;
//   R5.4 the existing GC-B6L-R2, GC-B6L-R3 and GC-B6L-R4 regressions;
//   R5.5 the consolidated offline Stage B suite.
//
// No Chrome, no Cookie, no Runtime, no Provider, no public metadata request,
// no download, no real BVID, no review and no authorization is created or
// consumed.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BROWSER_SCRATCH_FAILURE,
  BROWSER_SCRATCH_KIND,
  BROWSER_SCRATCH_MARKER,
  BROWSER_SCRATCH_STATE,
  BROWSER_SCRATCH_STATE_FILE,
  beginScratchChildConsumption,
  browserScratchChildId,
  completeScratchChildConsumption,
  createBrowserScratchBatch,
  describeScratchChild,
  readScratchState,
  removeScratchBatch,
  validateBatchMarker,
} from "../lib/browser_scratch.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { scratchAclFacts } from "./_fixtures/b6lr3_scratch_facts.mjs";
import {
  runProductionPreflightProcess,
  startMetadataDouble,
} from "./_fixtures/b6lr4_preflight_harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const scratchAdaptersPath = path.join(__dirname, "_fixtures", "b6lr2_scratch_adapters.mjs");

const SIX = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const RUN_ID = "b6lr5-run";
const REGISTRY = ACTIVE_REGISTRY_SHA256;
const ADAPTER = (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`;

/** A fresh batch with the injected ACL and path boundary doubles. */
function makeBatch({ sources = SIX, runId = RUN_ID, registrySha256 = REGISTRY, baseRoot = null } = {}) {
  const base = baseRoot ?? makeTempRoot("navia-b6lr5-batch-");
  const created = createBrowserScratchBatch({
    runId,
    registrySha256,
    sources,
    baseRoot: base,
    platform: "linux",
    mountDetector: () => true,
    toWindowsPath: ADAPTER,
    applyAcl: () => true,
    inspectAcl: () => scratchAclFacts(),
  });
  return { ...created, base };
}

/** The marker path of a child of a batch. */
function childMarkerPath(batch, childId) {
  return path.join(batch.root, childId, BROWSER_SCRATCH_MARKER);
}

/** The validation of the batch marker, as the production owner computes it. */
function validateBatch(batch) {
  const marker = JSON.parse(fs.readFileSync(path.join(batch.root, BROWSER_SCRATCH_MARKER), "utf8"));
  const state = readScratchState({ batchRoot: batch.root });
  return validateBatchMarker({
    marker,
    expected: { runId: RUN_ID, registrySha256: REGISTRY },
    batchRoot: batch.root,
    state,
  });
}

// ---------------------------------------------------------------------------
// R5.1 — the child-marker identity mutations
// ---------------------------------------------------------------------------

test("R5.1: every child marker is bound to the batch marker and to its declaration", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const markerPath = childMarkerPath(batch, childId);
  const original = fs.readFileSync(markerPath, "utf8");
  const marker = JSON.parse(original);

  // The POSITIVE control.
  const baseline = validateBatch(batch);
  assert.equal(baseline.ok, true, baseline.reasons.join(","));

  const mutations = [
    ["runId", { ...marker, runId: "another-run" }],
    ["registrySha256", { ...marker, registrySha256: "another-registry" }],
    ["childId", { ...marker, childId: "source-9-BV9NOPE" }],
    ["kind", { ...marker, kind: BROWSER_SCRATCH_KIND.PREFLIGHT }],
    ["order", { ...marker, order: "9" }],
    ["bvid", { ...marker, bvid: "BV9NOPE" }],
    ["createdAtUtc", { ...marker, createdAtUtc: new Date(Date.parse(batch.createdAtUtc) + 1000).toISOString() }],
    ["createdAtUtc (not canonical)", { ...marker, createdAtUtc: "11/1/2026" }],
    ["a missing key", (() => {
      const { schemaVersion, ...withoutSchema } = marker;
      return withoutSchema;
    })()],
    ["an extra key", { ...marker, extraKey: "substituted" }],
    ["a malformed value", { ...marker, runId: { nested: true } }],
  ];
  for (const [reason, mutated] of mutations) {
    fs.writeFileSync(markerPath, JSON.stringify(mutated));
    const verdict = validateBatch(batch);
    assert.equal(verdict.ok, false, `the mutation of ${reason} must be refused`);
    assert.equal(verdict.code, BROWSER_SCRATCH_FAILURE.MARKER);
    fs.writeFileSync(markerPath, original);
  }

  // The baseline is accepted again.
  assert.equal(validateBatch(batch).ok, true);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R5.1: a MISSING child marker and a duplicated declaration are refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const markerPath = childMarkerPath(batch, childId);
  const original = fs.readFileSync(markerPath, "utf8");

  // The marker of a DECLARED child is absent.
  fs.rmSync(markerPath, { force: true });
  const missing = validateBatch(batch);
  assert.equal(missing.ok, false, "the absent marker of a declared child must be refused");
  fs.writeFileSync(markerPath, original);

  // A DUPLICATED declaration.
  const batchMarkerPath = path.join(batch.root, BROWSER_SCRATCH_MARKER);
  const batchMarker = JSON.parse(fs.readFileSync(batchMarkerPath, "utf8"));
  fs.writeFileSync(batchMarkerPath, JSON.stringify({
    ...batchMarker,
    children: [...batchMarker.children, batchMarker.children[1]],
  }));
  const duplicated = validateBatch(batch);
  assert.equal(duplicated.ok, false, "a duplicated declaration must be refused");
  fs.writeFileSync(batchMarkerPath, JSON.stringify(batchMarker));

  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R5.2 — the transition identity mutations
// ---------------------------------------------------------------------------

test("R5.2: a transition without an identity leaves the state byte-for-byte unchanged", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const statePath = path.join(batch.root, BROWSER_SCRATCH_STATE_FILE);
  const before = fs.readFileSync(statePath);

  const identities = [
    ["a missing run", { runId: undefined, registrySha256: REGISTRY }],
    ["a null run", { runId: null, registrySha256: REGISTRY }],
    ["an empty run", { runId: "", registrySha256: REGISTRY }],
    ["a blank run", { runId: "   ", registrySha256: REGISTRY }],
    ["a missing registry", { runId: RUN_ID, registrySha256: undefined }],
    ["a null registry", { runId: RUN_ID, registrySha256: null }],
    ["an empty registry", { runId: RUN_ID, registrySha256: "" }],
    ["a blank registry", { runId: RUN_ID, registrySha256: "  " }],
    ["no identity at all", {}],
  ];
  for (const [reason, identity] of identities) {
    const begun = beginScratchChildConsumption({ batchRoot: batch.root, childId, ...identity });
    assert.equal(begun.ok, false, `the begin with ${reason} must be refused`);
    assert.deepEqual(begun.codes, [BROWSER_SCRATCH_FAILURE.MISSING]);
    assert.deepEqual(
      fs.readFileSync(statePath),
      before,
      `the state bytes must be unchanged after the begin with ${reason}`,
    );

    const completed = completeScratchChildConsumption({
      batchRoot: batch.root,
      childId,
      removed: true,
      ...identity,
    });
    assert.equal(completed.ok, false, `the completion with ${reason} must be refused`);
    assert.deepEqual(
      fs.readFileSync(statePath),
      before,
      `the state bytes must be unchanged after the completion with ${reason}`,
    );
  }
  // The state is untouched: the child is still DECLARED.
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((child) => child.childId === childId).state,
    BROWSER_SCRATCH_STATE.DECLARED,
  );
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R5.2: a WRONG transition identity leaves the state byte-for-byte unchanged", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const statePath = path.join(batch.root, BROWSER_SCRATCH_STATE_FILE);
  const before = fs.readFileSync(statePath);

  const wrong = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: "another-run",
    registrySha256: REGISTRY,
  });
  assert.equal(wrong.ok, false, "a wrong run must be refused");
  assert.deepEqual(fs.readFileSync(statePath), before, "the state bytes must be unchanged");

  const wrongRegistry = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: "another-registry",
  });
  assert.equal(wrongRegistry.ok, false, "a wrong registry must be refused");
  assert.deepEqual(fs.readFileSync(statePath), before, "the state bytes must be unchanged");

  const wrongCompletion = completeScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: "another-run",
    registrySha256: REGISTRY,
    removed: true,
  });
  assert.equal(wrongCompletion.ok, false, "a wrong completion identity must be refused");
  assert.deepEqual(fs.readFileSync(statePath), before, "the state bytes must be unchanged");

  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R5.2: a REPEATED and a CONCURRENT transition leave the state byte-for-byte unchanged", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order: SIX[0].order, bvid: SIX[0].bvid });
  const statePath = path.join(batch.root, BROWSER_SCRATCH_STATE_FILE);

  const begun = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.ok(begun.ok, begun.reason);
  const afterBegin = fs.readFileSync(statePath);

  // The REPEATED begin leaves the bytes unchanged.
  const repeated = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.equal(repeated.ok, false);
  assert.deepEqual(fs.readFileSync(statePath), afterBegin, "the state bytes must be unchanged");

  // The completion consumes the child.
  const completed = completeScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    removed: true,
  });
  assert.ok(completed.ok, completed.reason);
  const afterCompletion = fs.readFileSync(statePath);

  // The REPEATED completion leaves the bytes unchanged.
  const repeatedCompletion = completeScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    removed: true,
  });
  assert.equal(repeatedCompletion.ok, false);
  assert.deepEqual(fs.readFileSync(statePath), afterCompletion, "the state bytes must be unchanged");
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((child) => child.childId === childId).state,
    BROWSER_SCRATCH_STATE.CONSUMED,
  );
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R5.3 — the positive controls
// ---------------------------------------------------------------------------

test("R5.3: the PRODUCTION preflight reaches consumed with the exact identity", async () => {
  // The batch lives under the WINDOWS-local base: the production preflight
  // resolves the WINDOWS transport and its launch plan needs a canonical
  // drive path.
  const base = path.join(
    repoRoot,
    ".navia",
    `owned-browser-scratch-test-${process.pid}-${Date.now()}`,
  );
  const created = makeBatch({ baseRoot: base });
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      withPrerequisites: true,
      batch,
      batchRoot: batch.root,
      runId: RUN_ID,
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
      extraEnvironment: {
        NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
      },
    });
    assert.ok(run.receipt, "the receipt must be written");
    assert.equal(run.receipt.passed, true, `the preflight must be green: ${run.stderr}`);
    // The preflight child reached `consumed` after its removal was proved.
    const state = readScratchState({ batchRoot: batch.root });
    const entry = state.children.find((child) => child.childId === "preflight");
    assert.ok(entry, "the preflight child must be declared");
    assert.equal(entry.state, BROWSER_SCRATCH_STATE.CONSUMED);
    assert.ok(entry.consumedAtUtc, "the consumed instant must be recorded");
    // The child is gone.
    assert.equal(fs.existsSync(path.join(batch.root, "preflight")), false);
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  }
});

test("R5.3: the SOURCE closeout reaches consumed with the exact identity", async () => {
  const { driveRunner } = await import("./_fixtures/b6lr2_runner_driver.mjs");
  const run = await driveRunner({ scratchCleanupFault: false });
  assert.equal(run.completed.status, 0, `the runner must succeed: ${run.completed.stderr}`);
  assert.equal(run.receipt.disposition, "complete");
  // The source child reached `consumed` after its removal was proved.
  const state = run.state;
  assert.ok(state, "the consumption state must exist");
  const entry = state.children.find((child) => child.childId === run.batch.childIds[1]);
  assert.ok(entry, "the source child must be declared");
  assert.equal(entry.state, BROWSER_SCRATCH_STATE.CONSUMED);
  assert.ok(entry.consumedAtUtc, "the consumed instant must be recorded");
  assert.equal(fs.existsSync(run.scratchChildRoot), false, "the own child is removed");
  removeScratchBatch({ batch: run.batch });
  fs.rmSync(run.batchBase, { recursive: true, force: true });
});
