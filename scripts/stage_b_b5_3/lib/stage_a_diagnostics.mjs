// The STAGE A stable-code and diagnostic mapping.
//
// ONE owner for the harness codes of the Stage A phases and for the
// privacy-safe observations of a Stage A attempt.
//
// A code is a stable enum, never a prose sentence. The prose is DERIVED from
// the constants, so it can never drift from the budget that produced it. The
// observations carry COUNTS, ENUMS and BOOLEANS only: never a response
// body, a text, a Cookie, a path, a token or a Provider identity.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/** The stable internal codes of the Stage A failures. */
export const STAGE_A_CODE = Object.freeze({
  AUTHORITY_TIMEOUT: "B6_STAGE_A_AUTHORITY_TIMEOUT",
  AUTHORITY_BLOCKED: "B6_STAGE_A_AUTHORITY_BLOCKED",
  AUTHORITY_UNEXPECTED: "B6_STAGE_A_AUTHORITY_UNEXPECTED",
  OUTLINE_CREATE_FAILED: "B6_STAGE_A_OUTLINE_CREATE_FAILED",
  MEDIA_TASK_TIMEOUT: "B6_STAGE_A_MEDIA_TASK_TIMEOUT",
  // GC-B6T: the terminal codes of a PROVED product outcome. They are
  // allowlisted and they never replace the frozen authority budget: they
  // stop the source EARLY.
  PRODUCT_DENIED: "B6_STAGE_A_PRODUCT_DENIED",
  PRODUCT_FAILED: "B6_STAGE_A_PRODUCT_FAILED",
  MEDIA_TASK_BLOCKED: "B6_STAGE_A_MEDIA_TASK_BLOCKED",
});

/** The Stage A budgets of the harness. They are a RUNNER budget. */
export const STAGE_A_BUDGETS = Object.freeze({
  authorityDeadlineMs: 5 * 60_000,
  mediaTaskDeadlineMs: 20 * 60_000,
});

/** The frozen authority states of the product. */
export const AUTHORITY_PENDING_STATES = Object.freeze(["active", "published"]);

/** The frozen blocked authority states of the product. */
export const AUTHORITY_BLOCKED_STATES = Object.freeze(["cancelled", "failed"]);

/** The frozen terminal media-task states. */
export const MEDIA_TASK_TERMINAL_STATES = Object.freeze(["ready", "degraded"]);

/** The frozen blocked media-task states. */
export const MEDIA_TASK_BLOCKED_STATES = Object.freeze(["cancelled", "failed"]);

/** The elapsed-time bucket of a Stage A attempt. */
export function elapsedBucket(milliseconds) {
  const elapsed = Math.max(0, Number(milliseconds ?? 0));
  if (elapsed < 60_000) return "under-1m";
  if (elapsed <= 5 * 60_000) return "1m-5m";
  if (elapsed <= 20 * 60_000) return "5m-20m";
  return "over-20m";
}

/** The HTTP status class of a response. The status itself is not recorded. */
export function statusClass(status) {
  if (typeof status !== "number" || !Number.isFinite(status)) return "absent";
  if (status >= 500) return "5xx";
  if (status >= 400) return "4xx";
  if (status >= 300) return "3xx";
  if (status >= 200) return "2xx";
  return "other";
}

/** The state class of an authority or a media-task row. */
export function stateClass(state, { pending = AUTHORITY_PENDING_STATES, blocked = AUTHORITY_BLOCKED_STATES } = {}) {
  const value = String(state ?? "");
  if (!value) return "absent";
  if (pending.includes(value)) return "pending";
  if (blocked.includes(value)) return "blocked";
  return "other";
}

/**
 * The exact source-identity match.
 *
 * The identity is compared by its PARSED components: the namespace, the
 * adapter and the bvid. A foreign identity that merely CONTAINS the bvid
 * (as a substring of another id, or with another adapter) is NEVER a match.
 */
export function matchesFrozenIdentity(identity, { bvid, portalId = "bilibili" } = {}) {
  const parts = String(identity ?? "").split(":");
  if (parts.length < 4) return false;
  if (parts[0] !== "portal") return false;
  if (parts[1] !== portalId) return false;
  return parts[2] === String(bvid ?? "");
}

/** The DERIVED timeout text. It can never disagree with the constant. */
export function timeoutText(deadlineMs) {
  const minutes = Number(deadlineMs ?? 0) / 60000;
  return `${Number.isInteger(minutes) ? minutes : minutes.toFixed(1)} minutes`;
}

/**
 * The EXACT key set of a Stage A diagnostic.
 *
 * The diagnostic is a TYPED record: a missing key and an extra key are both
 * defects, so the finalizer, the source rows and the public package can
 * validate it and fail closed.
 */
/**
 * The shared contract of the product observation.
 *
 * GC-B6T: the product owner and the acceptance harness read the SAME
 * document, so the exact key set and the allowlisted enums can never drift
 * apart.
 */
const STAGE_A_CONTRACT_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../apps/chrome-extension/src/modules/media_companion/session/stageAObservationContract.json",
);

function readStageAContract() {
  try {
    const parsed = JSON.parse(fs.readFileSync(STAGE_A_CONTRACT_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.keys)) return null;
    return parsed;
  } catch {
    return null;
  }
}

const STAGE_A_CONTRACT = readStageAContract();

/** The allowlisted product phases of the observation. */
export const STAGE_A_PRODUCT_PHASE = Object.freeze(STAGE_A_CONTRACT ? [...STAGE_A_CONTRACT.phases] : []);

/** The allowlisted product failure codes of the observation. */
export const STAGE_A_PRODUCT_FAILURE_CODE = Object.freeze(STAGE_A_CONTRACT ? [...STAGE_A_CONTRACT.failureCodes] : []);

/** The state of the observed product observation. */
export const STAGE_A_OBSERVATION_STATE = Object.freeze(["absent", "valid", "invalid"]);

export const STAGE_A_DIAGNOSTIC_KEYS = Object.freeze([
  "code",
  "phase",
  "controlState",
  "permissionState",
  "policyState",
  "capabilityState",
  "runtimeState",
  "credentialState",
  "contextState",
  "acquisitionState",
  "resolveStatusClass",
  "authorityPollCount",
  "authorityRowCount",
  "exactIdentityMatchCount",
  "authorityStateClass",
  "mediaTaskPollCount",
  "mediaTaskRowCount",
  "mediaTaskStateClass",
  "elapsedBucket",
  // GC-B6T: the PRODUCT observation facts.
  "productPhase",
  "productFailureCode",
  "observationState",
]);

/** The allowlisted control states. A click is NOT a permission. */
export const STAGE_A_CONTROL_STATE = Object.freeze([
  "not-reached",
  "reached",
  "clicked",
  "click-failed",
  "implicit",
]);

/** The allowlisted permission states. */
export const STAGE_A_PERMISSION_STATE = Object.freeze(["unknown", "granted", "denied"]);

/** The allowlisted policy states of the product. */
export const STAGE_A_POLICY_STATE = Object.freeze([
  "absent",
  "not_granted",
  "granted",
  "denied",
  "revoked",
]);

/** The allowlisted capability states of the product. */
export const STAGE_A_CAPABILITY_STATE = Object.freeze([
  "absent",
  "permission_required",
  "permission_denied",
  "unavailable",
  "available",
  "revoked",
  "unknown",
]);

/** The allowlisted Runtime states of the product. */
export const STAGE_A_RUNTIME_STATE = Object.freeze([
  "absent",
  "connecting",
  "connected",
  "authentication_required",
  "offline",
]);

/** The allowlisted credential and lease states of the product. */
export const STAGE_A_CREDENTIAL_STATE = Object.freeze([
  "absent",
  "idle",
  "establishing",
  "ready",
  "failed",
]);

/** The allowlisted page-context states. */
export const STAGE_A_CONTEXT_STATE = Object.freeze(["absent", "collected", "unavailable"]);

/** The allowlisted acquisition states of the product. */
export const STAGE_A_ACQUISITION_STATE = Object.freeze([
  "absent",
  "idle",
  "starting",
  "attached",
  "published",
  "input_acquired",
  "transcribing",
  "succeeded",
  "awaiting_capture",
  "blocked",
  "failed",
]);

/** The allowlisted authority and media-task state classes. */
export const STAGE_A_STATE_CLASS = Object.freeze(["absent", "pending", "blocked", "other"]);

/** The allowlisted HTTP status classes. */
export const STAGE_A_STATUS_CLASS = Object.freeze(["absent", "2xx", "3xx", "4xx", "5xx", "other"]);

/**
 * The permission state of the product.
 *
 * The permission is GRANTED only when the product itself reports both the
 * named and the host permission as granted. A click is NEVER a grant.
 */
export function derivePermissionState({ namedPermissionGranted, hostPermissionGranted } = {}) {
  if (namedPermissionGranted === true && hostPermissionGranted === true) return "granted";
  if (namedPermissionGranted === false || hostPermissionGranted === false) return "denied";
  return "unknown";
}

/**
 * The policy state of the product.
 *
 * The product's own consent policy is the only authority: the harness never
 * infers a grant.
 */
export function derivePolicyState(policyStatus) {
  const value = String(policyStatus ?? "");
  return STAGE_A_POLICY_STATE.includes(value) ? value : "absent";
}

/**
 * The capability state of the product.
 */
export function deriveCapabilityState(capabilityStatus) {
  const value = String(capabilityStatus ?? "");
  return STAGE_A_CAPABILITY_STATE.includes(value) ? value : "absent";
}

/**
 * The page-context state.
 *
 * The product reports a STABLE failure code when it could not collect the
 * current page context. The harness never inspects the context itself.
 */
export function deriveContextState(contextErrorCode, acquisitionState = "absent") {
  const code = String(contextErrorCode ?? "");
  if (code === "V3_MEDIA_PAGE_CONTEXT_UNAVAILABLE") return "unavailable";
  if (["starting", "attached", "published", "input_acquired", "transcribing", "succeeded"].includes(String(acquisitionState ?? ""))) {
    return "collected";
  }
  return "absent";
}

/**
 * The Runtime state of the product.
 */
export function deriveRuntimeState(runtimeStatus) {
  const value = String(runtimeStatus ?? "");
  return STAGE_A_RUNTIME_STATE.includes(value) ? value : "absent";
}

/**
 * The credential and lease state of the product.
 */
export function deriveCredentialState(credentialState) {
  const value = String(credentialState ?? "");
  return STAGE_A_CREDENTIAL_STATE.includes(value) ? value : "absent";
}

/**
 * The acquisition state of the product.
 */
export function deriveAcquisitionState(acquisitionState) {
  const value = String(acquisitionState ?? "");
  return STAGE_A_ACQUISITION_STATE.includes(value) ? value : "absent";
}

/**
 * A fresh, privacy-safe Stage A observation.
 *
 * The observation carries COUNTS, BOOLEANS and allowlisted ENUMS only: never
 * a response body, a title, a URL, a BVID-derived string, a Cookie, a token, a
 * Provider identity or a path.
 */
export function newStageADiagnostic({
  controlState = "not-reached",
  permissionState = "unknown",
} = {}) {
  return {
    code: null,
    phase: null,
    controlState,
    permissionState,
    policyState: "absent",
    capabilityState: "absent",
    runtimeState: "absent",
    credentialState: "absent",
    contextState: "absent",
    acquisitionState: "absent",
    resolveStatusClass: "absent",
    authorityPollCount: 0,
    authorityRowCount: 0,
    exactIdentityMatchCount: 0,
    authorityStateClass: "absent",
    mediaTaskPollCount: 0,
    mediaTaskRowCount: 0,
    mediaTaskStateClass: "absent",
    elapsedBucket: "under-1m",
    // GC-B6T: the PRODUCT observation facts. They are absent until the
    // product publishes an exact observation.
    productPhase: null,
    productFailureCode: null,
    observationState: "absent",
  };
}

/**
 * The EXACT validation of a Stage A diagnostic.
 *
 * A missing key, an extra key, an unknown enum value or a non-count value is
 * a defect: the projection fails closed instead of publishing a partial or
 * an invented fact.
 *
 * @returns {{ok: boolean, codes: string[]}}
 */
export function validateStageADiagnostic(value) {
  const codes = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, codes: ["the stage a diagnostic is absent or malformed"] };
  }
  const actual = Object.keys(value).sort();
  const expected = [...STAGE_A_DIAGNOSTIC_KEYS].sort();
  if (actual.length !== expected.length || !actual.every((key, index) => key === expected[index])) {
    codes.push("the stage a diagnostic does not carry the exact key set");
    return { ok: false, codes };
  }
  const enums = {
    controlState: STAGE_A_CONTROL_STATE,
    permissionState: STAGE_A_PERMISSION_STATE,
    policyState: STAGE_A_POLICY_STATE,
    capabilityState: STAGE_A_CAPABILITY_STATE,
    runtimeState: STAGE_A_RUNTIME_STATE,
    credentialState: STAGE_A_CREDENTIAL_STATE,
    contextState: STAGE_A_CONTEXT_STATE,
    acquisitionState: STAGE_A_ACQUISITION_STATE,
    resolveStatusClass: STAGE_A_STATUS_CLASS,
    authorityStateClass: STAGE_A_STATE_CLASS,
    mediaTaskStateClass: STAGE_A_STATE_CLASS,
    productPhase: [...STAGE_A_PRODUCT_PHASE, null],
    productFailureCode: [...STAGE_A_PRODUCT_FAILURE_CODE, null],
    observationState: STAGE_A_OBSERVATION_STATE,
  };
  for (const [key, allowed] of Object.entries(enums)) {
    if (!allowed.includes(value[key])) {
      codes.push(`the stage a diagnostic carries an unknown ${key}`);
    }
  }
  for (const key of [
    "authorityPollCount",
    "authorityRowCount",
    "exactIdentityMatchCount",
    "mediaTaskPollCount",
    "mediaTaskRowCount",
  ]) {
    if (!Number.isInteger(value[key]) || value[key] < 0) {
      codes.push(`the stage a diagnostic carries an invalid ${key}`);
    }
  }
  if (value.code !== null && typeof value.code !== "string") {
    codes.push("the stage a diagnostic carries an invalid code");
  }
  if (value.phase !== null && typeof value.phase !== "string") {
    codes.push("the stage a diagnostic carries an invalid phase");
  }
  if (typeof value.elapsedBucket !== "string" || value.elapsedBucket.trim() === "") {
    codes.push("the stage a diagnostic carries an invalid elapsed bucket");
  }
  return { ok: codes.length === 0, codes };
}

/**
 * The cleanup duration bucket.
 *
 * The bucket is an ENUM: no path, no argv, no stderr and no process name
 * ever enters the projection.
 */
export function cleanupDurationBucket(milliseconds) {
  const elapsed = Number(milliseconds ?? 0);
  if (!Number.isFinite(elapsed) || elapsed < 0) return "unknown";
  if (elapsed < 1_000) return "under-1s";
  if (elapsed < 10_000) return "1s-10s";
  if (elapsed < 60_000) return "10s-1m";
  if (elapsed < 300_000) return "1m-5m";
  return "over-5m";
}

/** The allowlisted cleanup duration buckets. */
export const CLEANUP_DURATION_BUCKETS = Object.freeze([
  "unknown",
  "under-1s",
  "1s-10s",
  "10s-1m",
  "1m-5m",
  "over-5m",
]);

/** The EXACT key set of the cleanup phase buckets. */
export const CLEANUP_PHASE_KEYS = Object.freeze([
  "chrome",
  "runtime",
  "sourceScratch",
  "batchScratch",
]);

/**
 * The EXACT validation of the cleanup phase buckets.
 */
export function validateCleanupPhases(value) {
  const codes = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, codes: ["the cleanup phases are absent or malformed"] };
  }
  const actual = Object.keys(value).sort();
  const expected = [...CLEANUP_PHASE_KEYS].sort();
  if (actual.length !== expected.length || !actual.every((key, index) => key === expected[index])) {
    codes.push("the cleanup phases do not carry the exact key set");
    return { ok: false, codes };
  }
  for (const key of CLEANUP_PHASE_KEYS) {
    if (!CLEANUP_DURATION_BUCKETS.includes(value[key])) {
      codes.push(`the cleanup phase ${key} carries an unknown bucket`);
    }
  }
  return { ok: codes.length === 0, codes };
}
