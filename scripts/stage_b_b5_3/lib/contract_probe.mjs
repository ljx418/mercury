// The SNAPSHOT-NATIVE CONTRACT PROBE.
//
// GC-B6O: the frozen V2.1 contract is a RUNTIME-LOADED data dependency of
// the acceptance validator. The closure declares it, the snapshot carries
// its bytes and the snapshot verification compares them, but only a REAL
// child process can prove that the validator, running INSIDE the sealed
// snapshot, resolves and loads THOSE bytes.
//
// The probe is ONE owner:
//
//   * it declares its own child script inside the harness tree, so the
//     sealed snapshot always carries it;
//   * it launches a FRESH local Node child with an explicit argv, an
//     explicit working directory (the snapshot) and an explicit, minimal
//     environment: the child can not see the worktree and can not fall
//     back to it;
//   * it settles ONCE: a spawn error, a signal, a non-zero exit and the
//     startup timeout are one state machine and the first fact wins;
//   * it records SAFE facts only: a key, a digest, a byte count and
//     booleans. It never records an absolute path, the schema bytes, the
//     exception text, a Provider identity or a private root.
//
// Every failure is a STABLE B6 execution-closure code. A browser-plane code
// is never used for a closure or a probe failure.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";

import { V21_SCHEMA_KEY, V21_SCHEMA_RELATIVE } from "./v21_artifact.mjs";
import {
  contractInputIdentities,
  executionClosureDeclarationDefects,
} from "./execution_closure.mjs";

/** The probe receipt schema. */
export const CONTRACT_PROBE_SCHEMA = "v3-5.10-b6-contract-probe/v1";

/**
 * The stable closure and probe codes.
 *
 * They are published by this owner and are never a browser-plane code.
 */
export const CONTRACT_PROBE_FAILURE = Object.freeze({
  DECLARATION: "B6_EXECUTION_CLOSURE_DECLARATION_INVALID",
  SCHEMA_MISSING: "B6_EXECUTION_CLOSURE_SCHEMA_MISSING",
  SCHEMA_DRIFT: "B6_EXECUTION_CLOSURE_SCHEMA_DRIFT",
  PATH_PARITY: "B6_EXECUTION_CLOSURE_PROBE_PATH_PARITY",
  CHILD_MISSING: "B6_EXECUTION_CLOSURE_PROBE_CHILD_MISSING",
  SPAWN: "B6_EXECUTION_CLOSURE_PROBE_SPAWN_FAILED",
  TIMEOUT: "B6_EXECUTION_CLOSURE_PROBE_TIMEOUT",
  EXIT: "B6_EXECUTION_CLOSURE_PROBE_EXITED",
  INVALID: "B6_EXECUTION_CLOSURE_PROBE_INVALID",
  // GC-B6O: the BOUNDARY refusals. The probe may only run against a
  // PREPARED snapshot: an omitted, a relative or an unbound root is
  // refused, and the worktree may never pose as the snapshot.
  ROOT_INVALID: "B6_EXECUTION_CLOSURE_PROBE_ROOT_INVALID",
  BOUNDARY_INVALID: "B6_EXECUTION_CLOSURE_PROBE_BOUNDARY_INVALID",
});

/** The repository-relative path of the probe child inside the harness tree. */
export const CONTRACT_PROBE_CHILD_RELATIVE = "scripts/stage_b_b5_3/lib/contract_probe_child.mjs";

/** The bounded startup deadline of the probe child. */
export const CONTRACT_PROBE_TIMEOUT_MS = 30_000;

/** The EXACT key set of the safe probe facts. */
export const CONTRACT_PROBE_FACT_KEYS = Object.freeze([
  "schemaKey", "schemaSha256", "schemaByteCount", "underSnapshot",
  "keywordSupport", "exitCode",
]);

/** The closed enum of the child's failure reasons. */
export const PROBE_REASON = Object.freeze([
  "module_not_snapshot",
  "schema_not_snapshot",
  "schema_missing",
  "schema_parse_failed",
  "schema_keyword_unsupported",
  "schema_load_failed",
]);

/**
 * The EXPLICIT environment of the probe child.
 *
 * It is a closed allowlist and it inherits NOTHING: the child may not see
 * the PATH, the HOME, the TMPDIR or any NAVIA_* variable, so it can not
 * resolve the worktree, the tool root or a private root. The two locale
 * values are FIXED (they are not inherited) so that the child's behaviour
 * and its output are deterministic.
 */
export function probeChildEnvironment() {
  return {
    LANG: "C",
    LC_ALL: "C",
  };
}

/**
 * The BOUNDARY of the probe.
 *
 * The probe is a SNAPSHOT-NATIVE authority: it may only run against a
 * PREPARED snapshot that lives inside the trusted PRIVATE root, and that
 * root may never be the repository, a child of the repository or a sibling
 * of it. An omitted root, a relative root, the working directory, the
 * worktree itself or a repository child are refused: a caller may never
 * prove worktree bytes with this probe.
 *
 * The containment is decided on CANONICAL REAL PATHS. A root that is a
 * symbolic link is an ALIAS and it is refused, and a path whose parent is
 * an alias is resolved before the comparison, so an alias into the
 * worktree can never pose as the prepared snapshot.
 */
export function probeBoundary({ snapshotRoot, repositoryRoot, privateRoot } = {}) {
  for (const value of [repositoryRoot, privateRoot, snapshotRoot]) {
    if (typeof value !== "string" || !value.trim() || !path.isAbsolute(value)) {
      return { ok: false, code: CONTRACT_PROBE_FAILURE.ROOT_INVALID };
    }
  }
  // The CANONICAL roots: an EXISTING path that is not an alias.
  const canonical = [];
  for (const value of [repositoryRoot, privateRoot, snapshotRoot]) {
    let stat = null;
    try {
      stat = fs.lstatSync(value);
    } catch {
      return { ok: false, code: CONTRACT_PROBE_FAILURE.ROOT_INVALID };
    }
    if (stat.isSymbolicLink()) {
      // An ALIAS is never a trusted root.
      return { ok: false, code: CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID };
    }
    let real = null;
    try {
      real = fs.realpathSync(value);
    } catch {
      return { ok: false, code: CONTRACT_PROBE_FAILURE.ROOT_INVALID };
    }
    canonical.push(real);
  }
  const [repoReal, privReal, snapReal] = canonical;
  // The SNAPSHOT must be a real directory.
  let snapshotStat = null;
  try {
    snapshotStat = fs.lstatSync(snapReal);
  } catch {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.ROOT_INVALID };
  }
  if (snapshotStat.isSymbolicLink() || !snapshotStat.isDirectory()) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID };
  }
  // The trusted roots must be two DISTINCT roots.
  if (repoReal === privReal) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID };
  }
  // The PRIVATE root may never live inside the repository.
  if (privReal === repoReal || privReal.startsWith(`${repoReal}${path.sep}`)) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID };
  }
  // The SNAPSHOT may never BE the worktree and may never live inside it,
  // neither directly nor through an alias.
  if (snapReal === repoReal || snapReal.startsWith(`${repoReal}${path.sep}`)) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID };
  }
  // The SNAPSHOT must be a STRICT DESCENDANT of the prepared private root.
  if (!snapReal.startsWith(`${privReal}${path.sep}`)) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.BOUNDARY_INVALID };
  }
  return { ok: true, code: null, snapshotRoot: snapReal };
}

function sha256(bytes) {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * The SAFE probe facts of a successful probe.
 *
 * The facts are a key, a digest, a byte count and booleans. They never
 * carry a path.
 */
function safeFacts({ child, exitCode }) {
  return {
    schemaKey: V21_SCHEMA_KEY,
    schemaSha256: child.schemaSha256,
    schemaByteCount: child.schemaByteCount,
    underSnapshot: child.underSnapshot === true,
    keywordSupport: child.keywordSupport === true,
    exitCode,
  };
}

/**
 * PROVE that the sealed snapshot can load the frozen contract.
 *
 * The probe is the PRE-ACTION authority of the runtime-loaded contract: it
 * runs after the materialization and the byte verification and before the
 * authorization marker, the Cookie, the browser scratch, the preflight, the
 * Chrome, the Runtime, the download and the Provider.
 *
 * @returns {{ok: boolean, code: string|null, facts: object|null}}
 */
export function probeSnapshotContract({
  snapshotRoot,
  manifest = null,
  repositoryRoot = null,
  privateRoot = null,
  nodeExecutable = process.execPath,
  timeoutMs = CONTRACT_PROBE_TIMEOUT_MS,
  spawnSyncImpl = spawnSync,
} = {}) {
  // 0. The BOUNDARY: the probe may only run against a prepared snapshot
  //    inside the trusted private root, never against the worktree, never
  //    against the working directory and never against an unbound root.
  const boundary = probeBoundary({ snapshotRoot, repositoryRoot, privateRoot });
  if (!boundary.ok) {
    return { ok: false, code: boundary.code, facts: null };
  }
  const target = boundary.snapshotRoot;

  // 1. The DECLARATIONS must be the owner constants. A caller may never
  //    weaken them.
  const declarations = executionClosureDeclarationDefects(manifest);
  if (!declarations.ok) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.DECLARATION, facts: null };
  }

  // 2. The DECLARED contract identity: the manifest must carry the frozen
  //    V2.1 contract with a digest and a byte count.
  const identities = contractInputIdentities(manifest);
  const declared = identities.find((entry) => entry.key === V21_SCHEMA_KEY) ?? null;
  if (!declared || typeof declared.sha256 !== "string" || !Number.isInteger(declared.byteCount)) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SCHEMA_MISSING, facts: null };
  }

  // 3. The SNAPSHOT must carry the declared bytes.
  const schemaFile = path.join(target, V21_SCHEMA_RELATIVE);
  let schemaStat = null;
  try {
    schemaStat = fs.lstatSync(schemaFile);
  } catch {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SCHEMA_MISSING, facts: null };
  }
  if (schemaStat.isSymbolicLink()) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SCHEMA_DRIFT, facts: null };
  }
  const schemaBytes = fs.readFileSync(schemaFile);
  if (sha256(schemaBytes) !== declared.sha256 || schemaBytes.length !== declared.byteCount) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SCHEMA_DRIFT, facts: null };
  }

  // 4. The CHILD must exist inside the sealed snapshot.
  const childScript = path.join(target, CONTRACT_PROBE_CHILD_RELATIVE);
  if (!fs.existsSync(childScript)) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.CHILD_MISSING, facts: null };
  }

  // 5. The REAL child: an explicit argv, an explicit working directory and
  //    an explicit minimal environment.
  let completed = null;
  try {
    completed = spawnSyncImpl(
      nodeExecutable,
      [childScript, target],
      {
        cwd: target,
        env: probeChildEnvironment(),
        timeout: timeoutMs,
        killSignal: "SIGKILL",
        encoding: "utf8",
        maxBuffer: 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  } catch {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SPAWN, facts: null };
  }
  if (!completed || typeof completed !== "object") {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SPAWN, facts: null };
  }

  // 6. The SETTLE-ONCE interpretation: the error, the signal, the exit and
  //    the timeout are ONE state machine and the first fact wins.
  const error = completed.error ?? null;
  if (error) {
    const code = typeof error.code === "string" ? error.code : "";
    if (code === "ETIMEDOUT") {
      return { ok: false, code: CONTRACT_PROBE_FAILURE.TIMEOUT, facts: null };
    }
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SPAWN, facts: null };
  }
  if (typeof completed.signal === "string" && completed.signal) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.EXIT, facts: null };
  }

  // 7. The CHILD REPORT: it is parsed even when the exit is not zero, so
  //    the causal reason is kept.
  let report = null;
  try {
    const text = String(completed.stdout ?? "").trim();
    report = text ? JSON.parse(text.split("\n").filter(Boolean).pop()) : null;
  } catch {
    report = null;
  }
  if (!report || typeof report !== "object") {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.INVALID, facts: null };
  }
  if (report.ok !== true) {
    const reason = typeof report.reason === "string" ? report.reason : "";
    if (reason === "module_not_snapshot" || reason === "schema_not_snapshot") {
      return { ok: false, code: CONTRACT_PROBE_FAILURE.PATH_PARITY, facts: null };
    }
    if (reason === "schema_missing") {
      return { ok: false, code: CONTRACT_PROBE_FAILURE.SCHEMA_MISSING, facts: null };
    }
    if (PROBE_REASON.includes(reason)) {
      return { ok: false, code: CONTRACT_PROBE_FAILURE.INVALID, facts: null };
    }
    return { ok: false, code: CONTRACT_PROBE_FAILURE.EXIT, facts: null };
  }
  if (completed.status !== 0) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.EXIT, facts: null };
  }

  // 8. The PATH PARITY and the BYTE identity of the report.
  if (report.underSnapshot !== true) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.PATH_PARITY, facts: null };
  }
  if (report.schemaRelative !== V21_SCHEMA_RELATIVE) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.PATH_PARITY, facts: null };
  }
  if (report.schemaSha256 !== declared.sha256 || report.schemaByteCount !== declared.byteCount) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.SCHEMA_DRIFT, facts: null };
  }
  if (report.keywordSupport !== true) {
    return { ok: false, code: CONTRACT_PROBE_FAILURE.INVALID, facts: null };
  }

  return {
    ok: true,
    code: null,
    facts: safeFacts({ child: report, exitCode: completed.status }),
  };
}
