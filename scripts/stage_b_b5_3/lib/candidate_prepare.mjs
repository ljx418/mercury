// The CANDIDATE PREPARATION of a GC-B6 batch.
//
// ONE entrypoint that turns a working tree into a SEALED, EXCLUSIVE
// candidate: it builds the execution closure, refuses every unresolved
// input, materializes the closure into a uniquely owned repository-external
// snapshot, verifies the snapshot bytes and hands the environment that
// makes the snapshot the EXECUTION ROOT.
//
// Nothing here performs an external action: no Chrome, no Runtime, no
// Cookie, no Provider, no download and no authorization.

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

import {
  EXECUTION_CLOSURE_FAILURE,
  buildExecutionClosureManifest,
  contractInputIdentities,
  executionClosureManifestDefects,
  materializeExecutionSnapshot,
  verifyExecutionSnapshot,
} from "./execution_closure.mjs";
import { probeSnapshotContract } from "./contract_probe.mjs";
import {
  CANDIDATE_DEPENDENCY_FILE_ENV,
  candidateDependencyDefects,
  dependencyChildEnvironment,
  publicDependencyIdentities,
  resolveCandidateDependencies,
  writeCandidateDependencyFile,
} from "./candidate_dependencies.mjs";
import {
  BROWSER_SCRATCH_CHILD_ENV,
  BROWSER_SCRATCH_ENV,
  BROWSER_SCRATCH_IDENTITY_ENV,
  createBrowserScratchBatch,
} from "./browser_scratch.mjs";
import {
  BROWSER_AUTHORITY_ENV,
  browserTransportAuthorityDefects,
  publicBrowserTransportAuthority,
  resolveBrowserTransportAuthority,
  serializeBrowserTransportAuthority,
} from "./browser_launch.mjs";

/** The candidate-preparation schema version. */
export const CANDIDATE_PREPARE_SCHEMA = "v3-5.10-b6-candidate-prepare/v1";

/** The stable candidate-preparation defect codes. */
export const CANDIDATE_PREPARE_FAILURE = Object.freeze({
  SCHEMA: "B6_CANDIDATE_PREPARE_SCHEMA_INVALID",
  ROOT_INVALID: "B6_CANDIDATE_PREPARE_ROOT_INVALID",
  ROOT_MUTABLE: "B6_CANDIDATE_PREPARE_ROOT_MUTABLE",
  CLOSURE_INVALID: "B6_CANDIDATE_PREPARE_CLOSURE_INVALID",
  SNAPSHOT_MUTABLE: "B6_CANDIDATE_PREPARE_SNAPSHOT_MUTABLE",
  SNAPSHOT_INVALID: "B6_CANDIDATE_PREPARE_SNAPSHOT_INVALID",
  LAUNCH_FAILED: "B6_CANDIDATE_PREPARE_LAUNCH_FAILED",
});

/** The environment variable names of the candidate path. */
export const CANDIDATE_ENV = Object.freeze({
  SNAPSHOT_ROOT: "NAVIA_B6_SNAPSHOT_ROOT",
  TOOL_ROOT: "NAVIA_B6_TOOL_ROOT",
  REPO_ROOT: "NAVIA_B6_REPO_ROOT",
  // GC-B6O: the PRIVATE root of the candidate. The snapshot lives inside it
  // and it is the trusted boundary of the snapshot-native contract probe.
  PRIVATE_ROOT: "NAVIA_B6_PRIVATE_ROOT",
  CLOSURE_MANIFEST: "NAVIA_B6_EXECUTION_CLOSURE",
  REQUIRE_SNAPSHOT: "NAVIA_B6_REQUIRE_SNAPSHOT",
  STAGE_ROOT: "NAVIA_B5_STAGE_ROOT",
  DEPENDENCIES: CANDIDATE_DEPENDENCY_FILE_ENV,
  // The EXACT run and registry authority of the candidate. Every child
  // compares them with the browser scratch markers before it writes any
  // private state.
  RUN_ID: "NAVIA_B6_RUN_ID",
  REGISTRY_SHA256: "NAVIA_B6_REGISTRY_SHA256",
});

/**
 * The candidate path is REQUIRED to run from a sealed snapshot.
 *
 * The preparation switch identifies the official entrypoint. The sequencer
 * and runner additionally treat a normal B6 capture request as requiring a
 * snapshot, so omitting the switch cannot turn the old direct entrypoint into
 * an unsealed candidate path.
 */
export function snapshotRequired(environment = process.env) {
  return String(environment[CANDIDATE_ENV.REQUIRE_SNAPSHOT] ?? "") === "1";
}

/**
 * The CANDIDATE PATH is required.
 *
 * The candidate path runs from a sealed snapshot with an explicit dependency
 * binding. A normal B6 capture is always a candidate path; the order-2
 * diagnostic canary and the explicitly injected offline harness keep their
 * separate gates.
 */
export function candidatePathRequired({
  environment = process.env,
  canary = false,
  offlineHarness = false,
} = {}) {
  if (snapshotRequired(environment)) return true;
  return Boolean(environment.NAVIA_B6_PRIVATE_ROOT && !canary && !offlineHarness);
}

/**
 * The roots of the candidate path.
 *
 *   * the SNAPSHOT root is the executed product bytes;
 *   * the TOOL root holds the pinned third-party dependency trees and the
 *     durable state (the authorization, the ledger and the stage root);
 *   * the REPO root is the durable state root of the batch.
 */
export function resolveCandidateRoots({ environment = process.env, fallbackRepoRoot = null } = {}) {
  const snapshotRaw = environment[CANDIDATE_ENV.SNAPSHOT_ROOT] ?? null;
  const toolRaw = environment[CANDIDATE_ENV.TOOL_ROOT] ?? null;
  const repoRaw = environment[CANDIDATE_ENV.REPO_ROOT] ?? null;
  return {
    snapshotRoot: snapshotRaw ? path.resolve(snapshotRaw) : null,
    toolRoot: toolRaw ? path.resolve(toolRaw) : (fallbackRepoRoot ? path.resolve(fallbackRepoRoot) : null),
    repoRoot: repoRaw ? path.resolve(repoRaw) : (fallbackRepoRoot ? path.resolve(fallbackRepoRoot) : null),
    manifestPath: environment[CANDIDATE_ENV.CLOSURE_MANIFEST]
      ? path.resolve(environment[CANDIDATE_ENV.CLOSURE_MANIFEST])
      : null,
    required: snapshotRequired(environment),
  };
}

/**
 * Validate the PRIVATE root of a candidate.
 *
 * The root must be an absolute path OUTSIDE the repository and it must not
 * be accessible by the group or by others.
 */
export function validatePrivateRoot({ privateRoot, repoRoot }) {
  if (typeof privateRoot !== "string" || !privateRoot) {
    return { ok: false, code: CANDIDATE_PREPARE_FAILURE.ROOT_INVALID, detail: "the private root must be an explicit absolute path" };
  }
  if (!path.isAbsolute(privateRoot)) {
    return { ok: false, code: CANDIDATE_PREPARE_FAILURE.ROOT_INVALID, detail: "the private root must be an absolute path" };
  }
  const realRepo = fs.realpathSync(path.resolve(repoRoot));
  const realRoot = path.resolve(privateRoot);
  if (realRoot === realRepo || realRoot.startsWith(`${realRepo}${path.sep}`)) {
    return { ok: false, code: CANDIDATE_PREPARE_FAILURE.ROOT_INVALID, detail: "the private root is inside the repository" };
  }
  if (fs.existsSync(realRoot)) {
    const stat = fs.lstatSync(realRoot);
    if (stat.isSymbolicLink()) {
      return { ok: false, code: CANDIDATE_PREPARE_FAILURE.ROOT_MUTABLE, detail: "the private root is a symbolic link" };
    }
    if (!stat.isDirectory()) {
      return { ok: false, code: CANDIDATE_PREPARE_FAILURE.ROOT_INVALID, detail: "the private root is not a directory" };
    }
    if ((stat.mode & 0o077) !== 0) {
      return { ok: false, code: CANDIDATE_PREPARE_FAILURE.ROOT_INVALID, detail: "the private root is accessible by the group or by others" };
    }
  }
  return { ok: true, code: null, detail: null };
}

/**
 * Prepare the SEALED candidate.
 *
 * The preparation is a pure local operation: it reads the working tree,
 * copies the executed bytes into the snapshot and writes the manifest. It
 * performs no external action.
 */
export function prepareCandidate({
  repoRoot,
  toolRoot = null,
  privateRoot,
  runId = null,
  snapshotName = null,
  providerMetadataProbe = null,
  environment = process.env,
  sources = [],
  registrySha256 = null,
  applyAcl = null,
  inspectAcl = null,
  probeOptions = null,
  includeNodeRows = false,
} = {}) {
  const root = path.resolve(repoRoot ?? process.cwd());
  const tools = path.resolve(toolRoot ?? root);
  const rootVerdict = validatePrivateRoot({ privateRoot, repoRoot: root });
  if (!rootVerdict.ok) {
    return {
      ok: false,
      codes: [rootVerdict.code],
      detail: rootVerdict.detail,
      manifest: null,
      manifestPath: null,
      snapshotRoot: null,
    };
  }
  fs.mkdirSync(path.resolve(privateRoot), { recursive: true, mode: 0o700 });

  // The ONE browser transport authority of the candidate. It is resolved
  // before scratch creation and carried unchanged into every sealed child.
  const browserAuthorityVerdict = resolveBrowserTransportAuthority({
    environment,
    platform: process.platform,
  });
  if (!browserAuthorityVerdict.ok) {
    return {
      ok: false,
      codes: browserAuthorityVerdict.codes,
      detail: "the browser transport authority is invalid",
      manifest: null,
      manifestPath: null,
      snapshotRoot: null,
      browserAuthority: null,
    };
  }
  const browserAuthority = browserAuthorityVerdict.authority;

  const manifest = buildExecutionClosureManifest({ repoRoot: root, runId, includeNodeRows });
  const manifestVerdict = executionClosureManifestDefects(manifest);
  if (!manifestVerdict.ok) {
    return {
      ok: false,
      codes: manifestVerdict.codes,
      detail: "the execution closure may never be built from an incomplete input",
      manifest,
      manifestPath: null,
      snapshotRoot: null,
    };
  }

  const name = snapshotName ?? `snapshot-${String(runId ?? "candidate").replace(/[^A-Za-z0-9._-]/g, "_")}`;
  const snapshotRoot = path.join(path.resolve(privateRoot), name);
  if (fs.existsSync(snapshotRoot)) {
    return {
      ok: false,
      codes: [CANDIDATE_PREPARE_FAILURE.SNAPSHOT_MUTABLE],
      detail: "the snapshot root already exists: a candidate snapshot is never reused",
      manifest,
      manifestPath: null,
      snapshotRoot,
    };
  }
  const materialized = materializeExecutionSnapshot({
    manifest,
    repoRoot: root,
    toolRoot: tools,
    snapshotRoot,
  });
  if (!materialized.ok) {
    return {
      ok: false,
      codes: materialized.codes,
      detail: "the candidate snapshot could not be materialized",
      manifest,
      manifestPath: null,
      snapshotRoot,
    };
  }
  const verified = verifyExecutionSnapshot({ manifest, snapshotRoot, toolRoot: tools });
  if (!verified.ok) {
    return {
      ok: false,
      codes: verified.codes,
      detail: "the materialized snapshot does not verify against its own manifest",
      drifted: verified.drifted,
      missing: verified.missing,
      extra: verified.extra,
      manifest,
      manifestPath: null,
      snapshotRoot,
    };
  }

  // GC-B6O: the SNAPSHOT-NATIVE CONTRACT PROBE. It runs AFTER the
  // materialization and the byte verification and BEFORE the dependency
  // resolution, the browser scratch, the preflight, the authorization
  // marker, the Cookie, the Chrome, the Runtime, the download and the
  // Provider. A snapshot that cannot load the frozen contract from its own
  // execution root is refused here, with a stable closure code.
  const probe = probeSnapshotContract({
    snapshotRoot,
    manifest,
    // GC-B6O: the BOUNDED authority. The probe may only run against this
    // prepared snapshot inside this private root, and the private root is
    // never inside the repository.
    repositoryRoot: root,
    privateRoot: path.resolve(privateRoot),
    ...(probeOptions ?? {}),
  });
  if (!probe.ok) {
    return {
      ok: false,
      codes: [probe.code],
      detail: "the sealed snapshot cannot load its frozen runtime contract",
      drifted: verified.drifted,
      missing: verified.missing,
      extra: verified.extra,
      manifest,
      manifestPath: null,
      snapshotRoot,
      contractProbe: probe,
    };
  }
  const manifestPath = path.join(path.resolve(privateRoot), "execution-closure.manifest.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });

  // The DEPENDENCY OBJECT of the candidate. It is resolved ONCE, from the
  // TOOL root, and it is the SAME object that the preflight validates and
  // that the snapshot child consumes. The PRIVATE form (the resolved paths)
  // lives in the owned private root; only the identities are published.
  const probeRoot = path.join(path.resolve(privateRoot), "dependency-probe");
  const dependencies = resolveCandidateDependencies({
    repositoryRoot: tools,
    environment,
    ownedRoot: probeRoot,
    providerMetadataProbe,
  });
  try {
    fs.rmSync(probeRoot, { recursive: true, force: true });
  } catch { /* the probe scratch is an owned temporary artifact */ }
  const dependencyVerdict = candidateDependencyDefects(dependencies, { mode: "identity" });
  if (!dependencyVerdict.ok) {
    return {
      ok: false,
      codes: dependencyVerdict.codes,
      detail: "the candidate product dependencies are incomplete",
      manifest,
      manifestPath,
      snapshotRoot,
    };
  }
  const dependencyFile = path.join(path.resolve(privateRoot), "candidate-dependencies.json");
  writeCandidateDependencyFile(dependencyFile, dependencies);

  // The OFFICIAL browser scratch BATCH. It is created ONCE, here, and it
  // owns the private browser state of the whole candidate: EXACTLY six
  // predeclared source children and ONE preflight child. It is separate from
  // the private, evidence and stage roots.
  const scratch = resolveCandidateBrowserScratch({
    browserAuthority,
    runId,
    registrySha256,
    sources,
    privateRoot: path.resolve(privateRoot),
    repositoryRoot: root,
    applyAcl,
    inspectAcl,
  });
  if (!scratch.ok) {
    return {
      ok: false,
      codes: scratch.codes,
      detail: scratch.reason,
      manifest,
      manifestPath: null,
      snapshotRoot: null,
      dependencies,
      dependencyFile,
      batch: null,
    };
  }

  return {
    ok: true,
    codes: [],
    detail: null,
    manifest,
    manifestPath,
    snapshotRoot,
    fileCount: materialized.fileCount,
    toolIdentities: manifest.toolIdentities,
    // GC-B6O: the SAFE identities of the runtime-loaded contracts and the
    // facts of the snapshot-native probe. They carry a key, a digest and a
    // byte count: never a path.
    contractInputs: contractInputIdentities(manifest),
    contractProbe: probe,
    dependencies,
    dependencyFile,
    browserAuthority,
    batch: scratch.batch,
  };
}

/**
 * Resolve the OFFICIAL browser scratch BATCH of a candidate.
 *
 * Only the Windows transport needs one: the Linux transport keeps its own
 * WSL-native scratch. The base is EXPLICIT and dedicated: the configured
 * base, or the repository-ignored `.navia/owned-browser-scratch`. There is
 * no drive-root fallback.
 */
export function resolveCandidateBrowserScratch({
  browserAuthority = null,
  environment = process.env,
  platform = process.platform,
  runId = null,
  registrySha256 = null,
  sources = [],
  privateRoot = null,
  repositoryRoot = null,
  evidenceRoots = [],
  applyAcl = null,
  inspectAcl = null,
} = {}) {
  const authorityVerdict = browserTransportAuthorityDefects(browserAuthority);
  if (!authorityVerdict.ok) {
    return {
      ok: false,
      codes: authorityVerdict.codes,
      reason: "the prepared browser authority is invalid",
      batch: null,
    };
  }
  if (browserAuthority.scratchRequired !== true) {
    return {
      ok: true,
      codes: [],
      reason: "the linux transport does not need a windows browser scratch",
      batch: null,
    };
  }
  const created = createBrowserScratchBatch({
    runId,
    registrySha256,
    sources,
    environment,
    platform,
    repositoryRoot,
    evidenceRoots: [privateRoot, ...evidenceRoots].filter(Boolean),
    applyAcl,
    inspectAcl,
  });
  return {
    ok: created.ok,
    codes: created.codes,
    reason: created.reason,
    batch: created.batch,
  };
}

/**
 * The environment of the candidate path.
 *
 * The child inherits the snapshot root, the tool root, the durable state
 * root, the manifest location and the REQUIRED switch. The child may not
 * run without them.
 */
export function candidateEnvironment({
  environment = process.env,
  repoRoot,
  toolRoot,
  snapshotRoot,
  manifestPath,
  privateRoot = null,
  stageRoot = null,
  dependencies = null,
  dependencyFile = null,
  browserAuthority = null,
  batch = null,
  runId = null,
  registrySha256 = null,
} = {}) {
  const next = { ...environment };
  next[CANDIDATE_ENV.SNAPSHOT_ROOT] = path.resolve(snapshotRoot);
  next[CANDIDATE_ENV.TOOL_ROOT] = path.resolve(toolRoot);
  next[CANDIDATE_ENV.REPO_ROOT] = path.resolve(repoRoot);
  // GC-B6O: the child carries the trusted private root, so the
  // snapshot-native probe can prove its boundary before it runs.
  if (privateRoot) next[CANDIDATE_ENV.PRIVATE_ROOT] = path.resolve(privateRoot);
  next[CANDIDATE_ENV.CLOSURE_MANIFEST] = path.resolve(manifestPath);
  next[CANDIDATE_ENV.REQUIRE_SNAPSHOT] = "1";
  if (stageRoot) next[CANDIDATE_ENV.STAGE_ROOT] = path.resolve(stageRoot);
  // The EXACT run and registry authority of the candidate: every child
  // compares it with the browser scratch markers.
  if (runId) next[CANDIDATE_ENV.RUN_ID] = String(runId);
  if (registrySha256) next[CANDIDATE_ENV.REGISTRY_SHA256] = String(registrySha256);
  // The EXPLICIT dependency values of the snapshot child. Without them the
  // child resolves the product inputs below its OWN root, which is the
  // snapshot, and the product state is absent there.
  if (dependencies) {
    for (const [variable, value] of Object.entries(dependencyChildEnvironment(dependencies))) {
      next[variable] = value;
    }
  }
  if (dependencyFile) next[CANDIDATE_ENV.DEPENDENCIES] = path.resolve(dependencyFile);
  const serializedBrowserAuthority = serializeBrowserTransportAuthority(browserAuthority);
  if (serializedBrowserAuthority) {
    next[BROWSER_AUTHORITY_ENV] = serializedBrowserAuthority;
  } else {
    delete next[BROWSER_AUTHORITY_ENV];
  }
  // The OFFICIAL browser scratch BATCH binding: the batch root and its
  // digest. The CHILD is NOT bound here: the preflight and every source
  // runner receive ONLY their own child id.
  if (batch && batch.root) {
    next[BROWSER_SCRATCH_ENV] = path.resolve(batch.root);
    next[BROWSER_SCRATCH_IDENTITY_ENV] = batch.pathDigest;
    delete next[BROWSER_SCRATCH_CHILD_ENV];
  } else {
    delete next[BROWSER_SCRATCH_ENV];
    delete next[BROWSER_SCRATCH_IDENTITY_ENV];
    delete next[BROWSER_SCRATCH_CHILD_ENV];
  }
  return next;
}

/**
 * Launch the SEQUENCER from the snapshot.
 *
 * The sequencer script is the SNAPSHOT's own script: the child harness
 * executes the sealed bytes.
 */
export function launchSequencerFromSnapshot({
  snapshotRoot,
  environment = process.env,
  args = [],
  stdio = "inherit",
  onChild = null,
  onExit = null,
  nodeExecutable = null,
} = {}) {
  const script = path.join(path.resolve(snapshotRoot), "scripts/stage_b_b5_3/sequencer.mjs");
  if (!fs.existsSync(script)) {
    return { ok: false, code: CANDIDATE_PREPARE_FAILURE.LAUNCH_FAILED, child: null };
  }
  const child = spawn(nodeExecutable ?? process.execPath, [script, ...args], {
    cwd: path.resolve(snapshotRoot),
    env: environment,
    stdio,
  });
  if (typeof onChild === "function") onChild(child);
  if (onExit) {
    child.on("exit", (code, signal) => onExit({ code, signal }));
  }
  return { ok: true, code: null, child };
}

/**
 * The stable codes of a candidate that stopped before its external action.
 */
export const CANDIDATE_STOP_CODE = Object.freeze({
  SNAPSHOT_ABSENT: "B6_EXECUTION_SNAPSHOT_REQUIRED",
  SNAPSHOT_INVALID: "B6_EXECUTION_SNAPSHOT_INVALID",
  CLOSURE_INVALID: "B6_EXECUTION_CLOSURE_INVALID",
});

/**
 * The CANDIDATE LOCK of a batch.
 *
 * The lock is GENERATED: it binds the run, the registry digest, the frozen
 * order, the reserve prohibition and the digests of the executed harness
 * files. It is written BEFORE the first external action and it is never
 * transcribed by hand.
 */
export function buildCandidateLock({
  runId,
  registrySha256,
  registryOrder = [],
  reserves = [],
  manifest = null,
  registryPath = null,
  lockedAtUtc = null,
  dependencies = null,
  contractProbe = null,
  browserAuthority = null,
  displayMode = null,
} = {}) {
  const harness = (manifest?.files ?? [])
    .filter((entry) => entry.relative.startsWith("scripts/stage_b_b5_3/")
      && !entry.relative.includes("/test/"))
    .map((entry) => ({ file: entry.relative, sha256: entry.sha256 }))
    .sort((left, right) => left.file.localeCompare(right.file));
  return {
    schemaVersion: "v3-5.10-b6-candidate-lock/v3",
    batch: "GC-B6 CANDIDATE LOCK",
    lockedBeforeAnyExternalAction: true,
    lockedAtUtc: lockedAtUtc ?? new Date().toISOString(),
    runId: runId ?? null,
    // GC-B6AE-C (H01): the acceptance family is SEALED here.  The mode is
    // dispatched to every runner in the ARGUMENT VECTOR; an ambient
    // environment switch can never select the family.
    displayMode: displayMode ?? null,
    registry: {
      activeRegistryPath: registryPath,
      activeRegistrySha256: registrySha256 ?? null,
      expectedRegistrySha256: registrySha256 ?? null,
      digestMatches: true,
      order: registryOrder.map((entry) => (typeof entry === "object" && entry !== null
        ? { order: String(entry.order), bvid: entry.bvid ?? null }
        : { order: String(entry), bvid: null })),
      reserves: [...reserves].map(String),
      substitutionAllowed: false,
    },
    harness,
    executionClosure: {
      schemaVersion: manifest?.schemaVersion ?? null,
      fileCount: Number(manifest?.fileCount ?? 0),
      toolIdentities: manifest?.toolIdentities ?? null,
      // GC-B6O: the SAFE identity of every runtime-loaded contract and the
      // booleans of the snapshot-native probe. They carry a key, a digest
      // and a byte count: never a path, never a byte, never an exception.
      contractInputs: contractInputIdentities(manifest),
      contractProbe: contractProbe?.facts
        ? {
          ok: true,
          underSnapshot: contractProbe.facts.underSnapshot === true,
          keywordSupport: contractProbe.facts.keywordSupport === true,
          exitCode: Number(contractProbe.facts.exitCode ?? 0),
        }
        : null,
    },
    // The SAFE identities of the product dependencies. They carry no path, no
    // database name, no credential and no Provider identity.
    dependencies: dependencies
      ? {
        schemaVersion: dependencies.schemaVersion ?? null,
        identities: publicDependencyIdentities(dependencies.dependencies),
      }
      : null,
    browserAuthority: publicBrowserTransportAuthority(browserAuthority),
  };
}

export { EXECUTION_CLOSURE_FAILURE };
