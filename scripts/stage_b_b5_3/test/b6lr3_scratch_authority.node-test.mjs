// GC-B6L-R3 — the browser-scratch AUTHORITY corrective matrix.
//
// The seven required groups:
//
//   R3.1 the filesystem SHAPE mutations: a regular file, a FIFO or an
//        unsupported type in place of the child root, the profile or the
//        extension; an unknown entry; a missing or malformed marker;
//   R3.2 the Windows REPARSE mutations, independently at the child root, at
//        the profile and at the extension;
//   R3.3 the ACL mutations: a missing SYSTEM, a missing current user, a deny
//        ACE, an inherited ACE, a duplicate, an unexpected principal, a wrong
//        owner and a malformed or null output;
//   R3.4 the MARKER and LIFECYCLE mutations: an exact key set, an invalid, a
//        future and a stale timestamp, a wrong run, registry, order and BVID,
//        the recreation of a deleted child and a cross-source replay;
//   R3.5 the PRODUCTION PREFLIGHT process mutations for the run and the
//        registry and for the cleanup failure: the receipt and the official
//        flow are non-positive;
//   R3.6 the REAL ChildProcess asynchronous error: one settle-once owner, the
//        batch root removed, a stable code and no unhandled event;
//   R3.7 the OFFICIAL prepare entrypoint composition with the production
//        owners and only the OS, Windows, Provider and network boundaries
//        doubled.
//
// No Chrome, no Cookie, no Runtime media work, no Provider, no download, no
// real BVID, no review and no authorization is created or consumed.

import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  BROWSER_SCRATCH_FAILURE,
  BROWSER_SCRATCH_KIND,
  BROWSER_SCRATCH_MARKER,
  BROWSER_SCRATCH_PHASE,
  BROWSER_SCRATCH_STATE,
  CHILD_MARKER_KEYS,
  beginScratchChildConsumption,
  browserScratchBindingFromEnvironment,
  browserScratchChildId,
  completeScratchChildConsumption,
  createBrowserScratchBatch,
  describeScratchChild,
  inspectScratchShape,
  readScratchState,
  removeScratchBatch,
  removeScratchChild,
  scratchCleanupDisposition,
  validateScratchAcl,
  validateScratchMarker,
  verifyScratchChild,
} from "../lib/browser_scratch.mjs";
import {
  CANDIDATE_FLOW_FAILURE,
  runOfficialCandidateFlow,
  settleChildProcess,
  validatePreflightReceipt,
} from "../lib/candidate_flow.mjs";
import {
  BROWSER_AUTHORITY_ENV,
  resolveBrowserTransportAuthority,
  serializeBrowserTransportAuthority,
} from "../lib/browser_launch.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { createOwnedPrerequisiteState } from "./_fixtures/sealed_v2_handoff.mjs";
import { BENIGN_RUNTIME_CHILD_PROGRAM } from "./_fixtures/b6_runtime_double.mjs";
import { runProductionPreflightProcess as runOwnedPreflightFixture } from "./_fixtures/b6lr4_preflight_harness.mjs";
import {
  SCRATCH_TEST_SYSTEM,
  SCRATCH_TEST_USER,
  scratchAclFacts,
  scratchAccessEntries,
} from "./_fixtures/b6lr3_scratch_facts.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const harnessDir = path.join(repoRoot, "scripts/stage_b_b5_3");
const preflightPath = path.join(harnessDir, "production_preflight.mjs");
const scratchAdaptersPath = path.join(__dirname, "_fixtures", "b6lr2_scratch_adapters.mjs");
const entrypointPath = path.join(harnessDir, "prepare_candidate.mjs");

const SIX = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const RUN_ID = "b6lr3-run";
const ADAPTER = (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`;
const WINDOWS_AUTHORITY = resolveBrowserTransportAuthority({
  environment: { NAVIA_BROWSER_EXECUTABLE: "/mnt/c/synthetic/chrome.exe" },
  platform: "linux",
}).authority;

/** A fresh batch with the injected ACL and path boundary doubles. */
function makeBatch({
  sources = SIX,
  runId = RUN_ID,
  registrySha256 = ACTIVE_REGISTRY_SHA256,
  baseRoot = null,
  inspectAcl = null,
  applyAcl = () => true,
  createdAtUtc = null,
} = {}) {
  const base = baseRoot ?? makeTempRoot("navia-b6lr3-batch-");
  const created = createBrowserScratchBatch({
    runId,
    registrySha256,
    sources,
    baseRoot: base,
    platform: "linux",
    mountDetector: () => true,
    toWindowsPath: ADAPTER,
    applyAcl,
    inspectAcl: inspectAcl ?? (() => scratchAclFacts()),
    createdAtUtc,
  });
  return { ...created, base };
}

/** The descriptor of a source child of a batch. */
function sourceChild(batch, source = SIX[0]) {
  const childId = browserScratchChildId({ kind: "source", order: source.order, bvid: source.bvid });
  return {
    ...describeScratchChild({ batchRoot: batch.root, childId }),
    childId,
    kind: BROWSER_SCRATCH_KIND.SOURCE,
    order: source.order,
    bvid: source.bvid,
  };
}

/** The expected identity of a source child. */
function sourceExpectation(source = SIX[0], batch = null) {
  return {
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    order: source.order,
    bvid: source.bvid,
    window: batch
      ? { startMs: Date.parse(batch.createdAtUtc), endMs: Date.parse(batch.createdAtUtc) + 60 * 60 * 1000 }
      : null,
    declaredCreatedAtUtc: batch?.createdAtUtc ?? null,
  };
}

// ---------------------------------------------------------------------------
// R3.1 — the filesystem shape mutations
// ---------------------------------------------------------------------------

test("R3.1: the child root, the profile and the extension must be directories", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);

  // The baseline: the exact shape is accepted.
  const baseline = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(baseline.ok, true, baseline.reason);

  // The PROFILE is replaced by a regular file.
  fs.rmSync(child.profileDir, { recursive: true, force: true });
  fs.writeFileSync(child.profileDir, "not a directory");
  const profileFile = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(profileFile.ok, false);
  assert.deepEqual(profileFile.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);

  // The EXTENSION is replaced by a regular file.
  fs.rmSync(child.fixtureDir, { recursive: true, force: true });
  fs.writeFileSync(child.fixtureDir, "not a directory");
  const extensionFile = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(extensionFile.ok, false);
  assert.deepEqual(extensionFile.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);

  // The CHILD ROOT is replaced by a regular file.
  fs.rmSync(child.root, { recursive: true, force: true });
  fs.writeFileSync(child.root, "not a directory");
  const rootFile = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(rootFile.ok, false);
  assert.deepEqual(rootFile.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.1: an UNSUPPORTED type in place of the profile is refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  fs.rmSync(child.profileDir, { recursive: true, force: true });
  // A FIFO is a directory-shaped path that is NOT a directory.
  const mkfifo = spawnSync("mkfifo", [child.profileDir], { encoding: "utf8" });
  assert.equal(mkfifo.status, 0, `mkfifo must be available: ${mkfifo.stderr}`);
  const verdict = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.1: an UNKNOWN entry in the child or in the extension is refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);

  // An unknown entry in the CHILD directory.
  fs.writeFileSync(path.join(child.root, "unexpected-file"), "x");
  const unknownChild = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(unknownChild.ok, false);
  assert.deepEqual(unknownChild.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);
  fs.rmSync(path.join(child.root, "unexpected-file"), { force: true });

  // An unknown entry in the EXTENSION directory, before the fixture.
  fs.writeFileSync(path.join(child.fixtureDir, "unexpected-file"), "x");
  const unknownExtension = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(unknownExtension.ok, false);
  assert.deepEqual(unknownExtension.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);
  fs.rmSync(path.join(child.fixtureDir, "unexpected-file"), { force: true });

  // The baseline is accepted again.
  const baseline = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(baseline.ok, true, baseline.reason);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.1: a missing or a malformed marker is refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);

  // The marker is MISSING.
  const markerPath = child.markerPath;
  const original = fs.readFileSync(markerPath, "utf8");
  fs.rmSync(markerPath, { force: true });
  const missing = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.codes, [BROWSER_SCRATCH_FAILURE.MISSING]);

  // The marker is MALFORMED.
  fs.writeFileSync(markerPath, "{ not json");
  const malformed = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(malformed.ok, false);
  assert.deepEqual(malformed.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  fs.writeFileSync(markerPath, original);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.1: the POST-FIXTURE phase accepts exactly the declared generated subtree", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const subtree = path.join(child.fixtureDir, "generated-fixture");
  fs.mkdirSync(subtree, { recursive: true, mode: 0o700 });

  // The declared subtree is accepted.
  const declared = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    phase: BROWSER_SCRATCH_PHASE.POST_FIXTURE,
    generatedSubtree: subtree,
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(declared.ok, true, declared.reason);

  // An UNDECLARED entry beside the subtree is refused.
  fs.mkdirSync(path.join(child.fixtureDir, "another-fixture"), { recursive: true, mode: 0o700 });
  const undeclared = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    phase: BROWSER_SCRATCH_PHASE.POST_FIXTURE,
    generatedSubtree: subtree,
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(undeclared.ok, false);
  assert.deepEqual(undeclared.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);

  // A subtree that is not a directory is refused.
  fs.rmSync(subtree, { recursive: true, force: true });
  fs.writeFileSync(subtree, "not a directory");
  const notADirectory = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    phase: BROWSER_SCRATCH_PHASE.POST_FIXTURE,
    generatedSubtree: subtree,
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(notADirectory.ok, false);
  assert.deepEqual(notADirectory.codes, [BROWSER_SCRATCH_FAILURE.SHAPE]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R3.2 — the Windows reparse mutations
// ---------------------------------------------------------------------------

test("R3.2: a reparse point at the child, at the profile or at the extension is fatal", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  // The inspector is PATH AWARE: it reports the reparse state of the
  // requested path only.
  const reparseAt = (target) => (facts) => {
    // The adapter maps the owned path to its converted form, so the tail of
    // the converted path is the tail of the owned one.
    const tail = String(target).replace(/^\/tmp/, "");
    if (String(facts.root ?? "").endsWith(tail)) {
      return scratchAclFacts({ reparse: true });
    }
    return scratchAclFacts();
  };

  for (const [label, path] of [["child", child.root], ["profile", child.profileDir], ["extension", child.fixtureDir]]) {
    const verdict = verifyScratchChild({
      child,
      expected: sourceExpectation(SIX[0], batch),
      inspectAcl: reparseAt(path),
      toWindowsPath: ADAPTER,
    });
    assert.equal(verdict.ok, false, `the reparse point of the ${label} must be fatal`);
    assert.deepEqual(verdict.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
  }
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R3.3 — the ACL mutations
// ---------------------------------------------------------------------------

test("R3.3: the ACL comparison is EXACT", () => {
  // The baseline: the applied set is accepted.
  assert.equal(validateScratchAcl(scratchAclFacts()).ok, true);

  // The SYSTEM entry is missing.
  const withoutSystem = scratchAclFacts({ access: [scratchAccessEntries()[0]] });
  assert.equal(validateScratchAcl(withoutSystem).ok, false, "a missing SYSTEM is refused");

  // The current user is missing.
  const withoutUser = scratchAclFacts({ access: [scratchAccessEntries()[1]] });
  assert.equal(validateScratchAcl(withoutUser).ok, false, "a missing current user is refused");

  // A DENY entry.
  const withDeny = scratchAclFacts({
    access: [
      ...scratchAccessEntries(),
      {
        principal: "Everyone",
        type: "Deny",
        rights: "FullControl",
        inheritanceFlags: "ContainerInherit,ObjectInherit",
        propagationFlags: "None",
        isInherited: false,
      },
    ],
  });
  assert.equal(validateScratchAcl(withDeny).ok, false, "a deny entry is refused");

  // An INHERITED entry.
  const withInherited = scratchAclFacts({
    access: scratchAccessEntries().map((entry) => ({ ...entry, isInherited: true })),
  });
  assert.equal(validateScratchAcl(withInherited).ok, false, "an inherited entry is refused");

  // A DUPLICATED entry.
  const withDuplicate = scratchAclFacts({
    access: [...scratchAccessEntries(), scratchAccessEntries()[0]],
  });
  assert.equal(validateScratchAcl(withDuplicate).ok, false, "a duplicated entry is refused");

  // An UNEXPECTED principal.
  const withEveryone = scratchAclFacts({
    access: [
      { ...scratchAccessEntries()[0], principal: "Everyone" },
      scratchAccessEntries()[1],
    ],
  });
  assert.equal(validateScratchAcl(withEveryone).ok, false, "an unexpected principal is refused");

  // A WRONG owner.
  assert.equal(
    validateScratchAcl(scratchAclFacts({ owner: "NT AUTHORITY\\SYSTEM" })).ok,
    false,
    "a wrong owner is refused",
  );

  // The INHERITANCE is not disabled.
  assert.equal(
    validateScratchAcl(scratchAclFacts({ inheritanceProtected: false })).ok,
    false,
    "an enabled inheritance is refused",
  );

  // The PROTECTION flags are not canonical.
  assert.equal(
    validateScratchAcl(scratchAclFacts({ canonical: false })).ok,
    false,
    "a non-canonical protection flag is refused",
  );

  // A MALFORMED or a NULL output.
  assert.equal(validateScratchAcl(null).ok, false);
  assert.equal(validateScratchAcl({}).ok, false);
  assert.equal(validateScratchAcl({ access: "not an array" }).ok, false);
  assert.equal(validateScratchAcl({ access: [null] }).ok, false);
});

test("R3.3: a NULL-like principal is refused and named", () => {
  const verdict = validateScratchAcl(scratchAclFacts({
    access: [{
      principal: "null",
      type: "Allow",
      rights: "FullControl",
      inheritanceFlags: "ContainerInherit,ObjectInherit",
      propagationFlags: "None",
      isInherited: false,
    }],
  }));
  assert.equal(verdict.ok, false);
  assert.equal(
    verdict.reasons.some((reason) => reason.includes("null-like")),
    true,
    `the refusal must name the null-like principal: ${verdict.reasons.join(",")}`,
  );
});

test("R3.3: a malformed ACL output refuses the whole child", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const verdict = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => null,
    toWindowsPath: ADAPTER,
  });
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R3.4 — the marker and lifecycle mutations
// ---------------------------------------------------------------------------

test("R3.4: the marker carries the EXACT key set", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const markerPath = child.markerPath;
  const original = fs.readFileSync(markerPath, "utf8");
  const marker = JSON.parse(original);

  // An EXTRA key.
  fs.writeFileSync(markerPath, JSON.stringify({ ...marker, extraKey: true }));
  const extra = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(extra.ok, false);
  assert.deepEqual(extra.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  // A MISSING key.
  const { createdAtUtc, ...withoutTimestamp } = marker;
  fs.writeFileSync(markerPath, JSON.stringify(withoutTimestamp));
  const missing = verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  fs.writeFileSync(markerPath, original);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.4: an invalid, a future and a stale creation timestamp are refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const markerPath = child.markerPath;
  const original = fs.readFileSync(markerPath, "utf8");
  const marker = JSON.parse(original);

  const write = (value) => fs.writeFileSync(markerPath, JSON.stringify({ ...marker, createdAtUtc: value }));
  const check = () => verifyScratchChild({
    child,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });

  // An INVALID timestamp.
  write("not-a-timestamp");
  const invalid = check();
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  // A FUTURE timestamp.
  write(new Date(Date.now() + 60 * 60 * 1000).toISOString());
  const future = check();
  assert.equal(future.ok, false);
  assert.deepEqual(future.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  // A STALE timestamp: before the batch was created.
  write(new Date(Date.parse(batch.createdAtUtc) - 60 * 60 * 1000).toISOString());
  const stale = check();
  assert.equal(stale.ok, false);
  assert.deepEqual(stale.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  // A REPLAYED timestamp: a valid instant, but not the declared one.
  write(new Date(Date.parse(batch.createdAtUtc) + 1000).toISOString());
  const replayed = check();
  assert.equal(replayed.ok, false);
  assert.deepEqual(replayed.codes, [BROWSER_SCRATCH_FAILURE.MARKER]);

  fs.writeFileSync(markerPath, original);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.4: a wrong run, registry, order and BVID are refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);

  const wrongRun = verifyScratchChild({
    child,
    expected: { ...sourceExpectation(SIX[0], batch), runId: "another-run" },
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(wrongRun.ok, false);
  assert.deepEqual(wrongRun.codes, [BROWSER_SCRATCH_FAILURE.DRIFTED]);

  const wrongRegistry = verifyScratchChild({
    child,
    expected: { ...sourceExpectation(SIX[0], batch), registrySha256: "another-registry" },
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(wrongRegistry.ok, false);
  assert.deepEqual(wrongRegistry.codes, [BROWSER_SCRATCH_FAILURE.DRIFTED]);

  const wrongOrder = verifyScratchChild({
    child,
    expected: { ...sourceExpectation(SIX[1], batch), bvid: SIX[0].bvid },
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(wrongOrder.ok, false);
  assert.deepEqual(wrongOrder.codes, [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE]);

  const wrongBvid = verifyScratchChild({
    child,
    expected: { ...sourceExpectation(SIX[0], batch), bvid: SIX[1].bvid },
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(wrongBvid.ok, false);
  assert.deepEqual(wrongBvid.codes, [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.4: a removed child may never be recreated or reused in the same run", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const childId = child.childId;
  const environment = {
    NAVIA_B6_BROWSER_SCRATCH: batch.root,
    NAVIA_B6_BROWSER_SCRATCH_DIGEST: batch.pathDigest,
    NAVIA_B6_BROWSER_SCRATCH_CHILD: childId,
  };

  // The DECLARED child binds.
  const declared = browserScratchBindingFromEnvironment({ environment });
  assert.equal(declared.ok, true, declared.reason);

  // The consumption BEGINS: the state moves to `closing` BEFORE the
  // removal, so a crash between the two steps still leaves a child that may
  // never be recreated.
  const begun = beginScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
  });
  assert.equal(begun.ok, true, begun.reason);
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((entry) => entry.childId === childId).state,
    BROWSER_SCRATCH_STATE.CLOSING,
  );

  // The removal happens and is proved. The OWN marker of the child is kept
  // so that the recreation below carries a VALID marker: the only reason to
  // refuse it is the lifecycle state.
  const ownMarker = fs.readFileSync(child.markerPath, "utf8");
  const removal = removeScratchChild({ child });
  assert.equal(removal.ok, true);
  const completed = completeScratchChildConsumption({
    batchRoot: batch.root,
    childId,
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    removed: true,
  });
  assert.equal(completed.ok, true, completed.reason);
  assert.equal(
    readScratchState({ batchRoot: batch.root }).children.find((entry) => entry.childId === childId).state,
    BROWSER_SCRATCH_STATE.CONSUMED,
  );

  // The child is RECREATED: the LIFECYCLE state refuses it, even though
  // the path exists again.
  fs.mkdirSync(child.root, { recursive: true, mode: 0o700 });
  fs.mkdirSync(child.profileDir, { recursive: true, mode: 0o700 });
  fs.mkdirSync(child.fixtureDir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(child.markerPath, ownMarker);
  const recreated = browserScratchBindingFromEnvironment({ environment });
  assert.equal(recreated.ok, false, "a recreated child may never be bound again");
  assert.deepEqual(recreated.codes, [BROWSER_SCRATCH_FAILURE.CONSUMED]);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.4: a CROSS-SOURCE replay is refused", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const first = sourceChild(batch, SIX[0]);
  const second = sourceChild(batch, SIX[1]);
  const environment = {
    NAVIA_B6_BROWSER_SCRATCH: batch.root,
    NAVIA_B6_BROWSER_SCRATCH_DIGEST: batch.pathDigest,
    NAVIA_B6_BROWSER_SCRATCH_CHILD: second.childId,
  };
  // The second source binds its OWN child.
  const bound = browserScratchBindingFromEnvironment({ environment });
  assert.equal(bound.ok, true, bound.reason);
  // The second source claims the FIRST identity.
  const replay = verifyScratchChild({
    child: second,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(replay.ok, false);
  assert.deepEqual(replay.codes, [BROWSER_SCRATCH_FAILURE.CROSS_SOURCE]);
  // The first source may still use its own child.
  const own = verifyScratchChild({
    child: first,
    expected: sourceExpectation(SIX[0], batch),
    inspectAcl: () => scratchAclFacts(),
    toWindowsPath: ADAPTER,
  });
  assert.equal(own.ok, true, own.reason);
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.4: the marker owner validates the exact key set and the window", () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const child = sourceChild(batch);
  const marker = JSON.parse(fs.readFileSync(child.markerPath, "utf8"));
  const verdict = validateScratchMarker({
    marker,
    keys: CHILD_MARKER_KEYS,
    kind: BROWSER_SCRATCH_KIND.SOURCE,
    expected: {
      runId: RUN_ID,
      registrySha256: ACTIVE_REGISTRY_SHA256,
      order: SIX[0].order,
      bvid: SIX[0].bvid,
      childId: child.childId,
    },
    window: { startMs: Date.parse(batch.createdAtUtc), endMs: Date.parse(batch.createdAtUtc) + 1000 },
    nowMs: Date.now(),
  });
  assert.equal(verdict.ok, true, verdict.reasons.join(","));
  removeScratchBatch({ batch });
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R3.5 — the production preflight process mutations
// ---------------------------------------------------------------------------

/** The metadata double of the public view endpoint. */
async function startMetadataDouble(bvids) {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const bvid = url.searchParams.get("bvid");
    const known = bvids.includes(bvid);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      code: known ? 0 : -404,
      data: known ? { bvid, pay: 0, ugc_pay: 0, download: 1 } : {},
    }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

/** The SYNTHETIC cookie file of the preflight. */
function makeSyntheticCookieFile(root) {
  const cookieFile = path.join(root, "synthetic-cookies.txt");
  fs.writeFileSync(
    cookieFile,
    ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
    { mode: 0o600 },
  );
  return cookieFile;
}

/** Run the REAL production preflight in its own process. */
async function runProductionPreflightProcess(options = {}) {
  return runOwnedPreflightFixture({
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    withPrerequisites: true,
    noRuntime: false,
    benignRuntime: true,
    ...options,
  });
}

test("R3.5: the production preflight refuses a marker of another run", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      batch,
      runId: "another-run",
      metadataBaseUrl: metadata.url,
    });
    assert.notEqual(run.exitCode, 0, "the preflight must not exit zero");
    assert.ok(run.receipt, "the receipt must be written");
    assert.equal(run.receipt.passed, false, "the receipt must not be green");
    assert.ok(
      run.receipt.failedChecks.includes("chrome.browserScratchAuthority"),
      `the authority check must fail: ${run.receipt.failedChecks.join(",")}`,
    );
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  }
});

test("R3.5: the production preflight refuses a marker of another registry", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      batch,
      registrySha256: "another-registry-digest",
      metadataBaseUrl: metadata.url,
    });
    assert.notEqual(run.exitCode, 0);
    assert.ok(run.receipt);
    assert.equal(run.receipt.passed, false);
    assert.ok(run.receipt.failedChecks.includes("chrome.browserScratchAuthority"));
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  }
});

test("R3.5: a preflight child cleanup failure makes the receipt NOT green", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    const run = await runProductionPreflightProcess({
      batch,
      metadataBaseUrl: metadata.url,
      cleanupFault: true,
    });
    assert.notEqual(run.exitCode, 0, "the preflight must not exit zero");
    assert.ok(run.receipt);
    assert.equal(run.receipt.passed, false, "the receipt must not be green");
    assert.ok(
      run.receipt.failedChecks.includes("chrome.browserScratchCleanup"),
      `the cleanup failure must be retained: ${JSON.stringify({
        failedChecks: run.receipt.failedChecks,
        failureCode: run.receipt.failureCode,
        phase: run.receipt.phase,
      })}`,
    );
    // The cleanup evidence is retained and the receipt carries the exact
    // browser scratch shape.
    assert.deepEqual(run.receipt.browserScratchChild, {
      bound: true,
      removed: false,
      cleanupOk: false,
    });
    // The INDEPENDENT validator refuses it.
    const verdict = validatePreflightReceipt({ receipt: run.receipt });
    assert.equal(verdict.ok, false, "the receipt validator must refuse a failed cleanup");
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch });
    fs.rmSync(created.base, { recursive: true, force: true });
  }
});

test("R3.5: the OFFICIAL flow is non-positive when the production preflight is not green", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  try {
    // The flow drives the PRODUCTION preflight: the real script runs in its
    // own process.
    const flow = await runOfficialCandidateFlow({
      repoRoot,
      toolRoot: repoRoot,
      privateRoot: created.base,
      evidenceRoot: path.join(created.base, "evidence"),
      stageRoot: path.join(created.base, "stage"),
      runId: RUN_ID,
      sources: SIX,
      registrySha256: ACTIVE_REGISTRY_SHA256,
      environment: { ...process.env },
      prepare: () => ({
        ok: true,
        codes: [],
        snapshotRoot: repoRoot,
        manifestPath: path.join(created.base, "execution-closure.manifest.json"),
        dependencies: null,
        dependencyFile: null,
        browserAuthority: WINDOWS_AUTHORITY,
        batch,
      }),
      // Fail the cleanup check AFTER a real benign Runtime child was reaped;
      // an absent terminal would instead require retaining custody.
      runPreflight: () => runOwnedPreflightFixture({
        batch,
        runId: RUN_ID,
        registrySha256: ACTIVE_REGISTRY_SHA256,
        metadataBaseUrl: metadata.url,
        withPrerequisites: true,
        noRuntime: false,
        benignRuntime: true,
        cleanupFault: true,
      }),
      launchSequencer: () => {
        throw new Error("the sequencer may never run after a failed preflight");
      },
    });
    assert.notEqual(flow.exitCode, 0, "the official flow must not exit zero");
    assert.equal(flow.stopReason, "production_preflight_failed");
    assert.equal(flow.cleanup.ok, true, "the batch root is closed");
    assert.equal(fs.existsSync(batch.root), false, "the batch root is absent");
    fs.rmSync(created.base, { recursive: true, force: true });
  } finally {
    metadata.server.close();
    removeScratchBatch({ batch });
  }
});

test("R3.5: the receipt validator requires the EXACT browser scratch shape", () => {
  const base = {
    passed: true,
    failedChecks: [],
    checks: [],
    actions: {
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
    },
    browserTransportAuthority: WINDOWS_AUTHORITY,
    browserScratchChild: { bound: true, removed: true, cleanupOk: true },
    runtimeTerminal: { observed: true, exitCode: 0, signal: null, spawned: true },
  };
  assert.equal(validatePreflightReceipt({ receipt: base }).ok, true);
  // An ABSENT browser scratch shape.
  const absent = { ...base };
  delete absent.browserScratchChild;
  assert.equal(validatePreflightReceipt({ receipt: absent }).ok, false);
  // An EXTRA key.
  assert.equal(
    validatePreflightReceipt({
      receipt: { ...base, browserScratchChild: { ...base.browserScratchChild, extra: true } },
    }).ok,
    false,
  );
  // A NOT bound child.
  assert.equal(
    validatePreflightReceipt({
      receipt: { ...base, browserScratchChild: { ...base.browserScratchChild, bound: false } },
    }).ok,
    false,
  );
  // A NOT removed child.
  assert.equal(
    validatePreflightReceipt({
      receipt: { ...base, browserScratchChild: { ...base.browserScratchChild, removed: false } },
    }).ok,
    false,
  );
  // A FAILED cleanup.
  assert.equal(
    validatePreflightReceipt({
      receipt: { ...base, browserScratchChild: { ...base.browserScratchChild, cleanupOk: false } },
    }).ok,
    false,
  );
});

// ---------------------------------------------------------------------------
// R3.6 — the real ChildProcess asynchronous error
// ---------------------------------------------------------------------------

test("R3.6: a real asynchronous spawn error is owned by the settle-once machine", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  // The unhandled events are watched: a real spawn failure must never
  // become an unhandled 'error' event.
  const unhandled = [];
  const onUnhandled = (error) => unhandled.push(String(error?.message ?? error));
  process.on("uncaughtException", onUnhandled);
  process.on("unhandledRejection", onUnhandled);
  try {
    // The REAL ChildProcess error: the executable does not exist, so the
    // spawn fails ASYNCHRONOUSLY.
    const child = spawn("/nonexistent/navia-b6lr3-node", ["--version"], { stdio: "ignore" });
    const settled = await settleChildProcess({ child, startupDeadlineMs: 5000 });
    assert.equal(settled.spawnFailed, true, "the spawn failure must be observed");
    assert.equal(settled.spawnError, true);
    assert.equal(settled.timedOut, false);
    assert.equal(settled.code, null);

    // The OFFICIAL flow with the same real failure: the batch root is
    // closed and the exit is non-zero.
    const fakeSnapshot = makeTempRoot("navia-b6lr3-snapshot-");
    fs.mkdirSync(path.join(fakeSnapshot, "scripts/stage_b_b5_3"), { recursive: true, mode: 0o700 });
    fs.writeFileSync(path.join(fakeSnapshot, "scripts/stage_b_b5_3/sequencer.mjs"), "// never executed\n");
    const flow = await runOfficialCandidateFlow({
      repoRoot,
      toolRoot: repoRoot,
      privateRoot: created.base,
      evidenceRoot: path.join(created.base, "evidence"),
      stageRoot: path.join(created.base, "stage"),
      runId: RUN_ID,
      sources: SIX,
      registrySha256: ACTIVE_REGISTRY_SHA256,
      environment: { ...process.env },
      prepare: () => ({
        ok: true,
        codes: [],
        snapshotRoot: fakeSnapshot,
        manifestPath: path.join(created.base, "execution-closure.manifest.json"),
        dependencies: null,
        dependencyFile: null,
        browserAuthority: WINDOWS_AUTHORITY,
        batch,
      }),
      runPreflight: async () => ({
        ok: true,
        code: null,
        exitCode: 0,
        receipt: {
          passed: true,
          failedChecks: [],
          checks: [],
          actions: {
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
          },
          browserTransportAuthority: WINDOWS_AUTHORITY,
          browserScratchChild: { bound: true, removed: true, cleanupOk: true },
          runtimeTerminal: { observed: true, exitCode: 0, signal: null, spawned: true },
        },
      }),
      nodeExecutable: "/nonexistent/navia-b6lr3-node",
    });
    assert.notEqual(flow.exitCode, 0, "the official flow must not exit zero");
    assert.equal(flow.stopReason, "sequencer_spawn_failed");
    assert.equal(flow.failureCode, CANDIDATE_FLOW_FAILURE.SPAWN);
    assert.equal(flow.cleanup.ok, true, "the batch root is closed");
    assert.equal(fs.existsSync(batch.root), false, "the batch root is absent");
    assert.deepEqual(unhandled, [], "a real spawn failure may never be an unhandled event");
    fs.rmSync(fakeSnapshot, { recursive: true, force: true });
    fs.rmSync(created.base, { recursive: true, force: true });
  } finally {
    process.removeListener("uncaughtException", onUnhandled);
    process.removeListener("unhandledRejection", onUnhandled);
    removeScratchBatch({ batch });
  }
});

test("R3.6: a post-spawn error remains owned until the actual exit event", async () => {
  const child = new EventEmitter();
  child.pid = 424242;
  child.kill = () => true;
  const settledPromise = settleChildProcess({ child, startupDeadlineMs: 1000 });
  child.emit("spawn");
  child.emit("error", Object.assign(new Error("signal_failed"), { name: "Error" }));

  const resultBeforeExit = await Promise.race([
    settledPromise.then(() => "settled"),
    new Promise((resolve) => setTimeout(() => resolve("waiting"), 20)),
  ]);
  assert.equal(resultBeforeExit, "waiting", "scratch cleanup must not race an unconfirmed child exit");

  child.emit("exit", null, "SIGTERM");
  const settled = await settledPromise;
  assert.equal(settled.spawnFailed, false);
  assert.equal(settled.spawnError, true);
  assert.equal(settled.exitObserved, true);
  assert.equal(settled.signal, "SIGTERM");
});

test("R3.6: a non-zero sequencer exit and a signal are preserved", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const flow = await runOfficialCandidateFlow({
    repoRoot,
    toolRoot: repoRoot,
    privateRoot: created.base,
    evidenceRoot: path.join(created.base, "evidence"),
    stageRoot: path.join(created.base, "stage"),
    runId: RUN_ID,
    sources: SIX,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    environment: { ...process.env },
    prepare: () => ({
      ok: true,
      codes: [],
      snapshotRoot: repoRoot,
      manifestPath: path.join(created.base, "execution-closure.manifest.json"),
      dependencies: null,
      dependencyFile: null,
      browserAuthority: WINDOWS_AUTHORITY,
      batch,
    }),
    runPreflight: async () => ({
      ok: true,
      code: null,
      exitCode: 0,
      receipt: {
        passed: true,
        failedChecks: [],
        checks: [],
        actions: {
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
        },
        browserTransportAuthority: WINDOWS_AUTHORITY,
        browserScratchChild: { bound: true, removed: true, cleanupOk: true },
        runtimeTerminal: { observed: true, exitCode: 0, signal: null, spawned: true },
      },
    }),
    launchSequencer: () => ({
      ok: true,
      child: spawn(process.execPath, ["-e", "process.exit(7)"], { stdio: "ignore" }),
    }),
  });
  assert.notEqual(flow.exitCode, 0, "a non-zero sequencer exit is never a success");
  assert.equal(flow.sequencerExit.code, 7);
  assert.equal(flow.stopReason, "sequencer_failed");
  assert.equal(flow.cleanup.ok, true, "the batch root is closed");
  fs.rmSync(created.base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R3.7 — the official prepare entrypoint composition
// ---------------------------------------------------------------------------

test("R3.7: the OFFICIAL entrypoint drives the production prepare and preflight", async () => {
  const base = path.join(repoRoot, ".navia", "owned-browser-scratch");
  const previousRoots = new Set(fs.existsSync(base) ? fs.readdirSync(base) : []);
  const privateRoot = makeTempRoot("navia-b6lr3-private-");
  const prerequisites = createOwnedPrerequisiteState({ repoRoot });
  const evidenceRoot = makeTempRoot("navia-b6lr3-evidence-");
  const metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
  const cookieFile = makeSyntheticCookieFile(privateRoot);
  try {
    const child = spawn(process.execPath, [
      entrypointPath,
      `--run-id=${RUN_ID}`,
      `--private-root=${privateRoot}`,
      `--evidence-root=${evidenceRoot}`,
      "--prepare-only=1",
      "--display-mode=v2",
    ], {
      cwd: repoRoot,
      env: {
        ...process.env,
        ...prerequisites.environment,
        NAVIA_B5_TEST_SCRATCH_ADAPTERS: scratchAdaptersPath,
        NAVIA_B5_TEST_NO_RUNTIME: "0",
        NAVIA_B5_TEST_RUNTIME_COMMAND: process.execPath,
        NAVIA_B5_TEST_RUNTIME_ARGS: JSON.stringify(["-e", BENIGN_RUNTIME_CHILD_PROGRAM]),
        NAVIA_B5_TEST_METADATA_BASE_URL: metadata.url,
        NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
        NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    const exitCode = await new Promise((resolve) => child.on("exit", (code) => resolve(code)));
    // The production preparation and the production preflight ran.
    assert.ok(
      fs.existsSync(path.join(evidenceRoot, "00-candidate-lock.json")),
      `the candidate lock must be written: ${stdout}${stderr}`,
    );
    const lock = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "00-candidate-lock.json"), "utf8"));
    assert.equal(lock.displayMode, "v2", "the explicit preparation mode must survive in the production lock");
    const receiptPath = path.join(evidenceRoot, "00-production-preflight-receipt.json");
    assert.ok(fs.existsSync(receiptPath), `the preflight receipt must be persisted: ${stdout}${stderr}`);
    const projection = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
    assert.equal(projection.passed, true, `the preflight must be green: ${stdout}${stderr}`);
    // The batch root is closed by its owner.
    const leftovers = fs.existsSync(base)
      ? fs.readdirSync(base).filter((entry) => entry.startsWith(`${RUN_ID}-`) && !previousRoots.has(entry))
      : [];
    assert.deepEqual(leftovers, [], "the batch root must be closed");
    assert.equal(exitCode, 0, `the prepare-only entrypoint must exit zero: ${stdout}${stderr}`);
  } finally {
    metadata.server.close();
    fs.rmSync(privateRoot, { recursive: true, force: true });
    fs.rmSync(evidenceRoot, { recursive: true, force: true });
    fs.rmSync(prerequisites.root, { recursive: true, force: true });
  }
});

test("R3.6: an unexpected exception still retains a cleanup receipt", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const flow = await runOfficialCandidateFlow({
    repoRoot,
    toolRoot: repoRoot,
    privateRoot: created.base,
    evidenceRoot: path.join(created.base, "evidence"),
    stageRoot: path.join(created.base, "stage"),
    runId: RUN_ID,
    sources: SIX,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    environment: { ...process.env },
    prepare: () => ({
      ok: true,
      codes: [],
      snapshotRoot: repoRoot,
      manifestPath: path.join(created.base, "execution-closure.manifest.json"),
      dependencies: null,
      dependencyFile: null,
      browserAuthority: WINDOWS_AUTHORITY,
      batch,
    }),
    // The injected fault happens AFTER the batch exists: the flow owns the
    // batch and must close it.
    runPreflight: async () => {
      throw new Error("the injected preflight fault");
    },
  });
  assert.notEqual(flow.exitCode, 0, "an unexpected exception is never a zero exit");
  assert.equal(flow.stopReason, "unexpected_failure");
  // The cleanup receipt is RETAINED.
  assert.ok(flow.cleanup, "the cleanup receipt must be retained");
  assert.equal(flow.cleanup.ok, true, "the batch root is closed");
  assert.equal(fs.existsSync(batch.root), false, "the batch root is absent");
  assert.ok(flow.unexpectedError, "the unexpected error is retained");
  fs.rmSync(created.base, { recursive: true, force: true });
});

test("R3.6: a cleanup failure is STRONGER than the preceding terminal state", async () => {
  const created = makeBatch();
  assert.ok(created.ok, created.reason);
  const batch = created.batch;
  const flow = await runOfficialCandidateFlow({
    repoRoot,
    toolRoot: repoRoot,
    privateRoot: created.base,
    evidenceRoot: path.join(created.base, "evidence"),
    stageRoot: path.join(created.base, "stage"),
    runId: RUN_ID,
    sources: SIX,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    environment: { ...process.env },
    prepare: () => ({
      ok: true,
      codes: [],
      snapshotRoot: repoRoot,
      manifestPath: path.join(created.base, "execution-closure.manifest.json"),
      dependencies: null,
      dependencyFile: null,
      browserAuthority: WINDOWS_AUTHORITY,
      batch,
    }),
    runPreflight: async () => ({
      ok: true,
      code: null,
      exitCode: 0,
      receipt: {
        passed: true,
        failedChecks: [],
        checks: [],
        actions: {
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
        },
        browserTransportAuthority: WINDOWS_AUTHORITY,
        browserScratchChild: { bound: true, removed: true, cleanupOk: true },
        runtimeTerminal: { observed: true, exitCode: 0, signal: null, spawned: true },
      },
    }),
    launchSequencer: () => ({
      ok: true,
      child: spawn(process.execPath, ["-e", "process.exit(3)"], { stdio: "ignore" }),
    }),
    closeBatch: () => ({ ok: false, removed: false, reason: "the injected cleanup failure" }),
  });
  assert.notEqual(flow.exitCode, 0);
  assert.equal(flow.stopReason, "batch_cleanup_failed", "the cleanup failure is stronger");
  assert.equal(flow.failureCode, CANDIDATE_FLOW_FAILURE.CLEANUP);
  assert.equal(flow.cleanup.ok, false);
  fs.rmSync(created.base, { recursive: true, force: true });
  removeScratchBatch({ batch });
});

test("R3.7: the OFFICIAL entrypoint never consumes an authorization", () => {
  const entrypoint = fs.readFileSync(entrypointPath, "utf8");
  assert.equal(entrypoint.includes("consumeAuthorization("), false);
  assert.equal(entrypoint.includes("sequencer.mjs"), false);
  assert.equal(entrypoint.includes("run_one_bvid.mjs"), false);
});
