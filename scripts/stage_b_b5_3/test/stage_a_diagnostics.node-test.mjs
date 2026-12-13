import assert from "node:assert/strict";
import test from "node:test";
import {
  NEGATIVE_AUTHORITY_ACQUISITION_CLASS,
  NEGATIVE_AUTHORITY_ACQUISITION_FAILURE_CODE,
  NEGATIVE_AUTHORITY_ACQUISITION_KEYS,
  NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATE,
  NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATUS_CLASS,
  NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA,
  NEGATIVE_AUTHORITY_ACQUISITION_STATE,
  NEGATIVE_AUTHORITY_ACQUISITION_UNMATCHED_STATE,
  STAGE_A_PRODUCT_FAILURE_CODE,
  negativeAuthorityAcquisitionConsistencyCodes,
  observeBlockedAcquisition,
  projectNegativeAuthorityAcquisitionObservation,
  validateNegativeAuthorityAcquisitionObservation,
} from "../lib/stage_a_diagnostics.mjs";

const taskId = "media_task_" + "a".repeat(32);
const sourceIdentity = "portal:bilibili:BV1HTbi6LERi:unit:1";
const bvid = "BV1HTbi6LERi";

// A typed generated Runtime GET fixture. It is an in-memory reader: there is
// no socket, no port, no credential, no Cookie and no Provider call.
function runtimeRead(task) {
  return async () => ({ status: 200, json: async () => ({ data: { task } }) });
}

function runtimeTask(overrides = {}) {
  return { schemaVersion: "media-acquisition-task/v1", taskId, sourceIdentity, state: "blocked",
    failureCode: null, ...overrides };
}

// The structural diagnostic exactly as the authenticated GET observation owner
// produces it. This is the ONLY input of the projection.
function structuralDiagnostic(overrides = {}) {
  return { httpStatus: 200, identityMatched: true, state: "blocked", failureCode: null, ...overrides };
}

// The literal initial result of the observation owner: the ONLY shape it can
// return on a path that did not match the frozen identity.
function unmatchedDiagnostic(overrides = {}) {
  return { httpStatus: null, identityMatched: false, state: "unavailable", failureCode: null, ...overrides };
}

function projected(overrides = {}) {
  const value = projectNegativeAuthorityAcquisitionObservation(structuralDiagnostic(overrides));
  assert.notEqual(value, null);
  return value;
}

test("the authenticated GET observation owner produces the structural diagnostic", async () => {
  const diagnostic = await observeBlockedAcquisition({
    taskId, sourceIdentity, bvid, signal: undefined, read: runtimeRead(runtimeTask()),
  });
  assert.deepEqual(diagnostic, { httpStatus: 200, identityMatched: true, state: "blocked", failureCode: null });
});

test("a positive acquisition observation is projected into the exact negative key set", () => {
  const value = projected();
  assert.deepEqual(Object.keys(value).sort(), [...NEGATIVE_AUTHORITY_ACQUISITION_KEYS].sort());
  assert.equal(value.schemaVersion, NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA);
  assert.equal(value.observationClass, NEGATIVE_AUTHORITY_ACQUISITION_CLASS);
  // The two literal negatives: the observation can never read as a bound
  // identity or as a source qualification.
  assert.equal(value.taskIdentityBound, false);
  assert.equal(value.sourceQualified, false);
  assert.equal(value.identityMatched, true);
  assert.equal(value.acquisitionState, "blocked");
  assert.equal(value.acquisitionFailureCode, null);
  assert.equal(value.observationStatusClass, "2xx");
  assert.equal(validateNegativeAuthorityAcquisitionObservation(value).ok, true);
});

test("the projection carries no task identity, no source identity and no digest", () => {
  const text = JSON.stringify(projected({ failureCode: STAGE_A_PRODUCT_FAILURE_CODE[0] ?? "unknown" }));
  assert.equal(text.includes(taskId), false);
  assert.equal(text.includes(sourceIdentity), false);
  assert.equal(text.includes(bvid), false);
  assert.equal(/[0-9a-f]{64}/.test(text), false);
  assert.equal(/"httpStatus"/.test(text), false);
});

test("the raw HTTP status is reduced to its allowlisted class", () => {
  // An UNMATCHED identity is the only shape that can carry an alternate raw
  // status: the owner records it and then returns its literal initial result.
  for (const [httpStatus, expected] of [[404, "4xx"], [503, "5xx"], [302, "3xx"], [100, "other"],
    [null, "absent"], [undefined, "absent"], ["200", "absent"], [NaN, "absent"]]) {
    const value = projectNegativeAuthorityAcquisitionObservation(unmatchedDiagnostic({ httpStatus }));
    assert.equal(value?.observationStatusClass, expected, `status ${String(httpStatus)}`);
    assert.equal(value?.identityMatched, false);
    assert.equal(value?.acquisitionState, "unavailable");
    assert.equal(value?.acquisitionFailureCode, null);
  }
  // A MATCHED identity is reached only after an exact 200, so every other raw
  // status is refused instead of being published under a known state.
  assert.equal(projectNegativeAuthorityAcquisitionObservation(structuralDiagnostic({ httpStatus: 200 }))
    .observationStatusClass, NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATUS_CLASS);
  for (const httpStatus of [404, 503, 302, 100, null, undefined, "200", NaN]) {
    assert.equal(projectNegativeAuthorityAcquisitionObservation(structuralDiagnostic({ httpStatus })), null,
      `matched identity under status ${String(httpStatus)}`);
  }
  // The raw status itself is never published.
  const text = JSON.stringify(projectNegativeAuthorityAcquisitionObservation(unmatchedDiagnostic({ httpStatus: 404 })));
  assert.equal(text.includes("404"), false);
  assert.equal(/"httpStatus"/.test(text), false);
});

test("an acquired or progressing acquisition state is refused as not negative", () => {
  for (const state of ["starting", "attached", "published", "input_acquired", "transcribing",
    "succeeded", "awaiting_capture"]) {
    assert.equal(projectNegativeAuthorityAcquisitionObservation(structuralDiagnostic({ state })), null, state);
  }
});

test("every state the matched path can really report stays projectable", () => {
  for (const state of NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATE) {
    const value = projectNegativeAuthorityAcquisitionObservation(structuralDiagnostic({ state }));
    assert.equal(value?.acquisitionState, state);
    assert.equal(value?.identityMatched, true);
    assert.equal(validateNegativeAuthorityAcquisitionObservation(value).ok, true);
  }
  // The unmatched state is NOT one of them: the matched path maps an
  // unallowlisted product state to the literal unknown, never to unavailable.
  assert.equal(NEGATIVE_AUTHORITY_ACQUISITION_MATCHED_STATE.includes(NEGATIVE_AUTHORITY_ACQUISITION_UNMATCHED_STATE), false);
});

test("the unmatched identity carries no known state and no known cause", () => {
  assert.equal(NEGATIVE_AUTHORITY_ACQUISITION_UNMATCHED_STATE, "unavailable");
  const value = projectNegativeAuthorityAcquisitionObservation(unmatchedDiagnostic({ httpStatus: 503 }));
  assert.equal(value?.acquisitionState, "unavailable");
  assert.equal(value?.acquisitionFailureCode, null);
  for (const state of NEGATIVE_AUTHORITY_ACQUISITION_STATE.filter((row) => row !== "unavailable")) {
    assert.equal(projectNegativeAuthorityAcquisitionObservation(unmatchedDiagnostic({ state })), null, state);
  }
  for (const failureCode of NEGATIVE_AUTHORITY_ACQUISITION_FAILURE_CODE) {
    assert.equal(projectNegativeAuthorityAcquisitionObservation(unmatchedDiagnostic({ failureCode })), null, failureCode);
  }
  // A foreign observation cannot borrow the unmatched identity either.
  for (const overrides of [{ identityMatched: "false" }, { identityMatched: undefined }, { identityMatched: 0 }]) {
    assert.equal(projectNegativeAuthorityAcquisitionObservation(unmatchedDiagnostic(overrides)), null);
  }
});

test("a matched identity never carries the unavailable state or a non-success class", () => {
  assert.equal(projectNegativeAuthorityAcquisitionObservation(
    structuralDiagnostic({ state: NEGATIVE_AUTHORITY_ACQUISITION_UNMATCHED_STATE })), null);
  // A known state under an alternate raw status is refused: the owner returns
  // its literal initial result before it ever reads a body.
  for (const httpStatus of [404, 503, 302, 100, null]) {
    assert.equal(projectNegativeAuthorityAcquisitionObservation(
      structuralDiagnostic({ httpStatus, state: "blocked", failureCode: "V3_MEDIA_STAGE_A_FAILED" })), null,
      `status ${String(httpStatus)}`);
  }
});

test("the validator refuses a row that contradicts the real producer", () => {
  const matched = projected();
  assert.equal(validateNegativeAuthorityAcquisitionObservation(matched).ok, true);
  for (const [label, value] of [
    ["a matched identity with the unavailable state", { ...matched, acquisitionState: "unavailable" }],
    ["a matched identity with a 4xx class", { ...matched, observationStatusClass: "4xx" }],
    ["a matched identity with a 5xx class", { ...matched, observationStatusClass: "5xx" }],
    ["a matched identity with an absent class", { ...matched, observationStatusClass: "absent" }],
    ["an unmatched identity with a known state", { ...matched, identityMatched: false, acquisitionState: "blocked" }],
    ["an unmatched identity with a known state and class",
      { ...matched, identityMatched: false, acquisitionState: "failed", observationStatusClass: "5xx" }],
    ["an unmatched identity with a known cause",
      { ...matched, identityMatched: false, acquisitionState: "unavailable", acquisitionFailureCode: "unknown" }],
    ["an unmatched identity with an allowlisted cause",
      { ...matched, identityMatched: false, acquisitionState: "unavailable",
        acquisitionFailureCode: STAGE_A_PRODUCT_FAILURE_CODE[0] ?? "unknown" }],
  ]) {
    const result = validateNegativeAuthorityAcquisitionObservation(value);
    assert.equal(result.ok, false, label);
    assert.equal(result.codes.length > 0, true, label);
  }
  // The single consistent unmatched row stays valid.
  const unmatched = projectNegativeAuthorityAcquisitionObservation(unmatchedDiagnostic({ httpStatus: 503 }));
  assert.equal(validateNegativeAuthorityAcquisitionObservation(unmatched).ok, true);
});

test("the consistency owner reports each producer implication", () => {
  assert.deepEqual(negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: true, state: "blocked", failureCode: null, statusClass: "2xx" }), []);
  assert.deepEqual(negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: false, state: "unavailable", failureCode: null, statusClass: "5xx" }), []);
  assert.equal(negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: false, state: "blocked", failureCode: null, statusClass: "2xx" }).length, 1);
  assert.equal(negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: false, state: "unavailable", failureCode: "unknown", statusClass: "2xx" }).length, 1);
  assert.equal(negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: true, state: "unavailable", failureCode: null, statusClass: "2xx" }).length, 1);
  assert.equal(negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: true, state: "blocked", failureCode: null, statusClass: "4xx" }).length, 1);
  // A non-boolean identity is not an implication of the producer at all.
  assert.deepEqual(negativeAuthorityAcquisitionConsistencyCodes({
    identityMatched: "true", state: "blocked", failureCode: null, statusClass: "2xx" }), []);
});

test("every real observation the owner can produce stays projectable", async () => {
  const produced = [];
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: runtimeRead(runtimeTask()) }));
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: runtimeRead(runtimeTask({ state: "failed", failureCode: "V3_MEDIA_STAGE_A_FAILED" })) }));
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: runtimeRead(runtimeTask({ state: "not-a-product-state" })) }));
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: runtimeRead(runtimeTask({ failureCode: "V3510B_ACQUISITION_BLOCKED" })) }));
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: async () => ({ status: 503 }) }));
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: async () => ({ status: 404 }) }));
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: async () => { throw new Error("read failed"); } }));
  produced.push(await observeBlockedAcquisition({ taskId, sourceIdentity, bvid, signal: undefined,
    read: runtimeRead(runtimeTask({ sourceIdentity: "portal:bilibili:BV1qM9fB8Eb2:unit:1" })) }));
  produced.push(await observeBlockedAcquisition({ taskId: "not-a-task", sourceIdentity, bvid, signal: undefined,
    read: runtimeRead(runtimeTask()) }));
  for (const diagnostic of produced) {
    const value = projectNegativeAuthorityAcquisitionObservation(diagnostic);
    assert.notEqual(value, null, JSON.stringify(diagnostic));
    assert.equal(validateNegativeAuthorityAcquisitionObservation(value).ok, true, JSON.stringify(diagnostic));
    assert.equal(value.identityMatched, diagnostic.identityMatched);
  }
});

test("a non-allowlisted failure code fails closed instead of being dropped", () => {
  assert.equal(projectNegativeAuthorityAcquisitionObservation(
    structuralDiagnostic({ failureCode: "V3510B_ACQUISITION_BLOCKED" })), null);
  for (const code of NEGATIVE_AUTHORITY_ACQUISITION_FAILURE_CODE) {
    const value = projectNegativeAuthorityAcquisitionObservation(structuralDiagnostic({ failureCode: code }));
    assert.equal(value?.acquisitionFailureCode, code);
  }
});

test("a malformed structural diagnostic is refused", () => {
  for (const value of [null, undefined, "blocked", 7, [], {},
    structuralDiagnostic({ identityMatched: "yes" }),
    structuralDiagnostic({ identityMatched: undefined }),
    structuralDiagnostic({ state: undefined }),
    structuralDiagnostic({ state: 3 })]) {
    assert.equal(projectNegativeAuthorityAcquisitionObservation(value), null);
  }
});

test("the real observation owner output for a non-allowlisted product code projects as unknown", async () => {
  const diagnostic = await observeBlockedAcquisition({
    taskId, sourceIdentity, bvid, signal: undefined,
    read: runtimeRead(runtimeTask({ failureCode: "V3510B_ACQUISITION_BLOCKED" })),
  });
  assert.equal(diagnostic.failureCode, "unknown");
  assert.equal(projectNegativeAuthorityAcquisitionObservation(diagnostic).acquisitionFailureCode, "unknown");
});

test("the real observation owner output for an unavailable read stays projectable", async () => {
  const diagnostic = await observeBlockedAcquisition({
    taskId, sourceIdentity, bvid, signal: undefined, read: async () => ({ status: 503 }),
  });
  assert.deepEqual(diagnostic, { httpStatus: 503, identityMatched: false, state: "unavailable", failureCode: null });
  const value = projectNegativeAuthorityAcquisitionObservation(diagnostic);
  assert.equal(value.acquisitionState, "unavailable");
  assert.equal(value.identityMatched, false);
  assert.equal(value.observationStatusClass, "5xx");
});

test("the validator refuses a record that claims a bound identity or a qualification", () => {
  for (const field of ["taskIdentityBound", "sourceQualified"]) {
    const value = { ...projected(), [field]: true };
    const result = validateNegativeAuthorityAcquisitionObservation(value);
    assert.equal(result.ok, false);
    assert.equal(result.codes.some(code => code.includes("bound identity or a qualification")), true);
  }
});

test("the validator refuses a missing key, an extra key and an unknown enum", () => {
  const base = projected();
  const missing = { ...base }; delete missing.acquisitionState;
  assert.equal(validateNegativeAuthorityAcquisitionObservation(missing).ok, false);
  assert.equal(validateNegativeAuthorityAcquisitionObservation({ ...base, rawBody: "private" }).ok, false);
  assert.equal(validateNegativeAuthorityAcquisitionObservation({ ...base, acquisitionState: "succeeded" }).ok, false);
  assert.equal(validateNegativeAuthorityAcquisitionObservation({ ...base, acquisitionFailureCode: "raw-text" }).ok, false);
  assert.equal(validateNegativeAuthorityAcquisitionObservation({ ...base, observationStatusClass: "200" }).ok, false);
  assert.equal(validateNegativeAuthorityAcquisitionObservation({ ...base, identityMatched: "true" }).ok, false);
  assert.equal(validateNegativeAuthorityAcquisitionObservation({ ...base, observationClass: "positive" }).ok, false);
  assert.equal(validateNegativeAuthorityAcquisitionObservation({ ...base, schemaVersion: "other/v1" }).ok, false);
});

test("the validator refuses an absent or a non-object record", () => {
  for (const value of [null, undefined, "observation", 5, []]) {
    assert.equal(validateNegativeAuthorityAcquisitionObservation(value).ok, false);
  }
});
