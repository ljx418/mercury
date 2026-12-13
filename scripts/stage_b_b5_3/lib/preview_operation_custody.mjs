import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";

export const PREVIEW_BRIDGE_PROFILE = "owned_ipc_bridge_v1";
const TEMP_BINDING_ENV = "NAVIA_HPREVIEW_PHASE_TEMP_BINDING";
const SHA256 = /^[a-f0-9]{64}$/;
const hash = value => createHash("sha256").update(value).digest("hex");

export function previewAttemptStorePath() {
  return path.join(os.homedir(), ".local", "state", "navia-hpreview-attempts");
}

export function privateDirectoryIdentity(directory, fsImpl = fs) {
  const target = path.resolve(directory);
  const stat = fsImpl.lstatSync(target);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid()
      || (stat.mode & 0o777) !== 0o700 || fsImpl.realpathSync(target) !== target) return null;
  return { dev: stat.dev, ino: stat.ino, uid: stat.uid };
}

export function sameDirectoryIdentity(left, right) {
  return Boolean(left && right && Object.keys(right).length === 3
    && ["dev", "ino", "uid"].every(key => Number.isSafeInteger(left[key]) && left[key] === right[key]));
}

export function createPreviewPhaseTemp(privateRoot, phase, deleteByUtc) {
  if (!["preflight", "runner"].includes(phase) || !privateDirectoryIdentity(privateRoot)
      || !Number.isFinite(Date.parse(deleteByUtc))) {
    throw new Error("preview phase temporary parent is not owned");
  }
  const root = path.join(privateRoot, `phase-${phase}`);
  fs.mkdirSync(root, { mode: 0o700 });
  const identity = privateDirectoryIdentity(root);
  if (!identity) throw new Error("preview phase temporary root is not owned");
  return { TMPDIR: root, [TEMP_BINDING_ENV]: JSON.stringify({ phase, identity, deleteByUtc }) };
}

export function previewPhaseTempForChild(phase, env = process.env) {
  if (env[TEMP_BINDING_ENV] === undefined) return os.tmpdir();
  try {
    const binding = JSON.parse(env[TEMP_BINDING_ENV]);
    const root = env.TMPDIR;
    if (binding?.phase === phase && Number.isFinite(Date.parse(binding.deleteByUtc))
        && path.isAbsolute(root ?? "") && path.basename(root) === `phase-${phase}`
        && sameDirectoryIdentity(privateDirectoryIdentity(root), binding.identity)) return root;
  } catch { /* report the stable refusal, not filesystem paths */ }
  throw new Error("preview phase temporary root identity changed");
}

export function hasPreviewPhaseBinding(env = process.env) {
  return env[TEMP_BINDING_ENV] !== undefined;
}

export function removePreviewPhaseAllocation({ phase, directory, identity, descendantsClosed,
  env = process.env, now = () => Date.now() }) {
  if (!hasPreviewPhaseBinding(env) || descendantsClosed !== true) return false;
  try {
    const root = previewPhaseTempForChild(phase, env);
    const deadline = Date.parse(JSON.parse(env[TEMP_BINDING_ENV]).deleteByUtc);
    if (path.dirname(directory) !== root || now() >= deadline
        || !sameDirectoryIdentity(privateDirectoryIdentity(directory), identity) || now() >= deadline) return false;
    fs.rmSync(directory, { recursive: true, force: false });
    return !fs.existsSync(directory) && now() < deadline;
  } catch { return false; }
}

const PHASE_CLOSED = "owner-closed.json";
export const PREVIEW_HANDOFF_FD = 4;

export function recordPreviewPhaseClosed(phase, runId, ownerClosed, env = process.env) {
  if (env[TEMP_BINDING_ENV] === undefined || ownerClosed !== true || typeof runId !== "string" || !runId) return;
  const root = previewPhaseTempForChild(phase, env);
  fs.writeFileSync(path.join(root, PHASE_CLOSED), JSON.stringify({ phase, runId, ownerClosed: true }),
    { mode: 0o600, flag: "wx" });
}

export function previewPhaseClosureProved(phase, runId, env) {
  if (!env || env[TEMP_BINDING_ENV] === undefined) return false;
  try {
    const root = previewPhaseTempForChild(phase, env);
    const file = path.join(root, PHASE_CLOSED);
    const handle = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const stat = fs.fstatSync(handle);
      if (!stat.isFile() || stat.uid !== process.getuid() || stat.size > 2048) return false;
      const receipt = JSON.parse(fs.readFileSync(handle, "utf8"));
      return Object.keys(receipt).length === 3 && receipt.phase === phase
        && receipt.runId === runId && receipt.ownerClosed === true;
    } finally { fs.closeSync(handle); }
  } catch { return false; }
}

export function previewHandoffMatches(handoff, { root, childPid, operation, exitObserved, now = Date.now() }) {
  if (!handoff || typeof handoff !== "object" || Object.keys(handoff).length !== 7
      || handoff.schemaVersion !== "navia-preview-custody-handoff/v1" || exitObserved !== true
      || handoff.operatorPid !== childPid || !operation || !Number.isFinite(Date.parse(operation.deleteByUtc))
      || now >= Date.parse(operation.deleteByUtc) || operation.deleteByUtc !== handoff.deleteByUtc
      || operation.runId !== handoff.runId || path.basename(root) !== operation.rootBinding?.basename
      || handoff.childrenTerminalProved !== true) return null;
  const prefix = `.${operation.rootBinding.basename}.cleanup-`;
  const retained = handoff.retainedName;
  if (retained !== null && (typeof retained !== "string" || !retained.startsWith(prefix)
      || !/^(?:[a-f0-9-]{36}|[a-f0-9]{64})$/.test(retained.slice(prefix.length)))) return null;
  const directory = retained === null ? root : path.join(path.dirname(root), retained);
  try { return sameDirectoryIdentity(privateDirectoryIdentity(directory), handoff.rootIdentity) ? directory : null; }
  catch { return null; }
}

export function transferPreviewDisposal({ operation, rootIdentity, retainedName = null }) {
  const body = JSON.stringify({ schemaVersion: "navia-preview-custody-handoff/v1",
    operatorPid: process.pid, runId: operation.runId, deleteByUtc: operation.deleteByUtc,
    childrenTerminalProved: true, rootIdentity, retainedName }) + "\n";
  try { return fs.writeSync(PREVIEW_HANDOFF_FD, body) === Buffer.byteLength(body); }
  catch { return false; }
}

// One fixed, provisioned store is bound by inode in the reviewed plan. Neither
// an absent store nor a partially written attempt permits a fresh attempt.
export function claimPreviewAttempt({ store = previewAttemptStorePath(), storeIdentity,
  runId, authorizationId, planSha256, deleteByUtc, fsImpl = fs } = {}) {
  if (typeof runId !== "string" || !runId || typeof authorizationId !== "string" || !authorizationId
      || !SHA256.test(planSha256 ?? "") || !Number.isFinite(Date.parse(deleteByUtc))) return false;
  let handle;
  let lock;
  let releaseLock = false;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(store, fsImpl), storeIdentity)) return false;
    handle = fsImpl.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    const opened = fsImpl.fstatSync(handle);
    if (!sameDirectoryIdentity({ dev: opened.dev, ino: opened.ino, uid: opened.uid }, storeIdentity)) return false;
    // Serialize one record covering both identities. A crash during the
    // write leaves the lock in place and refuses any ambiguous attempt.
    const openedDirectory = `/proc/self/fd/${handle}`;
    lock = path.join(openedDirectory, "claim.lock");
    fsImpl.mkdirSync(lock, { mode: 0o700 });
    fsImpl.fsyncSync(handle);
    releaseLock = true;
    const runSha256 = hash(runId), authorizationSha256 = hash(authorizationId);
    for (const name of fsImpl.readdirSync(openedDirectory)) {
      if (name === "claim.lock") continue;
      if (!/^[a-f0-9]{64}\.attempt$/.test(name)) return false;
      const entry = fsImpl.openSync(path.join(openedDirectory, name),
        fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      try {
        const stat = fsImpl.fstatSync(entry);
        if (!stat.isFile() || stat.uid !== process.getuid() || stat.size > 2048) return false;
        const prior = JSON.parse(fsImpl.readFileSync(entry, "utf8"));
        if (prior?.schemaVersion !== "navia-preview-attempt/v1" || Object.keys(prior).length !== 5
            || `${prior.runSha256}.attempt` !== name || !SHA256.test(prior.authorizationSha256)
            || !SHA256.test(prior.planSha256) || !Number.isFinite(Date.parse(prior.deleteByUtc))) return false;
        if (prior.runSha256 === runSha256 || prior.authorizationSha256 === authorizationSha256) return false;
      } finally { fsImpl.closeSync(entry); }
    }
    const record = JSON.stringify({ schemaVersion: "navia-preview-attempt/v1",
      runSha256, authorizationSha256, planSha256, deleteByUtc }) + "\n";
    releaseLock = false;
    const entry = fsImpl.openSync(path.join(openedDirectory, `${runSha256}.attempt`), "wx", 0o600);
    try {
      fsImpl.writeFileSync(entry, record);
      fsImpl.fsyncSync(entry);
      fsImpl.fsyncSync(handle);
    } finally { fsImpl.closeSync(entry); }
    fsImpl.rmdirSync(lock);
    fsImpl.fsyncSync(handle);
    return sameDirectoryIdentity(privateDirectoryIdentity(store, fsImpl), storeIdentity);
  } catch {
    return false;
  } finally {
    if (releaseLock) {
      try { fsImpl.rmdirSync(lock); fsImpl.fsyncSync(handle); } catch { /* fail closed on retry */ }
    }
    if (handle !== undefined) fsImpl.closeSync(handle);
  }
}
