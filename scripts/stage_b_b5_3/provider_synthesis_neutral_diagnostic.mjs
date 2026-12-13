// Admission and custody for the one neutral synthesis diagnostic.
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { parseStrictJson } from "./lib/strict_json.mjs";
import { PREVIEW_RENEWED_WINDOW, PREVIEW_STANDING_WINDOW } from "./lib/preview_standing_window.mjs";
import { claimPreviewAttempt, privateDirectoryIdentity, sameDirectoryIdentity } from "./lib/preview_operation_custody.mjs";
import { resolveRuntimePython } from "./lib/candidate_dependencies.mjs";
import { visionProviderHelper } from "./lib/owned_session.mjs";

const PLAN_SCHEMA = "navia-hpreview-synthesis-neutral-plan/v1";
const RECEIPT_SCHEMA = "navia-hpreview-synthesis-neutral-closeout/v1";
const DIAGNOSTIC_ID = /^hpreview-synthesis-neutral-\d{8}T\d{6}Z$/;
const RUN_ID = /^gc-b6b-\d{8}T\d{6}Z$/;
const V67_BASIS_RUN_ID = "gc-b6b-20261206T165407Z";
const V67_EXPECTED_RECIPIENT = "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc";
const HEX = /^[0-9a-f]{64}$/;
const MAX_RECEIPT_AGE_MS = 30 * 60 * 1_000;
const MAX_CHILD_RESULT_BYTES = 4096;
const CHILD_FIELDS = ["requestCount", "upstreamHttpStatus", "recipientMatched",
  "neutralResponseValid", "failureClass"];
const CHILD_FAILURES = new Set([
  "recipient_mismatch", "no_request", "send_boundary_refused", "upstream_http_refusal",
  "response_encoding_refused", "response_too_large", "response_invalid", "business_refused",
  "timeout", "transport_error",
]);
const UNSUCCESSFUL_CHILD = Object.freeze({ requestCount: null, upstreamHttpStatus: null,
  recipientMatched: false, neutralResponseValid: false, failureClass: "child_unverified" });
export const NEUTRAL_SYNTHESIS_GATE = "bounded_synthesis_neutral_diagnostic";
export const NEUTRAL_SYNTHESIS_SOURCE_PINS = Object.freeze([
  "apps/chrome-extension/e2e/lib/v3WpBVisibleSession/visionProvider.mjs",
  "scripts/stage_b_b5_3/lib/candidate_dependencies.mjs",
  "scripts/stage_b_b5_3/lib/owned_session.mjs",
  "scripts/stage_b_b5_3/lib/preview_operation_custody.mjs",
  "scripts/stage_b_b5_3/lib/preview_standing_window.mjs",
  "scripts/stage_b_b5_3/lib/strict_json.mjs",
  "scripts/stage_b_b5_3/provider_synthesis_neutral_diagnostic.mjs",
  "scripts/verify_v3_execution_control.py",
  "scripts/verify_v3_stage_packet.py",
  "services/local-runtime/navia_runtime/app.py",
  "services/local-runtime/navia_runtime/provider_settings.py",
  "services/local-runtime/navia_runtime/modules/media_companion/comprehension/service.py",
  "services/local-runtime/navia_runtime/modules/media_companion/comprehension/synthesis.py",
  "services/local-runtime/navia_runtime/modules/media_companion/vision/provider_settings.py",
  "services/local-runtime/scripts/v3_grounded_synthesis_neutral_child.py",
]);
const DIAGNOSTIC_BUDGET = Object.freeze({ providerRequestsMaximum: 1, runtimeMaximum: 0,
  browserMaximum: 0, cookieReadsMaximum: 0, userMediaTasksMaximum: 0, graphRequestsMaximum: 0,
  publicMetadataRequestsMaximum: 0, retryBudget: 0, reserveBudget: 0 });
const PLAN_FIELDS = ["schemaVersion", "diagnosticId", "authorizationId", "basisRunId", "successorRunId",
  "recipientConfigSha256", "notBeforeUtc", "expiresAtUtc", "requestBudget", "retries", "sharedStartNumber",
  "sourcePins", "pythonIdentity", "claimStoreIdentity"];
const PYTHON_IDENTITY_FIELDS = ["present", "executable", "binarySha256", "implementation", "version",
  "distributionCount", "distributionsSha256", "requiredMissingCount"];
const SHA = value => createHash("sha256").update(value).digest("hex");
const hashString = value => typeof value === "string" && HEX.test(value);
const CONTROL_REL = "docs/active/project/design/v3-execution-control.json";
const PLAN_DIR = "docs/active/project/design/gc-stage-c-visual-workspace";
const EVIDENCE_DIR = "docs/active/project/evidence/v3_media_companion/v3-completion";
const CHILD_REL = "services/local-runtime/scripts/v3_grounded_synthesis_neutral_child.py";
const PACKET_DIR = "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31";
const MIN_FREE = 8n * 1024n * 1024n * 1024n;
const neutralClaimStorePath = start => path.join(os.userInfo().homedir, ".local", "state",
  start === 9 ? "navia-hpreview-neutral-attempts-20261207" : "navia-hpreview-neutral-attempts");
const RENEWED_NEUTRAL_WINDOW = PREVIEW_RENEWED_WINDOW;
const windowFor = start => start === 8 ? PREVIEW_STANDING_WINDOW
  : start === 9 ? RENEWED_NEUTRAL_WINDOW : null;
const neutralClaimRunId = start => `${windowFor(start).profile}-neutral-start-${start}`;

function exact(value, keys) {
  return value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function utc(value) {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(ms) && new Date(ms).toISOString() === value ? ms : NaN;
}

export function validateNeutralSynthesisAdmission({ control, planBytes, reviewBytes, now }) {
  try {
    const gate = control?.nextClaudeCodeGate, active = control?.activeDiagnosticAuthorization;
    if (gate?.status !== NEUTRAL_SYNTHESIS_GATE || gate.kind !== NEUTRAL_SYNTHESIS_GATE
        || control.coordinate?.state !== NEUTRAL_SYNTHESIS_GATE || control.coordinate?.stage !== "Stage C"
        || gate.owner !== "Codex" || gate.implementationAllowed !== false || gate.visibleActionAllowed !== false
        || !isDeepStrictEqual(gate.diagnosticBudget, DIAGNOSTIC_BUDGET)
        || control.currentAuthorization?.runId !== V67_BASIS_RUN_ID || control.currentAuthorization?.consumed !== true
        || control.standingDiagnosticRetryAuthorization?.status !== "active_until_v3_completion_or_user_cancellation"
        || control.standingDiagnosticRetryAuthorization?.perOperationRequestBudget !== 1
        || active?.status !== "authorized_unconsumed" || active.consumed !== false
        || active.candidate !== false || active.sameLockedProviderRequired !== true || active.requestBudget !== 1
        || !Buffer.isBuffer(planBytes) || !Buffer.isBuffer(reviewBytes) || !Number.isFinite(now)) return null;
    const planSha256 = SHA(planBytes), reviewSha256 = SHA(reviewBytes);
    if (planSha256 !== active.planSha256 || reviewSha256 !== active.reviewSha256) return null;
    const plan = parseStrictJson(planBytes), review = parseStrictJson(reviewBytes);
    if (!exact(plan, PLAN_FIELDS) || !planIdentity(plan, planSha256)
        || gate.standingRunStartsUsed !== plan.sharedStartNumber - 1
        || plan.diagnosticId !== active.diagnosticId || plan.authorizationId !== active.authorizationId
        || plan.authorizationId !== `authorization-${plan.diagnosticId}`
        || plan.recipientConfigSha256 !== V67_EXPECTED_RECIPIENT
        || now < utc(plan.notBeforeUtc) || now >= utc(plan.expiresAtUtc)
        || utc(plan.expiresAtUtc) - utc(plan.notBeforeUtc) > 5 * 60 * 1000
        || !exact(plan.sourcePins, NEUTRAL_SYNTHESIS_SOURCE_PINS)
        || !Object.values(plan.sourcePins).every(hashString)
        || !exact(plan.pythonIdentity, PYTHON_IDENTITY_FIELDS)
        || plan.pythonIdentity.present !== true || plan.pythonIdentity.executable !== true
        || !hashString(plan.pythonIdentity.binarySha256) || !hashString(plan.pythonIdentity.distributionsSha256)
        || plan.pythonIdentity.requiredMissingCount !== 0
        || !Number.isSafeInteger(plan.pythonIdentity.distributionCount) || plan.pythonIdentity.distributionCount < 1
        || plan.pythonIdentity.implementation !== "cpython" || !/^3\.\d+\.\d+$/.test(plan.pythonIdentity.version)
        || !exact(plan.claimStoreIdentity, ["dev", "ino", "uid"])
        || !Object.values(plan.claimStoreIdentity).every(value => Number.isSafeInteger(value) && value >= 0)
        || !isDeepStrictEqual(plan.claimStoreIdentity, gate.claimStoreIdentity)
        || review?.schemaVersion !== "navia-hpreview-synthesis-neutral-plan-review/v1"
        || review.result !== "READY_FOR_COORDINATOR_ACTIVATION" || review.independent !== true
        || typeof review.reviewerAgentId !== "string" || !review.reviewerAgentId.trim()
        || review.planSha256 !== planSha256 || review.diagnosticId !== plan.diagnosticId
        || review.singleSendAndCustodyReviewed !== true) return null;
    return { plan, planSha256, reviewSha256 };
  } catch { return null; }
}

export function projectNeutralSynthesisChild(value) {
  if (!exact(value, CHILD_FIELDS) || ![0, 1].includes(value.requestCount)
      || !(value.upstreamHttpStatus === null || (Number.isInteger(value.upstreamHttpStatus)
        && value.upstreamHttpStatus >= 100 && value.upstreamHttpStatus <= 599))
      || typeof value.recipientMatched !== "boolean" || typeof value.neutralResponseValid !== "boolean") return null;
  if (value.requestCount === 0 && value.upstreamHttpStatus !== null
      || value.requestCount === 1 && !value.recipientMatched
      || value.recipientMatched === false && value.failureClass !== "recipient_mismatch"
      || value.recipientMatched === true && value.failureClass === "recipient_mismatch") return null;
  const positive = value.failureClass === "none";
  if (positive ? (value.requestCount !== 1 || value.upstreamHttpStatus !== 200 || !value.neutralResponseValid)
    : (value.neutralResponseValid || !CHILD_FAILURES.has(value.failureClass))) return null;
  if (value.failureClass === "upstream_http_refusal"
      && (value.requestCount !== 1 || value.upstreamHttpStatus === 200 || value.upstreamHttpStatus === null)) return null;
  return Object.fromEntries(CHILD_FIELDS.map(key => [key, value[key]]));
}

// Attach in the same turn as spawn, while the caller still owns this exact
// child. A disposal timeout never asserts an exit or a successful close.
export function observeNeutralSynthesisChild(child, { stopAtMs, disposeAtMs, requestStop,
  now = () => Date.now() } = {}) {
  return new Promise((resolve) => {
    if (!child?.stdout || !child?.stderr || typeof requestStop !== "function"
        || !Number.isFinite(stopAtMs) || !Number.isFinite(disposeAtMs) || !(stopAtMs < disposeAtMs)) {
      resolve({ started: false, exitObserved: false, exitCode: null, signal: null, observed: null });
      return;
    }
    let started = false, exit = null, bad = false, stopRequested = false, bytes = 0;
    let settled = false;
    const chunks = [];
    const stop = () => {
      bad = true;
      if (stopRequested || !started) return;
      stopRequested = true;
      // Even after leader exit, inherited pipes can still belong to the owned group.
      try { requestStop(child); } catch { /* Leave unproved group custody to the disposal owner. */ }
    };
    const onSpawn = () => { started = true; };
    const onError = () => stop();
    const onExit = (exitCode, signal) => { exit = { exitCode, signal }; };
    const onStdout = (chunk) => {
      if (bad) return;
      bytes += chunk.length;
      if (bytes > MAX_CHILD_RESULT_BYTES) {
        chunks.length = 0;
        stop();
      } else chunks.push(chunk);
    };
    const discard = () => {};
    const settle = (observed) => {
      if (settled) return;
      settled = true;
      clearTimeout(stopTimer);
      clearTimeout(disposeTimer);
      child.off("spawn", onSpawn).off("exit", onExit).off("close", onClose);
      // Keep an error listener and drains while the exact child still belongs
      // to the disposal owner, so a late error does not escape as a crash.
      child.stdout.off("data", onStdout);
      if (exit === null) child.stdout.on("data", discard);
      resolve({ started, exitObserved: exit !== null, exitCode: exit?.exitCode ?? null,
        signal: exit?.signal ?? null, observed });
    };
    const onClose = () => {
      let observed = null;
      if (started && Number.isInteger(exit?.exitCode) && exit.signal === null && !bad && now() <= stopAtMs) {
        try {
          observed = projectNeutralSynthesisChild(parseStrictJson(Buffer.concat(chunks)));
        } catch { /* Unverified output cannot open another gate. */ }
      }
      settle(observed);
    };
    const stopTimer = setTimeout(stop, Math.max(0, stopAtMs - now()));
    const disposeTimer = setTimeout(() => { stop(); settle(null); }, Math.max(0, disposeAtMs - now()));
    child.on("spawn", onSpawn).on("exit", onExit).on("error", onError).on("close", onClose);
    child.stdout.on("data", onStdout);
    child.stderr.on("data", discard);
  });
}

function planIdentity(plan, planSha256) {
  const window = windowFor(plan?.sharedStartNumber);
  if (!plan || plan.schemaVersion !== PLAN_SCHEMA || typeof plan.diagnosticId !== "string"
      || !DIAGNOSTIC_ID.test(plan.diagnosticId) || plan.basisRunId !== V67_BASIS_RUN_ID
      || typeof plan.successorRunId !== "string" || !RUN_ID.test(plan.successorRunId)
      || plan.basisRunId === plan.successorRunId
      || typeof plan.recipientConfigSha256 !== "string" || !HEX.test(plan.recipientConfigSha256)
      || typeof planSha256 !== "string" || !HEX.test(planSha256)
      || !Number.isFinite(utc(plan.notBeforeUtc)) || !(utc(plan.notBeforeUtc) < utc(plan.expiresAtUtc))
      || !window || utc(plan.notBeforeUtc) < Date.parse(window.startUtc)
      || utc(plan.expiresAtUtc) > Date.parse(window.endUtc)
      || (window === RENEWED_NEUTRAL_WINDOW && (plan.diagnosticId !== window.diagnosticId
        || plan.successorRunId !== window.runId))
      || plan.requestBudget !== 1 || plan.retries !== 0) return null;
  return { diagnosticId: plan.diagnosticId, basisRunId: plan.basisRunId, successorRunId: plan.successorRunId,
    planSha256, sharedStartNumber: plan.sharedStartNumber };
}

export function buildNeutralSynthesisCloseout({ plan, planSha256, child, resource, finishedAtUtc, providerMetadataSha256 = null }) {
  const identity = planIdentity(plan, planSha256);
  const finished = utc(finishedAtUtc);
  if (!identity || !Number.isFinite(finished) || finished < utc(plan.notBeforeUtc)
      || providerMetadataSha256 !== null && !hashString(providerMetadataSha256)
      || !exact(resource, ["started", "exitObserved", "exitCode", "signal", "processGroupClosed", "rootAbsent"])
      || typeof resource.started !== "boolean" || typeof resource.exitObserved !== "boolean"
      || typeof resource.processGroupClosed !== "boolean" || typeof resource.rootAbsent !== "boolean"
      || !(resource.exitCode === null || (Number.isInteger(resource.exitCode) && resource.exitCode >= 0 && resource.exitCode <= 255))
      || !(resource.signal === null || ["SIGTERM", "SIGKILL", "SIGINT"].includes(resource.signal))
      || resource.exitObserved && ((resource.exitCode === null) === (resource.signal === null))
      || !resource.exitObserved && (resource.exitCode !== null || resource.signal !== null)
      || !resource.started && resource.exitObserved) return null;
  const observed = resource.started && resource.exitObserved ? projectNeutralSynthesisChild(child) : null;
  const ready = Boolean(hashString(providerMetadataSha256) && observed?.neutralResponseValid && finished <= utc(plan.expiresAtUtc)
    && resource.exitCode === 0 && resource.signal === null && resource.processGroupClosed && resource.rootAbsent);
  return { schemaVersion: RECEIPT_SCHEMA, ...identity, finishedAtUtc, providerMetadataSha256, observed: observed ?? UNSUCCESSFUL_CHILD,
    resource: { ...resource }, available: ready, candidate: false, stagePass: false };
}

// The caller verifies the receipt's bytes and independent plan binding before
// calling this predicate. Rebuild it, so an asserted "available" is not proof.
export function neutralSynthesisCloseoutAdmitsSuccessor(record, { plan, planSha256, basisRunId, successorRunId,
  predecessorClosedAtUtc, atUtc, currentRecipientConfigSha256, unusedReceipt }) {
  const dispatched = utc(atUtc), finished = utc(record?.finishedAtUtc);
  if (!record || unusedReceipt !== true || !Number.isFinite(dispatched)
      || !windowFor(plan?.sharedStartNumber) || dispatched >= Date.parse(windowFor(plan.sharedStartNumber).endUtc)
      || !Number.isFinite(utc(predecessorClosedAtUtc)) || utc(plan?.notBeforeUtc) <= utc(predecessorClosedAtUtc)
      || !(finished <= dispatched && dispatched - finished <= MAX_RECEIPT_AGE_MS)
      || basisRunId !== plan?.basisRunId || successorRunId !== plan?.successorRunId
      || currentRecipientConfigSha256 !== plan?.recipientConfigSha256) return false;
  const projected = buildNeutralSynthesisCloseout({ plan, planSha256, child: record.observed,
    resource: record.resource, finishedAtUtc: record.finishedAtUtc, providerMetadataSha256: record.providerMetadataSha256 });
  return projected?.available === true && isDeepStrictEqual(projected, record);
}

function readRepositoryBytes(root, relative, max = 4 * 1024 * 1024) {
  const filename = path.join(root, relative);
  const fd = fs.openSync(filename, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (fs.realpathSync(filename) !== filename || !stat.isFile() || stat.size > max) {
      throw new Error("diagnostic input refused");
    }
    const bytes = fs.readFileSync(fd);
    if (bytes.length > max) throw new Error("diagnostic input exceeded the bound");
    return bytes;
  } finally { fs.closeSync(fd); }
}

function isolatedChildEnvironment(ownedRoot, python) {
  const result = { PATH: `${path.dirname(python)}:/usr/bin:/bin:/mnt/c/Windows/System32/WindowsPowerShell/v1.0`,
    LANG: "C.UTF-8", LC_ALL: "C.UTF-8", PYTHONNOUSERSITE: "1", PYTHONDONTWRITEBYTECODE: "1",
    HOME: path.join(ownedRoot, "home"), TMPDIR: path.join(ownedRoot, "tmp"),
    XDG_CACHE_HOME: path.join(ownedRoot, "cache"), XDG_CONFIG_HOME: path.join(ownedRoot, "config"),
    XDG_DATA_HOME: path.join(ownedRoot, "data"), NAVIA_DB_PATH: path.join(ownedRoot, "runtime", "navia.sqlite3"),
    NAVIA_VISION_PROVIDER_DB_PATH: path.join(ownedRoot, "runtime", "vision-providers.sqlite3"),
    NAVIA_MEDIA_TASK_ROOT: path.join(ownedRoot, "media-tasks"),
    NAVIA_MEDIA_ASR_TASK_ROOT: path.join(ownedRoot, "asr-tasks"),
    NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT: path.join(ownedRoot, "media-cache") };
  for (const key of ["WSL_INTEROP", "WSL_DISTRO_NAME", "WSLENV", "XDG_RUNTIME_DIR", "DBUS_SESSION_BUS_ADDRESS"]) {
    if (process.env[key]) result[key] = process.env[key];
  }
  return result;
}

function groupAbsent(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return false;
  try { process.kill(-pid, 0); return false; }
  catch (error) { return error?.code === "ESRCH"; }
}

function ownedSessionToken(pid, parentPid = null) {
  if (!Number.isSafeInteger(pid) || pid <= 1) return false;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8");
    const fields = stat.slice(stat.lastIndexOf(")") + 2).split(" ");
    return fields[0] !== "Z" && (parentPid === null || Number(fields[1]) === parentPid)
      && Number(fields[2]) === pid && Number(fields[3]) === pid
      && /^\d+$/.test(fields[19]) ? fields[19] : null;
  } catch { return false; }
}

// Custodian has no path to a provider. It owns the directory before the
// operator can use it and remains the sole remover after an IPC disconnect.
export function runNeutralCustodian({ channel = process, parentPid = process.ppid,
  windowEndAtMs = Date.parse(RENEWED_NEUTRAL_WINDOW.endUtc), copyMetadata = copyNeutralMetadata } = {}) {
  return new Promise(resolve => {
    if (!channel.connected || parentPid <= 1) { resolve(); return; }
    let root, identity, group, cutoff, deadline, closing = false, copyEntered = false;
    const timer = setTimeout(() => { void finish(); }, 10_000);
    const answer = value => {
      try { if (channel.connected) channel.send(value, () => {}); } catch { /* Operator already gone. */ }
    };
    async function finish() {
      if (closing) return;
      closing = true;
      clearTimeout(timer);
      clearTimeout(deadline);
      // Parentage can legitimately change after supervisor death. The
      // retained start token and session pair must still match exactly.
      if (group && ownedSessionToken(group.pid) === group.token) {
        try { process.kill(-group.pid, "SIGKILL"); } catch { /* Verify actual absence below. */ }
      }
      // Metadata copy is synchronous and owned here, so finish cannot delete
      // while it is active. An unregistered child cannot pass its input pipe.
      if (root && !group) await new Promise(wait => setTimeout(wait, 150));
      while (group && !groupAbsent(group.pid) && Date.now() + 100 < cutoff) {
        await new Promise(wait => setTimeout(wait, 25));
      }
      const closed = !group || groupAbsent(group.pid);
      let absent = !root;
      try {
        if (root && closed && Date.now() < cutoff && sameDirectoryIdentity(privateDirectoryIdentity(root), identity)) {
          fs.rmSync(root, { recursive: true, force: false });
          absent = !fs.existsSync(root);
        }
      } catch { /* No cleanup proof from an exception. */ }
      answer({ type: "closed", processGroupClosed: closed, rootAbsent: absent });
      channel.off("message", onMessage).off("disconnect", onDisconnect);
      if (channel.connected) channel.disconnect();
      resolve();
    }
    const onDisconnect = () => { void finish(); };
    const onMessage = message => {
      if (closing) return;
      if (!root && exact(message, ["type", "cutoff"]) && message.type === "allocate"
          && Number.isSafeInteger(message.cutoff) && Date.now() < message.cutoff
          && message.cutoff <= windowEndAtMs
          && message.cutoff - Date.now() <= 300_000) {
        try {
          cutoff = message.cutoff;
          root = fs.mkdtempSync("/tmp/nnd-");
          identity = privateDirectoryIdentity(root);
          if (!identity) { void finish(); return; }
          clearTimeout(timer);
          deadline = setTimeout(() => { void finish(); }, Math.max(0, cutoff - Date.now() - 1000));
          answer({ type: "allocated", root, identity });
        } catch { void finish(); }
      } else if (root && !group && !copyEntered && exact(message, ["type", "diagnosticId", "planSha256"])
                   && message.type === "metadata" && Date.now() + 12_000 < cutoff) {
        copyEntered = true;
        try {
          const dbPath = copyMetadata({ ownedRoot: root, diagnosticId: message.diagnosticId, planSha256: message.planSha256, cutoff });
          answer({ type: "metadata", ready: dbPath === path.join(root, "runtime/vision-providers.sqlite3") });
        } catch { answer({ type: "metadata", ready: false }); }
      } else if (root && !group && exact(message, ["type", "pid"]) && message.type === "claim"
                   && Date.now() + 2000 < cutoff) {
        const token = ownedSessionToken(message.pid, parentPid);
        if (!token) { void finish(); return; }
        group = { pid: message.pid, token };
        answer({ type: "claimed", pid: group.pid });
      } else if (message?.type === "dispose" && exact(message, ["type"])) {
        void finish();
      } else {
        void finish();
      }
    };
    channel.on("message", onMessage).on("disconnect", onDisconnect);
  });
}

function askCustodian(child, message, expectedType, deadline) {
  return new Promise(resolve => {
    if (!child?.connected || deadline <= Date.now()) { resolve(null); return; }
    let timer;
    const done = (result = null) => {
      clearTimeout(timer);
      child.off("message", reply).off("exit", gone).off("disconnect", gone);
      resolve(result);
    };
    const reply = result => { if (result?.type === expectedType) done(result); };
    const gone = () => done();
    timer = setTimeout(gone, deadline - Date.now());
    child.on("message", reply).once("exit", gone).once("disconnect", gone);
    try { child.send(message, error => { if (error) gone(); }); } catch { gone(); }
  });
}

function waitCustodianExit(child, deadline) {
  return new Promise(resolve => {
    if (child.exitCode !== null || child.signalCode !== null) { resolve(child.exitCode === 0 && child.signalCode === null); return; }
    let timer;
    const done = (code, signal) => {
      clearTimeout(timer);
      child.off("exit", done);
      resolve(code === 0 && signal === null);
    };
    timer = setTimeout(() => done(null, null), Math.max(0, deadline - Date.now()));
    child.once("exit", done);
  });
}

function loadedDiagnostic(root, expectedId, now) {
  const control = parseStrictJson(readRepositoryBytes(root, CONTROL_REL));
  if (control.nextClaudeCodeGate?.status !== NEUTRAL_SYNTHESIS_GATE
      || control.activeDiagnosticAuthorization?.diagnosticId !== expectedId || !DIAGNOSTIC_ID.test(expectedId)) return null;
  const planPath = `${PLAN_DIR}/242-${expectedId}-plan.json`;
  const reviewPath = `${PLAN_DIR}/242-${expectedId}-review.json`;
  const active = control.activeDiagnosticAuthorization;
  if (active.planPath !== planPath || active.reviewPath !== reviewPath) return null;
  const admit = validateNeutralSynthesisAdmission({ control, now, planBytes: readRepositoryBytes(root, planPath, 65_536),
    reviewBytes: readRepositoryBytes(root, reviewPath, 65_536) });
  if (!admit) return null;
  if (admit.plan.sharedStartNumber === 9
      && SHA(readRepositoryBytes(root, PREVIEW_RENEWED_WINDOW.path)) !== PREVIEW_RENEWED_WINDOW.sha256) return null;
  const packetBytes = readRepositoryBytes(root, `${PACKET_DIR}/stage-control.json`);
  const manifest = readRepositoryBytes(root, `${PACKET_DIR}/PAYLOAD_MANIFEST.sha256`, 8192);
  const packet = parseStrictJson(packetBytes);
  const packetRow = manifest.toString("utf8").split("\n").filter(line => line.endsWith("  stage-control.json"));
  const binding = Object.fromEntries(["diagnosticId", "authorizationId", "planPath", "planSha256",
    "reviewPath", "reviewSha256"].map(key => [key, active[key]]));
  if (packetRow.length !== 1 || packetRow[0] !== `${SHA(packetBytes)}  stage-control.json`
      || packet.status !== NEUTRAL_SYNTHESIS_GATE || !isDeepStrictEqual(packet.coordinate, control.coordinate)
      || !isDeepStrictEqual(packet.diagnosticBinding, binding)
      || !isDeepStrictEqual(packet.diagnosticBudget, DIAGNOSTIC_BUDGET)
      || !isDeepStrictEqual(packet.diagnosticClaimStoreIdentity, admit.plan.claimStoreIdentity)
      || packet.visibleActionAllowed !== false || packet.implementationAllowed !== false) return null;
  return { ...admit, planPath, packetSha256: SHA(packetBytes), packetManifestSha256: SHA(manifest) };
}

export function neutralDiagnosticClaimMatches({ store, plan, planSha256, fsImpl = fs }) {
  let directory, entry;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(store, fsImpl), plan.claimStoreIdentity)
        || !hashString(planSha256) || !windowFor(plan.sharedStartNumber)) return false;
    directory = fsImpl.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fsImpl.fstatSync(directory), plan.claimStoreIdentity)) return false;
    const runSha256 = SHA(neutralClaimRunId(plan.sharedStartNumber));
    entry = fsImpl.openSync(`/proc/self/fd/${directory}/${runSha256}.attempt`,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const info = fsImpl.fstatSync(entry), bytes = Buffer.alloc(2049);
    if (!info.isFile() || info.uid !== process.getuid() || info.nlink !== 1 || info.size > 2048) return false;
    const count = fsImpl.readSync(entry, bytes, 0, bytes.length, 0);
    if (count > 2048) return false;
    const claim = parseStrictJson(bytes.subarray(0, count));
    return isDeepStrictEqual(claim, { schemaVersion: "navia-preview-attempt/v1", runSha256,
      authorizationSha256: SHA(plan.authorizationId), planSha256, deleteByUtc: plan.expiresAtUtc });
  } catch { return false; }
  finally {
    if (entry !== undefined) fsImpl.closeSync(entry);
    if (directory !== undefined) fsImpl.closeSync(directory);
  }
}

function copyNeutralMetadata({ ownedRoot, diagnosticId, planSha256, cutoff }) {
  const root = fs.realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
  const admission = loadedDiagnostic(root, diagnosticId, Date.now());
  if (admission?.planSha256 !== planSha256 || !privateDirectoryIdentity(ownedRoot)
      || !neutralDiagnosticClaimMatches({ store: neutralClaimStorePath(admission.plan.sharedStartNumber),
        plan: admission.plan, planSha256 })) return null;
  const python = path.join(root, "services/local-runtime/.venv/bin/python");
  const env = isolatedChildEnvironment(ownedRoot, python);
  return visionProviderHelper.prepareOwnedVisionProviderMetadata({
    sourceDb: path.join(root, ".navia/navia.sqlite3"), ownedRoot,
    run: (_command, args, options) => spawnSync(python, ["-I", "-B", "-c",
      "import ctypes,os,signal,sys; parent=int(sys.argv.pop(1)); assert ctypes.CDLL(None).prctl(1,signal.SIGKILL,0,0,0)==0 and os.getppid()==parent; exec(compile(sys.argv.pop(1),'<metadata-copy>','exec'))",
      String(process.pid), ...args.slice(1)],
      { ...options, env, timeout: Math.min(10_000, Math.max(1, cutoff - Date.now() - 2000)), maxBuffer: 8_192 }),
  }).dbPath;
}

const sameAdmission = (left, right) => Boolean(left && right
  && ["planSha256", "reviewSha256", "packetSha256", "packetManifestSha256"]
    .every(key => left[key] === right[key]));

// The executable has no fallback, override inputs, or automatic rerun.
async function runAdmittedDiagnostic(diagnosticId) {
  if (process.platform !== "linux" || typeof diagnosticId !== "string" || !DIAGNOSTIC_ID.test(diagnosticId)) return null;
  const root = fs.realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
  const admitted = loadedDiagnostic(root, diagnosticId, Date.now());
  if (!admitted) return null;
  const { plan, planSha256, planPath } = admitted;
  for (const [relative, sha] of Object.entries(plan.sourcePins)) {
    if (SHA(readRepositoryBytes(root, relative)) !== sha) return null;
  }
  for (const script of ["scripts/verify_v3_execution_control.py", "scripts/verify_v3_stage_packet.py"]) {
    const checked = spawnSync("/usr/bin/python3", [script], { cwd: root, encoding: "utf8", timeout: 10_000,
      maxBuffer: 32_768, env: { PATH: "/usr/bin:/bin", PYTHONDONTWRITEBYTECODE: "1", LANG: "C.UTF-8" } });
    if (checked.status !== 0 || checked.error) return null;
  }
  const { path: python, identity } = resolveRuntimePython({ toolRoot: root, environment: {} });
  if (!isDeepStrictEqual(identity, plan.pythonIdentity)) return null;
  const space = fs.statfsSync("/tmp", { bigint: true });
  const claimStore = neutralClaimStorePath(plan.sharedStartNumber);
  const receiptPath = path.join(root, EVIDENCE_DIR, `${diagnosticId}.json`);
  const stopAtMs = utc(plan.expiresAtUtc) - 10_000;
  if (space.bavail * space.bsize < MIN_FREE || Date.now() + 20_000 >= stopAtMs || fs.existsSync(receiptPath)
      || !sameAdmission(loadedDiagnostic(root, diagnosticId, Date.now()), admitted)
      || !claimPreviewAttempt({ store: claimStore, storeIdentity: plan.claimStoreIdentity,
        runId: neutralClaimRunId(plan.sharedStartNumber),
        authorizationId: plan.authorizationId, planSha256, deleteByUtc: plan.expiresAtUtc })) return null;
  const cutoff = utc(plan.expiresAtUtc);
  const custodian = spawn(process.execPath, [fileURLToPath(import.meta.url), "--custodian"], {
    detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], env: { PATH: "/usr/bin:/bin" },
  });
  custodian.on("error", () => {});
  const allocation = await askCustodian(custodian, { type: "allocate", cutoff }, "allocated", Date.now() + 2000);
  const ownedRoot = allocation?.root;
  const owner = allocation?.identity;
  if (typeof ownedRoot !== "string" || !/^\/tmp\/nnd-[A-Za-z0-9]{6}$/.test(ownedRoot)
      || !sameDirectoryIdentity(privateDirectoryIdentity(ownedRoot), owner)) {
    if (custodian.connected) custodian.disconnect();
    return null;
  }
  const env = isolatedChildEnvironment(ownedRoot, python);
  let ownedChild, ownedChildToken, result, processGroupClosed = false, rootAbsent = false, cancelled = false, providerMetadataSha256 = null;
  let disposing = false;
  const requestStop = exactChild => {
    if (exactChild !== ownedChild || !Number.isSafeInteger(exactChild.pid) || exactChild.pid <= 1) return;
    if (!ownedChildToken || ownedSessionToken(exactChild.pid, process.pid) !== ownedChildToken) {
      exactChild.stdin?.end();
      return;
    }
    try { process.kill(-exactChild.pid, "SIGKILL"); }
    catch (error) { if (error?.code !== "ESRCH") throw error; }
  };
  const onSignal = () => {
    cancelled = true;
    try { if (ownedChild) requestStop(ownedChild); } catch { /* No positive closeout after cancellation. */ }
  };
  process.on("SIGTERM", onSignal).on("SIGINT", onSignal);
  const onCustodyLoss = () => { if (!disposing) onSignal(); };
  custodian.once("exit", onCustodyLoss).once("disconnect", onCustodyLoss);
  try {
    if (!owner) throw new Error("diagnostic root not owned");
    for (const sub of ["home", "tmp", "cache", "config", "data", "runtime", "media-tasks", "asr-tasks", "media-cache"]) {
      fs.mkdirSync(path.join(ownedRoot, sub), { mode: 0o700 });
    }
    const metadata = await askCustodian(custodian, { type: "metadata", diagnosticId, planSha256 }, "metadata",
      Math.min(Date.now() + 12_000, stopAtMs));
    const custodianToken = ownedSessionToken(custodian.pid, process.pid);
    if (cancelled || !custodian.connected || !custodianToken || metadata?.ready !== true || Date.now() + 5_000 >= stopAtMs
        || !sameAdmission(loadedDiagnostic(root, diagnosticId, Date.now()), admitted)) {
      throw new Error("diagnostic metadata or deadline refused");
    }
    providerMetadataSha256 = SHA(readRepositoryBytes(ownedRoot, "runtime/vision-providers.sqlite3", 262_144));
    fs.writeFileSync(path.join(ownedRoot, "owner.json"), JSON.stringify({
      diagnosticId, planSha256, reviewSha256: admitted.reviewSha256, packetSha256: admitted.packetSha256,
      packetManifestSha256: admitted.packetManifestSha256, parentPid: process.pid, providerMetadataSha256,
      custodianPid: custodian.pid, custodianToken,
    }), { mode: 0o600, flag: "wx" });
    ownedChild = spawn(python, ["-I", "-B", "-c",
      "import runpy,sys;sys.path.insert(0,sys.argv[1]);sys.argv=sys.argv[2:];runpy.run_path(sys.argv[0],run_name='__main__')",
      path.join(root, "services/local-runtime"), path.join(root, CHILD_REL), planPath, planSha256, ownedRoot, claimStore],
    { cwd: root, env, detached: true, stdio: ["pipe", "pipe", "pipe"] });
    ownedChildToken = ownedSessionToken(ownedChild.pid, process.pid);
    ownedChild.stdin.on("error", () => {});
    const observed = observeNeutralSynthesisChild(ownedChild,
      { stopAtMs, disposeAtMs: utc(plan.expiresAtUtc) - 1_000, requestStop });
    const group = await askCustodian(custodian, { type: "claim", pid: ownedChild.pid }, "claimed", Date.now() + 2000);
    if (!cancelled && ownedChildToken && ownedSessionToken(ownedChild.pid, process.pid) === ownedChildToken
        && custodian.connected && ownedSessionToken(custodian.pid, process.pid) === custodianToken
        && group?.pid === ownedChild.pid && Date.now() < stopAtMs
        && sameAdmission(loadedDiagnostic(root, diagnosticId, Date.now()), admitted)) {
      ownedChild.stdin.end(planSha256 + "\n");
    } else {
      ownedChild.stdin.end();
      requestStop(ownedChild);
    }
    result = await observed;
  } catch {
    if (ownedChild) requestStop(ownedChild);
  } finally {
    disposing = true;
    const disposed = await askCustodian(custodian, { type: "dispose" }, "closed", cutoff);
    if (custodian.connected) custodian.disconnect();
    const custodianExited = await waitCustodianExit(custodian, cutoff);
    process.off("SIGTERM", onSignal).off("SIGINT", onSignal);
    processGroupClosed = custodianExited && disposed?.processGroupClosed === true && (!ownedChild?.pid || groupAbsent(ownedChild.pid));
    rootAbsent = custodianExited && disposed?.rootAbsent === true && !fs.existsSync(ownedRoot);
    // If the custodian was killed, the operator retains disposal only after
    // both exact detached groups are gone. It cannot turn that into success.
    if (!rootAbsent && cancelled && (custodian.exitCode !== null || custodian.signalCode !== null)
        && groupAbsent(custodian.pid) && (!ownedChild?.pid || groupAbsent(ownedChild.pid))
        && Date.now() < cutoff && sameDirectoryIdentity(privateDirectoryIdentity(ownedRoot), owner)) {
      fs.rmSync(ownedRoot, { recursive: true, force: false });
      rootAbsent = !fs.existsSync(ownedRoot);
      processGroupClosed = true;
    }
  }
  const receipt = buildNeutralSynthesisCloseout({ plan, planSha256, child: cancelled ? null : result?.observed,
    providerMetadataSha256,
    resource: { started: result?.started ?? Boolean(ownedChild?.pid), exitObserved: result?.exitObserved ?? false,
      exitCode: result?.exitCode ?? null, signal: result?.signal ?? null, processGroupClosed, rootAbsent },
    finishedAtUtc: new Date().toISOString() });
  if (receipt) {
    const fd = fs.openSync(receiptPath, "wx", 0o600);
    try { fs.writeFileSync(fd, JSON.stringify(receipt, null, 2) + "\n"); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
  }
  return receipt;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length === 3 && process.argv[2] === "--custodian" && process.connected) {
    await runNeutralCustodian();
  } else {
    try {
      const diagnosticId = process.argv.length === 3 && process.argv[2].match(/^--diagnostic=(.+)$/)?.[1];
      const result = await runAdmittedDiagnostic(diagnosticId);
      if (result) process.stdout.write(JSON.stringify(result) + "\n");
      else process.stderr.write("Neutral synthesis diagnostic not admitted.\n");
      process.exitCode = result?.available === true ? 0 : 1;
    } catch {
      process.stderr.write("Neutral synthesis diagnostic did not close.\n");
      process.exitCode = 1;
    }
  }
}
