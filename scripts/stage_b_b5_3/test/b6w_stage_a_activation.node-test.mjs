import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  STAGE_A_ACTIVATION_CODE,
  STAGE_A_ACTIVATION_METHOD,
  STAGE_A_ACTIVATION_RESULT_KEYS,
  activateStageAControl,
} from "../lib/stage_a_activation.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = path.join(here, "_fixtures", "b6w_stage_a_activation_scenario.mjs");
const runnerPath = path.resolve(here, "..", "run_one_bvid.mjs");

function runScenario(name) {
  return JSON.parse(execFileSync(process.execPath, [fixture, name], { encoding: "utf8" }));
}

test("the activation result has one exact privacy-safe shape", async () => {
  const result = await activateStageAControl({
    frameLocator: () => ({
      locator: (selector) => selector.includes("sidepanel-root")
        ? { waitFor: async () => undefined }
        : { isVisible: async () => true, isEnabled: async () => true, press: async () => undefined },
    }),
  });
  assert.deepEqual(Object.keys(result).sort(), [...STAGE_A_ACTIVATION_RESULT_KEYS].sort());
  assert.deepEqual(result, {
    attemptCount: 1,
    code: STAGE_A_ACTIVATION_CODE.ACCEPTED,
    controlState: "clicked",
    method: STAGE_A_ACTIVATION_METHOD.KEYBOARD_ENTER,
  });
  assert.ok(Object.isFrozen(result));
});

test("the observed pointer-timeout scenario uses one keyboard activation and no pointer click", () => {
  const observed = runScenario("keyboard-success");
  assert.deepEqual(observed.result, {
    attemptCount: 1,
    code: STAGE_A_ACTIVATION_CODE.ACCEPTED,
    controlState: "clicked",
    method: STAGE_A_ACTIVATION_METHOD.KEYBOARD_ENTER,
  });
  assert.equal(observed.calls.filter(([name]) => name === "press").length, 1);
  assert.equal(observed.calls.filter(([name]) => name === "click").length, 0);
  assert.deepEqual(observed.calls.find(([name]) => name === "press"), ["press", "Enter", { timeout: 17 }]);
});

test("an initially disabled control is observed until ready and then activated exactly once", () => {
  const observed = runScenario("delayed-enabled");
  assert.equal(observed.calls.filter(([name]) => name === "isEnabled").length, 3);
  assert.equal(observed.calls.filter(([name]) => name === "press").length, 1);
  assert.equal(observed.calls.some(([name]) => name === "click"), false);
  assert.deepEqual(observed.result, {
    attemptCount: 1,
    code: STAGE_A_ACTIVATION_CODE.ACCEPTED,
    controlState: "clicked",
    method: STAGE_A_ACTIVATION_METHOD.KEYBOARD_ENTER,
  });
});

test("a hidden control is an implicit product-owned path with no activation attempt", () => {
  const observed = runScenario("implicit");
  assert.deepEqual(observed.result, {
    attemptCount: 0,
    code: STAGE_A_ACTIVATION_CODE.NOT_REQUIRED,
    controlState: "implicit",
    method: STAGE_A_ACTIVATION_METHOD.NONE,
  });
  assert.equal(observed.calls.some(([name]) => name === "press" || name === "click"), false);
});

for (const [scenario, code, attempts, method] of [
  ["root-error", STAGE_A_ACTIVATION_CODE.ROOT_UNAVAILABLE, 0, STAGE_A_ACTIVATION_METHOD.NONE],
  ["visibility-error", STAGE_A_ACTIVATION_CODE.STATE_INVALID, 0, STAGE_A_ACTIVATION_METHOD.NONE],
  ["invalid-visibility", STAGE_A_ACTIVATION_CODE.STATE_INVALID, 0, STAGE_A_ACTIVATION_METHOD.NONE],
  ["disabled", STAGE_A_ACTIVATION_CODE.CONTROL_DISABLED, 0, STAGE_A_ACTIVATION_METHOD.NONE],
  ["enabled-error", STAGE_A_ACTIVATION_CODE.STATE_INVALID, 0, STAGE_A_ACTIVATION_METHOD.NONE],
  ["invalid-enabled", STAGE_A_ACTIVATION_CODE.STATE_INVALID, 0, STAGE_A_ACTIVATION_METHOD.NONE],
  ["keyboard-timeout", STAGE_A_ACTIVATION_CODE.TIMEOUT, 1, STAGE_A_ACTIVATION_METHOD.KEYBOARD_ENTER],
  ["keyboard-error", STAGE_A_ACTIVATION_CODE.FAILED, 1, STAGE_A_ACTIVATION_METHOD.KEYBOARD_ENTER],
]) {
  test(`${scenario} fails closed with a bounded structural result`, () => {
    const observed = runScenario(scenario);
    assert.deepEqual(observed.result, {
      attemptCount: attempts,
      code,
      controlState: "click-failed",
      method,
    });
    assert.equal(JSON.stringify(observed.result).includes("private"), false);
    assert.ok(observed.calls.filter(([name]) => name === "press").length <= 1);
    assert.equal(observed.calls.some(([name]) => name === "click"), false);
  });
}

test("the runner delegates Stage A activation and contains no duplicate enable interaction", () => {
  const source = fs.readFileSync(runnerPath, "utf8");
  assert.match(source, /activateStageAControl\(page\)/);
  assert.doesNotMatch(source, /enable\.click\(/);
  assert.doesNotMatch(source, /enable\.press\(/);
  assert.doesNotMatch(source, /media-companion-enable'\]\"\)/);
});
