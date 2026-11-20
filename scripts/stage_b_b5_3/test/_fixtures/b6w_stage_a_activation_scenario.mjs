import { activateStageAControl } from "../../lib/stage_a_activation.mjs";

const scenario = process.argv[2] ?? "keyboard-success";
const calls = [];
let enabledChecks = 0;

class TimeoutError extends Error {
  constructor(message) {
    super(message);
    this.name = "TimeoutError";
  }
}

const enable = {
  async isVisible() {
    calls.push(["isVisible"]);
    if (scenario === "visibility-error") throw new Error("private locator content");
    if (scenario === "invalid-visibility") return "yes";
    return scenario !== "implicit";
  },
  async isEnabled() {
    calls.push(["isEnabled"]);
    enabledChecks += 1;
    if (scenario === "enabled-error") throw new Error("private enabled failure");
    if (scenario === "invalid-enabled") return "yes";
    if (scenario === "delayed-enabled") return enabledChecks >= 3;
    return scenario !== "disabled";
  },
  async click() {
    calls.push(["click"]);
    throw new TimeoutError("observed post-scroll pointer timeout with private details");
  },
  async press(key, options) {
    calls.push(["press", key, options]);
    if (scenario === "keyboard-timeout") throw new TimeoutError("private keyboard timeout");
    if (scenario === "keyboard-error") throw new Error("private keyboard failure");
  },
};

const root = {
  async waitFor(options) {
    calls.push(["waitFor", options]);
    if (scenario === "root-error") throw new Error("private root failure");
  },
};

const embedded = {
  locator(selector) {
    calls.push(["locator", selector]);
    return selector.includes("sidepanel-root") ? root : enable;
  },
};

const page = {
  frameLocator(selector) {
    calls.push(["frameLocator", selector]);
    return embedded;
  },
};

const result = await activateStageAControl(page, {
  rootTimeoutMs: scenario === "delayed-enabled" ? 1_000 : 0,
  activationTimeoutMs: 17,
});
process.stdout.write(`${JSON.stringify({ calls, result })}\n`);
