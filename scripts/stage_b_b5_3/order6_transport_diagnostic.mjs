// The order-6 operator has no production dispatch adapter yet. The offline
// driver exercises the same ordering and private pipe with synthetic owners.
import fs from "node:fs";
import path from "node:path";
import { request as httpsRequest } from "node:https";
import { constants as osConstants } from "node:os";
import { spawn, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { isDeepStrictEqual } from "node:util";
import { browserStartupCustodyClosed, browserStartupFailureFacts, launchOwnedBrowser,
  resolveBrowserLaunchPlan } from "./lib/browser_launch.mjs";
import { buildPregrantedFixture } from "./lib/extension_fixture.mjs";
import { executionTreeDigest } from "./lib/execution_closure.mjs";
import { findOwnedChromeProcess } from "./lib/owned_chrome.mjs";
import { COOKIE_FILE_ENV, checkPreviewCookieLaunchInput, createPreviewCookieInput,
  validPreviewCookieBinding } from "./lib/owned_session.mjs";
import { ownedTerminalPromise, stopOwnedPreflightRuntime } from "./lib/preflight_runtime.mjs";
import { descendantPids, processTable } from "./lib/process_ownership.mjs";
import { privateDirectoryIdentity } from "./lib/preview_operation_custody.mjs";
import { FROZEN_SIX } from "./lib/registry.mjs";
import { isUnavailableNumber, parsePublicMetadataJson, parseStrictJson, StrictJsonError } from "./lib/strict_json.mjs";

const WIRE = "navia-order6-controller/internal-v1";
const OUTER = "navia-order6-controller-result/v1";
const RUNTIME = "navia-order6-diagnostic/internal-v1";
const QUALIFICATION = "navia-order6-qualification/internal-v1";
const MAX_FRAME = 4096;
const BVID = FROZEN_SIX.find(row => row.order === "6").bvid;
const SHA = /^[0-9a-f]{64}$/;
const NONCE = /^[0-9a-f]{32}$/;
const RUNTIME_ID = /^runtime_[0-9a-f]{32}$/;
const LEASE = /^pcl_[0-9a-f]{32}$/;
const DECIMAL = /^[0-9]{1,24}$/;
const COMMON = ["schemaVersion", "kind", "nonce", "runId", "buildSha256", "taskId"];
const STARTUP_CODES = new Set([
  "supervisor_authority_refused", "supervisor_confinement_refused", "supervisor_browser_refused",
  "runtime_import_failed", "runtime_unclassified",
  "confinement_refused", "peer_refused", "frame_refused", "listener_refused", "binding_refused",
  "root_refused", "app_import_refused", "vault_refused", "downloader_refused", "build_refused",
  "task_refused", "server_refused", "ready_refused", "ready_sent",
]);
const STARTUP_LINE = /^NAVIA_ORDER6_STARTUP:([a-z_]+)\n$/;
const startupByChannel = new WeakMap();
const PREREQUISITES = ["admissionVerified", "buildVerified", "fixedPortAvailable", "freshRootVerified",
  "browserTreeIsolated", "workerEgressBlocked", "prefetchEgressBlocked", "credentialInputVerified"];
const OFFLINE_REAL_PREREQUISITES = [...PREREQUISITES, "runtimeEgressPolicy"];
const SHARED_EGRESS_POLICY = Object.freeze({
  name: "shared-runtime-downloader-app-only/v1", fixedTransportVerified: true,
  diagnosticRoutesOnly: true, browserLoopbackOnly: true, kernelExclusive: false,
});
const EFFECT_LIMITS = Object.freeze({
  runtimeStarts: 1, browserStarts: 1, publicIdentityRequests: 1, brokerRequests: 1, privateClaims: 1,
  providerRequests: 0, graphRequests: 0, publications: 0, uploads: 0, videoNavigations: 0,
  ordinaryAcquisitions: 0, asrRequests: 0, retries: 0,
});
const RUNTIME_PHASES = new Set([
  "binding_refused", "admission_refused", "deadline", "lease_refused", "coordinator_refused",
  "cleanup_incomplete", "cancelled", "unknown", "candidate_ranking_refused", "candidate_validated_without_permit",
  "permit_not_sent", "ipc_frame_refused", "source_or_projection_refused", "pre_permit_transport_refused",
  "transport_failed_after_permit", "remux_failed", "observation_complete", "direct_observation_unproved",
  "remux_observation_unproved",
]);
const SELECTION_STAGES = new Set([
  "no_candidate", "frame_rejected", "candidate_validated", "ranking_refused", "verified_permit_not_sent", "permit_sent",
]);
const TRANSPORT_OUTCOMES = new Set([
  "complete", "configuration_refused", "selection_refused", "request_refused", "http_failed",
  "response_invalid", "response_read_failed", "native_download_failed", "tool_failed", "remux_failed",
  "cancelled", "deadline",
]);
const TRANSPORT_FAILURES = new Set([
  "http_failed", "request_refused", "response_invalid", "response_read_failed", "native_download_failed",
]);
const OBSERVATIONS = new Set([
  "complete", "not_entered", "descriptor_unproved", "selection_unproved", "postprocessor_unproved",
  "output_unproved", "direct_video_refused", "direct_audio_refused", "direct_serialization_refused",
  "remux_missing", "remux_invalid", "remux_failure", "size_exhausted", "time_exhausted",
  "child_exit_unproved", "cancelled", "deadline",
]);
const SCRIPT = fileURLToPath(import.meta.url);
const REPO = path.resolve(path.dirname(SCRIPT), "../..");
const SUPERVISOR = path.join(path.dirname(SCRIPT), "order6_local_qualification.py");
const EXTENSION = path.join(REPO, "apps/chrome-extension/chrome-mv3-unpacked");
const QUALIFICATION_PREFIX = path.join(REPO, "docs/active/project/design/gc-stage-c-visual-workspace",
  "242-hpreview-order6-runtime-ready-qualification-");
const QUALIFICATION_PLAN = `${QUALIFICATION_PREFIX}plan.json`;
const QUALIFICATION_DEBIT = `${QUALIFICATION_PREFIX}debit.json`;
// The first supplemental slot of the order-6 real diagnostic. It is spent and
// it keeps its own prefix, gate, references and authorization as history.
// The live slot below never rewrites it.
export const ORDER6_SUPPLEMENT_01_SLOT = Object.freeze({
  prefix: "242-hpreview-order6-supplement-01-live-",
  gate: "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-01-LIVE",
  planRef: "order6Supplement01Live",
  reviewRef: "order6Supplement01LiveReview",
  authorizationKey: "order6SupplementAuthorization",
  authorizationSha256: "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42",
  packageId: "order6TransportDiagnosticSupplement",
});
// The second supplemental slot of the order-6 real diagnostic. It owns a
// fresh prefix, gate and references and spends the same supplemental
// authorization, package, effect budget and debit schema as the spent slot.
export const ORDER6_SUPPLEMENT_02_SLOT = Object.freeze({
  prefix: "242-hpreview-order6-supplement-02-live-",
  gate: "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-02-LIVE",
  planRef: "order6Supplement02Live",
  reviewRef: "order6Supplement02LiveReview",
  authorizationKey: "order6SupplementAuthorization",
  authorizationSha256: "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42",
  packageId: "order6TransportDiagnosticSupplement",
});
// The third supplemental slot of the order-6 real diagnostic. It owns a
// fresh prefix, gate and references and spends the same supplemental
// authorization, package, effect budget and debit schema as the spent slots.
// The spent slots keep their bytes as history and are never rewritten.
export const ORDER6_SUPPLEMENT_03_SLOT = Object.freeze({
  prefix: "242-hpreview-order6-supplement-03-live-",
  gate: "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-03-LIVE",
  planRef: "order6Supplement03Live",
  reviewRef: "order6Supplement03LiveReview",
  authorizationKey: "order6SupplementAuthorization",
  authorizationSha256: "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42",
  packageId: "order6TransportDiagnosticSupplement",
});
const REAL_PREFIX = path.join(path.dirname(QUALIFICATION_PLAN), ORDER6_SUPPLEMENT_03_SLOT.prefix);
const REAL_PLAN = `${REAL_PREFIX}plan.json`;
const REAL_DEBIT = `${REAL_PREFIX}debit.json`;
const REAL_REVIEW = `${REAL_PREFIX}review.json`;
const REAL_GATE = ORDER6_SUPPLEMENT_03_SLOT.gate;
const REAL_PLAN_REF = ORDER6_SUPPLEMENT_03_SLOT.planRef;
const REAL_REVIEW_REF = ORDER6_SUPPLEMENT_03_SLOT.reviewRef;
// The durable standing reservation of the real run. The v2 debit keeps its
// field names; the digest it spends is the supplemental authorization.
const REAL_DEBIT_SCHEMA = "navia-order6-real-transport-debit/v2";
const REAL_AUTHORIZATION_KEY = ORDER6_SUPPLEMENT_03_SLOT.authorizationKey;
const REAL_AUTHORIZATION_SHA256 = ORDER6_SUPPLEMENT_03_SLOT.authorizationSha256;
const REAL_PACKAGE_ID = ORDER6_SUPPLEMENT_03_SLOT.packageId;
// The effect counters the real gate reserves. They mirror REAL_LIVE_BUDGET in
// order6_local_qualification.py and order6_real_effect_budget() in the
// execution control verifier: the debit must reserve EXACTLY these.
const REAL_RESERVED_EFFECTS = Object.freeze({
  providerRequestsMaximum: 0,
  graphRequestsMaximum: 0,
  cookieReadsMaximum: 1,
  browserMaximum: 1,
  syntheticHeadlessBrowserMaximum: 0,
  userMediaTasksMaximum: 1,
  downloadsMaximum: 1,
  importsMaximum: 0,
  audioOutputMaximum: 0,
  tabCaptureMaximum: 0,
  retryBudget: 0,
  reserveBudget: 0,
  runtimeMaximum: 1,
  publicMetadataRequestsMaximum: 1,
});
const REAL_STATUS = "bounded_real_diagnostic";
const EXECUTION_CONTROL = path.join(path.dirname(REAL_PLAN), "../v3-execution-control.json");
const STAGE_CONTROL = path.join(REPO, "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json");
const REAL_COOKIE_ENV = "NAVIA_ORDER6_REAL_COOKIE_FILE";
const REAL_PIDNS_ENV = "NAVIA_ORDER6_REAL_OUTER_PIDNS";
const REAL_MNTNS_ENV = "NAVIA_ORDER6_REAL_OUTER_MNTNS";
export const CHROMIUM = "/home/administrator/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome";
const CHROMIUM_BYTES = 278568152;
const CHROMIUM_SHA = "2d18db9d8608b052b6a552ee00ec1e830f93692e928b65ecc67d693bd33fe801";
const QUAL_LAUNCH = "navia-order6-local-qualification-launch/v1";
const REAL_LAUNCH = "navia-order6-real-transport-launch/v1";
const COMPANION_SESSION_URL = "http://127.0.0.1:17861/v1/companion/sessions";
const SYNTHETIC_IDENTITY = Object.freeze({ bvid: BVID, cid: "123", partIndex: 1, partCount: 2, durationSeconds: 2 });

const exact = (value, keys) => value !== null && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const text = (value, pattern) => typeof value === "string" && pattern.test(value);
const integer = (value, lo, hi) => Number.isSafeInteger(value) && value >= lo && value <= hi;
const nullableBool = value => value === null || typeof value === "boolean";
const validDevice = value => exact(value, ["device", "inode"])
  && text(value.device, DECIMAL) && text(value.inode, DECIMAL);

function validIdentity(value) {
  return exact(value, ["bvid", "cid", "partIndex", "partCount", "durationSeconds"])
    && value.bvid === BVID && text(value.cid, /^[1-9][0-9]{0,15}$/) && value.partIndex === 1
    && integer(value.partCount, 1, 65536)
    && typeof value.durationSeconds === "number" && Number.isFinite(value.durationSeconds) && value.durationSeconds > 0;
}

function validPlan(plan) {
  const now = Date.now();
  return exact(plan, [
    "runId", "nonce", "buildSha256", "taskId", "extensionId", "deadlineEpochMs", "cleanupDeadlineEpochMs",
    "identity", "allowPublicIdentityQuery",
  ]) && text(plan.runId, /^[A-Za-z0-9_-]{1,96}$/) && text(plan.nonce, NONCE)
    && text(plan.buildSha256, SHA) && text(plan.taskId, /^media_task_[0-9a-f]{32}$/)
    && text(plan.extensionId, /^[a-p]{32}$/)
    && integer(plan.deadlineEpochMs, now + 1, now + 2 ** 31 - 1)
    && integer(plan.cleanupDeadlineEpochMs, plan.deadlineEpochMs, now + 2 ** 31 - 1)
    && (plan.identity === null
      ? plan.allowPublicIdentityQuery === true
      : plan.allowPublicIdentityQuery === false && validIdentity(plan.identity));
}

function validReceipt(receipt) {
  if (!exact(receipt, ["schemaVersion", "phase", "diagnostic", "taskCleanupProved"])
      || receipt.schemaVersion !== RUNTIME || !RUNTIME_PHASES.has(receipt.phase)
      || !nullableBool(receipt.taskCleanupProved)) return false;
  const evidence = receipt.diagnostic;
  if (evidence === null) {
    return !["observation_complete", "direct_observation_unproved", "remux_observation_unproved"].includes(receipt.phase);
  }
  if (!exact(evidence, ["parentSelection", "requestFacts", "transport", "observation",
    "childExitObserved", "leaseCredentialsReleased"])
      || (evidence.parentSelection !== null && !SELECTION_STAGES.has(evidence.parentSelection))
      || (evidence.transport !== null && !TRANSPORT_OUTCOMES.has(evidence.transport))
      || (evidence.observation !== null && !OBSERVATIONS.has(evidence.observation))
      || typeof evidence.childExitObserved !== "boolean" || !nullableBool(evidence.leaseCredentialsReleased)) return false;
  const facts = evidence.requestFacts;
  if (facts !== null && (
    !exact(facts, ["candidateSubmitted", "permitAccepted", "metadataSends", "mediaSends", "railsCompleted"])
    || !evidence.childExitObserved || typeof facts.candidateSubmitted !== "boolean" || typeof facts.permitAccepted !== "boolean"
    || !integer(facts.metadataSends, 0, 32) || !integer(facts.mediaSends, 0, 2)
    || !integer(facts.railsCompleted, 0, facts.mediaSends) || facts.mediaSends - facts.railsCompleted > 1
    || (facts.candidateSubmitted && facts.metadataSends === 0)
    || (facts.permitAccepted && (!facts.candidateSubmitted || evidence.parentSelection !== "permit_sent"))
    || (facts.mediaSends > 0 && !facts.permitAccepted)
  )) return false;
  return receipt.phase !== "observation_complete" || (receipt.taskCleanupProved === true
    && evidence.transport === "complete" && evidence.observation === "complete"
    && evidence.leaseCredentialsReleased === true
    && facts?.permitAccepted === true && facts.railsCompleted > 0 && facts.mediaSends === facts.railsCompleted);
}

// The existing downloader owns the typed counts. Check their consistency
// without deriving counts from a phase, permit, process exit or owner ledger.
function consistentOfflineReceipt({ diagnostic, phase, taskCleanupProved }) {
  if (phase === "cleanup_incomplete" && taskCleanupProved !== false) return false;
  if (["binding_refused", "admission_refused", "lease_refused", "coordinator_refused"].includes(phase)) {
    return diagnostic === null && taskCleanupProved === null;
  }
  const facts = diagnostic?.requestFacts;
  if (!facts) return true;
  const { parentSelection, transport, observation } = diagnostic;
  const { candidateSubmitted, permitAccepted, mediaSends, railsCompleted } = facts;
  if (parentSelection === null || transport === null
      || (!candidateSubmitted && parentSelection !== "no_candidate" && parentSelection !== "frame_rejected")) return false;
  if (transport === "complete" || transport === "remux_failed") {
    if (!permitAccepted || railsCompleted < 1 || railsCompleted !== mediaSends
        || (transport === "remux_failed" && railsCompleted !== 2)) return false;
  }
  switch (phase) {
    case "source_or_projection_refused": return !candidateSubmitted && transport === "selection_refused";
    case "pre_permit_transport_refused": return !permitAccepted && TRANSPORT_FAILURES.has(transport);
    case "transport_failed_after_permit": return permitAccepted && TRANSPORT_FAILURES.has(transport);
    case "remux_failed": return transport === "remux_failed";
    case "direct_observation_unproved": return transport === "complete" && observation !== "complete" && railsCompleted === 1;
    case "remux_observation_unproved": return transport === "complete" && observation !== "complete" && railsCompleted === 2;
    case "deadline": return transport === "deadline";
    case "observation_complete": // Checked by validReceipt.
    case "cancelled":
    case "cleanup_incomplete":
    case "unknown": return true;
    // Early refusal has no typed child outcome. Selection exchange phases
    // have an unprojected outcome, not any of the typed child outcomes.
    default: return false;
  }
}

export function validOrder6QualificationReceipt(receipt) {
  const facts = ["leaseMatched", "fixtureMatched", "diagnosticReached", "leaseCredentialsReleased", "taskCleanupProved"];
  return exact(receipt, ["schemaVersion", "phase", ...facts]) && receipt.schemaVersion === QUALIFICATION
    && text(receipt.phase, /^(fixture_consumed|binding_refused|admission_refused|deadline|lease_refused|fixture_refused|cleanup_incomplete|unknown|cancelled)$/)
    && facts.every(key => nullableBool(receipt[key]))
    && (receipt.phase !== "fixture_consumed" || facts.every(key => receipt[key] === true));
}

function frame(document) {
  const body = Buffer.from(JSON.stringify(document), "utf8");
  if (body.length === 0 || body.length > MAX_FRAME || body.some(byte => byte < 32 || byte > 126)) {
    throw new Error("order-6 wire refused");
  }
  const header = Buffer.alloc(4);
  header.writeUInt32BE(body.length);
  return Buffer.concat([header, body]);
}

class Order6WireError extends Error {
  constructor(code) { super(code); this.code = code; }
}

function within(signal, action) {
  const interrupted = () => signal.reason instanceof DOMException && signal.reason.name === "TimeoutError"
    ? "deadline" : "aborted";
  if (signal.aborted) return Promise.reject(new Order6WireError(interrupted()));
  return new Promise((resolve, reject) => {
    const abort = () => reject(new Order6WireError(interrupted()));
    signal.addEventListener("abort", abort, { once: true });
    Promise.resolve().then(() => {
      if (signal.aborted) throw new Order6WireError(interrupted());
      return action();
    }).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
}

function deadline(epoch) {
  const owner = new AbortController();
  const timer = setTimeout(() => owner.abort(new DOMException("deadline", "TimeoutError")), Math.max(0, epoch - Date.now()));
  return { signal: owner.signal, close: () => clearTimeout(timer) };
}

function orderedFrames(readable, maximum = MAX_FRAME) {
  const iterator = readable[Symbol.asyncIterator]();
  let buffered = Buffer.alloc(0);
  async function take(signal) {
    const next = await within(signal, () => iterator.next());
    if (next.done) return false;
    if (!Buffer.isBuffer(next.value) || next.value.length + buffered.length > maximum + 4) {
      throw new Order6WireError("invalid");
    }
    buffered = Buffer.concat([buffered, next.value]);
    return true;
  }
  return {
    async read(signal) {
      while (buffered.length < 4) {
        if (!(await take(signal))) throw new Order6WireError("eof");
      }
      const length = buffered.readUInt32BE();
      if (length === 0 || length > maximum) throw new Order6WireError("invalid");
      while (buffered.length < length + 4) {
        if (!(await take(signal))) throw new Order6WireError("eof");
      }
      if (buffered.length !== length + 4) throw new Order6WireError("invalid");
      const body = buffered.subarray(4);
      buffered = Buffer.alloc(0);
      if (body.some(byte => byte < 32 || byte > 126)) throw new Order6WireError("invalid");
      try { return parseStrictJson(body); } catch { throw new Order6WireError("invalid"); }
    },
    async eof(signal) { return buffered.length === 0 && !(await take(signal)); },
  };
}

function send(writable, document, signal, end = false) {
  let bytes;
  try { bytes = frame(document); } catch { throw new Order6WireError("frame_invalid"); }
  return within(signal, () => new Promise((resolve, reject) => {
    const complete = error => error ? reject(error) : resolve();
    if (end) writable.end(bytes, complete);
    else writable.write(bytes, complete);
  }));
}

function boundMessage(incoming, common, kind, keys) {
  return exact(incoming, [...COMMON, ...keys]) && incoming.kind === kind
    && Object.keys(common).every(key => incoming[key] === common[key]);
}

// FD 5 is evidence only. A complete diagnostic line never substitutes for
// validating the bound ready frame on FD 3.
export function observeOrder6RuntimeStartupCode(readable) {
  let bytes = Buffer.alloc(0), code = null;
  const ended = new Promise(resolve => {
    if (!readable) { resolve(); return; }
    readable.on("data", chunk => {
      if (bytes === null) return;
      bytes = Buffer.isBuffer(chunk) && bytes.length + chunk.length <= 128
        ? Buffer.concat([bytes, chunk]) : null;
    });
    readable.once("end", () => {
      const match = bytes !== null && STARTUP_LINE.exec(bytes.toString("latin1"));
      if (match && match[0].length === bytes.length && STARTUP_CODES.has(match[1])) code = match[1];
      bytes = null;
      resolve();
    });
    const discard = () => { bytes = null; resolve(); };
    readable.once("error", discard);
    readable.once("close", discard);
  });
  return { ended, code: () => code };
}

export function startOrder6Runtime({ pythonPath, args, env, listenerFd }) {
  let child = null, spawnObserved = false, spawnFailed = false;
  let observedTerminal = { observed: false, exitCode: null, signal: null };
  const exchange = { bootstrapSent: false, readyAccepted: false, parentCode: null };
  const started = new Promise((resolve, reject) => {
    try {
      child = spawn(pythonPath, ["-I", "-B", ...args], {
        cwd: REPO, env, stdio: ["ignore", "ignore", "ignore", "pipe", listenerFd, "pipe"], detached: true,
      });
    } catch {
      spawnFailed = true;
      reject(new Error("order-6 Runtime spawn refused"));
      return;
    }
    child.once("spawn", () => { spawnObserved = true; resolve(); });
    child.on("error", () => {
      if (!spawnObserved) {
        spawnFailed = true;
        reject(new Error("order-6 Runtime spawn refused"));
      }
    });
    child.once("exit", (exitCode, signal) => {
      observedTerminal = {
        observed: true, exitCode: Number.isInteger(exitCode) ? exitCode : null,
        signal: typeof signal === "string" && Object.hasOwn(osConstants.signals, signal) ? signal : null,
      };
    });
  });
  // The process owner might fail while handing off the listener before it can await started.
  started.catch(() => {});
  const terminal = child ? ownedTerminalPromise(child) : null;
  const startup = observeOrder6RuntimeStartupCode(child?.stdio[5]);
  const control = child?.stdio[3];
  control?.on("error", () => {}); // The read iterator/write callback observes failures during exchange.
  const channel = { readable: control, writable: control };
  startupByChannel.set(channel, exchange);
  return { child, terminal, started, channel, startupEnded: startup.ended,
    startupFacts: () => ({ spawnObserved, spawnFailed, ...exchange, childCode: startup.code(),
      terminal: { ...observedTerminal } }) };
}

export async function exchangeOrder6RuntimeReady(channel, bootstrap, signal) {
  const startup = startupByChannel.get(channel);
  const fail = code => {
    if (startup) startup.parentCode = code;
    throw new Order6WireError(code);
  };
  if (!channel.readable || !channel.writable) fail("bootstrap_pipe_missing");
  const frames = orderedFrames(channel.readable);
  try {
    await send(channel.writable, bootstrap, signal);
  } catch (error) {
    fail(error instanceof Order6WireError ? `bootstrap_${error.code}` : "bootstrap_write_failed");
  }
  if (startup) startup.bootstrapSent = true;
  let ready;
  try { ready = await frames.read(signal); }
  catch (error) { fail(error instanceof Order6WireError ? `ready_${error.code}` : "ready_ipc_lost"); }
  const common = Object.fromEntries(COMMON.filter(key => key !== "kind").map(key => [key, bootstrap[key]]));
  if (!boundMessage(ready, common, "ready", ["runtimeInstanceId"]) || !text(ready.runtimeInstanceId, RUNTIME_ID)) {
    fail("ready_invalid");
  }
  if (startup) startup.readyAccepted = true;
  return { frames, runtimeInstanceId: ready.runtimeInstanceId };
}

function publicLease(value) {
  if (!exact(value, ["leaseId", "expiresAt"]) || !text(value.leaseId, LEASE)
      || !text(value.expiresAt, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,6})?Z$/)) return null;
  const expiry = Date.parse(value.expiresAt);
  const now = Date.now();
  if (!integer(expiry, now + 1, now + 60_000)
      || new Date(expiry).toISOString().slice(0, 19) !== value.expiresAt.slice(0, 19)) return null;
  return expiry;
}

function absent(root) {
  try { fs.lstatSync(root); return false; } catch (error) { return error?.code === "ENOENT"; }
}

// There is no CLI, environment override, test adapter argument, or fallback to
// the ordinary preview path on this entry. The listener primitive alone is
// not an owned Chrome launch/containment or credential-input proof.
export function runOrder6TransportDiagnostic() {
  return {
    schemaVersion: OUTER, status: "unarmed", phase: "prerequisites",
    blockers: ["browser_tree_isolation_unproved", "shared_egress_policy_unproved",
      "admission_adapter_unavailable", "credential_input_unproved"],
    externalEffects: 0,
  };
}

/**
 * Offline-only composition for authored owners. allocateOwned returns cleanup
 * handles before start; a timeout never hands custody to a late promise.
 * No real adapter is created, selected, or accepted by the operator entry.
 */
export async function runOfflineOrder6Controller(plan, owners, options = {}) {
  const mode = options.mode === undefined ? "offline-legacy"
    : options.mode === "offline-real" ? "offline-real" : null;
  return runController(plan, owners, options.signal, mode);
}

async function runController(plan, owners, signal, mode) {
  const qualification = mode === "preadmitted-qualification";
  const offlineReal = mode === "offline-real";
  const real = mode === "preadmitted-real";
  const preadmitted = qualification || real;
  let phase = "prerequisites", runtimeResult = null, effects = null, refusal = null, runtimeEgressPolicy = null;
  let debit = false, allocationAttempted = false, runtimeAttempted = false, browserAttempted = false;
  let brokerAttempted = false, claimAttempted = false, resources = null, channel = null, leaseBound = null;
  const cleanup = { channelClosed: null, browserExited: null, runtimeExited: null, lease: "not_entered", rootRemoved: null };
  const report = status => {
    // These are guarded transport send attempts, not delivery or a measurement
    // of all Runtime egress. The optional public identity lookup is separate.
    const facts = runtimeResult?.diagnostic?.requestFacts;
    return { schemaVersion: OUTER, status, phase, debited: debit, runtimeResult, cleanup, effects,
      ...(offlineReal || real ? { refusal, runtimeEgressPolicy, observedRequests: {
        metadataSends: facts?.metadataSends ?? null, mediaSends: facts?.mediaSends ?? null,
      } } : {}) };
  };
  if (mode === null || !validPlan(plan) || !owners || signal?.aborted) return report("refused");
  plan = Object.freeze({ ...plan, identity: plan.identity === null ? null : Object.freeze({ ...plan.identity }) });
  const work = deadline(plan.deadlineEpochMs);
  const teardown = deadline(plan.cleanupDeadlineEpochMs);
  const active = signal ? AbortSignal.any([signal, work.signal]) : work.signal;
  let leaseTimer = null;
  try {
    if (!preadmitted) {
      const proof = await within(active, () => owners.verifyPrerequisites(plan, active));
      const required = offlineReal ? OFFLINE_REAL_PREREQUISITES : PREREQUISITES;
      if (offlineReal && !isDeepStrictEqual(proof?.runtimeEgressPolicy, SHARED_EGRESS_POLICY)) {
        refusal = "shared_egress_policy_unproved";
        throw new Error();
      }
      if (!exact(proof, required) || !PREREQUISITES.every(key => proof[key] === true)) throw new Error();
      if (offlineReal) runtimeEgressPolicy = { name: SHARED_EGRESS_POLICY.name, kernelExclusive: false, basis: "offline-authored" };
      phase = "admission";
      active.throwIfAborted();
      if (owners.consumeAdmission(plan) !== true) throw new Error();
    }
    debit = true;
    phase = "identity";
    const identity = plan.identity ?? await within(active, () => owners.queryPublicIdentity(BVID, active));
    if (!validIdentity(identity)) throw new Error();

    phase = "allocation";
    active.throwIfAborted();
    allocationAttempted = true;
    resources = owners.allocateOwned(plan);
    channel = resources?.channel ?? null;
    const { root, rootIdentity, listenerIdentity, parent } = resources;
    const observedRoot = path.isAbsolute(root ?? "") ? privateDirectoryIdentity(root) : null;
    if (!observedRoot || !validDevice(rootIdentity)
      || rootIdentity.device !== String(observedRoot.dev) || rootIdentity.inode !== String(observedRoot.ino)
      || fs.readdirSync(root).length !== 0 || !validDevice(listenerIdentity)
      || !exact(parent, ["pid", "start"]) || !integer(parent.pid, 1, 2 ** 31 - 1) || !text(parent.start, DECIMAL)
      || typeof channel?.close !== "function") throw new Error();

    const common = { schemaVersion: WIRE, nonce: plan.nonce, runId: plan.runId,
      buildSha256: plan.buildSha256, taskId: plan.taskId };
    if (preadmitted || offlineReal) {
      phase = "isolation";
      browserAttempted = true;
      await within(active, () => resources.browser.start(active));
      if (offlineReal || real) {
        refusal = "browser_tree_isolation_unproved";
        if (typeof resources.browser.verifyIsolation !== "function"
            || await within(active, () => resources.browser.verifyIsolation(active)) !== true) throw new Error();
        refusal = null;
      }
    }
    phase = "runtime";
    runtimeAttempted = true;
    await within(active, () => resources.runtime.start(active));
    const { frames, runtimeInstanceId } = await exchangeOrder6RuntimeReady(channel,
      { ...common, kind: "bootstrap", root, rootIdentity, listenerIdentity, parent,
        extensionId: plan.extensionId, deadlineEpochMs: plan.deadlineEpochMs, identity }, active);
    phase = "workspace";
    const workspaceUrl = `chrome-extension://${plan.extensionId}/workspace.html`;
    browserAttempted = true;
    const workspace = await within(active, () => resources.browser.openTrustedWorkspace(workspaceUrl, active));
    if (!exact(workspace, ["url", "runtimeInstanceId"]) || workspace.url !== workspaceUrl
        || workspace.runtimeInstanceId !== runtimeInstanceId) throw new Error();

    phase = "broker";
    if (channel.readable.destroyed || channel.readable.readableEnded || channel.readable.readableLength !== 0) throw new Error();
    brokerAttempted = true;
    const lease = await within(active, () => resources.broker.issue({ taskId: plan.taskId, runtimeInstanceId }, active));
    const expiry = publicLease(lease);
    if (expiry === null) throw new Error();
    leaseBound = lease;
    leaseTimer = deadline(expiry);
    const claim = AbortSignal.any([active, leaseTimer.signal]);
    phase = "handoff";
    claimAttempted = true;
    if (preadmitted) resources.recordClaimAttempt();
    await send(channel.writable, {
      ...common, kind: "claim", runtimeInstanceId, leaseId: lease.leaseId, leaseExpiresAt: lease.expiresAt,
    }, claim, true);
    const closed = await frames.read(claim);
    if (!boundMessage(closed, common, "result", ["runtimeInstanceId", "receipt"])
        || closed.runtimeInstanceId !== runtimeInstanceId
        || !(qualification ? validOrder6QualificationReceipt : validReceipt)(closed.receipt)
        || ((offlineReal || real) && !consistentOfflineReceipt(closed.receipt))
        || !(await frames.eof(claim))) throw new Error();
    runtimeResult = closed.receipt;
    phase = "observed";
  } catch {
    // Neither owner exceptions nor raw wire bytes are evidence.
  } finally {
    work.close();
    leaseTimer?.close();
    const attempt = async action => {
      try { return await within(teardown.signal, action); } catch { return null; }
    };
    if (brokerAttempted) {
      // The broker owns the token and any lease minted before an invalid or
      // lost reply; no authority is reconstructed from the reply.
      const released = await attempt(() => resources.broker.revokeIssued(leaseBound?.leaseId ?? null, teardown.signal));
      cleanup.lease = released === true ? "revoked" : "unknown";
    }
    if (channel) cleanup.channelClosed = await attempt(() => channel.close(teardown.signal)) === true;
    if (browserAttempted) cleanup.browserExited = await attempt(() => resources.browser.close(teardown.signal)) === true;
    if (runtimeAttempted) cleanup.runtimeExited = await attempt(() => resources.runtime.stop(teardown.signal)) === true;
    if (cleanup.lease === "unknown" && cleanup.runtimeExited === true) cleanup.lease = "credential_process_exited";
    if (allocationAttempted) {
      const stopped = [cleanup.channelClosed, cleanup.browserExited, cleanup.runtimeExited].every(value => value !== false);
      // A claim may start a downloader in a separate session. Runtime exit
      // alone does not prove the root is no longer in use.
      const taskClosed = !claimAttempted || runtimeResult?.taskCleanupProved === true;
      const rootReleaseProved = stopped && taskClosed && resources !== null;
      if (preadmitted) cleanup.rootReleaseProved = rootReleaseProved;
      cleanup.rootRemoved = preadmitted ? null : rootReleaseProved && await attempt(async () => {
        const owned = privateDirectoryIdentity(resources.root);
        if (!owned || String(owned.dev) !== resources.rootIdentity?.device
            || String(owned.ino) !== resources.rootIdentity?.inode) return false;
        return await resources.removeRoot(teardown.signal) === true && absent(resources.root);
      }) === true;
      if (resources) {
        const accounting = await attempt(() => resources.effectFacts(teardown.signal));
        const limits = real ? { ...EFFECT_LIMITS, cookieReadAttempts: 1 } : EFFECT_LIMITS;
        if (exact(accounting, Object.keys(limits)) && Object.entries(limits).every(([key, limit]) =>
          integer(accounting[key], 0, key === "publicIdentityRequests" && plan.identity ? 0 : limit))
          && (!runtimeResult || ["runtimeStarts", "browserStarts", "brokerRequests", "privateClaims"]
            .every(key => accounting[key] === 1))) effects = accounting;
      }
    }
    teardown.close();
  }
  if (allocationAttempted && (!(preadmitted ? cleanup.rootReleaseProved : cleanup.rootRemoved)
    || cleanup.lease === "unknown" || effects === null
    || runtimeResult?.taskCleanupProved === false)) {
    return report("cleanup_unproved");
  }
  return report(runtimeResult === null ? "refused" : "closed");
}

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const proc = (pid, entry) => `/proc/${pid}/${entry}`;
const ns = (pid, kind) => fs.readlinkSync(proc(pid, `ns/${kind}`));
const procFields = pid => fs.readFileSync(proc(pid, "stat"), "ascii").trim().split(/\) /).at(-1).split(/ +/);
const start = pid => procFields(pid)[19];
const isCanonical = value => typeof value === "string" && path.isAbsolute(value)
  && fs.realpathSync(value) === value;
const isChildRoot = value => isCanonical(value) && privateDirectoryIdentity(value) !== null
  && fs.readdirSync(value).length === 0;
const inNamespace = (pid, expected) => ns(pid, "net") === expected.netns && ns(pid, "user") === expected.userns;
const rawBound = (value, limit) => {
  if (!isCanonical(value) || fs.lstatSync(value).size > limit || !fs.lstatSync(value).isFile()) throw new Error();
  return fs.readFileSync(value);
};
const isCloseOnExec = fd => {
  const field = /^flags:\s*([0-7]+)$/m.exec(fs.readFileSync(proc("self", `fdinfo/${fd}`), "ascii"))?.[1];
  return field !== undefined && (BigInt(`0o${field}`) & 0o2000000n) !== 0n;
};

function loopbackOnly(pid) {
  const file = entry => fs.readFileSync(proc(pid, `net/${entry}`), "ascii").trim().split("\n");
  const devices = file("dev").slice(2).map(line => line.split(":")[0].trim());
  return isDeepStrictEqual(devices, ["lo"])
    && file("route").slice(1).every(line => line.trim().split(/\s+/)[0] === "lo")
    && file("ipv6_route").every(line => !line || line.trim().split(/\s+/).at(-1) === "lo");
}

function unprivileged(pid) {
  const status = fs.readFileSync(proc(pid, "status"), "ascii");
  const ids = /^Uid:\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)$/m.exec(status)?.slice(1);
  return ids?.length === 4 && ids.every(value => Number(value) === process.getuid() && value !== "0")
    && ["Eff", "Prm", "Amb"].every(field => new RegExp(`^Cap${field}:\\s+0+$`, "m").test(status))
    && /^NoNewPrivs:\s+1$/m.test(status);
}

function keeperBound(keeper) {
  return start(keeper.pid) === keeper.start && inNamespace(keeper.pid, keeper) && loopbackOnly(keeper.pid);
}

function validNamespace(value) {
  return text(value?.netns, /^net:\[[1-9][0-9]+\]$/) && text(value?.userns, /^user:\[[1-9][0-9]+\]$/);
}

function readRealOuterWitness() {
  // PID 1 retains mount capabilities. Dropped children compare their own
  // namespaces to its witnesses, not its ptrace-protected /proc namespace links.
  const pidns = process.env[REAL_PIDNS_ENV], mntns = process.env[REAL_MNTNS_ENV];
  if (!text(pidns, /^pid:\[[1-9][0-9]+\]$/) || !text(mntns, /^mnt:\[[1-9][0-9]+\]$/)
    || ns("self", "pid") !== pidns || ns("self", "mnt") !== mntns) throw new Error();
  return { [REAL_PIDNS_ENV]: pidns, [REAL_MNTNS_ENV]: mntns };
}

export function validOrder6RealPlanFields(plan) {
  return plan?.schemaVersion === "navia-order6-real-transport-plan/v1"
    && plan.egressPolicy === SHARED_EGRESS_POLICY.name && text(plan.cookiePathSha256, SHA)
    && exact(plan.cookieBinding, ["pathSha256", "fileIdentity"])
    && plan.cookieBinding.pathSha256 === plan.cookiePathSha256 && validPreviewCookieBinding(plan.cookieBinding);
}

export function validOrder6RealDebit(spent, runId, planSha256) {
  return exact(spent, ["schemaVersion", "runId", "planSha256", "order6AttemptsMaximum",
      "standingAuthorizationSha256", "packageId", "reservedEffects"])
    && spent.schemaVersion === REAL_DEBIT_SCHEMA && spent.runId === runId
    && spent.planSha256 === planSha256 && spent.order6AttemptsMaximum === 1
    && spent.standingAuthorizationSha256 === REAL_AUTHORIZATION_SHA256
    && spent.packageId === REAL_PACKAGE_ID
    && exact(spent.reservedEffects, Object.keys(REAL_RESERVED_EFFECTS))
    && Object.entries(REAL_RESERVED_EFFECTS).every(([key, value]) => spent.reservedEffects[key] === value);
}

function verifyRealAuthority(planSha256) {
  // The supervisor validates the complete gates before writing the debit.
  // Check independently that this worker still has the same active refs.
  const control = parseStrictJson(rawBound(EXECUTION_CONTROL, 2 * 1024 * 1024));
  const packet = parseStrictJson(rawBound(STAGE_CONTROL, 256 * 1024));
  const gate = control.nextClaudeCodeGate;
  const ref = { path: path.relative(REPO, REAL_PLAN), sha256: planSha256 };
  const reviewRef = gate?.[REAL_REVIEW_REF];
  if (gate?.id !== REAL_GATE || gate.kind !== REAL_STATUS || gate.status !== REAL_STATUS || packet.status !== REAL_STATUS
    || gate.owner !== "Codex" || gate.entrypoint !== path.relative(REPO, SUPERVISOR)
    || !isDeepStrictEqual(gate[REAL_PLAN_REF], ref) || !isDeepStrictEqual(packet[REAL_PLAN_REF], ref)
    || !exact(reviewRef, ["path", "sha256"]) || reviewRef.path !== path.relative(REPO, REAL_REVIEW)
    || !text(reviewRef.sha256, SHA) || !isDeepStrictEqual(packet[REAL_REVIEW_REF], reviewRef)) throw new Error();
  const raw = rawBound(REAL_REVIEW, 16 * 1024);
  if (hash(raw) !== reviewRef.sha256) throw new Error();
  const review = parseStrictJson(raw);
  if (!exact(review, ["schemaVersion", "plan", "independent", "reviewerAgentId", "result", "externalActionsMaximum"])
    || review.schemaVersion !== "navia-order6-real-transport-review/v1" || review.independent !== true
    || typeof review.reviewerAgentId !== "string" || !review.reviewerAgentId.trim() || review.result !== "READY"
    || review.externalActionsMaximum !== 0 || !isDeepStrictEqual(review.plan, ref)) throw new Error();
  // The slot is spent under the supplemental authorization. The control and
  // the stage packet must hold exactly the same one; an old, stolen or
  // missing authorization is refused.
  const authorization = control[REAL_AUTHORIZATION_KEY];
  if (!exact(authorization, ["path", "sha256"]) || authorization.sha256 !== REAL_AUTHORIZATION_SHA256
    || !isDeepStrictEqual(packet[REAL_AUTHORIZATION_KEY], authorization)) throw new Error();
}

function readQualificationPlan(real = false) {
  const planPath = process.env.NAVIA_ORDER6_LOCAL_PLAN_PATH;
  const planSha256 = process.env.NAVIA_ORDER6_LOCAL_PLAN_SHA256;
  if (planPath !== (real ? REAL_PLAN : QUALIFICATION_PLAN) || !text(planSha256, SHA)) throw new Error();
  const bytes = rawBound(planPath, 128 * 1024);
  if (hash(bytes) !== planSha256) throw new Error();
  const disk = parseStrictJson(bytes);
  const { sourcePins, ...plan } = disk;
  if (!sourcePins || typeof sourcePins !== "object" || Array.isArray(sourcePins)
    || !exact(plan, ["schemaVersion", "runId", "deadlineUtc",
    "browserPath", "browserSha256", "browserBytes", "ytDlpPath", "ytDlpSha256", "pythonPath", "nodePath", "registration",
    ...(real ? ["cookiePathSha256", "cookieBinding", "egressPolicy"] : [])])
    || !(real ? validOrder6RealPlanFields(plan) : plan.schemaVersion === "navia-order6-local-qualification-plan/v1")
    || !text(plan.runId, /^[A-Za-z0-9_-]{1,96}$/) || !text(plan.ytDlpSha256, SHA)
    || plan.browserPath !== CHROMIUM || plan.browserSha256 !== CHROMIUM_SHA || plan.browserBytes !== CHROMIUM_BYTES
    || !path.isAbsolute(plan.nodePath) || fs.realpathSync(plan.nodePath) !== fs.realpathSync(process.execPath)
    || plan.pythonPath !== path.join(REPO, "services/local-runtime/.venv/bin/python")
    || fs.realpathSync(plan.pythonPath) !== "/usr/bin/python3.12" || !fs.statSync(plan.pythonPath).isFile()
    || !isCanonical(plan.ytDlpPath)
    || !integer(Date.parse(plan.deadlineUtc), Date.now() + 1, Date.now() + 2 ** 31 - 1)) throw new Error();
  fs.accessSync(plan.pythonPath, fs.constants.X_OK);
  return { plan, planPath, planSha256, sourcePins };
}

function readCapsule(capsule, real) {
  const keys = ["schemaVersion", "plan", "runtimeRoot", "browserRoot", "extensionRoot",
    "keeper", "outer", "listener", "supervisor", "debit", "fixture", "wrapper"];
  if (!exact(capsule, keys) || capsule.schemaVersion !== (real ? REAL_LAUNCH : QUAL_LAUNCH)) throw new Error();
  const { keeper, outer, listener, supervisor, debit, runtimeRoot, browserRoot, extensionRoot } = capsule;
  const { plan, planPath, planSha256, sourcePins } = readQualificationPlan(real);
  if (!isDeepStrictEqual(plan, capsule.plan)) throw new Error();
  if (real) verifyRealAuthority(planSha256);
  if (!exact(debit, ["path", "sha256"]) || debit.path !== (real ? REAL_DEBIT : QUALIFICATION_DEBIT)
    || !text(debit.sha256, SHA)) throw new Error();
  const spentBytes = rawBound(debit.path, 1024);
  const spent = parseStrictJson(spentBytes);
  if (hash(spentBytes) !== debit.sha256 || !(real ? validOrder6RealDebit(spent, plan.runId, planSha256)
    : exact(spent, ["schemaVersion", "runId", "planSha256", "syntheticChromiumStartsMaximum"])
      && spent.schemaVersion === "navia-order6-local-debit/v1" && spent.runId === plan.runId
      && spent.planSha256 === planSha256 && spent.syntheticChromiumStartsMaximum === 1)) throw new Error();
  if (!exact(supervisor, ["pid", "start"]) || supervisor.pid !== process.ppid || !text(supervisor.start, DECIMAL)
    || start(supervisor.pid) !== supervisor.start) throw new Error();
  const supervisorArgs = fs.readFileSync(proc(supervisor.pid, "cmdline"), "utf8").split("\0");
  if (real ? !isDeepStrictEqual(supervisorArgs, [plan.pythonPath, "-I", "-B", SUPERVISOR, "--contained-real", outer?.netns, ""])
    : !supervisorArgs.includes(SUPERVISOR)) throw new Error();
  if (!exact(outer, ["netns", "userns"]) || !validNamespace(outer) || !inNamespace("self", outer)
    || (real ? supervisor.pid !== 1 : !loopbackOnly("self"))
    || !unprivileged("self") || !exact(keeper, ["pid", "start", "netns", "userns"])
    || !integer(keeper.pid, 2, 2 ** 31 - 1) || !text(keeper.start, DECIMAL) || !validNamespace(keeper)
    || keeper.netns === outer.netns || !keeperBound(keeper)) throw new Error();
  if (!exact(listener, ["fd", "device", "inode", "netnsCookie"]) || !integer(listener.fd, 3, 4096)
    || !text(listener.device, DECIMAL) || !text(listener.inode, DECIMAL) || !text(listener.netnsCookie, /^[0-9a-f]{16}$/)
    || listener.netnsCookie === "0000000000000000") throw new Error();
  const stat = fs.fstatSync(listener.fd, { bigint: true });
  if (!stat.isSocket() || String(stat.dev) !== listener.device || String(stat.ino) !== listener.inode
    || !isCloseOnExec(listener.fd)) throw new Error();
  if (!isCanonical(browserRoot) || !privateDirectoryIdentity(browserRoot)
    || !isChildRoot(runtimeRoot) || path.dirname(browserRoot) !== path.dirname(runtimeRoot)
    || browserRoot === runtimeRoot || extensionRoot !== EXTENSION || !isCanonical(extensionRoot)
    || !fs.statSync(extensionRoot).isDirectory()) throw new Error();
  return { ...capsule, planPath, planSha256, sourcePins, outerWitness: real ? readRealOuterWitness() : null };
}

// The scoped observation of the owned browser tree.
//
// The production enumeration links the descendants by parent, so a child that
// exited while it was still enumerated stays inside the tree. Its namespace
// links are gone, so the plain confinement read of that child fails even
// though the browser itself is confined. A descendant leaves the live
// requirement only when two consecutive reads prove that it is a zombie with
// the same identity (pid, start) and the same parent. An excluded descendant
// claims no namespace and no capability conformance: it is only out of the
// live requirement. Every other shape refuses: an unreadable live process, a
// reused pid, a changed parent, a namespace violation or a capability
// violation. The browser root and the keeper are never terminal-exempt and
// the cleanup closure of the shared tracker stays untouched.
//
// The closed ownership boundary of this proof:
//
// - The exemption belongs to the live confinement requirement of the owned
//   tree only. It never applies to the browser root, never to the keeper and
//   never to the cleanup or the leak accounting, which keep their own
//   closure and their own terminal handling in the shared tracker. The
//   ancestry of the tree is never used to prove that a process is gone.
// - The owner binds the identity (pid, start, parent) of every enumerated
//   descendant itself and refuses every descendant whose identity it cannot
//   read, so an opaque read can only make the proof stricter.
// - The shared enumeration keeps its own semantics: a pid it could not read
//   had already left when the enumeration ran. The owner therefore grants no
//   exemption to a pid it did not enumerate.
// - The identity is bound again after the live checks of a descendant and of
//   the root, so a pid that was reused or reparented during the proof
//   refuses instead of being accepted.
const TERMINAL_STATE = "Z";

/** The state, the parent and the start time of one owned process. */
function readProcessIdentity(pid) {
  const fields = procFields(pid);
  return { state: fields[0], ppid: Number(fields[1]), start: fields[19] };
}

/**
 * The namespace link of one owned process, or null when the link is gone.
 * Only a missing link is null: an opaque read is an error, never a shortcut.
 */
function readNamespaceLink(pid, kind) {
  try { return ns(pid, kind); }
  catch (error) {
    if (error?.code === "ENOENT" || error?.code === "ESRCH") return null;
    throw error;
  }
}

/**
 * The reads of the owned process observation. The offline proof replaces one
 * of them with its own read; the production path replaces none of them.
 */
export const ORDER6_TREE_READS = Object.freeze({
  identity: pid => readProcessIdentity(pid),
  namespace: (pid, kind) => readNamespaceLink(pid, kind),
  privileged: pid => unprivileged(pid),
  executable: pid => fs.realpathSync(proc(pid, "exe")),
  loopback: pid => loopbackOnly(pid),
});

/**
 * TRUE when the descendant is proven to have exited: two consecutive reads
 * agree on the zombie state, on the same start time and on the same parent as
 * the identity that was observed when it was enumerated.
 */
function terminalDescendant(observed, identity) {
  let first = null;
  let second = null;
  try { first = identity(); } catch { return false; }
  try { second = identity(); } catch { return false; }
  return first.state === TERMINAL_STATE && second.state === TERMINAL_STATE
    && first.start === second.start && first.start === observed.start
    && first.ppid === second.ppid && first.ppid === observed.ppid;
}

/**
 * The verdict of one enumerated descendant of the owned browser.
 *
 * "confined"  the live descendant is inside the keeper namespaces and is
 *             unprivileged: the live requirement is met.
 * "terminal"  the descendant is proven to have exited. It leaves the live
 *             requirement and claims no namespace or capability conformance.
 * "refused"   everything else.
 */
export function order6DescendantVerdict(pid, enumeratedParent, keeper, probe = {}) {
  const reads = { ...ORDER6_TREE_READS, ...probe };
  // The identity of the descendant is bound at the enumeration.
  let bound = null;
  try { bound = reads.identity(pid); } catch { return "refused"; }
  if (bound.ppid !== enumeratedParent) return "refused";
  let netns = null;
  let userns = null;
  try {
    netns = reads.namespace(pid, "net");
    userns = reads.namespace(pid, "user");
  } catch { return "refused"; }
  if (netns !== null && userns !== null) {
    if (netns !== keeper.netns || userns !== keeper.userns) return "refused";
    try { if (!reads.privileged(pid)) return "refused"; } catch { return "refused"; }
    // The identity is bound again after the live checks: a descendant that
    // was reused or reparented during the proof refuses.
    let final = null;
    try { final = reads.identity(pid); } catch { return "refused"; }
    if (final.start !== bound.start || final.ppid !== bound.ppid) return "refused";
    return "confined";
  }
  return terminalDescendant(bound, () => reads.identity(pid)) ? "terminal" : "refused";
}

/**
 * The verdict of the owned browser root. The root is never terminal-exempt:
 * its own identity, its namespaces, its capabilities and its loopback-only
 * route are all still required.
 */
export function order6BrowserRootVerdict(browser, keeper, probe = {}) {
  const reads = { ...ORDER6_TREE_READS, ...probe };
  let facts = null;
  try { facts = reads.identity(browser.pid); } catch { return "refused"; }
  if (facts.start !== browser.start || facts.ppid !== process.pid) return "refused";
  let executable = null;
  try { executable = reads.executable(browser.pid); } catch { return "refused"; }
  if (executable !== CHROMIUM) return "refused";
  let netns = null;
  let userns = null;
  try {
    netns = reads.namespace(browser.pid, "net");
    userns = reads.namespace(browser.pid, "user");
  } catch { return "refused"; }
  if (netns === null || userns === null || netns !== keeper.netns || userns !== keeper.userns) return "refused";
  let privileged = false;
  try { privileged = reads.privileged(browser.pid); } catch { return "refused"; }
  if (!privileged) return "refused";
  let loopback = false;
  try { loopback = reads.loopback(browser.pid); } catch { return "refused"; }
  // The identity is bound again after the checks: a root that was reused or
  // reparented during the proof refuses.
  let final = null;
  try { final = reads.identity(browser.pid); } catch { return "refused"; }
  if (final.start !== facts.start || final.ppid !== facts.ppid) return "refused";
  return loopback ? "confined" : "refused";
}

function checkBrowserTree(browser, keeper) {
  if (order6BrowserRootVerdict(browser, keeper) !== "confined") throw new Error();
  // One enumeration snapshot of the owned tree. The shared tracker keeps its
  // own enumeration and its own cleanup closure; only the verdict of an
  // enumerated descendant changes here.
  const table = processTable();
  for (const pid of descendantPids(browser.pid, table)) {
    const verdict = order6DescendantVerdict(pid, table.get(pid), keeper);
    if (verdict !== "confined" && verdict !== "terminal") throw new Error();
  }
  return true;
}

function keeperTreeGone(keeper, realLaunch = null) {
  try {
    if (!keeperBound(keeper)) return false;
    if (realLaunch && (realLaunch.supervisor.pid !== 1 || process.ppid !== 1
      || start(1) !== realLaunch.supervisor.start || ns("self", "net") !== realLaunch.outer.netns
      || realLaunch.outer.netns === keeper.netns)) return false;
    const pids = realLaunch ? fs.readdirSync("/proc").filter(entry => /^[1-9][0-9]*$/.test(entry)).map(Number)
      : processTable().keys();
    for (const pid of pids) {
      // The authenticated supervisor is outside the keeper, but retains
      // mount caps that prevent the dropped worker from reading its links.
      if (pid === keeper.pid || (realLaunch && pid === 1)) continue;
      try {
        const netns = ns(pid, "net");
        if (netns === keeper.netns || (realLaunch && !text(netns, /^net:\[[1-9][0-9]+\]$/))) return false;
      } catch (error) {
        if (realLaunch) {
          if (error?.code !== "ENOENT" && error?.code !== "ESRCH") return false;
          try { if (procFields(pid)[0] !== "Z") return false; }
          catch (statError) { if (statError?.code !== "ENOENT" && statError?.code !== "ESRCH") return false; }
          continue;
        }
        if (error?.code !== "ENOENT" && error?.code !== "ESRCH") {
          // Root/foreign processes can conceal namespace links. An owned
          // process cannot be silently treated as gone.
          if (fs.statSync(`/proc/${pid}`).uid === process.getuid()) return false;
        }
      }
    }
    return true;
  } catch { return false; }
}

export function qualificationSessionRoute(marker) {
  if (!text(marker, NONCE)) throw new Error();
  // A parameter on a CORS-safelisted MIME type avoids introducing a custom
  // header or a query into the Runtime request. Only this exact POST is armed.
  const contentType = `text/plain; navia-qualification=${marker}`;
  let consumed = false;
  return {
    contentType,
    async handle(route) {
      const request = route.request();
      if (request.url() !== COMPANION_SESSION_URL) return route.abort();
      if (request.method() === "OPTIONS") return route.continue();
      if (request.method() !== "POST" || consumed) return route.abort();
      const headers = request.headers();
      if (headers["content-type"] !== contentType || headers.authorization || headers.cookie) return route.abort();
      consumed = true;
      const { "content-type": _marker, ...forwarded } = headers;
      return route.continue({ headers: forwarded });
    },
  };
}

async function connectQualificationPage(page, { extensionId, deadlineEpochMs }, sessionContentType) {
  return page.evaluateHandle(async ({ extensionId, deadlineEpochMs, sessionContentType }) => {
    const origin = `chrome-extension://${extensionId}`;
    if (location.origin !== origin || location.pathname !== "/workspace.html" || location.hash !== "#/media/current"
      || chrome.runtime.id !== extensionId) throw new Error();
    const runtime = "http://127.0.0.1:17861";
    const opts = { cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer" };
    const call = async (pathname, options) => {
      const remaining = deadlineEpochMs - Date.now();
      if (remaining <= 0) throw new Error();
      const reply = await fetch(runtime + pathname, { ...opts, ...options, signal: AbortSignal.timeout(remaining) });
      const value = await reply.json();
      if (!reply.ok || value?.ok !== true) throw new Error();
      return value.data;
    };
    const named = await chrome.permissions.contains({ permissions: ["cookies"] });
    const host = await chrome.permissions.contains({ origins: ["https://*.bilibili.com/*"] });
    if (!named || !host) throw new Error();
    const adapterId = "bilibili", policyId = "bilibili-media-consent/v1", policyRevision = 2;
    const scopes = ["bilibili_session_access", "temporary_media_download", "audio_local_processing",
      "frame_local_processing", "selected_frame_cloud_vision"];
    const sessionMessage = command => chrome.runtime.sendMessage({ type: "navia.mediaSession", command, adapterId });
    const initial = await sessionMessage("get_policy");
    if (initial?.ok !== true || initial.value?.status !== "not_granted") throw new Error();
    const grant = await sessionMessage("record_grant");
    const recorded = await sessionMessage("get_policy");
    if (grant?.ok !== true || recorded?.ok !== true || recorded.value?.status !== "granted"
      || recorded.value.policyId !== policyId || recorded.value.policyRevision !== policyRevision
      || recorded.value.scopeGrants?.length !== scopes.length
      || !scopes.every(scopeId => recorded.value.scopeGrants.some(row => row.scopeId === scopeId && row.granted === true))) {
      throw new Error();
    }
    let session = await call("/v1/companion/sessions", { method: "POST", headers: { "Content-Type": sessionContentType } });
    if (session?.schemaVersion !== "navia-companion-session/v1" || session.persisted !== false
      || !/^runtime_[0-9a-f]{32}$/.test(session.runtimeInstanceId)
      || !/^[A-Za-z0-9_-]{43,86}$/.test(session.token)) throw new Error();
    const runtimeInstanceId = session.runtimeInstanceId;
    let token = session.token;
    session = null;
    let issueAttempted = false, issued = null;
    const credential = (command, fields = {}) => chrome.runtime.sendMessage({ type: "navia.mediaCredential", command, ...fields });
    return {
      runtimeInstanceId,
      async issue(taskId) {
        if (issueAttempted || !token) throw new Error();
        issueAttempted = true;
        const binding = await credential("get_browser_session_binding");
        if (binding?.ok !== true || !/^[a-f0-9]{64}$/.test(binding.value?.browserSessionBindingSha256)) throw new Error();
        const credentialNameSetSha256 = "67166981712c0b024632614b43d1c7d4ecf7e23c2557b6f76dc58318a7530fc2";
        const bootstrap = await call("/v1/media/credential-channels", {
          method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json",
            "X-Request-ID": `req_${crypto.randomUUID().replaceAll("-", "")}` },
          body: JSON.stringify({ taskId, adapterId, policyId, policyRevision, credentialNameSetSha256,
            browserSessionBindingSha256: binding.value.browserSessionBindingSha256 }),
        });
        if (!/^[A-Za-z0-9_-]{43}$/.test(bootstrap?.channelToken) || bootstrap.channel?.taskId !== taskId) throw new Error();
        const result = await credential("exchange_channel", { channel: bootstrap.channel, channelToken: bootstrap.channelToken });
        if (result?.ok !== true || !/^pcl_[0-9a-f]{32}$/.test(result.value?.leaseId)) throw new Error();
        issued = result.value.leaseId;
        if (result.value.taskId !== taskId || result.value.adapterId !== adapterId) throw new Error();
        return { leaseId: issued, expiresAt: result.value.expiresAt };
      },
      async revoke(leaseId) {
        if (!issued || (leaseId !== null && leaseId !== issued)) return false;
        const id = issued;
        issued = null;
        const reply = await credential("revoke_lease", { leaseId: id });
        return reply?.ok === true && reply.value?.revoked === true;
      },
      async disconnect() {
        const old = token;
        token = "";
        if (old) await call("/v1/companion/sessions/current", { method: "DELETE", headers: { Authorization: `Bearer ${old}` } });
      },
    };
  }, { extensionId, deadlineEpochMs, sessionContentType });
}

/**
 * The closed outcome vocabulary of the workspace step.
 *
 * Every outcome is a stable code. The step NEVER projects an exception
 * message, a URL, a credential detail or a private path.
 */
export const ORDER6_WORKSPACE_OUTCOMES = Object.freeze([
  "isolation_unproved",
  "read_isolation_unproved",
  "page_unavailable",
  "page_not_blank",
  "route_refused",
  "navigation_refused",
  "deadline_refused",
  "permit_refused",
  "input_refused",
  "session_refused",
  "established",
]);

/**
 * The workspace step of the order-6 diagnostic, extracted so that its branch
 * map can be proven offline with injected failures and successes.
 *
 * The navigation is unchanged: the owned page must start from its blank
 * state, the session route is installed on it and the exact trusted
 * extension destination is opened. A real run then reads the bound Cookie
 * input under the permit, exactly as before, and connects the page-side
 * session of the owned Runtime. Only the attribution changes: every refusal
 * becomes one fixed code of ORDER6_WORKSPACE_OUTCOMES instead of an
 * indistinguishable error, and the counted Cookie byte read and the broker
 * stay strictly behind the pre-read codes. The entry refusal of the browser
 * tree and the exception that escapes the Cookie reader keep separate codes,
 * and the refusal of the permit keeps its own code, so the three boundaries
 * stay distinguishable without any new counter.
 */
export async function runOrder6WorkspaceStep({
  url, signal, context, proof, controllerPlan, sessionRoute, real,
  isolation, readCookies, permit, connectSession, localCookie, sink,
}) {
  const refuse = code => {
    sink.outcome = code;
    const error = new Error(code);
    error.workspaceOutcome = code;
    throw error;
  };
  const permitOpen = () => {
    try { return permit() === true; }
    catch { return false; }
  };
  const deadlinePassed = () => signal?.aborted === true
    || Date.now() >= controllerPlan.deadlineEpochMs;
  // The process and isolation proof of the owned browser.
  let isolated = false;
  try { isolated = proof === true && isolation() === true; }
  catch { isolated = false; }
  if (!isolated) refuse("isolation_unproved");
  // The owned page and its blank initial state.
  let ownedPage;
  try { ownedPage = context.pages()[0] ?? await context.newPage(); }
  catch { refuse("page_unavailable"); }
  sink.page = ownedPage;
  let pageUrl = null;
  try { pageUrl = ownedPage.url(); }
  catch { refuse("page_unavailable"); }
  if (pageUrl !== "about:blank") refuse("page_not_blank");
  // The session route of the owned page.
  try { await ownedPage.route(COMPANION_SESSION_URL, sessionRoute.handle); }
  catch { refuse("route_refused"); }
  // The exact trusted extension destination.
  try {
    await ownedPage.goto(`${url}#/media/current`, { waitUntil: "domcontentloaded",
      timeout: Math.max(1, controllerPlan.deadlineEpochMs - Date.now()) });
  } catch { refuse(deadlinePassed() ? "deadline_refused" : "navigation_refused"); }
  // The bound Cookie input of a real run.
  if (real) {
    let input = null;
    const permitBefore = permitOpen();
    try { input = readCookies(); }
    catch { refuse("read_isolation_unproved"); }
    const permitAfter = permitOpen();
    if (!input) refuse(permitBefore && permitAfter ? "input_refused" : "permit_refused");
    if (!permitAfter) refuse("permit_refused");
    try { await context.addCookies(input.cookies); }
    finally { input.cookies.length = 0; }
  } else {
    await context.addCookies([localCookie]);
  }
  // The page-side session of the owned Runtime.
  let connected = null;
  try { connected = await connectSession(ownedPage, controllerPlan, sessionRoute.contentType); }
  catch { refuse("session_refused"); }
  sink.session = connected;
  let runtimeInstanceId = null;
  try { runtimeInstanceId = await connected.evaluate(value => value.runtimeInstanceId); }
  catch { refuse("session_refused"); }
  sink.outcome = "established";
  return { outcome: "established", url, runtimeInstanceId };
}

function qualificationOutput(status, phase, more = {}) {
  return { schemaVersion: "navia-order6-local-qualification-worker/v1", status, phase,
    ownedProcessesClosed: false, browserIsolationProved: false, brokerRuntimeBound: false,
    runtimeResult: null, effects: null, runtimeStartup: null, ...more };
}

function realOutput(status, phase, more = {}) {
  return { schemaVersion: "navia-order6-real-transport-worker/v1", status, phase,
    ownedProcessesClosed: false, browserIsolationProved: false, brokerRuntimeBound: false,
    runtimeResult: null, effects: null, runtimeStartup: null, publicIdentityOutcome: null,
    workspaceOutcome: null, observedRequests: { metadataSends: null, mediaSends: null }, ...more };
}

const VIEW_RESPONSE_MAX = 512 * 1024;

/**
 * The closed outcome vocabulary of the public view identity reader.
 *
 * Every outcome is a stable code. The reader NEVER projects the response
 * body, an exception message, an arbitrary field value or a position.
 */
export const ORDER6_PUBLIC_VIEW_OUTCOMES = Object.freeze([
  "accepted",
  "http_refused",
  "size_refused",
  "encoding_refused",
  "syntax_refused",
  "duplicate_key_refused",
  "unicode_refused",
  "depth_refused",
  "value_range_refused",
  "api_refused",
  "source_refused",
  "parts_refused",
  "cid_refused",
  "duration_refused",
  "json_refused",
]);

/**
 * The reader refusal codes and the closed category each one projects.
 *
 * In the public metadata mode a numeric token that cannot be used never
 * raises a reader code: it becomes the internal marker. The mapped codes
 * are therefore the ENCODING, SYNTAX, DUPLICATE KEY, UNICODE and DEPTH
 * refusals. The two value range codes stay mapped for the fail closed case.
 */
const READER_REFUSAL_CATEGORY = Object.freeze({
  invalid_utf8: "encoding_refused",
  invalid_json: "syntax_refused",
  non_finite: "syntax_refused",
  duplicate_key: "duplicate_key_refused",
  lone_surrogate: "unicode_refused",
  depth_exceeded: "depth_refused",
  negative_zero: "value_range_refused",
  unsafe_integer: "value_range_refused",
});

/**
 * The consumed identity fields of the public view document.
 *
 * Only these fields enter the identity: the application status, the BVID,
 * the page count and the page continuity, the selected CID and the selected
 * duration. A numeric token the reader marked as unusable is REFUSED when it
 * reaches one of them; in every other field it is ignored.
 */
function consumedIdentityUnavailable(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  if (isUnavailableNumber(body.code)) return true;
  const data = body.data;
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  if (isUnavailableNumber(data.videos) || isUnavailableNumber(data.cid)) return true;
  const pages = data.pages;
  if (!Array.isArray(pages)) return false;
  for (const page of pages) {
    if (page && typeof page === "object" && !Array.isArray(page) && isUnavailableNumber(page.page)) return true;
  }
  const first = pages[0];
  if (first && typeof first === "object" && !Array.isArray(first)
      && (isUnavailableNumber(first.cid) || isUnavailableNumber(first.duration))) return true;
  return false;
}

export function classifyOrder6PublicViewIdentity(bytes) {
  const refused = outcome => ({ outcome, identity: null });
  if (!Buffer.isBuffer(bytes) || bytes.length === 0 || bytes.length > VIEW_RESPONSE_MAX) return refused("size_refused");
  let body;
  try {
    body = parsePublicMetadataJson(bytes);
  } catch (error) {
    // The reader message never leaves this function: only its closed code does.
    const category = error instanceof StrictJsonError ? READER_REFUSAL_CATEGORY[error.code] : undefined;
    return refused(category ?? "json_refused");
  }
  if (consumedIdentityUnavailable(body)) return refused("value_range_refused");
  if (body?.code !== 0) return refused("api_refused");
  const { data } = body;
  if (data?.bvid !== BVID) return refused("source_refused");
  if (!Array.isArray(data.pages) || !integer(data.videos, 1, 65536) || data.pages.length !== data.videos
    || !data.pages.every((page, index) => page?.page === index + 1)) return refused("parts_refused");
  const first = data.pages[0];
  if (!integer(first.cid, 1, Number.MAX_SAFE_INTEGER) || data.cid !== first.cid) return refused("cid_refused");
  const identity = { bvid: BVID, cid: String(first.cid), partIndex: 1,
    partCount: data.pages.length, durationSeconds: first.duration };
  return validIdentity(identity) ? { outcome: "accepted", identity } : refused("duration_refused");
}

export function order6PublicViewRequestOptions(signal) {
  return { hostname: "api.bilibili.com", port: 443, method: "GET",
    path: `/x/web-interface/view?bvid=${BVID}`, agent: false, autoSelectFamily: false, signal,
    headers: { Accept: "application/json", "Accept-Encoding": "identity", "User-Agent": "navia-b5-preflight/1" },
  };
}

export function acceptsOrder6PublicViewHeaders(statusCode, headers) {
  return statusCode === 200 && (headers?.["content-encoding"] ?? "identity") === "identity"
    && text(headers?.["content-type"], /^application\/json(?:\s*;\s*charset\s*=\s*(?:utf-8|"utf-8"))?$/i);
}

function queryOrder6PublicView(signal) {
  return new Promise((resolve, reject) => {
    const refuse = () => reject(new Error("public view HTTP refused"));
    const req = httpsRequest(order6PublicViewRequestOptions(signal), res => {
      res.once("error", refuse);
      res.once("aborted", refuse);
      if (!acceptsOrder6PublicViewHeaders(res.statusCode, res.headers)) {
        refuse();
        res.destroy();
        return;
      }
      const chunks = [];
      let length = 0;
      res.on("data", chunk => {
        length += chunk.length;
        if (length > VIEW_RESPONSE_MAX) { refuse(); res.destroy(); }
        else chunks.push(chunk);
      });
      res.once("end", () => {
        if (res.complete && length <= VIEW_RESPONSE_MAX) resolve(Buffer.concat(chunks, length));
        else refuse();
      });
    });
    req.once("error", refuse);
    req.end();
  });
}

function verifyExtensionFiles(directory, pins, fixture = false) {
  const files = fs.readdirSync(directory, { recursive: true, withFileTypes: true });
  if (files.length > 1024) throw new Error();
  const expected = new Set(Object.keys(pins).filter(file => file.startsWith(`${path.relative(REPO, EXTENSION)}/`)));
  for (const entry of files) {
    const file = path.join(entry.parentPath, entry.name);
    if (!entry.isDirectory()) {
      const relative = path.relative(directory, file);
      const key = path.relative(REPO, path.join(EXTENSION, relative));
      if (!entry.isFile() || !expected.delete(key) || !text(pins[key], SHA)
        || (!(fixture && relative === "manifest.json") && hash(rawBound(file, 64 * 1024 * 1024)) !== pins[key])) {
        throw new Error();
      }
    }
  }
  if (expected.size !== 0) throw new Error();
}

function pinnedFixture(browserRoot, fixturePath, sourcePins) {
  if (path.dirname(fixturePath) !== browserRoot || !/^navia-b5-3-ext-[A-Za-z0-9]+$/.test(path.basename(fixturePath))
    || !privateDirectoryIdentity(fixturePath)) throw new Error();
  const stamp = () => {
    const stat = fs.lstatSync(fixturePath, { bigint: true });
    if (!stat.isDirectory() || stat.uid !== BigInt(process.getuid()) || (stat.mode & 0o7777n) !== 0o700n) throw new Error();
    return { device: String(stat.dev), inode: String(stat.ino) };
  };
  const identity = stamp();
  verifyExtensionFiles(EXTENSION, sourcePins);
  verifyExtensionFiles(fixturePath, sourcePins, true);
  const manifestBytes = rawBound(path.join(fixturePath, "manifest.json"), 64 * 1024);
  const manifest = parseStrictJson(manifestBytes);
  const baseManifest = parseStrictJson(rawBound(path.join(EXTENSION, "manifest.json"), 64 * 1024));
  const expected = { ...baseManifest, permissions: [...new Set([...baseManifest.permissions, "cookies"])],
    host_permissions: [...new Set([...baseManifest.host_permissions, ...baseManifest.optional_host_permissions])] };
  delete expected.optional_permissions;
  delete expected.optional_host_permissions;
  if (manifest.key !== undefined || !isDeepStrictEqual(baseManifest.optional_permissions, ["cookies"])
    || !isDeepStrictEqual(baseManifest.optional_host_permissions, ["https://*.bilibili.com/*"])
    || manifest.background?.service_worker !== "background.js" || !isDeepStrictEqual(manifest, expected)
    || !manifestBytes.equals(Buffer.from(JSON.stringify(expected, null, 2)))) throw new Error();
  const treeSha256 = executionTreeDigest({ productRoot: browserRoot, relative: path.basename(fixturePath) });
  if (!text(treeSha256, SHA) || !isDeepStrictEqual(stamp(), identity)) throw new Error();
  return { path: fixturePath, ...identity, treeSha256 };
}

function prepareQualificationFixture(browserRoot, real = false) {
  if (process.platform !== "linux" || (real ? process.ppid !== 1 : !loopbackOnly("self"))
    || !unprivileged("self")) throw new Error();
  const { sourcePins, planSha256 } = readQualificationPlan(real);
  if (real) {
    readRealOuterWitness();
    verifyRealAuthority(planSha256);
  }
  if (!isChildRoot(browserRoot)) throw new Error();
  verifyExtensionFiles(EXTENSION, sourcePins);
  const { fixturePath } = buildPregrantedFixture(EXTENSION, browserRoot);
  if (!isDeepStrictEqual(fs.readdirSync(browserRoot), [path.basename(fixturePath)])) throw new Error();
  return pinnedFixture(browserRoot, fixturePath, sourcePins);
}

function pinnedQualificationBrowserInputs(capsule) {
  const { browserRoot, sourcePins, fixture, wrapper } = capsule;
  if (!exact(fixture, ["path", "device", "inode", "treeSha256"])
    || !text(fixture.path, /^[\x20-\x7e]+$/) || !text(fixture.device, DECIMAL) || !text(fixture.inode, DECIMAL)
    || !text(fixture.treeSha256, SHA) || !exact(wrapper, ["device", "inode", "sha256"])
    || !text(wrapper.device, DECIMAL) || !text(wrapper.inode, DECIMAL) || !text(wrapper.sha256, SHA)
    || !isDeepStrictEqual(fs.readdirSync(browserRoot).sort(), ["chrome-exec", path.basename(fixture.path)].sort())
    || !isDeepStrictEqual(pinnedFixture(browserRoot, fixture.path, sourcePins), fixture)) throw new Error();
  const wrapperPath = path.join(browserRoot, "chrome-exec");
  const matches = () => {
    const stat = fs.lstatSync(wrapperPath, { bigint: true });
    return stat.isFile() && stat.nlink === 1n && stat.uid === BigInt(process.getuid())
      && (stat.mode & 0o7777n) === 0o700n && String(stat.dev) === wrapper.device && String(stat.ino) === wrapper.inode;
  };
  if (!matches() || hash(rawBound(wrapperPath, 8192)) !== wrapper.sha256 || !matches()) throw new Error();
  return { fixturePath: fixture.path, wrapperPath };
}

async function runQualification(capsule, real = false) {
  const launch = readCapsule(capsule, real);
  const { plan, keeper, listener, runtimeRoot, browserRoot, planPath, planSha256, outerWitness } = launch;
  const { fixturePath, wrapperPath } = pinnedQualificationBrowserInputs(launch);
  const browserTreeClosed = () => keeperTreeGone(keeper, real ? launch : null);
  const end = Date.parse(plan.deadlineUtc);
  const runtimeEnv = {
    PATH: "/usr/bin:/bin", HOME: browserRoot, TMPDIR: browserRoot, LC_ALL: "C",
    NAVIA_ORDER6_LOCAL_PLAN_PATH: planPath, NAVIA_ORDER6_LOCAL_PLAN_SHA256: planSha256,
    NAVIA_ORDER6_LOCAL_KEEPER_PID: String(keeper.pid), NAVIA_ORDER6_LOCAL_RUNTIME_ROOT: runtimeRoot,
    NAVIA_ORDER6_LOCAL_LISTENER_COOKIE: listener.netnsCookie, NAVIA_ORDER6_LOCAL_SOURCE_ROOT: REPO, ...outerWitness,
  };
  if (Buffer.byteLength(path.join(browserRoot, ".org.chromium.Chromium.XXXXXX", "SingletonSocket")) > 100
    || !fs.existsSync("/usr/bin/nsenter") || !fs.existsSync("/usr/bin/setpriv") || !browserTreeClosed()
    || !isCanonical(CHROMIUM) || fs.lstatSync(CHROMIUM).size !== CHROMIUM_BYTES
    || hash(fs.readFileSync(CHROMIUM)) !== CHROMIUM_SHA) throw new Error();
  const require = createRequire(path.join(REPO, "apps/chrome-extension/package.json"));
  if (require("playwright/package.json").version !== "1.60.0") throw new Error();
  const { chromium } = require("playwright");
  const buildSha256 = execFileSync(plan.pythonPath, ["-I", "-B", SUPERVISOR, real ? "--fingerprint-real" : "--fingerprint"], {
    env: runtimeEnv, stdio: ["ignore", "pipe", "ignore"], timeout: Math.min(5_000, Math.max(1, end - Date.now())),
    maxBuffer: 128, encoding: "ascii",
  }).trim();
  if (!text(buildSha256, SHA)) throw new Error();
  const id = [...hash(fixturePath).slice(0, 32)].map(n => String.fromCharCode(97 + Number.parseInt(n, 16))).join("");
  const profile = path.join(browserRoot, "profile");
  const controllerPlan = {
    runId: plan.runId, nonce: randomBytes(16).toString("hex"), buildSha256,
    taskId: `media_task_${randomBytes(16).toString("hex")}`, extensionId: id,
    deadlineEpochMs: end - 5_000, cleanupDeadlineEpochMs: end,
    identity: real ? null : SYNTHETIC_IDENTITY, allowPublicIdentityQuery: real,
  };
  const effects = Object.fromEntries(Object.keys(EFFECT_LIMITS).map(key => [key, 0]));
  let cookiePermit, readCookies, cookieMetadataMatches = false, publicIdentity, publicIdentityOutcome = null;
  if (real) {
    effects.cookieReadAttempts = 0;
    const environment = { [COOKIE_FILE_ENV]: process.env[REAL_COOKIE_ENV] };
    delete process.env[REAL_COOKIE_ENV];
    const binding = plan.cookieBinding;
    cookieMetadataMatches = checkPreviewCookieLaunchInput({ environment, binding }).ok;
    readCookies = createPreviewCookieInput({ environment, binding, mayRead: () => cookiePermit?.() === true,
      read(...args) {
        effects.cookieReadAttempts += 1;
        return fs.readSync(...args);
      },
    });
  }
  let handle, runtimeLaunch, page, session, browser, browserAttempted = false, startupClosed = false;
  let proof = false, sameRuntime = false, workspaceOutcome = null;
  let listenerOpen = true;
  const root = privateDirectoryIdentity(runtimeRoot);
  const channel = {
    get readable() { return runtimeLaunch?.channel.readable; },
    get writable() { return runtimeLaunch?.channel.writable; },
    close() {
      if (this.readable && !this.readable.destroyed) this.readable.destroy();
      return !runtimeLaunch?.child || this.readable?.destroyed === true;
    },
  };
  const resources = {
    root: runtimeRoot, rootIdentity: { device: String(root.dev), inode: String(root.ino) },
    listenerIdentity: { device: listener.device, inode: listener.inode }, parent: { pid: process.pid, start: start("self") },
    channel,
    runtime: {
      async start() {
        if (!browser || !checkBrowserTree(browser, keeper) || !listenerOpen) throw new Error();
        const env = real ? { ...runtimeEnv, NAVIA_ORDER6_REAL_BOOT_BINDING: JSON.stringify({
          nonce: controllerPlan.nonce, taskId: controllerPlan.taskId, buildSha256, extensionId: id,
          deadlineEpochMs: controllerPlan.deadlineEpochMs, identity: publicIdentity,
        }) } : runtimeEnv;
        effects.runtimeStarts += 1;
        runtimeLaunch = startOrder6Runtime({
          pythonPath: plan.pythonPath,
          args: [SUPERVISOR, real ? "--runtime-real" : "--runtime", String(browser.pid), browser.start, keeper.netns],
          env, listenerFd: listener.fd,
        });
        startupByChannel.set(channel, startupByChannel.get(runtimeLaunch.channel));
        fs.closeSync(listener.fd);
        listenerOpen = false;
        await runtimeLaunch.started;
      },
      async stop() {
        if (!runtimeLaunch?.child) return false;
        const result = await stopOwnedPreflightRuntime({
          child: runtimeLaunch.child, terminal: runtimeLaunch.terminal,
          timeoutMs: Math.min(4_000, Math.max(1, end - Date.now())),
        });
        return result.terminal.observed === true;
      },
    },
    browser: {
      async start(signal) {
        const env = { PATH: "/usr/bin:/bin", HOME: browserRoot, TMPDIR: browserRoot,
          XDG_CONFIG_HOME: browserRoot, XDG_CACHE_HOME: browserRoot, LC_ALL: "C",
          NAVIA_ORDER6_LOCAL_PLAN_PATH: planPath, NAVIA_ORDER6_LOCAL_PLAN_SHA256: planSha256, ...outerWitness };
        const resolved = resolveBrowserLaunchPlan({
          environment: { NAVIA_BROWSER_EXECUTABLE: wrapperPath }, chromium, repositoryRoot: REPO,
          profileDir: profile, extensionRoot: fixturePath, headless: true,
        });
        if (!resolved.ok || resolved.plan.transportClass !== "linux_playwright") throw new Error();
        resolved.plan.launchOptions.env = env;
        resolved.plan.launchOptions.args = [...resolved.plan.launchOptions.args, "--no-proxy-server"];
        resolved.plan.launchOptions.timeout = Math.max(1, controllerPlan.deadlineEpochMs - Date.now());
        browserAttempted = true;
        effects.browserStarts += 1;
        try {
          handle = await launchOwnedBrowser({ plan: resolved.plan, signal });
        } catch (error) {
          startupClosed = browserStartupCustodyClosed(browserStartupFailureFacts(error));
          throw error;
        }
        const selected = findOwnedChromeProcess({ profilePath: profile });
        if (!selected) throw new Error();
        browser = { pid: selected.pid, start: start(selected.pid) };
        const workerUrl = `chrome-extension://${id}/background.js`;
        const context = handle.nativeContext;
        const worker = context.serviceWorkers().find(item => item.url() === workerUrl)
          ?? await context.waitForEvent("serviceworker", {
            predicate: item => item.url() === workerUrl, timeout: Math.max(1, controllerPlan.deadlineEpochMs - Date.now()),
          });
        if (await worker.evaluate(() => chrome.runtime.id) !== id) throw new Error();
        proof = checkBrowserTree(browser, keeper) && keeperBound(keeper);
      },
      verifyIsolation() { return proof && checkBrowserTree(browser, keeper) && keeperBound(keeper); },
      async openTrustedWorkspace(url, signal) {
        const context = handle.nativeContext;
        const sessionRoute = qualificationSessionRoute(randomBytes(16).toString("hex"));
        const sink = { outcome: null, page: null, session: null };
        if (real) {
          cookiePermit = () => !signal.aborted && Date.now() < controllerPlan.deadlineEpochMs
            && runtimeLaunch.startupFacts().readyAccepted
            && proof && checkBrowserTree(browser, keeper) && keeperBound(keeper);
        }
        try {
          const result = await runOrder6WorkspaceStep({
            url, signal, context, proof, controllerPlan, sessionRoute, real,
            isolation: () => checkBrowserTree(browser, keeper),
            readCookies, permit: () => cookiePermit?.() === true,
            connectSession: connectQualificationPage,
            localCookie: { name: "SESSDATA", value: `navia-order6-local-fixture-${controllerPlan.nonce}`,
              domain: ".bilibili.com", path: "/", secure: true, httpOnly: true, sameSite: "Lax" },
            sink,
          });
          page = sink.page;
          session = sink.session;
          workspaceOutcome = result.outcome;
          return { url: result.url, runtimeInstanceId: result.runtimeInstanceId };
        } catch (error) {
          page = sink.page;
          session = sink.session;
          workspaceOutcome = sink.outcome;
          throw error;
        } finally {
          cookiePermit = null;
        }
      },
      async close() {
        if (!browserAttempted) return true;
        const closed = handle ? await handle.close() : null;
        return (closed?.ok === true || (!handle && startupClosed)) && browserTreeClosed();
      },
    },
    broker: {
      async issue(binding) {
        if (!session || !checkBrowserTree(browser, keeper)) throw new Error();
        sameRuntime = true;
        effects.brokerRequests += 1;
        return session.evaluate((value, taskId) => value.issue(taskId), binding.taskId);
      },
      async revokeIssued(id) {
        if (!session) return false;
        try { return await session.evaluate((value, leaseId) => value.revoke(leaseId), id); }
        finally { try { await session.evaluate(value => value.disconnect()); } catch { /* outer owners close */ } }
      },
    },
    effectFacts() { return { ...effects }; },
    recordClaimAttempt() { effects.privateClaims += 1; },
  };
  try {
    if (real && !cookieMetadataMatches) return realOutput("refused", "prerequisites", {
      ownedProcessesClosed: browserTreeClosed(), effects: { ...effects },
    });
    // This caller already checked the supervisor's durable debit. It does
    // not use the authored prerequisite or debit adapters of the offline path.
    const result = await runController(controllerPlan, {
      allocateOwned() { return resources; },
      ...(real ? { async queryPublicIdentity(bvid, signal) {
        if (bvid !== BVID || effects.publicIdentityRequests !== 0 || signal.aborted
          || Date.now() >= controllerPlan.deadlineEpochMs) throw new Error();
        publicIdentityOutcome = "http_refused";
        effects.publicIdentityRequests += 1;
        const body = await queryOrder6PublicView(signal);
        ({ outcome: publicIdentityOutcome, identity: publicIdentity } = classifyOrder6PublicViewIdentity(body));
        if (!publicIdentity) throw new Error();
        return publicIdentity;
      } } : {}),
    }, null, real ? "preadmitted-real" : "preadmitted-qualification");
    if (runtimeLaunch?.startupFacts().terminal.observed && Date.now() < end) {
      // Do not spend cleanup time waiting for an evidence-only descriptor.
      const drain = deadline(Math.min(end, Date.now() + 100));
      try { await within(drain.signal, () => runtimeLaunch.startupEnded); } catch { /* Evidence remains unknown. */ }
      finally { drain.close(); }
    }
    const runtimeStartup = runtimeLaunch?.startupFacts() ?? null;
    const closed = result.cleanup.rootReleaseProved === true && browserTreeClosed();
    if (real) {
      const lookupRefused = result.phase === "identity" && !browserAttempted && runtimeLaunch === undefined;
      const processesClosed = closed || (lookupRefused && browserTreeClosed());
      const observed = result.status === "closed" && closed && proof && sameRuntime
        && runtimeStartup?.readyAccepted === true && runtimeStartup.terminal.observed === true;
      return realOutput(observed ? "closed" : processesClosed ? "refused" : "cleanup_unproved", result.phase, {
        ownedProcessesClosed: processesClosed, browserIsolationProved: proof, brokerRuntimeBound: sameRuntime,
        runtimeResult: result.runtimeResult, effects: { ...effects },
        runtimeStartup, publicIdentityOutcome, workspaceOutcome, observedRequests: result.observedRequests,
      });
    }
    const qualified = result.status === "closed" && closed && proof && sameRuntime
      && result.runtimeResult?.phase === "fixture_consumed" && result.cleanup.lease !== "unknown"
      && runtimeStartup?.readyAccepted === true && runtimeStartup.childCode === "ready_sent"
      && runtimeStartup.terminal.observed === true;
    return qualificationOutput(qualified ? "qualified" : closed ? "refused" : "cleanup_unproved", result.phase, {
      ownedProcessesClosed: closed, browserIsolationProved: proof, brokerRuntimeBound: sameRuntime,
      runtimeResult: result.runtimeResult, effects: result.effects, runtimeStartup,
    });
  } finally {
    if (listenerOpen) fs.closeSync(listener.fd);
  }
}

if (process.argv[1] === SCRIPT && ["--prepare-local-qualification-fixture", "--prepare-real-transport-fixture"]
  .includes(process.argv[2]) && process.argv.length === 4) {
  try {
    const output = JSON.stringify(prepareQualificationFixture(process.argv[3], process.argv[2] === "--prepare-real-transport-fixture"));
    if (!/^[\x20-\x7e]+$/.test(output)) throw new Error();
    process.stdout.write(`${output}\n`);
  } catch {
    process.exitCode = 1;
  }
} else if (process.argv[1] === SCRIPT && process.argv.length === 3
  && ["--local-qualification-worker", "--real-transport-worker"].includes(process.argv[2])) {
  const real = process.argv[2] === "--real-transport-worker";
  let output;
  try {
    const frames = orderedFrames(process.stdin, 4092);
    const signal = AbortSignal.timeout(5_000);
    const launch = await frames.read(signal);
    if (!(await frames.eof(signal))) throw new Error();
    output = await runQualification(launch, real);
  } catch {
    output = (real ? realOutput : qualificationOutput)("refused", "prerequisites");
  }
  process.stdout.write(`${JSON.stringify(output)}\n`);
  process.exitCode = output.status === (real ? "closed" : "qualified") ? 0 : 1;
}
