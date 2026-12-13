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
import { performance } from "node:perf_hooks";

/** The stable codes of the isolated Runtime owner. */
export const PREFLIGHT_RUNTIME_CODE = Object.freeze({
  INTERPRETER_MISSING: "B6_PREFLIGHT_RUNTIME_INTERPRETER_MISSING",
  SPAWN: "B6_PREFLIGHT_RUNTIME_SPAWN_FAILED",
  EXIT: "B6_PREFLIGHT_RUNTIME_EXITED",
  TIMEOUT: "B6_PREFLIGHT_RUNTIME_HEALTH_TIMEOUT",
});

/** The stable codes are part of the publishable vocabulary. */
export const PREFLIGHT_RUNTIME_CODES = Object.freeze(Object.values(PREFLIGHT_RUNTIME_CODE));

// The wall of ONE health request of the isolated Runtime.
//
// It is independent of the startup budget: a hanging answer ends the
// request and the startup keeps its own budget.  It is a request bound and
// it never changes the startup, the stop or the startup timeout.
export const PREFLIGHT_HEALTH_REQUEST_TIMEOUT_MS = 15000;

// The TOTAL bound of the shutdown of the owned Runtime.
//
// It covers the graceful stop, the observation of the actual terminal and
// the escalation: there is no second window after it and a child that did
// not reach an observed terminal inside it keeps an UNKNOWN terminal.
export const PREFLIGHT_RUNTIME_STOP_BOUND_MS = 4000;

// The COMBINED abort signal of the owner and of a request bound.
function combineAbortSignals(...signals) {
  const list = signals.filter((value) => value && typeof value.addEventListener === "function");
  if (list.length === 0) return undefined;
  if (list.length === 1) return list[0];
  return AbortSignal.any(list);
}

/**
 * The OBSERVED terminal of one owned child.
 *
 * The observation is a FACT of the ChildProcess lifecycle: the exit code,
 * the terminating signal and whether the close was really observed.  A
 * child that is still alive when a bound expires has an UNKNOWN terminal and
 * it is never reported as a stopped child.
 */
export function observeOwnedTerminal(child) {
  if (!child) return { observed: false, exitCode: null, signal: null };
  if (child.exitCode !== null || child.signalCode !== null) {
    return { observed: true, exitCode: child.exitCode ?? null, signal: child.signalCode ?? null };
  }
  return { observed: false, exitCode: null, signal: null };
}

/**
 * The EARLY terminal promise of one owned child.
 *
 * The promise is acquired AT the spawn, before any await of the owner, so
 * the terminal of the child is never lost by a later stop and it is never
 * re-derived after the fact.
 */
export function ownedTerminalPromise(child) {
  if (!child || typeof child.once !== "function") {
    return Promise.resolve(observeOwnedTerminal(child));
  }
  return new Promise((resolve) => {
    let settled = false;
    const observe = (code, signal) => {
      if (settled) return;
      settled = true;
      resolve({
        observed: true,
        exitCode: typeof code === "number" ? code : null,
        signal: typeof signal === "string" ? signal : null,
      });
    };
    child.once("exit", observe);
    child.once("close", observe);
    const current = observeOwnedTerminal(child);
    if (current.observed) {
      settled = true;
      resolve(current);
    }
  });
}

// The CANCELLABLE sleep of the health poll: a latched stop ends the wait
// instead of running it to its end.
async function sleepCancellable(ms, signal) {
  if (signal?.aborted) return;
  await new Promise((resolve) => {
    const onAbort = () => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(() => { cleanup(); resolve(); }, ms);
    const cleanup = () => {
      if (typeof signal?.removeEventListener === "function") signal.removeEventListener("abort", onAbort);
    };
    if (typeof signal?.addEventListener === "function") {
      signal.addEventListener("abort", onAbort, { once: true });
    }
  });
}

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
  signal = null,
  onChild = null,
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
  let terminal = Promise.resolve({ observed: false, exitCode: null, signal: null });
  // The REQUEST cancellation: the external stop and the settle of the
  // child share it, so a hanging request is released by the child itself
  // and never outlives the owner.
  const requestController = new AbortController();
  const abortRequest = () => {
    try { requestController.abort(); } catch { /* the abort never throws */ }
  };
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

  // The EARLY terminal observation: it is acquired AT the spawn, before
  // the health wait, so the terminal of the child is never lost.
  terminal = ownedTerminalPromise(child);
  // The settle-once machine: the first fact wins.
  let settled = false;
  let settle = () => {};
  const promise = new Promise((resolve) => {
    settle = (result) => {
      if (settled) return;
      settled = true;
      // The settle releases the pending request: the child alone never
      // leaves a hanging await behind it.
      abortRequest();
      // The EARLY terminal promise travels with EVERY verdict: the identity
      // of the owned child is never lost by the settle.
      resolve({ ...result, terminal });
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
  // The IMMEDIATE ownership and the CANCELLATION: both are wired AFTER
  // the settle-once machine, so the exit of the child is never missed.
  if (typeof onChild === "function") {
    try { onChild(child, terminal); } catch { /* the owner keeps no active child */ }
  }
  // The CANCELLATION reaches the SAME owner: the owned child is stopped
  // through this owner and never through a competing killer.
  const cancelOwned = () => {
    // The CANCELLATION SETTLES the startup: a child that ignores the
    // graceful stop never keeps the owner waiting for the whole startup
    // budget.
    settle({
      ok: false,
      code: PREFLIGHT_RUNTIME_CODE.EXIT,
      child,
      port,
      facts: { ...facts },
    });
    try { child.kill("SIGINT"); } catch { /* the child is already gone */ }
  };
  if (signal) {
    if (signal.aborted) { cancelOwned(); abortRequest(); }
    else signal.addEventListener("abort", () => { cancelOwned(); abortRequest(); }, { once: true });
  }

  // The health poll: it shares the SAME settle-once machine, so an exit
  // during the poll settles immediately.
  const deadline = performance.now() + startupTimeoutMs;
  while (!settled && performance.now() < deadline) {
    facts.attempts += 1;
    try {
      // The request wall is bounded by BOTH its own bound and the REMAINING
      // startup budget: a request never grants a fresh window beyond the
      // startup deadline it already consumed.
      const remainingStartup = Math.max(1, deadline - performance.now());
      const requestWall = Math.max(1, Math.floor(Math.min(PREFLIGHT_HEALTH_REQUEST_TIMEOUT_MS, remainingStartup)));
      // The request and its BODY share the cancellation of the owner and
      // they have their OWN wall: a hanging answer never outlives the
      // request and the startup keeps its own budget.
      const response = await request(`http://127.0.0.1:${port}${healthPath}`, {
        signal: combineAbortSignals(requestController.signal, AbortSignal.timeout(requestWall)),
      });
      if (response && response.ok) {
        // The BODY of the health answer is read INSIDE the SAME wall: a
        // header that arrives without its body never holds the startup
        // beyond the request bound, and the cancellation of the owner
        // releases the pending body as well.  The request bound stays
        // independent of the startup budget and it is never replaced.
        await response.text();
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
    // The poll sleep NEVER exceeds the REMAINING startup budget: the
    // startup keeps its own deadline.
    await sleepCancellable(
      Math.min(pollIntervalMs, Math.max(0, deadline - performance.now())),
      requestController.signal,
    );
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
 * The stop is bounded: a SIGINT, then the OBSERVED terminal of the child,
 * then the escalation when the bound is exhausted.  The bound is the TOTAL
 * bound of the stop and there is no second window after it.  A child that
 * did not reach an observed terminal keeps an UNKNOWN terminal and the stop
 * is a NEGATIVE fact.
 */
export async function stopOwnedPreflightRuntime({
  child,
  timeoutMs = PREFLIGHT_RUNTIME_STOP_BOUND_MS,
  terminal = null,
} = {}) {
  // The MEASURED total shutdown of THIS stop: the bound belongs to the
  // owner and the measurement is the fact of this run.
  const startedAt = performance.now();
  if (!child || child.exitCode !== null) {
    return {
      ok: true,
      stopped: true,
      reason: null,
      terminal: observeOwnedTerminal(child),
      shutdownMs: performance.now() - startedAt,
      boundExhausted: false,
    };
  }
  const observed = terminal && typeof terminal.then === "function" ? terminal : ownedTerminalPromise(child);
  try {
    child.kill("SIGINT");
  } catch {
    return {
      ok: false, stopped: false,
      reason: "the owned runtime could not be signalled",
      terminal: observeOwnedTerminal(child),
      shutdownMs: performance.now() - startedAt,
      boundExhausted: false,
    };
  }
  // The TOTAL bound of the stop: the observation of the REAL exit shares
  // it with the escalation and there is no second window after it.
  let timer;
  let outcome;
  try {
    outcome = await Promise.race([
      observed.then((fact) => ({ fact })),
      new Promise((resolve) => {
        const deadline = startedAt + timeoutMs;
        const expire = () => {
          const remaining = deadline - performance.now();
          if (remaining > 0) timer = setTimeout(expire, Math.ceil(remaining));
          else resolve({ fact: null });
        };
        timer = setTimeout(expire, Math.max(0, Math.ceil(deadline - performance.now())));
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
  if (outcome.fact) {
    return {
      ok: true,
      stopped: true,
      reason: null,
      terminal: outcome.fact,
      shutdownMs: performance.now() - startedAt,
      boundExhausted: false,
    };
  }
  // The bound is exhausted: the child is escalated ONCE and its terminal
  // stays UNKNOWN.  The escalation is the last action of this owner and
  // the resources that may still be used are retained by the caller.
  try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
  return {
    ok: false,
    stopped: false,
    reason: "the owned runtime did not reach an observed terminal within the stop bound",
    terminal: { observed: false, exitCode: null, signal: null },
    shutdownMs: performance.now() - startedAt,
    // The FACT that the TOTAL bound was exhausted: it is a fact of the
    // owner and it never depends on a timing tolerance.
    boundExhausted: true,
  };
}
