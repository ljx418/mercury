#!/usr/bin/env node
// The GC-B6H-R CANDIDATE PREPARATION entrypoint.
//
// It turns a working tree into a SEALED, EXCLUSIVE candidate and it runs the
// OFFICIAL candidate flow:
//
//   1. it builds the execution closure and refuses every unresolved input;
//   2. it materializes the closure into a uniquely owned, repository-external
//      snapshot and verifies the snapshot bytes;
//   3. it writes the manifest and the candidate lock;
//   4. it creates the OFFICIAL browser scratch BATCH: six predeclared source
//      children and one preflight child;
//   5. it runs the PRODUCTION preflight with the prepared environment and the
//      PREFLIGHT child, and it validates and persists the receipt;
//   6. it launches the SEQUENCER FROM the snapshot with the candidate
//      environment and awaits it;
//   7. it closes the batch root.
//
// The preparation itself performs NO external action of the batch: the
// preflight it runs is a local verification and its receipt reports zero
// Chrome launches, zero Provider calls, zero downloads and zero media work.
// The authorization is consumed by the SEQUENCER, which runs only AFTER the
// preflight was green.
//
// Usage:
//   node scripts/stage_b_b5_3/prepare_candidate.mjs \
//     --run-id=<id> --private-root=<0700 dir outside the repository> \
//     --evidence-root=<dir> [--stage-root=<dir>] [--prepare-only]
//
// Exit 0 when the candidate is prepared (and the sequencer finished with a
// zero exit), 1 otherwise.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildCandidateLock, validatePrivateRoot } from "./lib/candidate_prepare.mjs";
import { runOfficialCandidateFlow } from "./lib/candidate_flow.mjs";
import { preflightDependencyCheck } from "./lib/candidate_dependencies.mjs";
import { ACTIVE_REGISTRY_PATH, ACTIVE_REGISTRY_SHA256, FROZEN_SIX, RESERVE_SOURCES } from "./lib/registry.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");

function parseArgs(argv) {
  const out = {};
  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq === -1) out[arg.slice(2)] = "1";
    else out[arg.slice(2, eq)] = arg.slice(eq + 1);
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));
const runId = args["run-id"] || `gc-b6-${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z")}`;
const privateRoot = path.resolve(args["private-root"] || path.join("/tmp", `navia-b6-candidate-${runId}`));
const evidenceRoot = path.resolve(args["evidence-root"] || path.join(privateRoot, "evidence"));
const stageRoot = args["stage-root"] ? path.resolve(args["stage-root"]) : path.join(privateRoot, "stage");
const prepareOnly = args["prepare-only"] === "1";
// GC-B6AE-C (H01): the acceptance family is chosen ONCE, at the
// preparation, and it is sealed into the candidate lock.  An unknown mode
// is refused before anything is prepared.
const DISPLAY_MODES = new Set(["v1", "v2"]);
const sealedDisplayMode = args["display-mode"] || null;
if (sealedDisplayMode !== null && !DISPLAY_MODES.has(sealedDisplayMode)) {
  console.error(`The unknown display mode ${sealedDisplayMode} is refused.`);
  process.exit(1);
}

const rootVerdict = validatePrivateRoot({ privateRoot, repoRoot });
if (!rootVerdict.ok) {
  console.error(`The candidate private root is refused: ${rootVerdict.detail}`);
  process.exit(1);
}
fs.mkdirSync(privateRoot, { recursive: true, mode: 0o700 });
fs.mkdirSync(evidenceRoot, { recursive: true, mode: 0o700 });
fs.mkdirSync(stageRoot, { recursive: true, mode: 0o700 });

const sources = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));

// The TEST-ONLY Windows boundary doubles. They are off unless the
// environment names them: the ACL application, the ACL inspection and the
// path conversion are the ONLY doubled boundaries of the preparation.
const scratchAdapters = process.env.NAVIA_B5_TEST_SCRATCH_ADAPTERS
  ? (await import(pathToFileURL(path.resolve(process.env.NAVIA_B5_TEST_SCRATCH_ADAPTERS)).href)).scratchAdapters ?? null
  : null;

/**
 * The candidate lock.
 *
 * It is GENERATED from the sealed manifest and the registry, never
 * transcribed by hand, and it is written BEFORE the preflight and before the
 * authorization is consumed.
 */
function writeCandidateLockFile({ prepared }) {
  const lock = buildCandidateLock({
    runId,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    registryOrder: sources,
    reserves: RESERVE_SOURCES.map((entry) => entry.bvid),
    manifest: prepared.manifest,
    registryPath: path.relative(repoRoot, ACTIVE_REGISTRY_PATH),
    // The SAFE dependency identities: the child must consume exactly these.
    dependencies: prepared.dependencies,
    // GC-B6O: the facts of the snapshot-native contract probe.
    contractProbe: prepared.contractProbe ?? null,
    browserAuthority: prepared.browserAuthority ?? null,
    // GC-B6AE-C (H01): the acceptance family is sealed into the lock.
    displayMode: sealedDisplayMode,
  });
  fs.writeFileSync(
    path.join(evidenceRoot, "00-candidate-lock.json"),
    `${JSON.stringify(lock, null, 2)}\n`,
    { mode: 0o600 },
  );
  return lock;
}

const flow = await runOfficialCandidateFlow({
  repoRoot,
  toolRoot: repoRoot,
  privateRoot,
  evidenceRoot,
  stageRoot,
  runId,
  sources,
  registrySha256: ACTIVE_REGISTRY_SHA256,
  registryPath: ACTIVE_REGISTRY_PATH,
  reserves: RESERVE_SOURCES.map((entry) => entry.bvid),
  prepareOnly,
  applyAcl: scratchAdapters?.applyAcl ?? null,
  inspectAcl: scratchAdapters?.inspectAcl ?? null,
  onPrepared: ({ prepared }) => {
    // Re-resolve and identify the exact dependencies carried by the CHILD
    // environment. This is the prepared-object preflight that the old
    // manual preflight could not perform because the object did not exist
    // yet. It is still local and it happens before the authorization, before
    // the Cookie access and before Chrome.
    const dependencyPreflightRoot = path.join(privateRoot, "dependency-preflight");
    const dependencyPreflight = preflightDependencyCheck({
      environment: process.env,
      repositoryRoot: repoRoot,
      dependencyFile: prepared.dependencyFile,
      ownedRoot: dependencyPreflightRoot,
    });
    try {
      fs.rmSync(dependencyPreflightRoot, { recursive: true, force: true });
    } catch { /* the dependency probe is an owned temporary artifact */ }
    if (!dependencyPreflight.ok) {
      throw new Error(`the prepared candidate dependency preflight failed: ${dependencyPreflight.codes.join(",")}`);
    }
    writeCandidateLockFile({ prepared });
  },
});

if (flow.preflightReceipt) {
  fs.writeFileSync(
    path.join(evidenceRoot, "00-production-preflight-receipt.json"),
    `${JSON.stringify(flow.preflightReceipt, null, 2)}\n`,
    { mode: 0o600 },
  );
}
if (flow.preflightFailure) {
  fs.writeFileSync(
    path.join(evidenceRoot, "00-production-preflight-failure.json"),
    `${JSON.stringify(flow.preflightFailure, null, 2)}\n`,
    { mode: 0o600, flag: "wx" },
  );
}

console.log(JSON.stringify({
  prepared: flow.steps.some((step) => step.step === "prepare" && step.ok === true),
  runId,
  stopReason: flow.stopReason ?? null,
  steps: flow.steps,
  preflightReceipt: flow.preflightReceipt
    ? { passed: flow.preflightReceipt.passed, failedCheckIds: flow.preflightReceipt.failedCheckIds }
    : null,
  cleanup: flow.cleanup,
  // The browser scratch identity: digests and enums, never a path.
  browserScratch: flow.batch
    ? {
      identity: flow.batch.identity,
      pathDigest: flow.batch.pathDigest,
      permissionEnforcement: flow.batch.permissionEnforcement,
      childCount: flow.batch.childIds.length,
    }
    : null,
}, null, 2));

process.exit(flow.exitCode === 0 ? 0 : 1);
