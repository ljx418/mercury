import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import test from "node:test";
import { stopOwnedPreflightRuntime } from "../lib/preflight_runtime.mjs";

function childDouble() {
  const child = new EventEmitter();
  child.exitCode = null;
  child.signalCode = null;
  child.signals = [];
  child.kill = (signal) => { child.signals.push(signal); return true; };
  return child;
}

test("observed early terminal disposes its losing stop timer", async (t) => {
  const child = childDouble();
  const timers = new Set();
  const realSet = globalThis.setTimeout;
  const realClear = globalThis.clearTimeout;
  t.mock.method(globalThis, "setTimeout", (...args) => {
    const timer = realSet(...args);
    timers.add(timer);
    return timer;
  });
  t.mock.method(globalThis, "clearTimeout", (timer) => {
    timers.delete(timer);
    return realClear(timer);
  });
  queueMicrotask(() => { child.exitCode = 0; child.emit("exit", 0, null); });
  const result = await stopOwnedPreflightRuntime({ child });
  assert.equal(result.ok, true);
  assert.equal(result.terminal.observed, true);
  assert.equal(result.boundExhausted, false);
  assert.deepEqual(child.signals, ["SIGINT"]);
  assert.equal(timers.size, 0);
});

test("clock changes cannot rewrite elapsed stop facts or unknown terminal", async (t) => {
  const child = childDouble();
  let wall = 100000;
  t.mock.method(Date, "now", () => { wall -= 60000; return wall; });
  const result = await stopOwnedPreflightRuntime({ child, timeoutMs: 20 });
  assert.equal(result.ok, false);
  assert.equal(result.boundExhausted, true);
  assert.equal(result.terminal.observed, false);
  assert.ok(result.shutdownMs >= 20, `monotonic elapsed ${result.shutdownMs}`);
  assert.deepEqual(child.signals, ["SIGINT", "SIGKILL"]);
});

test("already terminated child never receives a signal", async () => {
  const child = childDouble();
  child.exitCode = 7;
  const result = await stopOwnedPreflightRuntime({ child });
  assert.equal(result.terminal.exitCode, 7);
  assert.equal(result.boundExhausted, false);
  assert.deepEqual(child.signals, []);
});
