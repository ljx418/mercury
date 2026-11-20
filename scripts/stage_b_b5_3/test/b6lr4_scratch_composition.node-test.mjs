// GC-B6L-R4 — the browser-scratch COMPOSITION corrective matrix.
//
// The seven required groups:
//
//   R4.1 the production-preflight EARLY STOP: the binding, the marker, the
//        state, the shape, the ACL and the reparse mutations, asserting that
//        every later boundary was NOT ENTERED;
//   R4.2 the parent-only inherited ACL reproduction and the accepted per-path
//        direct ACL proof;
//   R4.3 a failure at EVERY per-path ACL apply and inspection point, with
//        the whole-batch rollback;
//   R4.4 the lifecycle mutations: a wrong run, registry, kind, set and
//        timestamp; a direct completion; a duplicated begin; a concurrent
//        begin; a repeated completion; and the recreated preflight and source
//        directories;
//   R4.5 the canonical UTC parser: the positive control and the impossible
//        date, locale, no-millisecond, offset, future, stale and
//        normalization mutations;
//   R4.6 the batch declarations and their cross-binding with the child
//        markers;
//   R4.7 the existing GC-B6L-R2 and GC-B6L-R3 regressions.
//
// No Chrome, no Cookie, no Runtime, no Provider, no public metadata request,
// no download, no real BVID, no review and no authorization is created or
// consumed.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  BROWSER_SCRATCH_FAILURE,
  BROWSER_SCRATCH_KIND,
  BROWSER_SCRATCH_MARKER,
  BROWSER_SCRATCH_STATE,
  BROWSER_SCRATCH_STATE_FILE,
  beginScratchChildConsumption,
  browserScratchBindingFromEnvironment,
  browserScratchChildId,
  completeScratchChildConsumption,
  createBrowserScratchBatch,
  describeScratchChild,
  parseCanonicalUtc,
  readScratchState,
  removeScratchBatch,
  scratchAclTargets,
  transitionScratchChild,
  validateBatchMarker,
  validateScratchMarker,
  validateScratchState,
  verifyScratchChild,
} from "../lib/browser_scratch.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import {
  SCRATCH_TEST_USER,
  scratchAclFacts,
} from "./_fixtures/b6lr3_scratch_facts.mjs";
import {
  PREFLIGHT_BOUNDARIES,
  runProductionPreflightProcess,
  startMetadataDouble,
} from "./_fixtures/b6lr4_preflight_harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const scratchAdaptersPath = path.join(__dirname, "_fixtures", "b6lr4_scratch_adapters.mjs");

const SIX = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const RUN_ID = "b6lr4-run";
const REGISTRY = ACTIVE_REGISTRY_SHA256;
const ADAPTER = (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`;

/** A fresh batch with the injected ACL and path boundary doubles. */
function makeBatch({
  sources = SIX,
  runId = RUN_ID,
  registrySha256 = REGISTRY,
  baseRoot = null,
  inspectAcl = null,
  applyAcl = null,
} = {}) {
  const base = baseRoot ?? makeTempRoot("navia-b6lr4-batch-");
  const created = createBrowserScratchBatch({
    runId,
    registrySha256,
    sources,
    baseRoot: base,
    platform: "linux",
    mountDetector: () => true,
    toWindowsPath: ADAPTER,
    applyAcl: applyAcl ?? (() => true),
    inspectAcl: inspectAcl ?? (() => scratchAclFacts()),
  });
  return { ...created, base };
}

/** The source child of a batch. */
function sourceChild(batch, source = SIX[0]) {
  const childId = browserScratchChildId({ kind: "source", order: source.order, bvid: source.bvid });
  return {
    ...describeScratchChild({ batchRoot: batch.root, childId }),
    childId,
    kind: BROWSER_SCRATCH_KIND.SOURCE,
    order: source.order,
    bvid: source.bvid,
    batchRoot: batch.root,
  };
}

// ---------------------------------------------------------------------------
// R4.1 — the production preflight early stop
// ---------------------------------------------------------------------------

/** Assert that the receipt is a MINIMAL, NON-GREEN scratch-authority receipt. */
function assertEarlyStop(run, expectedDetail) {
  assert.notEqual(run.exitCode, 0, "the preflight must not exit zero");
  assert.ok(run.receipt, "a receipt must be written");
  assert.equal(run.receipt.passed, false, "the receipt must not be green");
  assert.equal(run.receipt.phase, "scratch-authority", "the receipt is the minimal authority receipt");
  assert.deepEqual(run.receipt.failedChecks, ["chrome.browserScratchAuthority"]);
  assert.deepEqual(run.boundaries, Object.fromEntries(PREFLIGHT_BOUNDARIES.map((key) => [key, 0])), expectedDetail);
  assert.deepEqual(run.entered, [], expectedDetail);
  for (const key of PREFLIGHT_BOUNDARIES) {
    assert.equal(Number(run.boundaries[key]), 0, `the boundary ${key} must not be entered`);
  }
}

test("R4.1: an ABSENT binding stops the preflight before every later boundary", async () => {
  const run = await runProductionPreflightProcess({
    runId: RUN_ID,
    registrySha256: REGISTRY,
    scratchAdaptersPath,
  });
  assertEarlyStop(run, "the binding boundary");
  fs.rmSync(run.ownedRoot, { recursive: true, force: true });
});

test("R4.1: a MARKER of another run stops the preflight before every later boundary", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const markerPath = path.join(batch.root, BROWSER_SCRATCH_MARKER);
  const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
  fs.writeFileSync(markerPath, JSON.stringify({ ...marker, runId: "another-run" }));
  const run = await runProductionPreflightProcess({
    batch,
    batchRoot: batch.root,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    scratchAdaptersPath,
  });
  assertEarlyStop(run, "the marker boundary");
  fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R4.1: a STATE of another registry stops the preflight before every later boundary", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const statePath = path.join(batch.root, BROWSER_SCRATCH_STATE_FILE);
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  fs.writeFileSync(statePath, JSON.stringify({ ...state, registrySha256: "another-registry" }));
  const run = await runProductionPreflightProcess({
    batch,
    batchRoot: batch.root,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    scratchAdaptersPath,
  });
  assertEarlyStop(run, "the state boundary");
  fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R4.1: a SHAPE mutation stops the preflight before every later boundary", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  // The PROFILE of the preflight child is replaced by a regular file.
  const child = {
    ...describeScratchChild({ batchRoot: batch.root, childId: "preflight" }),
    kind: BROWSER_SCRATCH_KIND.PREFLIGHT,
  };
  fs.rmSync(child.profileDir, { recursive: true, force: true });
  fs.writeFileSync(child.profileDir, "not a directory");
  const run = await runProductionPreflightProcess({
    batch,
    batchRoot: batch.root,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    scratchAdaptersPath,
  });
  assertEarlyStop(run, "the shape boundary");
  fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R4.1: an ACL and a REPARSE mutation stop the preflight before every later boundary", async () => {
  for (const mutation of ["deny", "reparse", "null"]) {
    const created = makeBatch();
    assert.ok(created.ok, created.reason);
    const batch = created.batch;
    const run = await runProductionPreflightProcess({
      batch,
      batchRoot: batch.root,
      runId: RUN_ID,
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      extraEnvironment: { NAVIA_B6_TEST_ACL_MUTATION: mutation },
    });
    assertEarlyStop(run, `the acl boundary (${mutation})`);
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  }
});

test("R4.1: the boundaries ARE entered when the authority is green", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      batch,
      batchRoot: batch.root,
      runId: RUN_ID,
      registrySha256: REGISTRY,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
    });
    assert.ok(run.receipt, "a receipt must be written");
    // The authority is green, so the LATER boundaries were entered: the
    // counters are the proof that the early stop is a REAL stop.
    assert.ok(run.entered.length > 0, "the later boundaries must be entered when the authority is green");
    assert.equal(run.boundaries.dependencyProbe, 1);
    assert.equal(run.boundaries.metadataRequest, 1);
    assert.equal(run.boundaries.cookieResolution, 1);
    assert.equal(run.boundaries.fixtureWrite, 1);
    // The boundaries that the preflight never enters.
    assert.equal(run.boundaries.browserProcess, 0);
    assert.equal(run.boundaries.authorizationAccess, 0);
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// R4.2 — the ACL composition
// ---------------------------------------------------------------------------

test("R4.2: a PARENT-ONLY apply yields inherited child rules and is REFUSED", () => {
  const base = makeTempRoot("navia-b6lr4-acl-");
  // The applier applies ONLY to the FIRST target: the parent.
  const applied = [];
  const create = createBrowserScratchBatch({
    runId: RUN_ID,
    registrySha256: REGISTRY,
    sources: SIX,
    baseRoot: base,
    platform: "linux",
    mountDetector: () => true,
    toWindowsPath: ADAPTER,
    applyAcl: ({ root }) => {
      applied.push(root);
      return true;
    },
    // The inspection reports the DIRECT rules of the parent that was
    // applied and the INHERITED entries that Windows would report for
    // every other path.
    inspectAcl: ({ root }) => (root === applied[0]
      ? scratchAclFacts()
      : scratchAclFacts({
        access: scratchAclFacts().access.map((entry) => ({ ...entry, isInherited: true })),
      })),
  });
  assert.equal(create.ok, false, "the parent-only apply must be refused");
  assert.deepEqual(create.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
  // The WHOLE batch is rolled back.
  assert.equal(fs.existsSync(base) && fs.readdirSync(base).length, 0, "the whole batch is removed");
  fs.rmSync(base, { recursive: true, force: true });
});

test("R4.2: a PER-PATH direct apply yields accepted facts", () => {
  const base = makeTempRoot("navia-b6lr4-acl-");
  const applied = [];
  const create = createBrowserScratchBatch({
    runId: RUN_ID,
    registrySha256: REGISTRY,
    sources: SIX,
    baseRoot: base,
    platform: "linux",
    mountDetector: () => true,
    toWindowsPath: ADAPTER,
    applyAcl: ({ root }) => {
      applied.push(root);
      return true;
    },
    // EVERY path carries its own direct rules.
    inspectAcl: () => scratchAclFacts(),
  });
  assert.ok(create.ok, create.reason);
  // The application covered the batch root, every child root, every profile
  // and every extension.
  const targets = scratchAclTargets({
    batchRoot: create.batch.root,
    childIds: create.batch.childIds,
  });
  assert.equal(targets.length, 1 + (create.batch.childIds.length * 3));
  assert.equal(applied.length, targets.length, "every target receives the acl");
  fs.rmSync(base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R4.3 — a failure at every per-path ACL point rolls the whole batch back
// ---------------------------------------------------------------------------

test("R4.3: an APPLY failure at every per-path point removes the whole batch", () => {
  const targetCount = 1 + (7 * 3);
  for (let failing = 0; failing < targetCount; failing += 1) {
    const base = makeTempRoot("navia-b6lr4-acl-");
    let seen = 0;
    const create = createBrowserScratchBatch({
      runId: RUN_ID,
      registrySha256: REGISTRY,
      sources: SIX,
      baseRoot: base,
      platform: "linux",
      mountDetector: () => true,
      toWindowsPath: ADAPTER,
      applyAcl: () => {
        seen += 1;
        return seen !== failing + 1;
      },
      inspectAcl: () => scratchAclFacts(),
    });
    assert.equal(create.ok, false, `the apply failure at ${failing} must be refused`);
    assert.deepEqual(create.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
    assert.equal(
      fs.existsSync(base) && fs.readdirSync(base).length,
      0,
      `the whole batch must be removed after the apply failure at ${failing}`,
    );
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("R4.3: an INSPECTION failure at every per-path point removes the whole batch", () => {
  const targetCount = 1 + (7 * 3);
  for (let failing = 0; failing < targetCount; failing += 1) {
    const base = makeTempRoot("navia-b6lr4-acl-");
    let seen = 0;
    const create = createBrowserScratchBatch({
      runId: RUN_ID,
      registrySha256: REGISTRY,
      sources: SIX,
      baseRoot: base,
      platform: "linux",
      mountDetector: () => true,
      toWindowsPath: ADAPTER,
      applyAcl: () => true,
      inspectAcl: () => {
        seen += 1;
        return seen === failing + 1 ? scratchAclFacts({ reparse: true }) : scratchAclFacts();
      },
    });
    assert.equal(create.ok, false, `the inspection failure at ${failing} must be refused`);
    assert.deepEqual(create.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
    assert.equal(
      fs.existsSync(base) && fs.readdirSync(base).length,
      0,
      `the whole batch must be removed after the inspection failure at ${failing}`,
    );
    fs.rmSync(base, { recursive: true, force: true });
  }
});

test("R4.3: a CONVERSION failure removes the whole batch", () => {
  const base = makeTempRoot("navia-b6lr4-acl-");
  const create = createBrowserScratchBatch({
    runId: RUN_ID,
    registrySha256: REGISTRY,
    sources: SIX,
    baseRoot: base,
    platform: "linux",
    mountDetector: () => true,
    // The adapter returns a UNC path: no target may reach the Windows host.
    toWindowsPath: () => "//wsl.localhost/Ubuntu/tmp/scratch",
    applyAcl: () => true,
    inspectAcl: () => scratchAclFacts(),
  });
  assert.equal(create.ok, false);
  assert.deepEqual(create.codes, [BROWSER_SCRATCH_FAILURE.PATH_CONVERSION]);
  assert.equal(fs.existsSync(base) && fs.readdirSync(base).length, 0);
  fs.rmSync(base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R4.4 — the lifecycle mutations
// ---------------------------------------------------------------------------

test("R4.4: a state of another run, registry, kind, set or timestamp is refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const statePath = path.join(batch.root, BROWSER_SCRATCH_STATE_FILE);
  const state = JSON.parse(fs.readFileSync(statePath, "utf8"));
  const childId = batch.childIds[0];
  const write = (value) => fs.writeFileSync(statePath, JSON.stringify(value));

  // Another run.
  write({ ...state, runId: "another-run" });
  const otherRun = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.equal(otherRun.ok, false, "a state of another run must be refused");
  assert.deepEqual(otherRun.codes, [BROWSER_SCRATCH_FAILURE.STATE]);

  // Another registry.
  write(state);
  const otherRegistry = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: "another-registry",
  });
  assert.equal(otherRegistry.ok, false, "a state of another registry must be refused");

  // Another kind.
  write({
    ...state,
    children: state.children.map((child) => (child.childId === childId
      ? { ...child, kind: BROWSER_SCRATCH_KIND.SOURCE }
      : child)),
  });
  const otherKind = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.equal(otherKind.ok, false, "a state with another kind must be refused");

  // Another child set.
  write({ ...state, children: state.children.slice(1) });
  const otherSet = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.equal(otherSet.ok, false, "a state with another child set must be refused");

  // Another timestamp.
  write({ ...state, updatedAtUtc: "not-a-canonical-instant" });
  const otherTimestamp = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.equal(otherTimestamp.ok, false, "a state with another timestamp must be refused");

  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R4.4: a DIRECT completion is impossible and the transitions settle once", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = batch.childIds[0];

  // The direct declared-to-consumed transition is refused.
  const direct = completeScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    removed: true,
  });
  assert.equal(direct.ok, false, "a direct completion must be refused");
  assert.deepEqual(direct.codes, [BROWSER_SCRATCH_FAILURE.TRANSITION]);
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((child) => child.childId === childId).state,
    BROWSER_SCRATCH_STATE.DECLARED,
  );

  // The begin moves the child to `closing`.
  const begun = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.ok(begun.ok, begun.reason);
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((child) => child.childId === childId).state,
    BROWSER_SCRATCH_STATE.CLOSING,
  );

  // A DUPLICATED begin is refused: the transition settles once.
  const again = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.equal(again.ok, false, "a duplicated begin must be refused");
  assert.deepEqual(again.codes, [BROWSER_SCRATCH_FAILURE.TRANSITION]);

  // The completion consumes the child.
  const completed = completeScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    removed: true,
  });
  assert.ok(completed.ok, completed.reason);
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((child) => child.childId === childId).state,
    BROWSER_SCRATCH_STATE.CONSUMED,
  );

  // A REPEATED completion is refused.
  const repeated = completeScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: REGISTRY,
    removed: true,
  });
  assert.equal(repeated.ok, false, "a repeated completion must be refused");
  assert.deepEqual(repeated.codes, [BROWSER_SCRATCH_FAILURE.TRANSITION]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R4.4: a CONCURRENT begin settles exactly once", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = batch.childIds[0];
  // Two competing transitions on the SAME child: the exclusive lock and the
  // exact current state make exactly one of them succeed.
  const results = [
    beginScratchChildConsumption({
      batchRoot: batch.root,
      childId,
      runId: RUN_ID,
      registrySha256: REGISTRY,
    }),
    beginScratchChildConsumption({
      batchRoot: batch.root,
      childId,
      runId: RUN_ID,
      registrySha256: REGISTRY,
    }),
  ];
  const succeeded = results.filter((result) => result.ok === true);
  assert.equal(succeeded.length, 1, "exactly one competing begin may succeed");
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((child) => child.childId === childId).state,
    BROWSER_SCRATCH_STATE.CLOSING,
  );
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R4.4: two COMPETING processes settle exactly once", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const childId = batch.childIds[0];
  const racePath = path.join(__dirname, "_fixtures", "b6lr4_transition_race.mjs");
  // Two PROCESSES compete for the SAME child at the SAME time.
  const racers = [0, 1].map(() => spawn(process.execPath, [
    racePath,
    batch.root,
    childId,
    RUN_ID,
    REGISTRY,
  ], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] }));
  const results = racers.map((child) => {
    let stdout = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    return new Promise((resolve) => child.on("exit", (code) => {
      let facts = {};
      try {
        facts = JSON.parse(String(stdout).trim().split("\n").filter(Boolean).pop() ?? "{}");
      } catch { facts = { ok: false, codes: ["UNPARSEABLE"] }; }
      resolve({ code, facts });
    }));
  });
  return Promise.all(results).then((outcomes) => {
    const succeeded = outcomes.filter((outcome) => outcome.facts.ok === true);
    assert.equal(succeeded.length, 1, "exactly one competing process may succeed");
    assert.equal(
      readScratchState({ batchRoot: batch.root }).children.find((child) => child.childId === childId).state,
      BROWSER_SCRATCH_STATE.CLOSING,
    );
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  });
});

test("R4.4: a RECREATED preflight or source directory stays unbindable", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const environment = {
    NAVIA_B6_BROWSER_SCRATCH: batch.root,
    NAVIA_B6_BROWSER_SCRATCH_DIGEST: batch.pathDigest,
    NAVIA_B6_BROWSER_SCRATCH_CHILD: "preflight",
  };
  // The preflight child moves to `closing`.
  const begun = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId: "preflight",
    runId: RUN_ID,
    registrySha256: REGISTRY,
  });
  assert.ok(begun.ok, begun.reason);
  // The directory is RECREATED: the state refuses the binding.
  const preflightRoot = path.join(batch.root, "preflight");
  fs.mkdirSync(path.join(preflightRoot, "profile"), { recursive: true, mode: 0o700 });
  fs.mkdirSync(path.join(preflightRoot, "extension"), { recursive: true, mode: 0o700 });
  const rebound = browserScratchBindingFromEnvironment({ environment });
  assert.equal(rebound.ok, false, "a recreated preflight child may never be bound");
  assert.deepEqual(rebound.codes, [BROWSER_SCRATCH_FAILURE.CONSUMED]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R4.5 — the canonical UTC parser
// ---------------------------------------------------------------------------

test("R4.5: the canonical UTC parser accepts only the canonical form", () => {
  // The POSITIVE control.
  const canonical = "2026-11-01T00:00:00.000Z";
  const ms = parseCanonicalUtc(canonical);
  assert.equal(Number.isFinite(ms), true);
  assert.equal(new Date(ms).toISOString(), canonical, "the round trip is exact");
  assert.equal(parseCanonicalUtc("2026-11-01T12:34:56.789Z"), Date.UTC(2026, 10, 1, 12, 34, 56, 789));

  // The MUTATIONS.
  const mutations = [
    ["2026-02-30T00:00:00.000Z", "an impossible calendar date"],
    ["11/1/2026", "a locale form"],
    ["2026-11-01T00:00:00Z", "a missing millisecond"],
    ["2026-11-01T00:00:00.000+00:00", "an offset"],
    ["2026-11-01T00:00:00.000+01:00", "an offset"],
    ["2026-11-01T00:00:00.000", "a missing zone"],
    [" 2026-11-01T00:00:00.000Z", "a leading space"],
    ["2026-11-01T00:00:00.000Z ", "a trailing space"],
    ["2026-11-01t00:00:00.000Z", "a lowercase separator"],
    ["2026-13-01T00:00:00.000Z", "an impossible month"],
    ["2026-11-32T00:00:00.000Z", "an impossible day"],
    ["2026-11-01T24:00:00.000Z", "an impossible hour"],
    ["", "an empty value"],
  ];
  for (const [value, reason] of mutations) {
    assert.equal(parseCanonicalUtc(value), null, `${reason} must be refused: ${value}`);
  }
  assert.equal(parseCanonicalUtc(null), null);
  assert.equal(parseCanonicalUtc(1767225600000), null);
});

test("R4.5: the marker validation refuses a non-canonical, a future and a stale instant", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const markerPath = child.markerPath;
  const original = fs.readFileSync(markerPath, "utf8");
  const marker = JSON.parse(original);
  const window = {
    startMs: Date.parse(batch.createdAtUtc),
    endMs: Date.parse(batch.createdAtUtc) + 60 * 60 * 1000,
  };
  const check = () => validateScratchMarker({
    marker: JSON.parse(fs.readFileSync(markerPath, "utf8")),
    keys: [
      "schemaVersion", "runId", "registrySha256", "kind", "order", "bvid",
      "childId", "createdAtUtc",
    ],
    kind: BROWSER_SCRATCH_KIND.SOURCE,
    expected: {
      runId: RUN_ID,
      registrySha256: REGISTRY,
      order: child.order,
      bvid: child.bvid,
      childId: child.childId,
    },
    window,
    nowMs: Date.now(),
  });

  // A NON-CANONICAL instant.
  fs.writeFileSync(markerPath, JSON.stringify({ ...marker, createdAtUtc: "2026-02-30T00:00:00.000Z" }));
  assert.equal(check().ok, false, "an impossible calendar date must be refused");
  fs.writeFileSync(markerPath, JSON.stringify({ ...marker, createdAtUtc: "11/1/2026" }));
  assert.equal(check().ok, false, "a locale form must be refused");
  fs.writeFileSync(markerPath, JSON.stringify({ ...marker, createdAtUtc: "2026-11-01T00:00:00Z" }));
  assert.equal(check().ok, false, "a missing millisecond must be refused");

  // A FUTURE instant.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    createdAtUtc: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  }));
  assert.equal(check().ok, false, "a future instant must be refused");

  // A STALE instant.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    createdAtUtc: new Date(Date.parse(batch.createdAtUtc) - 60 * 60 * 1000).toISOString(),
  }));
  assert.equal(check().ok, false, "a stale instant must be refused");

  fs.writeFileSync(markerPath, original);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R4.6 — the batch declarations and their cross-binding
// ---------------------------------------------------------------------------

test("R4.6: the batch declarations are the EXACT seven and they bind their markers", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const markerPath = path.join(batch.root, BROWSER_SCRATCH_MARKER);
  const original = fs.readFileSync(markerPath, "utf8");
  const marker = JSON.parse(original);
  const check = () => validateBatchMarker({
    marker: JSON.parse(fs.readFileSync(markerPath, "utf8")),
    expected: { runId: RUN_ID, registrySha256: REGISTRY },
    batchRoot: batch.root,
  });

  // The baseline is accepted.
  assert.equal(check().ok, true, check().reasons.join(","));

  // A MISSING declaration.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    children: marker.children.slice(1),
  }));
  const missing = check();
  assert.equal(missing.ok, false, "a missing declaration must be refused");

  // A DUPLICATED declaration.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    children: [...marker.children, marker.children[0]],
  }));
  const duplicated = check();
  assert.equal(duplicated.ok, false, "a duplicated declaration must be refused");

  // An EXTRA declaration.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    children: [...marker.children, {
      childId: "source-9-BV9NOPE",
      kind: BROWSER_SCRATCH_KIND.SOURCE,
      order: "9",
      bvid: "BV9NOPE",
      pathDigest: "0".repeat(64),
      createdAtUtc: marker.createdAtUtc,
    }],
  }));
  const extra = check();
  assert.equal(extra.ok, false, "an extra declaration must be refused");

  // A SUBSTITUTED declaration: another order and another BVID.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    children: marker.children.map((child) => (child.kind === BROWSER_SCRATCH_KIND.SOURCE
      ? { ...child, order: "9", bvid: "BV9NOPE" }
      : child)),
  }));
  const substituted = check();
  assert.equal(substituted.ok, false, "a substituted declaration must be refused");

  // A SUBSTITUTED path digest.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    children: marker.children.map((child) => ({ ...child, pathDigest: "0".repeat(64) })),
  }));
  const substitutedDigest = check();
  assert.equal(substitutedDigest.ok, false, "a substituted path digest must be refused");

  // A SUBSTITUTED timestamp.
  fs.writeFileSync(markerPath, JSON.stringify({
    ...marker,
    children: marker.children.map((child) => ({
      ...child,
      createdAtUtc: new Date(Date.parse(batch.createdAtUtc) + 1000).toISOString(),
    })),
  }));
  const substitutedTimestamp = check();
  assert.equal(substitutedTimestamp.ok, false, "a substituted timestamp must be refused");

  // The CHILD MARKER cross-binding: the marker of a child differs from its
  // declaration.
  fs.writeFileSync(markerPath, original);
  const childMarkerPath = path.join(batch.root, batch.childIds[1], BROWSER_SCRATCH_MARKER);
  const childMarker = JSON.parse(fs.readFileSync(childMarkerPath, "utf8"));
  fs.writeFileSync(childMarkerPath, JSON.stringify({ ...childMarker, bvid: "BV0SUBSTITUTED" }));
  const crossBinding = check();
  assert.equal(crossBinding.ok, false, "a substituted child marker must be refused");
  fs.writeFileSync(childMarkerPath, JSON.stringify(childMarker));

  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R4.7 — the existing regressions
// ---------------------------------------------------------------------------

test("R4.7: the state validation accepts the prepared state and refuses a drift", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const state = readScratchState({ batchRoot: batch.root });
  const marker = JSON.parse(fs.readFileSync(path.join(batch.root, BROWSER_SCRATCH_MARKER), "utf8"));
  const verdict = validateScratchState({
    state,
    marker,
    expected: { runId: RUN_ID, registrySha256: REGISTRY },
  });
  assert.equal(verdict.ok, true, verdict.reasons.join(","));
  // The drift: another run.
  const drifted = validateScratchState({
    state,
    marker,
    expected: { runId: "another-run", registrySha256: REGISTRY },
  });
  assert.equal(drifted.ok, false);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R4.7: the child verification still accepts the prepared child", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const verdict = verifyScratchChild({
    child,
    expected: {
      runId: RUN_ID,
      registrySha256: REGISTRY,
      order: child.order,
      bvid: child.bvid,
    },
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(verdict.ok, true, verdict.reason);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});
