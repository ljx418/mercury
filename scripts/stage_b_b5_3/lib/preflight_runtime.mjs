// The OFFICIAL owner of the isolated Runtime of the production preflight.
//
// ONE settle-once state machine owns the `error`, the `exit`, the signal and
// the health timeout of the spawned child. The first fact wins and every
// later fact is ignored.
//
// The owner NEVER lets an uncaught child event terminate the process: an
// asynchronous spawn failure (an absent interpreter) and an early exit
// become a STABLE allowlisted code, and the caller still writes a final
// receipt.
//
// Nothing here starts a browser, reads a Cookie, calls a Provider or
// downloads media: the child is the LOCAL isolated Runtime of the preflight.

import { spawn } from "node:child_process";

/** The stable codes of the isolated Runtime owner. */
export const PREFLIGHT_RUNTIME_CODE = Object.freeze({
  INTERPRETER_MISSING: "B6_PREFLIGHT_RUNTIME_INTERPRETER_MISSING",
  SPAWN: "B6_PREFLIGHT_RUNTIME_SPAWN_FAILED",
  EXIT: "B6_PREFLIGHT_RUNTIME_EXITED",
  TIMEOUT: "B6_PREFLIGHT_RUNTIME_HEALTH_TIMEOUT",
});

/** The stable codes are part of the publishable vocabulary. */
export const PREFLIGHT_RUNTIME_CODES = Object.freeze(Object.values(PREFLIGHT_RUNTIME_CODE));

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/**
 * Start the isolated Runtime and wait for its health.
 *
 * @returns {Promise<{ok: boolean, code: string|null, child: object|null,
 *   port: number|null, facts: object}>}
 */
export async function startOwnedPreflightRuntime({
  command = null,
  args = [],
  cwd = null,
  env = process.env,
  port = null,
  healthPath = "/v1/health",
  startupTimeoutMs = 180_000,
  pollIntervalMs = 400,
  fetchImpl = null,
} = {}) {
  const facts = { attempts: 0, exitCode: null, signal: null, errorName: null };
  if (typeof command !== "string" || !command.trim()) {
    return {
      ok: false,
      code: PREFLIGHT_RUNTIME_CODE.INTERPRETER_MISSING,
      child: null,
      port,
      facts,
    };
  }
  const request = fetchImpl ?? fetch;
  let child = null;
  try {
    child = spawn(command, args, {
      cwd: cwd ?? undefined,
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
  } catch (error) {
    facts.errorName = typeof error?.name === "string" ? error.name : "Error";
    return {
      ok: false,
      code: PREFLIGHT_RUNTIME_CODE.SPAWN,
      child: null,
      port,
      facts,
    };
  }

  // The settle-once machine: the first fact wins.
  let settled = false;
  let settle = () => {};
  const promise = new Promise((resolve) => {
    settle = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
  });
  child.on("error", (error) => {
    facts.errorName = typeof error?.name === "string" ? error.name : "Error";
    settle({
      ok: false,
      code: PREFLIGHT_RUNTIME_CODE.SPAWN,
      child,
      port,
      facts: { ...facts },
    });
  });
  child.on("exit", (code, signal) => {
    facts.exitCode = typeof code === "number" ? code : null;
    facts.signal = typeof signal === "string" ? signal : null;
    settle({
      ok: false,
      code: PREFLIGHT_RUNTIME_CODE.EXIT,
      child,
      port,
      facts: { ...facts },
    });
  });

  // The health poll: it shares the SAME settle-once machine, so an exit
  // during the poll settles immediately.
  const deadline = Date.now() + startupTimeoutMs;
  while (!settled && Date.now() < deadline) {
    facts.attempts += 1;
    try {
      const response = await request(`http://127.0.0.1:${port}${healthPath}`);
      if (response && response.ok) {
        settle({
          ok: true,
          code: null,
          child,
          port,
          facts: { ...facts },
        });
        break;
      }
    } catch {
      // The Runtime is not ready yet.
    }
    await sleep(pollIntervalMs);
  }
  if (!settled) {
    settle({
      ok: false,
      code: PREFLIGHT_RUNTIME_CODE.TIMEOUT,
      child,
      port,
      facts: { ...facts },
    });
  }
  return promise;
}

/**
 * Stop an owned Runtime and prove that it is gone.
 *
 * The stop is bounded: a SIGINT, then a SIGKILL, then the exit is awaited.
 */
export async function stopOwnedPreflightRuntime({ child, timeoutMs = 4000 } = {}) {
  if (!child || child.exitCode !== null) {
    return { ok: true, stopped: true, reason: null };
  }
  try {
    child.kill("SIGINT");
  } catch {
    return { ok: false, stopped: false, reason: "the owned runtime could not be signalled" };
  }
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
      resolve();
    }, timeoutMs);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
  });
  return { ok: true, stopped: true, reason: null };
}
