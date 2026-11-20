// GC-B6L-R6 — the WSL-to-Windows ACL BRIDGE corrective matrix.
//
// The six required groups:
//
//   R6.1 the ONE bridge owner: both ACL helpers use it and the PowerShell
//        source never carries a path;
//   R6.2 the declaration rule: an absent WSLENV, an existing unrelated
//        WSLENV, an existing target declaration, spaces and non-ASCII;
//   R6.3 the process mutations: an absent WSLENV, an unrelated WSLENV, an
//        existing target declaration, a missing PowerShell bridge and a
//        nonzero child exit;
//   R6.4 the REAL-HOST canary: the production applier and inspector without
//        doubles, on an owned directory under the dedicated scratch base;
//   R6.5 the transactional rollback: a bridge, apply or inspection failure
//        leaves no owned scratch root;
//   R6.6 the authorization proof and the existing regressions.
//
// No Chrome, no Cookie content, no Runtime, no Provider, no download, no real
// BVID, no review, no sentinel and no authorization is created or consumed.
// The candidate entrypoints are never invoked.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  BROWSER_SCRATCH_FAILURE,
  createBrowserScratchBatch,
  defaultAclApplier,
  defaultAclInspector,
  ownedWindowsPath,
  validateScratchAcl,
} from "../lib/browser_scratch.mjs";
import {
  WINDOWS_CHILD_TARGET_VARIABLE,
  buildWindowsChildEnvironment,
  declareWslEnvVariable,
  isCanonicalWindowsDrivePath,
} from "../../../apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { scratchAclFacts } from "./_fixtures/b6lr3_scratch_facts.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const harnessDir = path.join(repoRoot, "scripts/stage_b_b5_3");
const scratchOwnerPath = path.join(harnessDir, "lib", "browser_scratch.mjs");
const bridgeOwnerPath = path.join(
  repoRoot,
  "apps/chrome-extension/e2e/lib/v3WpBVisibleSession/windowsPath.mjs",
);
const bridgeChildPath = path.join(__dirname, "_fixtures", "b6lr6_bridge_child.mjs");
const scratchBase = path.join(repoRoot, ".navia", "owned-browser-scratch");

const SIX = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const ADAPTER = (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`;

/** Run the bridge child in its own process. */
function runBridgeChild({ mode, root = null, environment = {} } = {}) {
  const args = [bridgeChildPath, mode];
  if (root) args.push(root);
  const completed = spawnSync(process.execPath, args, {
    cwd: repoRoot,
    encoding: "utf8",
    env: { ...process.env, ...environment },
  });
  let facts = {};
  const line = String(completed.stdout ?? "").trim().split("\n").filter(Boolean).pop() ?? "{}";
  try {
    facts = JSON.parse(line);
  } catch {
    facts = { parseError: true, stdout: String(completed.stdout ?? "").slice(0, 300) };
  }
  return { completed, facts };
}

// ---------------------------------------------------------------------------
// R6.1 — the ONE bridge owner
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

test("R6.1: both ACL helpers use the ONE bridge owner", () => {
  const source = fs.readFileSync(scratchOwnerPath, "utf8");
  const occurrences = source.split("buildWindowsChildEnvironment(").length - 1;
  assert.equal(occurrences, 2, "the applier and the inspector both use the bridge owner");
  // The raw, undeclared environment spread is GONE.
  assert.equal(
    source.includes("NAVIA_B6_SCRATCH_ACL_TARGET: root"),
    false,
    "the target may never be passed as an undeclared Linux variable",
  );
  // The bridge owner is the one that declares it.
  const owner = fs.readFileSync(bridgeOwnerPath, "utf8");
  assert.match(owner, /export function buildWindowsChildEnvironment\(/);
  assert.match(owner, /export function declareWslEnvVariable\(/);
});

test("R6.1: no path is interpolated into the PowerShell source", () => {
  const source = fs.readFileSync(scratchOwnerPath, "utf8");
  // The PowerShell source reads the target from the environment only.
  assert.match(source, /\$target=\$env:NAVIA_B6_SCRATCH_ACL_TARGET/);
  // The PowerShell SOURCE is built from constant fragments only: it never
  // carries an owned path. The exact script blocks are extracted and checked.
  const scriptBlocks = [...source.matchAll(/const script = \[([\s\S]*?)\]\.join\("; "\);/g)]
    .map((match) => match[1]);
  assert.ok(scriptBlocks.length >= 2, "the applier and the inspector build their own script");
  for (const block of scriptBlocks) {
    assert.equal(block.includes("${"), false, "the script may never interpolate a value");
    assert.equal(block.includes("root"), false, "the script may never carry an owned path");
    assert.equal(block.includes("windowsRoot"), false, "the script may never carry an owned path");
    assert.match(block, /\$env:NAVIA_B6_SCRATCH_ACL_TARGET/, "the script reads the target from the environment");
  }
  // And no owned path is concatenated into a script anywhere.
  for (const owned of ["root", "windowsRoot"]) {
    assert.equal(
      source.includes(`+ ${owned}`),
      false,
      `no owned path (${owned}) may be concatenated into a script`,
    );
  }
});

// ---------------------------------------------------------------------------
// R6.2 — the declaration rule
// ---------------------------------------------------------------------------

test("R6.2: the declaration works with an absent WSLENV and preserves the unrelated entries", () => {
  assert.equal(
    declareWslEnvVariable({ variable: WINDOWS_CHILD_TARGET_VARIABLE, wslenv: "" }),
    WINDOWS_CHILD_TARGET_VARIABLE,
  );
  assert.equal(
    declareWslEnvVariable({ variable: WINDOWS_CHILD_TARGET_VARIABLE, wslenv: undefined }),
    WINDOWS_CHILD_TARGET_VARIABLE,
  );
  assert.equal(
    declareWslEnvVariable({ variable: WINDOWS_CHILD_TARGET_VARIABLE, wslenv: "OTHER/p:ANOTHER" }),
    `OTHER/p:ANOTHER:${WINDOWS_CHILD_TARGET_VARIABLE}`,
    "the unrelated declarations are preserved",
  );
  // An EXISTING declaration of the target is replaced, never duplicated.
  assert.equal(
    declareWslEnvVariable({
      variable: WINDOWS_CHILD_TARGET_VARIABLE,
      wslenv: `${WINDOWS_CHILD_TARGET_VARIABLE}:OTHER`,
    }),
    `OTHER:${WINDOWS_CHILD_TARGET_VARIABLE}`,
  );
  assert.equal(
    declareWslEnvVariable({
      variable: WINDOWS_CHILD_TARGET_VARIABLE,
      wslenv: `${WINDOWS_CHILD_TARGET_VARIABLE}:${WINDOWS_CHILD_TARGET_VARIABLE}`,
    }),
    WINDOWS_CHILD_TARGET_VARIABLE,
    "the target is declared exactly once",
  );
  // The declaration carries NO conversion flag: a canonical Windows drive
  // path needs no path conversion.
  const declared = declareWslEnvVariable({
    variable: WINDOWS_CHILD_TARGET_VARIABLE,
    wslenv: "",
  });
  assert.equal(declared.includes("/p"), false, "the /p conversion is never applied to a drive path");
  assert.equal(declared.includes("/l"), false);
});

test("R6.2: the environment owner sets AND declares the target", () => {
  const built = buildWindowsChildEnvironment({
    target: "C:/owned/scratch",
    environment: { PATH: "/usr/bin", WSLENV: "OTHER/p" },
  });
  assert.equal(built[WINDOWS_CHILD_TARGET_VARIABLE], "C:/owned/scratch");
  assert.equal(built.WSLENV, `OTHER/p:${WINDOWS_CHILD_TARGET_VARIABLE}`);
  assert.equal(built.PATH, "/usr/bin", "the unrelated environment is preserved");
  // The ORIGINAL environment is never mutated.
  const original = { PATH: "/usr/bin", WSLENV: "OTHER/p" };
  buildWindowsChildEnvironment({ target: "C:/x", environment: original });
  assert.deepEqual(original, { PATH: "/usr/bin", WSLENV: "OTHER/p" });
});

// ---------------------------------------------------------------------------
// R6.3 — the process mutations
// ---------------------------------------------------------------------------

test("R6.3: the child receives the target with an absent WSLENV", () => {
  const built = buildWindowsChildEnvironment({
    target: "C:/owned/scratch",
    environment: { PATH: process.env.PATH },
  });
  const { completed, facts } = runBridgeChild({ mode: "env", environment: built });
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.target, "C:/owned/scratch");
  assert.equal(facts.wslenv, WINDOWS_CHILD_TARGET_VARIABLE);
});

test("R6.3: an unrelated WSLENV is preserved and the target is added", () => {
  const built = buildWindowsChildEnvironment({
    target: "C:/owned/scratch",
    environment: { PATH: process.env.PATH, WSLENV: "OTHER/p:ANOTHER" },
  });
  const { completed, facts } = runBridgeChild({ mode: "env", environment: built });
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.target, "C:/owned/scratch");
  assert.equal(facts.wslenv, `OTHER/p:ANOTHER:${WINDOWS_CHILD_TARGET_VARIABLE}`);
});

test("R6.3: an existing target declaration is not duplicated", () => {
  const built = buildWindowsChildEnvironment({
    target: "C:/owned/scratch",
    environment: { PATH: process.env.PATH, WSLENV: `${WINDOWS_CHILD_TARGET_VARIABLE}/p` },
  });
  const { completed, facts } = runBridgeChild({ mode: "env", environment: built });
  assert.equal(completed.status, 0, completed.stderr);
  const declarations = String(facts.wslenv ?? "").split(":").filter(Boolean);
  assert.equal(declarations.length, 1, "the target is declared exactly once");
  assert.equal(declarations[0], WINDOWS_CHILD_TARGET_VARIABLE);
  assert.equal(declarations[0].includes("/p"), false, "the /p conversion is never applied");
});

test("R6.3: a path representation with spaces and non-ASCII arrives intact", () => {
  const target = "C:/Users/Administrator/Desktop/my Ck (1) ünïcødé";
  const built = buildWindowsChildEnvironment({
    target,
    environment: { PATH: process.env.PATH },
  });
  const { completed, facts } = runBridgeChild({ mode: "env", environment: built });
  assert.equal(completed.status, 0, completed.stderr);
  assert.equal(facts.target, target, "the representation arrives unchanged");
});

test("R6.3: a MISSING PowerShell bridge is a refusal, not a silent success", () => {
  const { completed, facts } = runBridgeChild({
    mode: "apply",
    root: "C:/owned/scratch",
    // The PowerShell host is NOT reachable through this PATH.
    environment: { PATH: "/nonexistent-bridge-path" },
  });
  assert.notEqual(completed.status, 0, "the missing bridge must fail");
  assert.equal(facts.applied, false, "the applier must refuse");
  // The inspector refuses as well.
  const inspected = runBridgeChild({
    mode: "inspect",
    root: "C:/owned/scratch",
    environment: { PATH: "/nonexistent-bridge-path" },
  });
  assert.notEqual(inspected.completed.status, 0);
  assert.equal(inspected.facts.facts, null, "the inspector must refuse");
});

test("R6.3: a NONZERO child exit is a refusal", () => {
  // The target does not exist: the PowerShell script fails and the child
  // exits nonzero.
  const { completed, facts } = runBridgeChild({
    mode: "apply",
    root: "C:/owned/definitely-absent-scratch-directory",
  });
  assert.notEqual(completed.status, 0, "a nonzero child exit must fail");
  assert.equal(facts.applied, false, "the applier must refuse");
});

// ---------------------------------------------------------------------------
// R6.4 — the REAL-HOST canary
// ---------------------------------------------------------------------------

test("R6.4: the REAL-HOST canary applies and re-reads the production ACL", () => {
  // The canary owns EXACTLY ONE directory under the dedicated scratch base.
  const owned = path.join(scratchBase, `b6lr6-canary-${process.pid}-${Date.now()}`);
  fs.mkdirSync(owned, { recursive: true, mode: 0o700 });
  let verified = false;
  try {
    const windowsRoot = ownedWindowsPath({ value: owned });
    assert.equal(isCanonicalWindowsDrivePath(windowsRoot), true, "the canary path is a canonical drive path");

    // The PRODUCTION applier, without any double.
    const applied = defaultAclApplier({ root: windowsRoot });
    assert.equal(applied, true, "the production applier must succeed on the real host");

    // The PRODUCTION inspector, without any double.
    const facts = defaultAclInspector({ root: windowsRoot });
    assert.ok(facts, "the production inspector must return the facts on the real host");
    // The EXACT facts.
    const verdict = validateScratchAcl(facts, { currentUser: facts.currentUser });
    assert.equal(verdict.ok, true, `the real facts must satisfy the exact policy: ${verdict.reasons.join(",")}`);
    assert.equal(facts.owner, facts.currentUser, "the owner is the current user");
    assert.equal(facts.inheritanceProtected, true, "the inheritance is disabled");
    assert.equal(facts.canonical, true, "the protection flags are canonical");
    assert.equal(facts.reparse, false, "the canary directory is not a reparse point");
    const principals = facts.access.map((entry) => entry.principal).sort();
    assert.deepEqual(principals, [facts.currentUser, "NT AUTHORITY\\SYSTEM"].sort());
    for (const entry of facts.access) {
      assert.equal(entry.type, "Allow");
      assert.equal(entry.isInherited, false, "no inherited entry is accepted");
      assert.equal(entry.rights, "FullControl");
    }
    verified = true;
  } finally {
    // ONLY the canary directory is removed, and its absence is proved.
    fs.rmSync(owned, { recursive: true, force: true });
    assert.equal(fs.existsSync(owned), false, "the canary directory must be absent");
    const leftovers = fs.existsSync(scratchBase)
      ? fs.readdirSync(scratchBase).filter((entry) => entry.startsWith("b6lr6-canary-"))
      : [];
    assert.deepEqual(leftovers, [], "no canary directory may remain");
  }
  assert.equal(verified, true, "the canary must have been executed");
});

// ---------------------------------------------------------------------------
// R6.5 — the transactional rollback
// ---------------------------------------------------------------------------

test("R6.5: a bridge, apply or inspection failure leaves no owned scratch root", () => {
  const base = makeTempRoot("navia-b6lr6-batch-");
  const sources = SIX;
  const cases = [
    ["an apply failure", { applyAcl: () => false, inspectAcl: () => scratchAclFacts() }],
    ["an inspection failure", { applyAcl: () => true, inspectAcl: () => scratchAclFacts({ reparse: true }) }],
    ["a bridge failure", { applyAcl: () => true, inspectAcl: () => null }],
  ];
  for (const [reason, adapters] of cases) {
    const created = createBrowserScratchBatch({
      runId: "b6lr6-run",
      registrySha256: ACTIVE_REGISTRY_SHA256,
      sources,
      baseRoot: base,
      platform: "linux",
      mountDetector: () => true,
      toWindowsPath: ADAPTER,
      ...adapters,
    });
    assert.equal(created.ok, false, `${reason} must be refused`);
    assert.deepEqual(created.codes, [BROWSER_SCRATCH_FAILURE.ACL]);
    assert.equal(
      fs.existsSync(base) && fs.readdirSync(base).length,
      0,
      `${reason} must leave no owned scratch root`,
    );
  }
  fs.rmSync(base, { recursive: true, force: true });
});

// ---------------------------------------------------------------------------
// R6.6 — the authorization proof
// ---------------------------------------------------------------------------

test("R6.6: the Stage B authorization receipt remains unconsumed", () => {
  const receiptPath = path.join(
    repoRoot,
    "docs/active/project/evidence/v3_media_companion/v3-completion",
    "gc-stage-b-authorization-2026-11-01/00-authorization-receipt.json",
  );
  assert.ok(fs.existsSync(receiptPath), "the authorization receipt must exist");
  const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  assert.equal(receipt.authorizationId, "authorization-stageb-20261101T042445Z");
  assert.equal(receipt.status, "issued_unconsumed");
  assert.equal(receipt.consumption.candidateConsumed, false, "the candidate grant was never consumed");
  assert.equal(receipt.consumption.runId, null, "the consumed grant names no run");
  assert.equal(receipt.consumption.hostReviewConsumed, false);
  assert.equal(receipt.consumption.b7Consumed, false);
});

test("R6.6: no candidate entrypoint was invoked by this batch", () => {
  // The harness of this batch never spawns a candidate entrypoint.
  const source = fs.readFileSync(bridgeChildPath, "utf8");
  assert.equal(source.includes("prepare_candidate"), false);
  assert.equal(source.includes("sequencer.mjs"), false);
  assert.equal(source.includes("run_one_bvid"), false);
  // The OWNERSHIP check: this module created NO stage root of the pattern.
  // A stage root that existed before this module was loaded belongs to
  // another run or to the retention policy of a consumed candidate: it is
  // never inspected and never required to be empty.
  const created = stageRootsCreatedHere();
  assert.deepEqual(created, [], `this batch must not create a stage root: ${created.join(",")}`);
});

test("R6.7: a NEW stage root of this batch WOULD be detected", () => {
  // The guard is proven against an OWNED synthetic root: it is created,
  // detected and removed exactly.
  const owned = path.join("/tmp", `navia-gc-b6b-stage.b6lr6-ownership-${process.pid}`);
  fs.mkdirSync(owned, { recursive: true, mode: 0o700 });
  try {
    const created = stageRootsCreatedHere();
    assert.deepEqual(created, [path.basename(owned)]);
  } finally {
    fs.rmSync(owned, { recursive: true, force: true });
  }
  assert.deepEqual(stageRootsCreatedHere(), [], "the owned root must be removed exactly");
});
