// The ONE test-only owner of the Node to Python environment.
//
// The operator authority is taken from the INDEPENDENTLY BOUND operator
// environment (normally process.env) and NEVER from the authored child
// environment: a per-child override can never become its own expected guard
// root, digest, run or network authority.
//
//   * every binding and the marker absent -> the AUTHORED child environment
//     is returned unchanged: no PYTHONPATH is invented, no root is searched
//     and the ambient PYTHONPATH is never used to discover trust;
//   * any partial, empty, malformed or wrong authority -> the build REFUSES
//     BEFORE any spawn;
//   * the verified case -> the authored child environment is preserved and
//     the PYTHONPATH is exactly the verified guard root and the explicit
//     Runtime import root.
//
// The expected digests are NEVER computed or set here: the operator supplies
// them and this owner only COMPARES.

import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import path from "node:path";

export const OPERATOR_GUARD_ROOT_VARIABLE = "NAVIA_VALIDATION_GUARD_ROOT";
export const OPERATOR_GUARD_SOURCE_VARIABLE = "NAVIA_VALIDATION_GUARD_SOURCE_SHA256";
export const OPERATOR_TRAMPOLINE_SOURCE_VARIABLE = "NAVIA_VALIDATION_TRAMPOLINE_SHA256";
export const OPERATOR_GUARD_MARKER_VARIABLE = "NAVIA_VALIDATION_GUARD_ACTIVE";
export const OPERATOR_VALIDATION_ROOT_VARIABLE = "NAVIA_VALIDATION_ROOT";
export const OPERATOR_RUN_ID_VARIABLE = "NAVIA_VALIDATION_RUN_ID";
export const OPERATOR_NETWORK_ROOT_VARIABLE = "NAVIA_VALIDATION_NETWORK_ROOT";

export const OPERATOR_GUARD_VERSION = "codex-operational-v2";

/**
 * The explicit operator protocol file.  Its digest is the supplied
 * trampoline binding and it is verified as a regular non-symlink file.
 */
export const OPERATOR_PROTOCOL_FILENAME = "isolated_entry.py";

/**
 * The bindings the operator supplies.  The marker is NOT one of them: the
 * guard sets it itself when it loads.
 */
export const OPERATOR_AUTHORITY_VARIABLES = Object.freeze([
  OPERATOR_GUARD_ROOT_VARIABLE,
  OPERATOR_GUARD_SOURCE_VARIABLE,
  OPERATOR_TRAMPOLINE_SOURCE_VARIABLE,
  OPERATOR_VALIDATION_ROOT_VARIABLE,
  OPERATOR_RUN_ID_VARIABLE,
  OPERATOR_NETWORK_ROOT_VARIABLE
]);

/**
 * The mutable roots the operator owns.  They are carried from the operator
 * environment when the authored child environment omits them; the authored
 * per-test override always wins.
 */
export const OPERATOR_MUTABLE_ROOT_VARIABLES = Object.freeze([
  "HOME",
  "XDG_CACHE_HOME",
  "XDG_CONFIG_HOME",
  "XDG_DATA_HOME",
  "TMPDIR",
  "NAVIA_DB_PATH",
  "NAVIA_VISION_PROVIDER_DB_PATH",
  "NAVIA_MEDIA_TASK_ROOT",
  "NAVIA_MEDIA_ASR_TASK_ROOT",
  "NAVIA_ASR_TASK_ROOT",
  "NAVIA_ASR_ROOT",
  "NAVIA_BUNDLED_ASR_ROOT",
  "NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT",
  "NAVIA_MEDIA_TOOL_ROOT"
]);

const SHA256 = /^[0-9a-f]{64}$/;

function digestOf(file) {
  return createHash("sha256").update(readFileSync(file)).digest("hex");
}

function assertRegularFile(file, label) {
  let status = null;
  try {
    status = lstatSync(file);
  } catch {
    throw new Error(`the operator ${label} is missing`);
  }
  if (status.isSymbolicLink()) {
    throw new Error(`the operator ${label} is a symlink`);
  }
  if (!status.isFile()) {
    throw new Error(`the operator ${label} is not a regular file`);
  }
  return file;
}

function assertRegularDirectory(directory, label) {
  let status = null;
  try {
    status = lstatSync(directory);
  } catch {
    throw new Error(`the operator ${label} is missing`);
  }
  if (status.isSymbolicLink()) {
    throw new Error(`the operator ${label} is a symlink`);
  }
  if (!status.isDirectory()) {
    throw new Error(`the operator ${label} is not a regular directory`);
  }
  return directory;
}

/**
 * Build the COMPLETE environment of ONE Python child.
 *
 * The operator authority is READ from the operator environment.  The child
 * environment may carry the same values, but it may never replace them.
 */
export function buildOperatorPythonEnvironment({
  operatorEnvironment = process.env,
  childEnvironment = {},
  runtimeImportRoot = null
} = {}) {
  // A per-child override must never become its own authority.  The marker
  // is part of the authority as well.
  for (const variable of [...OPERATOR_AUTHORITY_VARIABLES, OPERATOR_GUARD_MARKER_VARIABLE]) {
    if (!(variable in childEnvironment)) continue;
    if (childEnvironment[variable] !== operatorEnvironment[variable]) {
      throw new Error(
        `the child environment tries to replace the operator authority ${variable}`
      );
    }
  }
  // The PRESENCE of an authority is decided by the KEY, never by the value:
  // a present but empty or malformed binding is a refusal, not an absence.
  const markerPresent = OPERATOR_GUARD_MARKER_VARIABLE in operatorEnvironment;
  const present = OPERATOR_AUTHORITY_VARIABLES.filter(
    (variable) => variable in operatorEnvironment
  );
  if (present.length === 0 && !markerPresent) {
    // ALL absent: the AUTHORED child environment is preserved exactly.
    return { ...childEnvironment };
  }
  if (present.length !== OPERATOR_AUTHORITY_VARIABLES.length) {
    throw new Error(
      "the operator authority is PARTIAL: the environment build refuses before the spawn"
    );
  }
  if (markerPresent && operatorEnvironment[OPERATOR_GUARD_MARKER_VARIABLE] !== OPERATOR_GUARD_VERSION) {
    throw new Error("the operator guard marker does not carry the supported version");
  }
  for (const variable of OPERATOR_AUTHORITY_VARIABLES) {
    const value = operatorEnvironment[variable];
    if (typeof value !== "string" || value.length === 0) {
      throw new Error(
        `the operator binding ${variable} is empty or malformed: the build refuses before the spawn`
      );
    }
  }
  const guardRoot = operatorEnvironment[OPERATOR_GUARD_ROOT_VARIABLE];
  const guardSource = operatorEnvironment[OPERATOR_GUARD_SOURCE_VARIABLE];
  const trampolineSource = operatorEnvironment[OPERATOR_TRAMPOLINE_SOURCE_VARIABLE];
  if (!SHA256.test(guardSource) || !SHA256.test(trampolineSource)) {
    throw new Error("the operator source binding is malformed: the build refuses before the spawn");
  }
  // The explicit root must be CANONICAL: an absolute, resolved, regular
  // directory that is not a symlink.
  if (!path.isAbsolute(guardRoot) || path.resolve(guardRoot) !== guardRoot) {
    throw new Error("the operator guard root is not canonical: the build refuses before the spawn");
  }
  assertRegularDirectory(guardRoot, "guard root");
  const guardFile = assertRegularFile(path.join(guardRoot, "sitecustomize.py"), "guard source");
  const protocolFile = assertRegularFile(
    path.join(guardRoot, OPERATOR_PROTOCOL_FILENAME),
    "operator protocol"
  );
  // The supplied digests are COMPARED, never computed as an authority.
  if (digestOf(guardFile) !== guardSource) {
    throw new Error("the operator guard source does not match the supplied identity");
  }
  if (digestOf(protocolFile) !== trampolineSource) {
    throw new Error("the operator protocol does not match the supplied identity");
  }
  // The Runtime import root is EXPLICIT and nonempty: there is no
  // guard-only fallback.
  if (typeof runtimeImportRoot !== "string" || runtimeImportRoot.length === 0) {
    throw new Error("the Runtime import root is required in the verified mode");
  }
  // The independently bound operator authority and the owned mutable roots
  // are CARRIED when the authored child environment omits them.  The authored
  // per-test override always wins and there is no ambient root fallback.
  const carried = { ...childEnvironment };
  for (const variable of [
    ...OPERATOR_AUTHORITY_VARIABLES,
    ...OPERATOR_MUTABLE_ROOT_VARIABLES
  ]) {
    if (variable in carried) continue;
    if (!(variable in operatorEnvironment)) continue;
    carried[variable] = operatorEnvironment[variable];
  }
  // PYTHONPATH is exactly the verified guard root and the explicit Runtime
  // import root.  Nothing else is added and nothing is searched.
  return {
    ...carried,
    PYTHONPATH: [guardRoot, path.resolve(runtimeImportRoot)].join(path.delimiter)
  };
}

export default buildOperatorPythonEnvironment;
