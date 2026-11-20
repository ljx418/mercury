// The STAGE A OBSERVATION SANITIZER of the acceptance harness.
//
// GC-B6T: the product publishes ONE exact-key, privacy-safe observation of
// the Stage A chain. The harness SANITIZES it before it may influence a
// terminal decision.
//
// The sanitizer is FAIL-CLOSED:
//
//   * an unknown, a missing or an extra field is a defect;
//   * an unknown phase or an unknown enum is a defect;
//   * a failure code outside the allowlist is a defect;
//   * a value that is not a boolean, an integer or an allowlisted string is a
//     defect.
//
// The contract is the SAME shared document the product owner reads, so the
// two can never drift apart. The sanitizer never repairs, never defaults and
// never invents a cause: an invalid observation is simply INVALID.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../../..");

/** The shared contract of the product observation. */
export const STAGE_A_OBSERVATION_CONTRACT_PATH = path.join(
  repoRoot,
  "apps/chrome-extension/src/modules/media_companion/session/stageAObservationContract.json",
);

let cachedContract = null;

/** The shared contract, or null when it can not be read. */
export function stageAObservationContract() {
  if (cachedContract !== null) return cachedContract;
  try {
    const parsed = JSON.parse(fs.readFileSync(STAGE_A_OBSERVATION_CONTRACT_PATH, "utf8"));
    if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.keys)) return null;
    cachedContract = parsed;
    return cachedContract;
  } catch {
    return null;
  }
}

/** The EXACT key set of the product observation. */
export function stageAObservationKeys() {
  const contract = stageAObservationContract();
  return contract ? [...contract.keys] : [];
}

/** The allowlisted phases of the observation. */
export function stageAObservationPhases() {
  const contract = stageAObservationContract();
  return contract ? [...contract.phases] : [];
}

/** The allowlisted failure codes of the observation. */
export function stageAObservationFailureCodes() {
  const contract = stageAObservationContract();
  return contract ? [...contract.failureCodes] : [];
}

/**
 * The RESULT of the sanitizer.
 *
 * `ok` is TRUE only for an exact, allowlisted observation. `code` is the
 * stable reason of a refusal; it never carries a value, a path or a text.
 */
export const STAGE_A_OBSERVATION_FAILURE = Object.freeze({
  ABSENT: "B6_STAGE_A_OBSERVATION_ABSENT",
  INVALID: "B6_STAGE_A_OBSERVATION_INVALID",
});

function isBooleanOrNull(value) {
  return value === null || typeof value === "boolean";
}

/**
 * Sanitize ONE raw observation.
 *
 * @param {unknown} raw the parsed observation, or null
 * @returns {{ok: boolean, observation: object|null, code: string|null}}
 */
export function sanitizeStageAObservation(raw) {
  const contract = stageAObservationContract();
  if (!contract) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (raw === null || raw === undefined) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.ABSENT };
  }
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  const actual = Object.keys(raw).sort();
  const expected = [...contract.keys].sort();
  if (actual.length !== expected.length || !actual.every((key, index) => key === expected[index])) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  const observation = raw;
  if (!contract.phases.includes(observation.phase)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!isBooleanOrNull(observation.permissionNamed)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!isBooleanOrNull(observation.permissionHost)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!contract.policyStates.includes(observation.policy)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!contract.capabilityStates.includes(observation.capability)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!contract.runtimeStates.includes(observation.runtime)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!contract.credentialStates.includes(observation.credential)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!contract.acquisitionStates.includes(observation.acquisition)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (observation.failureCode !== null && !contract.failureCodes.includes(observation.failureCode)) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  if (!Number.isInteger(observation.transitionCount) || observation.transitionCount < 0) {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  return { ok: true, observation: { ...observation }, code: null };
}

/**
 * Parse the raw attribute of the product surface.
 *
 * The attribute is a JSON document. A malformed document is INVALID and it
 * never invents a cause.
 */
export function parseStageAObservationAttribute(raw) {
  if (typeof raw !== "string" || raw.trim() === "") {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.ABSENT };
  }
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, observation: null, code: STAGE_A_OBSERVATION_FAILURE.INVALID };
  }
  return sanitizeStageAObservation(parsed);
}

/**
 * The TERMINAL DECISION of a sanitized observation.
 *
 * A proved denial or a proved product failure stops the source EARLY. An
 * absent or an ambiguous observation NEVER stops early: the existing frozen
 * authority budget decides, and no cause is invented.
 */
export function stageAObservationTerminalCode(observation) {
  if (!observation || typeof observation !== "object") return null;
  if (observation.phase === "denied") return "B6_STAGE_A_PRODUCT_DENIED";
  if (observation.phase === "failed" && typeof observation.failureCode === "string") {
    return "B6_STAGE_A_PRODUCT_FAILED";
  }
  return null;
}
