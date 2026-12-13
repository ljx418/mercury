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

export function classifyPreviewMediaTask(row, expectedTaskId) {
  if (typeof expectedTaskId !== "string" || !expectedTaskId || row?.task_id !== expectedTaskId
      || !["blocked", ...MEDIA_TASK_BLOCKED_STATES].includes(row.state)) return null;
  const reason = row.state === "cancelled" && row.terminal_failure_code === "TASK_CANCELLED" ? "cancelled"
    : row.state === "failed" && row.terminal_failure_code === "TASK_RECOVERY_UNCERTAIN" ? "recovery_uncertain" : "unknown";
  return { state: row.state, reason };
}

export function validatePreviewMediaTaskTerminal(value) {
  const ok = value && typeof value === "object" && !Array.isArray(value)
    && Object.keys(value).sort().join(",") === "reason,state"
    && ["blocked", "failed", "cancelled"].includes(value.state)
    && (value.reason === "unknown" || value.state === "failed" && value.reason === "recovery_uncertain"
      || value.state === "cancelled" && value.reason === "cancelled");
  return { ok: Boolean(ok) };
}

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
  "permissionFieldDiagnostics",
]);

export const STAGE_A_PERMISSION_DIAGNOSTIC_FIELDS = Object.freeze([
  "permissionNamed",
  "permissionHost",
]);
export const STAGE_A_PERMISSION_DIAGNOSTIC_OUTCOMES = Object.freeze([
  "match",
  "mismatch",
  "unavailable",
]);

function parsePermissionDomValue(value) {
  if (value === null || value === undefined || value === "" || value === "absent") {
    return { state: "unavailable", value: null };
  }
  if (value === "true") return { state: "valid", value: true };
  if (value === "false") return { state: "valid", value: false };
  return { state: "malformed", value: null };
}

function comparePermissionField(field, domValue, typedValue) {
  const dom = parsePermissionDomValue(domValue);
  if (dom.state === "malformed") return { field, outcome: "mismatch" };
  if (typeof typedValue !== "boolean") return { field, outcome: "unavailable" };
  if (dom.state !== "valid") return { field, outcome: "unavailable" };
  return { field, outcome: dom.value === typedValue ? "match" : "mismatch" };
}

/** Compare same-snapshot DOM attributes with the validated typed product observation. */
export function derivePermissionObservation({ domPermissionNamed, domPermissionHost, observation } = {}) {
  const permissionFieldDiagnostics = [
    comparePermissionField("permissionNamed", domPermissionNamed, observation?.permissionNamed),
    comparePermissionField("permissionHost", domPermissionHost, observation?.permissionHost),
  ];
  const comparable = permissionFieldDiagnostics.every((fact) => fact.outcome === "match");
  return {
    permissionFieldDiagnostics,
    permissionState: comparable ? derivePermissionState({
      namedPermissionGranted: observation.permissionNamed,
      hostPermissionGranted: observation.permissionHost,
    }) : "unknown",
  };
}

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

const unavailableBlockedAcquisition = () => ({
  httpStatus: null, identityMatched: false, state: "unavailable", failureCode: null,
});
const additionalAcquisitionStatesV2 = Object.freeze([
  "cancelled", "created", "acquiring", "capturing", "cleaning", "degraded",
]);

/** Read the already-blocked authority's task; this observation never grants work. */
export async function observeBlockedAcquisition({ taskId, sourceIdentity, bvid, read, signal, version = 1 }) {
  const result = unavailableBlockedAcquisition();
  if (!/^media_task_[0-9a-f]{32}$/.test(taskId ?? "")
      || typeof sourceIdentity !== "string" || typeof bvid !== "string"
      || !matchesFrozenIdentity(sourceIdentity, { bvid }) || signal?.aborted) return result;
  try {
    const response = await read(taskId, signal);
    if (Number.isInteger(response.status) && response.status >= 100 && response.status <= 599) {
      result.httpStatus = response.status;
    }
    if (response.status !== 200 || signal?.aborted) return result;
    const body = await response.json();
    const task = body?.data?.task;
    if (signal?.aborted || task?.schemaVersion !== "media-acquisition-task/v1"
        || task.taskId !== taskId || task.sourceIdentity !== sourceIdentity) return result;
    if (version === 2 && (typeof task.state !== "string" || !task.state
        || (task.failureCode != null && typeof task.failureCode !== "string"))) return result;
    const knownState = STAGE_A_ACQUISITION_STATE.includes(task.state)
      || (version === 2 && additionalAcquisitionStatesV2.includes(task.state));
    return { ...result, identityMatched: true,
      state: knownState ? task.state : "unknown",
      failureCode: task.failureCode == null ? null
        : STAGE_A_PRODUCT_FAILURE_CODE.includes(task.failureCode) ? task.failureCode : "unknown" };
  } catch {
    return result;
  }
}

/**
 * The NEGATIVE-ONLY acquisition observation of an EARLY authority outcome.
 *
 * An early authority outcome never created a media task, so the NORMAL
 * machine identity does not exist and the public machine row is refused. This
 * observation preserves the structural facts of that refusal WITHOUT ever
 * becoming a machine row: it is never a source qualification, never a proof
 * and never a PASS.
 *
 * It carries an allowlisted ENUM, a STATUS CLASS and a BOOLEAN only: never a
 * task identity, a source identity, a digest of either, a response body, a
 * title, a URL, a Cookie, a token, a Provider identity or a path.
 */
export const NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA =
  "navia-b6-negative-authority-acquisition-observation/v1";
export const NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA_V2 =
  "navia-b6-negative-authority-acquisition-observation/v2";
export const NEGATIVE_AUTHORITY_ACQUISITION_CLASS = "negative_authority_acquisition";

/**
 * The allowlisted NON-POSITIVE acquisition states of a negative observation.
 *
 * A state that reports acquired or progressing content is NOT a negative
 * observation, so the projection refuses it instead of publishing it. This is
 * a structural guard, not an assumption about any particular inner cause.
 */
export const NEGATIVE_AUTHORITY_ACQUISITION_STATE = Object.freeze([
  "absent",
  "idle",
  "blocked",
  "failed",
  "unknown",
  "unavailable",
]);

/** The allowlisted failure codes of a negative observation. */
export const NEGATIVE_AUTHORITY_ACQUISITION_FAILURE_CODE = Object.freeze([
  ...STAGE_A_PRODUCT_FAILURE_CODE,
  "unknown",
]);

/**
 * The ONE state of an UNMATCHED identity.
 *
 * `observeBlockedAcquisition` returns its literal initial result on EVERY
 * path that did not match the frozen identity — a malformed task id, a
 * foreign source identity, an aborted signal, a non-200 read, a schema or
 * binding mismatch and a thrown read all return the same object — so an
 * unmatched identity can never carry a known state or a known cause.
 */
export const NEGATIVE_AUTHORITY_ACQUISITION_UNMATCHED_STATE = "unavailable";

/**
 * The states a MATCHED identity can really carry.
 *
 * The matched path is reached only after an exact HTTP 200 and only after
 * the exact schema, task id and source identity were confirmed, and it maps
 * an unallowlisted product state to the literal "unknown". It can therefore
 * never report the unavailable state of the unmatched path.
 */
export const NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATE = Object.freeze(
  NEGATIVE_AUTHORITY_ACQUISITION_STATE.filter(
    (state) => state === "unknown" || STAGE_A_ACQUISITION_STATE.includes(state),
  ),
);

/**
 * The ONE status class of a MATCHED identity.
 *
 * The producer records the raw status only when it is an integer in
 * 100..599, and it returns the matched observation only when that status is
 * exactly 200. A matched identity therefore never carries an alternate raw
 * status, and a known state is never reported under one.
 */
export const NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATUS_CLASS = "2xx";

/**
 * The cross-field implications of the REAL `observeBlockedAcquisition`
 * producer.
 *
 * They are enforced by the projection AND by the validation of an already
 * projected row, so neither a foreign observation nor a hand-built record can
 * claim a combination the producer cannot produce.
 *
 * @returns {string[]} the defect codes; empty when the facts are consistent.
 */
export function negativeAuthorityAcquisitionConsistencyCodes({
  identityMatched, state, failureCode, statusClass: statusClassValue,
} = {}) {
  const codes = [];
  if (identityMatched === false) {
    if (state !== NEGATIVE_AUTHORITY_ACQUISITION_UNMATCHED_STATE) {
      codes.push("the negative acquisition observation carries a known state for an unmatched identity");
    }
    if (failureCode !== null) {
      codes.push("the negative acquisition observation carries a known failure code for an unmatched identity");
    }
    return codes;
  }
  if (identityMatched === true) {
    if (state === NEGATIVE_AUTHORITY_ACQUISITION_UNMATCHED_STATE) {
      codes.push("the negative acquisition observation carries the unavailable state for a matched identity");
    }
    if (statusClassValue !== NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATUS_CLASS) {
      codes.push("the negative acquisition observation carries a non-success status class for a matched identity");
    }
  }
  return codes;
}

/** The EXACT key set of a negative acquisition observation. */
export const NEGATIVE_AUTHORITY_ACQUISITION_KEYS = Object.freeze([
  "schemaVersion",
  "observationClass",
  "taskIdentityBound",
  "sourceQualified",
  "identityMatched",
  "acquisitionState",
  "acquisitionFailureCode",
  "observationStatusClass",
]);

/**
 * Project the structural diagnostic of `observeBlockedAcquisition` into the
 * NEGATIVE-ONLY public observation.
 *
 * The projection is PURE and it fails closed: a malformed input, a positive
 * acquisition state and a non-allowlisted failure code are all refused.
 *
 * @returns {object|null} the exact observation, or null when it cannot be one.
 */
export function projectNegativeAuthorityAcquisitionObservation(value) {
  return projectNegativeAcquisition(value, NEGATIVE_AUTHORITY_ACQUISITION_STATE);
}

function projectNegativeAcquisition(value, allowedStates) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  if (typeof value.identityMatched !== "boolean") return null;
  if (!allowedStates.includes(value.state)) return null;
  const failureCode = value.failureCode ?? null;
  if (failureCode !== null && !NEGATIVE_AUTHORITY_ACQUISITION_FAILURE_CODE.includes(failureCode)) return null;
  const observationStatusClass = statusClass(value.httpStatus);
  // The projection refuses every combination the real producer cannot
  // produce, instead of publishing a partially invented fact.
  if (negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: value.identityMatched, state: value.state, failureCode, statusClass: observationStatusClass,
  }).length !== 0) return null;
  return {
    schemaVersion: NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA,
    observationClass: NEGATIVE_AUTHORITY_ACQUISITION_CLASS,
    // The two LITERAL negatives. They are not read from the input: an
    // observation that could ever read as bound or qualified is not one.
    taskIdentityBound: false,
    sourceQualified: false,
    identityMatched: value.identityMatched,
    acquisitionState: value.state,
    acquisitionFailureCode: failureCode,
    // The status CLASS only: the raw HTTP status is never published.
    observationStatusClass,
  };
}

const negativeAcquisitionStatesV2 = Object.freeze([...NEGATIVE_AUTHORITY_ACQUISITION_STATE, "cancelled"]);

export function matchesBlockedAuthoritySourceIdentity(identity, { bvid, portalId }) {
  if (typeof identity !== "string") return false;
  const parts = identity.split(":");
  return parts.length === 5 && parts[3] !== "" && parts[4] !== ""
    && matchesFrozenIdentity(identity, { bvid, portalId });
}

/** Keep the selected authority row's state independent of the optional GET. */
export function projectBlockedAuthorityObservation({ authorityResult, acquisition, bvid, portalId }) {
  let authorityState;
  if (authorityResult?.phase === "authority-blocked") {
    if (!AUTHORITY_BLOCKED_STATES.includes(authorityResult.state)
        || typeof authorityResult.taskId !== "string" || !/^media_task_[0-9a-f]{32}$/.test(authorityResult.taskId)
        || typeof bvid !== "string" || !bvid
        || !matchesBlockedAuthoritySourceIdentity(authorityResult.sourceIdentity, { bvid, portalId })) return null;
    authorityState = authorityResult.state;
  } else if (authorityResult?.phase === "authority-blocked-response") {
    if (authorityResult.state != null || authorityResult.taskId != null
        || authorityResult.sourceIdentity != null || acquisition != null) return null;
    authorityState = "unknown";
  } else {
    return null;
  }
  const read = acquisition ?? unavailableBlockedAcquisition();
  if (typeof read !== "object" || Array.isArray(read)
      || Object.keys(read).sort().join(",") !== "failureCode,httpStatus,identityMatched,state"
      || (read.httpStatus !== null && (!Number.isInteger(read.httpStatus) || read.httpStatus < 100 || read.httpStatus > 599))
      || (read.identityMatched === true && read.httpStatus !== 200)
      || (read.failureCode !== null && !NEGATIVE_AUTHORITY_ACQUISITION_FAILURE_CODE.includes(read.failureCode))) return null;
  const projected = projectNegativeAcquisition(read, negativeAcquisitionStatesV2);
  return projected ? { ...projected, schemaVersion: NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA_V2, authorityState } : null;
}

/**
 * The EXACT validation of a negative acquisition observation.
 *
 * A missing key, an extra key, an unknown enum value, a non-boolean and any
 * attempt to carry a bound identity or a qualification are defects: the
 * projection fails closed instead of publishing a partial or an invented fact.
 *
 * @returns {{ok: boolean, codes: string[]}}
 */
export function validateNegativeAuthorityAcquisitionObservation(value) {
  const codes = [];
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return { ok: false, codes: ["the negative acquisition observation is absent or malformed"] };
  }
  const actual = Object.keys(value).sort();
  const version2 = value.schemaVersion === NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA_V2;
  const expected = [...NEGATIVE_AUTHORITY_ACQUISITION_KEYS, ...(version2 ? ["authorityState"] : [])].sort();
  if (actual.length !== expected.length || !actual.every((key, index) => key === expected[index])) {
    return { ok: false, codes: ["the negative acquisition observation does not carry the exact key set"] };
  }
  if ((!version2 && value.schemaVersion !== NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA)
      || value.observationClass !== NEGATIVE_AUTHORITY_ACQUISITION_CLASS) {
    codes.push("the negative acquisition observation carries an unknown schema or class");
  }
  // The observation is NEGATIVE by construction and by validation: it can
  // never be read as a bound identity, a source qualification or a PASS.
  if (value.taskIdentityBound !== false || value.sourceQualified !== false) {
    codes.push("the negative acquisition observation claims a bound identity or a qualification");
  }
  if (typeof value.identityMatched !== "boolean") {
    codes.push("the negative acquisition observation carries an invalid identity match");
  }
  if (!(version2 ? negativeAcquisitionStatesV2 : NEGATIVE_AUTHORITY_ACQUISITION_STATE).includes(value.acquisitionState)) {
    codes.push("the negative acquisition observation carries an unknown acquisition state");
  }
  if (value.acquisitionFailureCode !== null
      && !NEGATIVE_AUTHORITY_ACQUISITION_FAILURE_CODE.includes(value.acquisitionFailureCode)) {
    codes.push("the negative acquisition observation carries an unknown acquisition failure code");
  }
  if (!STAGE_A_STATUS_CLASS.includes(value.observationStatusClass)) {
    codes.push("the negative acquisition observation carries an unknown status class");
  }
  if (version2 && !AUTHORITY_BLOCKED_STATES.includes(value.authorityState)
      && !(value.authorityState === "unknown" && value.identityMatched === false
        && value.observationStatusClass === "absent")) {
    codes.push("the negative acquisition observation carries an invalid authority row state or response-only binding");
  }
  // The row must also agree with the REAL producer: an unmatched identity
  // carries no known state and no known cause, and a matched identity
  // carries a success class and a state the matched path can really report.
  if (typeof value.identityMatched === "boolean") {
    codes.push(...negativeAuthorityAcquisitionConsistencyCodes({
      identityMatched: value.identityMatched,
      state: value.acquisitionState,
      failureCode: value.acquisitionFailureCode,
      statusClass: value.observationStatusClass,
    }));
  }
  return { ok: codes.length === 0, codes };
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
    permissionFieldDiagnostics: STAGE_A_PERMISSION_DIAGNOSTIC_FIELDS.map((field) => ({
      field,
      outcome: "unavailable",
    })),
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
  const permissionFacts = value.permissionFieldDiagnostics;
  if (!Array.isArray(permissionFacts)
      || permissionFacts.length !== STAGE_A_PERMISSION_DIAGNOSTIC_FIELDS.length
      || permissionFacts.some((fact, index) => !fact || typeof fact !== "object"
        || Array.isArray(fact)
        || Object.keys(fact).sort().join("\n") !== ["field", "outcome"].sort().join("\n")
        || fact.field !== STAGE_A_PERMISSION_DIAGNOSTIC_FIELDS[index]
        || !STAGE_A_PERMISSION_DIAGNOSTIC_OUTCOMES.includes(fact.outcome))) {
    codes.push("the stage a diagnostic carries invalid permission field facts");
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
