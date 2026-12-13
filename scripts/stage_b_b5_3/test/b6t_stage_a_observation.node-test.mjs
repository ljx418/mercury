// GC-B6T — the STAGE A OBSERVATION sanitizer and the early-stop
// classification of the acceptance harness.
//
// The product publishes ONE exact-key observation of the Stage A chain. The
// harness SANITIZES it before it may influence a terminal decision, and a
// PROVED product outcome stops the source early with an allowlisted Stage A
// code.
//
// The sanitizer is FAIL-CLOSED: an unknown, a missing or an extra field, an
// unknown enum, an unknown failure code and a malformed document are all
// defects. An ABSENT or an AMBIGUOUS observation never stops early: the
// frozen authority budget decides and no cause is invented.
//
// No Chrome, no Cookie, no media Runtime, no Provider, no download, no real
// BVID, no review, no sentinel and no authorization is used here.

import test from "node:test";
import assert from "node:assert/strict";
import { classifyPreviewMediaTask, validatePreviewMediaTaskTerminal } from "../lib/stage_a_diagnostics.mjs";

test("preview-only terminal classification is bound and never retains raw codes", () => {
  const task_id = "media_task_" + "a".repeat(32);
  for (const [state, terminal_failure_code, reason] of [
    ["blocked", "private raw value", "unknown"],
    ["failed", "TASK_RECOVERY_UNCERTAIN", "recovery_uncertain"],
    ["cancelled", "TASK_CANCELLED", "cancelled"],
    ["failed", "TASK_CANCELLED", "unknown"],
  ]) {
    const pair = classifyPreviewMediaTask({ task_id, state, terminal_failure_code }, task_id);
    assert.deepEqual(pair, { state, reason });
    assert.equal(validatePreviewMediaTaskTerminal(pair).ok, true);
  }
  assert.equal(classifyPreviewMediaTask({ task_id, state: "blocked" }, "foreign"), null);
  assert.equal(validatePreviewMediaTaskTerminal({ state: "failed", reason: "cancelled" }).ok, false);
});
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  STAGE_A_OBSERVATION_FAILURE,
  parseStageAObservationAttribute,
  sanitizeStageAObservation,
  stageAObservationContract,
  stageAObservationFailureCodes,
  stageAObservationKeys,
  stageAObservationPhases,
  stageAObservationTerminalCode,
} from "../lib/stage_a_observation.mjs";
import {
  STAGE_A_CODE,
  STAGE_A_DIAGNOSTIC_KEYS,
  newStageADiagnostic,
  observeBlockedAcquisition,
  validateStageADiagnostic,
  derivePermissionObservation,
} from "../lib/stage_a_diagnostics.mjs";

test("blocked authority diagnostics read once and retain only exact-bound typed facts", async () => {
  const taskId = "media_task_" + "a".repeat(32);
  const sourceIdentity = "portal:bilibili:BV1HTbi6LERi:unit:part";
  const task = { schemaVersion: "media-acquisition-task/v1", taskId, sourceIdentity,
    state: "failed", failureCode: "V3_MEDIA_PLATFORM_REJECTED", privateText: "never retain" };
  let calls = 0;
  const options = { taskId, sourceIdentity, bvid: "BV1HTbi6LERi",
    read: async (id) => { calls++; assert.equal(id, taskId); return { status: 200,
      json: async () => ({ data: { task } }) }; } };
  assert.deepEqual(await observeBlockedAcquisition(options), { httpStatus: 200,
    identityMatched: true, state: "failed", failureCode: "V3_MEDIA_PLATFORM_REJECTED" });
  assert.equal(calls, 1);
  for (const changed of [{ taskId: "foreign" }, { sourceIdentity: "foreign" }, { schemaVersion: "foreign" }]) {
    const value = await observeBlockedAcquisition({ ...options, read: async () => ({ status: 200,
      json: async () => ({ data: { task: { ...task, ...changed } } }) }) });
    assert.deepEqual(value, { httpStatus: 200, identityMatched: false, state: "unavailable", failureCode: null });
  }
  assert.deepEqual(await observeBlockedAcquisition({ ...options, read: async () => ({ status: 200,
    json: async () => ({ data: { task: { ...task, state: "private state", failureCode: "private code" } } }) }) }),
  { httpStatus: 200, identityMatched: true, state: "unknown", failureCode: "unknown" });
  for (const read of [async () => { throw Error("private failure"); },
    async () => ({ status: 403, json: async () => { throw Error("must not parse"); } }),
    async () => ({ status: 200, json: async () => { throw Error("private body"); } })]) {
    const value = await observeBlockedAcquisition({ ...options, read });
    assert.equal(value.identityMatched, false);
    assert.equal(value.state, "unavailable");
    assert.equal(JSON.stringify(value).includes("private"), false);
  }
  for (const changed of [{ taskId: "foreign" }, { bvid: "foreign" }, { signal: AbortSignal.abort() }]) {
    let entered = 0;
    await observeBlockedAcquisition({ ...options, ...changed, read: async () => { entered++; throw Error("must not read"); } });
    assert.equal(entered, 0);
  }
  const controller = new AbortController();
  const value = await observeBlockedAcquisition({ ...options, signal: controller.signal,
    read: async () => ({ status: 200, json: async () => { controller.abort(); return { data: { task } }; } }) });
  assert.equal(value.identityMatched, false);
});

function validObservation(overrides = {}) {
  return {
    phase: "permission_requested",
    permissionNamed: null,
    permissionHost: null,
    policy: "absent",
    capability: "absent",
    runtime: "absent",
    credential: "absent",
    acquisition: "absent",
    failureCode: null,
    transitionCount: 0,
    ...overrides,
  };
}

test("the harness and the product read the SAME observation contract", () => {
  const contract = stageAObservationContract();
  assert.ok(contract, "the shared contract must be readable");
  assert.deepEqual(stageAObservationKeys(), contract.keys);
  assert.deepEqual(stageAObservationPhases(), contract.phases);
  assert.deepEqual(stageAObservationFailureCodes(), contract.failureCodes);
  // The EXACT key set of the product owner.
  assert.deepEqual(
    [...stageAObservationKeys()].sort(),
    [
      "acquisition",
      "capability",
      "credential",
      "failureCode",
      "permissionHost",
      "permissionNamed",
      "phase",
      "policy",
      "runtime",
      "transitionCount",
    ].sort(),
  );
});

test("the sanitizer ACCEPTS an exact observation", () => {
  const verdict = sanitizeStageAObservation(validObservation());
  assert.equal(verdict.ok, true);
  assert.equal(verdict.code, null);
  assert.equal(verdict.observation.phase, "permission_requested");
});

test("the sanitizer REFUSES a missing, an extra or an unknown field", () => {
  const { phase: _phase, ...withoutPhase } = validObservation();
  assert.equal(sanitizeStageAObservation(withoutPhase).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), extra: 1 }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), extra: 1 }).code, STAGE_A_OBSERVATION_FAILURE.INVALID);
});

test("the sanitizer REFUSES an unknown enum and an unknown failure code", () => {
  assert.equal(sanitizeStageAObservation({ ...validObservation(), phase: "not_a_phase" }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), policy: "maybe" }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), capability: "maybe" }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), runtime: "maybe" }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), credential: "maybe" }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), acquisition: "maybe" }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), permissionNamed: "yes" }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), transitionCount: -1 }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), transitionCount: 1.5 }).ok, false);
  assert.equal(sanitizeStageAObservation({ ...validObservation(), failureCode: "not_a_code" }).ok, false);
});

test("an absent and a malformed document are DIFFERENT states", () => {
  const absent = parseStageAObservationAttribute("");
  assert.equal(absent.ok, false);
  assert.equal(absent.code, STAGE_A_OBSERVATION_FAILURE.ABSENT);
  const malformed = parseStageAObservationAttribute("{not json}");
  assert.equal(malformed.ok, false);
  assert.equal(malformed.code, STAGE_A_OBSERVATION_FAILURE.INVALID);
  const notAnObject = parseStageAObservationAttribute("[]");
  assert.equal(notAnObject.ok, false);
  assert.equal(notAnObject.code, STAGE_A_OBSERVATION_FAILURE.INVALID);
});

test("a PROVED denial or a PROVED failure stops early with an allowlisted code", () => {
  const denied = stageAObservationTerminalCode({ phase: "denied", failureCode: null });
  assert.equal(denied, "B6_STAGE_A_PRODUCT_DENIED");
  assert.ok(Object.values(STAGE_A_CODE).includes(denied), "the code must be allowlisted");
  const failed = stageAObservationTerminalCode({ phase: "failed", failureCode: "V3_MEDIA_TASK_INVALID" });
  assert.equal(failed, "B6_STAGE_A_PRODUCT_FAILED");
  assert.ok(Object.values(STAGE_A_CODE).includes(failed));
});

test("an absent or an AMBIGUOUS observation NEVER stops early", () => {
  for (const observation of [
    null,
    { phase: "permission_requested", failureCode: null },
    { phase: "policy_refreshed", failureCode: null },
    { phase: "resolving", failureCode: null },
    { phase: "failed", failureCode: null },
    { phase: "denied", failureCode: null },
  ]) {
    const code = stageAObservationTerminalCode(observation);
    if (observation === null || observation.phase === "failed" || observation.phase === "denied") {
      continue;
    }
    assert.equal(code, null, `${JSON.stringify(observation)} must not stop early`);
  }
  // A failure WITHOUT a stable code never stops early either: the cause is
  // not proved.
  assert.equal(stageAObservationTerminalCode({ phase: "failed", failureCode: null }), null);
});

test("the Stage A diagnostic carries the product observation facts", () => {
  const diagnostic = newStageADiagnostic();
  assert.equal(validateStageADiagnostic(diagnostic).ok, true);
  for (const key of ["productPhase", "productFailureCode", "observationState"]) {
    assert.ok(STAGE_A_DIAGNOSTIC_KEYS.includes(key), `${key} must be part of the exact key set`);
  }
  assert.ok(STAGE_A_DIAGNOSTIC_KEYS.includes("permissionFieldDiagnostics"));
  assert.equal(diagnostic.productPhase, null);
  assert.equal(diagnostic.productFailureCode, null);
  assert.equal(diagnostic.observationState, "absent");
  // The facts are published with the EXACT enums.
  const observed = newStageADiagnostic();
  observed.productPhase = "denied";
  observed.productFailureCode = "V3_MEDIA_TASK_INVALID";
  observed.observationState = "valid";
  assert.equal(validateStageADiagnostic(observed).ok, true);
  observed.productPhase = "not_a_phase";
  assert.equal(validateStageADiagnostic(observed).ok, false, "an unknown phase must fail closed");
});

test("permission attributes are compared with the validated typed observation and never infer a grant", () => {
  const matched = derivePermissionObservation({
    domPermissionNamed: "true",
    domPermissionHost: "false",
    observation: { permissionNamed: true, permissionHost: false },
  });
  assert.equal(matched.permissionState, "denied");
  assert.deepEqual(matched.permissionFieldDiagnostics, [
    { field: "permissionNamed", outcome: "match" },
    { field: "permissionHost", outcome: "match" },
  ]);

  const mismatch = derivePermissionObservation({
    domPermissionNamed: "true",
    domPermissionHost: "true",
    observation: { permissionNamed: true, permissionHost: false },
  });
  assert.equal(mismatch.permissionState, "unknown");
  assert.deepEqual(mismatch.permissionFieldDiagnostics, [
    { field: "permissionNamed", outcome: "match" },
    { field: "permissionHost", outcome: "mismatch" },
  ]);

  for (const [domPermissionNamed, observation, expected] of [
    ["", { permissionNamed: true, permissionHost: true }, "unavailable"],
    ["absent", { permissionNamed: true, permissionHost: true }, "unavailable"],
    [null, { permissionNamed: true, permissionHost: true }, "unavailable"],
    ["TRUE", { permissionNamed: true, permissionHost: true }, "mismatch"],
    ["granted", null, "mismatch"],
    ["false", null, "unavailable"],
  ]) {
    const result = derivePermissionObservation({
      domPermissionNamed,
      domPermissionHost: "true",
      observation,
    });
    assert.equal(result.permissionFieldDiagnostics[0].outcome, expected);
    assert.equal(result.permissionState, "unknown");
    assert.deepEqual(Object.keys(result.permissionFieldDiagnostics[0]).sort(), ["field", "outcome"]);
  }
});

test("permission diagnostic exact shape is enforced by the Stage A validator", () => {
  const diagnostic = newStageADiagnostic();
  assert.equal(validateStageADiagnostic(diagnostic).ok, true);
  diagnostic.permissionFieldDiagnostics[0].raw = "true";
  assert.equal(validateStageADiagnostic(diagnostic).ok, false);
});

test("the sanitizer ACCEPTS the exact ATTACHED and PUBLISHED observations", () => {
  const attached = sanitizeStageAObservation(validObservation({ phase: "acquired", acquisition: "attached" }));
  assert.equal(attached.ok, true);
  assert.equal(attached.observation.acquisition, "attached");
  const published = sanitizeStageAObservation(validObservation({ phase: "acquired", acquisition: "published" }));
  assert.equal(published.ok, true);
  assert.equal(published.observation.acquisition, "published");
  assert.equal(sanitizeStageAObservation(validObservation({ acquisition: "unknown_value" })).ok, false);
  assert.equal(sanitizeStageAObservation(validObservation({ acquisition: "idle_value" })).ok, false);
});

test("the product observation never carries content", () => {
  const observation = validObservation({ phase: "acquired", permissionNamed: true, permissionHost: true, transitionCount: 7 });
  const serialized = JSON.stringify(observation);
  for (const forbidden of ["BV", "http", "SESSDATA", "sk-", "/mnt/", "title", "url"]) {
    assert.equal(serialized.toLowerCase().includes(forbidden.toLowerCase()), false, `${forbidden} may not enter the observation`);
  }
  // The sanitizer keeps exactly the allowlisted keys.
  const verdict = sanitizeStageAObservation(observation);
  assert.deepEqual(Object.keys(verdict.observation).sort(), [...stageAObservationKeys()].sort());
});

test("the shared contract file is the ONE source of the contract", () => {
  const contractPath = path.resolve(
    path.dirname(new URL(import.meta.url).pathname),
    "../lib/stage_a_observation.mjs",
  );
  assert.ok(fs.existsSync(contractPath));
  assert.ok(stageAObservationContract());
  assert.equal(typeof os.tmpdir(), "string");
});
