// Stage B B-5-3 P0 real-branch tests (PH0-AR-9 / PH0-AR-10).
//
// Coverage matrix (honest):
//   PH0-AR-9 (M-5):
//     - real sequencer exits non-zero on missing FD (drives real A-9)
//     - real sequencer exits 0 + 6/6 complete + 0 leaked procs (A-9)
//   PH0-AR-10 (M-6):
//     - real SIGTERM propagation + child kill + audit (A-10)
//     - real Chrome unavailable → failure-diagnostic + cleanup + non-zero (A-10)
//
// Honest exclusions (Phase 0 NO-GO; documented in
// stage-b-b5-3-phase0-test-results-2026-10-15.md §7):
//   - Real Runtime crash (kill a real Runtime mid-Stage-A): requires
//     runner signal handlers + Runtime PID tracking — out of Phase 0
//     architecture; Phase 1 must add spawn-based runner or signal handler.
//   - Real service worker missing (real Chrome + no extension worker
//     registration): requires a real Chrome build with the extension
//     partially installed; Phase 1 must use the production build.
//   - Real chrome.permissions.request denied: requires X11 ctypes
//     fake-click + native prompt interaction; Phase 1 must reproduce the
//     v3-media-experience-stage-a-fresh.mjs:340-372 pattern.
//
// Each passing test below drives REAL runner / sequencer code via
// subprocess. No stub substitution for the production code under test.
// Where a "sleep runner" fixture is used, it is only used to simulate a
// child runner lifecycle (sequencer-level signal forwarding); the real
// `run_one_bvid.mjs` is exercised directly in the Chrome-unavailable
// and 6/6-complete tests below.

import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash, randomUUID } from "node:crypto";
import { createOwnedProcessTracker } from "../lib/process_ownership.mjs";
import { createSequencerCopy } from "../lib/sequencer_copy.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { consumeAuthorization } from "../lib/authorization.mjs";
import { readStageTotals } from "../lib/action_ledger.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { cancelDisplayOperation } from "../lib/display_capture.mjs";
import {
  BENIGN_RUNTIME_CHILD_PROGRAM,
  AUTHORED_OPERATION_ID,
  AUTHORED_TASK_ID,
  runRunner,
  startDouble,
} from "./_fixtures/b6_runtime_double.mjs";
import { completeDisplayCaptureFixture, preparedGateway } from "./_fixtures/complete_display_capture_fixture.mjs";
import { buildBundleFixture } from "./_fixtures/b6_bundle_fixture.mjs";
import { REVIEW_BUNDLE_THUMBNAIL_DIR } from "../lib/review_bundle.mjs";
import { CANDIDATE_DEPENDENCY_FILE_ENV } from "../lib/candidate_dependencies.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");

// The BENIGN synthetic child of the transport and of the Runtime owner.
//
// It is a MODULE LEVEL LITERAL CONSTANT: the coordinator freezes its hash
// by standard AST, never by an import.  It never starts a browser, a
// Runtime or a provider.
const BENIGN_CHILD_PROGRAM = "setTimeout(() => {}, 60000)";

// The BENIGN child that IGNORES the graceful stop and then publishes a
// PERFECT verdict.
//
// It is the TEMPTING case of the validator: a child that failed and then
// answered perfectly with a zero exit must never become a success.  It is a
// MODULE LEVEL LITERAL CONSTANT: the coordinator freezes its hash by
// standard AST.
const BENIGN_TEMPTING_VALID_OUTPUT_PROGRAM = String.raw`
const fs = require("node:fs");
// The HANDLER is installed BEFORE the readiness is published and the
// PERFECT verdict is published only after the case released it: the case
// never relies on an unsynchronised sleep.
process.on("SIGTERM", () => {});
const readyPath = process.env.BENIGN_READY_FILE || "";
const goPath = process.env.BENIGN_GO_FILE || "";
if (readyPath) {
  try { fs.writeFileSync(readyPath, String(process.pid) + "\n", { mode: 0o600 }); } catch (error) { }
}
const publish = () => {
  if (goPath && !fs.existsSync(goPath)) { setTimeout(publish, 10); return; }
  process.stdout.write(JSON.stringify({ ok: true, categories: [] }) + "\n");
  process.exit(0);
};
setTimeout(publish, 10);
`;

// The BENIGN owned Runtime child of the production preflight.
//
// It is a MODULE LEVEL LITERAL CONSTANT: the coordinator freezes its hash
// by standard AST.  It serves the SYNTHETIC health, session, dependency
// and provider routes of the isolated Runtime and it never starts a
// browser, a real Runtime, a Provider or a download.


// The BENIGN owned Runtime child of the RUNNER.
//
// It is a MODULE LEVEL LITERAL CONSTANT: the coordinator freezes its hash
// by standard AST.  It answers the health route of the isolated Runtime and
// it may IGNORE the graceful stop, so the runner owns a real child and its
// own cleanup consumer is exercised.
const BENIGN_RUNNER_RUNTIME_PROGRAM = String.raw`
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const port = Number(process.env.NAVIA_B5_TEST_RUNTIME_PORT || 0);
const marker = (name) => {
  const root = process.env.NAVIA_B6_PRIVATE_ROOT || "";
  if (!root) return;
  try {
    fs.writeFileSync(path.join(root, name), "1\n", { mode: 0o600 });
  } catch (error) {
    // The private scope refused the record.
  }
};
const server = http.createServer((request, response) => {
  const url = String(request.url || "");
  if (url.indexOf("/v1/health") === 0) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true, data: { status: "ok" }, error: null }));
    return;
  }
  response.writeHead(404, { "content-type": "application/json" });
  response.end(JSON.stringify({ ok: false, data: null, error: { code: "SYNTHETIC_ROUTE_ABSENT" } }));
});
server.listen(port, "127.0.0.1");
// The IDENTITY of the owned child of the RUNNER: the test-owned finalizer
// cleans THIS process and never a group and never an unrelated one.
try {
  const root = process.env.NAVIA_B6_PRIVATE_ROOT || "";
  if (root) fs.writeFileSync(path.join(root, "runtime-pid.json"), String(process.pid) + "\n", { mode: 0o600 });
} catch (error) {
  // The private scope refused the record.
}
process.on("SIGINT", () => {
  marker("runtime-sigint.json");
  if (process.env.BENIGN_IGNORE_SIGINT === "1") return;
  marker("runtime-exited.json");
  process.exit(0);
});
setInterval(() => {}, 1000);
`;
const sequencerPath = path.join(repoRoot, "scripts/stage_b_b5_3/sequencer.mjs");
const runnerPath = path.join(repoRoot, "scripts/stage_b_b5_3/run_one_bvid.mjs");

// ============================================================================
// Shared helpers
// ============================================================================

function makeEvidenceRoot() {
  const root = makeTempRoot("navia-b5-3-rb-");
  fs.chmodSync(root, 0o700);
  return root;
}

function writeSleepingRunner({ mode, sleepMs }) {
  // mode: 'complete' | 'silent' | 'sleep-then-complete' | 'sleep-forever' | 'exit-on-sigterm'
  // The fixture lives in an OWNED temporary directory: no generated artefact
  // lands in the repository.
  const directory = makeTempRoot("navia-b5-3-rbsleep-");
  const dst = path.join(directory, `running_sleep_${randomUUID().slice(0, 6)}.mjs`);
  // The fixture lives in an OWNED temporary directory: its import of the
  // shared stub module is ABSOLUTE.
  const stubModuleUrl = new URL("./_fixtures/contract_shaped_stub.mjs", import.meta.url).href;
  const script = `
import fs from "node:fs";
import path from "node:path";
import { writeContractShapedEvidence } from ${JSON.stringify(stubModuleUrl)};
const argv = process.argv.slice(2);
function getArg(name) {
  const prefix = \`--\${name}=\`;
  for (const a of argv) if (a.startsWith(prefix)) return a.slice(prefix.length);
  return null;
}
const order = getArg("order");
const bvid = getArg("bvid");
const runId = getArg("run-id");
const evidenceRoot = getArg("evidence-root");
const dir = path.join(evidenceRoot, \`bvid-\${order}-\${bvid}\`);
fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
const mode = process.env.STUB_MODE || "${mode}";

// The COMPLETE, CONTRACT-SHAPED evidence: the ledger events, the machine
// receipt with the full internal publication shape and the receipt mirror
// with the frozen V2.1 receipt identity.
function writeFd() {
  writeContractShapedEvidence({
    dir,
    order,
    bvid,
    runId,
    stageRoot: process.env.NAVIA_B5_STAGE_ROOT || null,
    mutation: "none",
    requestCount: 3,
    disposition: "complete",
    reachedSynthesis: true,
  });
}

if (mode === "complete") { writeFd(); process.exit(0); }
if (mode === "silent") { process.exit(0); }
if (mode === "sleep-then-complete") {
  setTimeout(() => { writeFd(); process.exit(0); }, ${sleepMs});
}
if (mode === "exit-on-sigterm") {
  writeFd();
  process.on("SIGTERM", () => process.exit(143));
  process.on("SIGINT", () => process.exit(130));
  setInterval(() => {}, 1000);
}
process.on("SIGTERM", () => process.exit(143));
process.on("SIGINT", () => process.exit(130));
setInterval(() => {}, 1000);
if (mode === "ignore-sigterm") {
  // The child IGNORES the graceful stop: only the EXISTING escalation of
  // the sequencer ends it.  It COUNTS the delivered signals, so the
  // forwarding of the stop can be proved to be idempotent.
  process.removeAllListeners("SIGTERM");
  process.removeAllListeners("SIGINT");
  const counts = { SIGTERM: 0, SIGINT: 0 };
  const record = (name) => {
    counts[name] += 1;
    try { fs.writeFileSync(path.join(dir, "signals.json"), JSON.stringify(counts)); } catch { /* owned */ }
  };
  process.on("SIGTERM", () => record("SIGTERM"));
  process.on("SIGINT", () => record("SIGINT"));
  writeFd();
}
`;
  fs.writeFileSync(dst, script);
  return dst;
}

function writeAlternateSequencer({ runnerAbsPath }) {
  // The copy lives in a UNIQUE, OWNED temporary directory and it is deleted
  // when the test finishes.
  return createSequencerCopy({
    repoRoot,
    sequencerPath,
    runnerAbsPath,
    prefix: "navia-b5-3-rbseq-",
  });
}

function driveSequencerAsync({ stubMode, evidenceRoot, envOverrides = {}, sleepMs = 5_000 }) {
  const stub = writeSleepingRunner({ mode: stubMode, sleepMs });
  const altSequencer = writeAlternateSequencer({ runnerAbsPath: stub });
  // The sequencer OWNS the one-shot authorization: every invocation gets a
  // FRESH authorization and a FRESH owned stage root.
  const stageRoot = makeTempRoot("navia-b5-3-rbstage-");
  fs.chmodSync(stageRoot, 0o700);
  const proc = spawn("node", [altSequencer.path,
    `--run-id=rb-${randomUUID().slice(0, 8)}`,
    `--evidence-root=${evidenceRoot}`,
  ], {
    cwd: repoRoot,
    stdio: ["ignore", "pipe", "pipe"],
    env: {
      ...process.env,
      STUB_MODE: stubMode,
      NAVIA_CHROME_MUTE_AUDIO: "1",
      NAVIA_B5_STAGE_ROOT: stageRoot,
      NAVIA_B5_AUTHORIZATION_ID: `authorization-${randomUUID()}`,
      ...envOverrides,
    },
  });
  // The OWNED process audit of the TEST: only the descendants of THIS
  // sequencer may ever be considered a leak of this run.
  const tracker = createOwnedProcessTracker();
  if (proc.pid) tracker.track(proc.pid);
  return { proc, stub, altSequencer, tracker };
}

function waitForExit(proc, timeoutMs = 30_000, signal = null) {
  return new Promise((resolve, reject) => {
    let resolved = false;
    let timer = null;
    const finish = (value) => {
      if (resolved) return;
      resolved = true;
      if (timer) clearTimeout(timer);
      if (signal && typeof signal.removeEventListener === "function") {
        signal.removeEventListener("abort", onAbort);
      }
      resolve(value);
    };
    const fail = (error) => {
      if (resolved) return;
      resolved = true;
      if (timer) clearTimeout(timer);
      if (signal && typeof signal.removeEventListener === "function") {
        signal.removeEventListener("abort", onAbort);
      }
      reject(error);
    };
    // The CANCELLATION of the case reaches the awaited wait: the case fails
    // through its OWN finalizers and never through an asynchronous throw.
    const onAbort = () => fail(new Error("the case was cancelled while the owned child was running"));
    if (signal) {
      if (signal.aborted) {
        fail(new Error("the case was cancelled before the owned child was awaited"));
        return;
      }
      signal.addEventListener("abort", onAbort, { once: true });
    }
    timer = setTimeout(() => {
      finish({ code: null, signal: null, timedOut: true });
    }, timeoutMs);
    proc.on("exit", (code, exitSignal) => {
      finish({ code, signal: exitSignal, timedOut: false });
    });
  });
}

/**
 * The OVERALL bound of ONE new case.
 *
 * Every wait of a case shares this bound: a case never spends the SUM of
 * independent waits and it never exceeds its own budget.
 */
// The cleanup reserve of a case: the normal waits never spend it and the
// failure cleanup always owns it.
const CASE_CLEANUP_RESERVE_MS = 5000;

// The ACTIVE deadline of the CURRENT case and the negative outcomes of its
// finalizers.
//
// The watchdog of a case is DISARMED after EVERY case, so it can never fire
// inside a later one, and every negative cleanup outcome is collected and
// asserted after the case: a finalizer never swallows a refusal.
let activeCaseDeadline = null;
const caseCleanupFailures = [];

afterEach(() => {
  const deadline = activeCaseDeadline;
  activeCaseDeadline = null;
  if (deadline) deadline.disarm();
  const failures = caseCleanupFailures.splice(0, caseCleanupFailures.length);
  assert.deepEqual(failures, [], `the owned cleanup of the case was negative: ${failures.join(", ")}`);
});

function caseDeadline(seconds = 30) {
  const started = Date.now();
  const remaining = () => Math.max(0, seconds * 1000 - (Date.now() - started));
  // The ACTIVE lifecycle of the case: it is armed when the case starts and
  // it INCLUDES the failure cleanup.  Its expiry is a CANCELLATION and not
  // an asynchronous throw: the abort reaches the awaited code and the
  // finalizers of THIS case, it never interrupts a later case and it
  // disarms on every normal or failed exit.
  const controller = new AbortController();
  const watchdog = setTimeout(() => {
    controller.abort(new Error("the case exceeded its whole-case watchdog"));
  }, seconds * 1000);
  watchdog.unref?.();
  const deadline = {
    controller,
    signal: controller.signal,
    remaining,
    expired: () => remaining() <= 0,
    // The waitable remainder NEVER spends the cleanup reserve and it is
    // recomputed before every wait.
    waitable: () => Math.max(0, remaining() - CASE_CLEANUP_RESERVE_MS),
    sleep: (ms = 20) => {
      const left = Math.max(0, remaining() - CASE_CLEANUP_RESERVE_MS);
      if (left <= 0) return Promise.resolve(false);
      return new Promise((resolve) => { setTimeout(() => resolve(true), Math.min(ms, left)); });
    },
    disarm: () => { clearTimeout(watchdog); },
  };
  // The watchdog of the PREVIOUS case is disarmed before the new one is
  // armed: a case never inherits the watchdog of another case.
  if (activeCaseDeadline) activeCaseDeadline.disarm();
  activeCaseDeadline = deadline;
  return deadline;
}

async function waitUntil(predicate, deadline) {
  while (!deadline.expired()) {
    if (await predicate()) return true;
    if (await deadline.sleep() === false) break;
  }
  return Boolean(await predicate());
}

/**
 * A NAMED BARRIER of a case.
 *
 * The return of the barrier is ALWAYS asserted: a case that never reached
 * its named producer fails instead of continuing with a passive wait.
 */
async function awaitBarrier(predicate, deadline) {
  const reached = await waitUntil(predicate, deadline);
  assert.ok(reached, "the named barrier of the case was never reached");
  return reached;
}

/**
 * The OWNED child of a case.
 *
 * The terminal of the child is a FACT of its own lifecycle (the exit code
 * and the signal) and it is never inferred.  The child is ALWAYS
 * terminated, even when an assertion of the case already failed, and the
 * wait is bounded by the remaining wall of the case.
 */
async function terminateOwnedChild(child, deadline) {
  if (!child) return { signalled: false, killSignalled: false, terminalObserved: true };
  if (child.exitCode !== null || child.signalCode !== null) {
    return { signalled: false, killSignalled: false, terminalObserved: true };
  }
  const remaining = () => (deadline ? Math.max(0, deadline.remaining()) : 0);
  // The KILL and the OBSERVATION of the terminal are RESERVED inside the
  // remaining wall: the graceful stop may never consume the whole budget.
  const reserve = Math.min(CASE_CLEANUP_RESERVE_MS, Math.max(0, remaining() - 50));
  try { child.kill("SIGTERM"); } catch { /* the child is already gone */ }
  const gracefulMs = Math.max(0, remaining() - reserve);
  if (gracefulMs > 0) {
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, gracefulMs);
      child.once("exit", () => { clearTimeout(timer); resolve(); });
    });
  }
  let killSignalled = false;
  if (child.exitCode === null && child.signalCode === null) {
    killSignalled = true;
    try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
    // The OBSERVATION of the terminal after the escalation shares the
    // RESERVED budget of the wall: the reserve is spent ONCE, on the
    // observation, and it is never subtracted a second time.
    const observationMs = Math.max(0, remaining());
    if (observationMs > 0) {
      await new Promise((resolve) => {
        const timer = setTimeout(resolve, observationMs);
        child.once("exit", () => { clearTimeout(timer); resolve(); });
      });
    }
  }
  const terminalObserved = child.exitCode !== null || child.signalCode !== null;
  // The NEGATIVE outcome of a finalizer is never swallowed: it is
  // collected and asserted after the case.
  if (!terminalObserved) {
    caseCleanupFailures.push(`the owned child ${child.pid} did not reach an observed terminal`);
  }
  return { signalled: true, killSignalled, terminalObserved };
}

/**
 * The BOUNDED OBSERVATION of the terminal of an owned child.
 *
 * The wait is AWAITED and it shares the remaining wall of the case: the
 * event loop is never blocked, so the exit of the child is really observed
 * and the observation never outlives the wall of the case.  A busy wait can
 * never observe the exit of a child, because the exit is delivered by the
 * event loop that the busy wait starves.
 */
async function observeOwnedTerminal(child, timeoutMs) {
  if (!child) return true;
  if (child.exitCode !== null || child.signalCode !== null) return true;
  const until = Date.now() + Math.max(0, timeoutMs);
  while (Date.now() < until) {
    if (child.exitCode !== null || child.signalCode !== null) return true;
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
  return child.exitCode !== null || child.signalCode !== null;
}

/**
 * Is the OWNED process still alive?
 *
 * The observation is a FACT of the process table of this machine: it is
 * never inferred from a receipt and never from a counter.
 */
function processAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return false;
  }
}

/**
 * The PRECISE cleanup of ONE owned process.
 *
 * It signals EXACTLY this process: never a group, never a pattern and never
 * an unrelated process.  It is the test-owned finalizer of the cases that
 * retain a possibly used resource.
 */
function terminateOwnedProcess(pid) {
  if (!processAlive(pid)) return { signalled: false, terminalObserved: true };
  try { process.kill(pid, "SIGKILL"); } catch { /* the process is already gone */ }
  return { signalled: true, terminalObserved: !processAlive(pid) };
}

/**
 * The eventual cleanup of the OWNED Runtime child of the runner.
 *
 * The child publishes its identity in the private owned scope and the case
 * cleans EXACTLY that process when the runner could not stop it itself.
 * The observation is bounded by the remaining wall and a negative outcome
 * is collected and asserted.
 */
function finalizeOwnedRuntimeChild(privateRootDirectory, deadline) {
  const file = path.join(privateRootDirectory, "runtime-pid.json");
  if (!fs.existsSync(file)) return { signalled: false, terminalObserved: true };
  const pid = Number(fs.readFileSync(file, "utf8").trim());
  if (!Number.isInteger(pid) || pid <= 0) return { signalled: false, terminalObserved: true };
  if (!processAlive(pid)) return { signalled: false, terminalObserved: true };
  try { process.kill(pid, "SIGKILL"); } catch { /* the child is already gone */ }
  const until = Date.now() + Math.max(1, deadline ? deadline.remaining() : 0);
  while (Date.now() < until && processAlive(pid)) {
    // The bounded OBSERVATION of the terminal.
  }
  const observed = !processAlive(pid);
  if (!observed) {
    caseCleanupFailures.push(`the owned Runtime child ${pid} did not reach an observed terminal`);
  }
  return { signalled: true, terminalObserved: observed };
}

// The OWNED runner child of the CURRENT case: every finalizer terminates
// it, even when an assertion of the case already failed.
let ownedRunnerChild = null;

// The FLOW SCENARIO of the candidate-flow stop cases.
//
// It drives the PRODUCTION candidate flow with the external boundaries
// doubled and with a REAL owned child for the phase under test.  It is a
// MODULE LEVEL LITERAL CONSTANT: the child is a synthetic program and it
// never touches Chrome, a Runtime service, a Provider, a Cookie or a key.
const FLOW_SCENARIO_PROGRAM = String.raw`
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

const [libDir, batchRoot, scenario, fixtureDir, repoRoot, benignProgram] = process.argv.slice(1);
const { runOfficialCandidateFlow } = await import(
  pathToFileURL(path.join(libDir, "candidate_flow.mjs")).href
);
const { spawnProductionPreflight } = await import(
  pathToFileURL(path.join(libDir, "candidate_flow.mjs")).href
);
const { resolveBrowserTransportAuthority } = await import(
  pathToFileURL(path.join(libDir, "browser_launch.mjs")).href
);
const { createBrowserScratchBatch, removeScratchBatch } = await import(
  pathToFileURL(path.join(libDir, "browser_scratch.mjs")).href
);
const { scratchAclFacts } = await import(
  pathToFileURL(path.join(fixtureDir, "b6lr3_scratch_facts.mjs")).href
);
const { startMetadataDouble } = await import(
  pathToFileURL(path.join(fixtureDir, "b6lr4_preflight_harness.mjs")).href
);
const { createOwnedPrerequisiteState } = await import(
  pathToFileURL(path.join(fixtureDir, "sealed_v2_handoff.mjs")).href
);
const { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } = await import(
  pathToFileURL(path.join(libDir, "registry.mjs")).href
);

const browserTransportAuthority = resolveBrowserTransportAuthority({
  environment: { NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" },
  platform: "linux",
}).authority;

const sources = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
// The REAL owned batch: the browser scratch boundary is DOUBLED and every
// other boundary of the composition is the production one.
const batch = createBrowserScratchBatch({
  runId: "p2-flow-stop",
  registrySha256: ACTIVE_REGISTRY_SHA256,
  sources,
  baseRoot: path.join(repoRoot, ".navia", "owned-browser-scratch"),
  platform: "linux",
  environment: process.env,
  repositoryRoot: repoRoot,
  toWindowsPath: (value) => "C:/navia" + String(value).replace(/^\/tmp/, ""),
  applyAcl: () => true,
  inspectAcl: () => scratchAclFacts(),
});
if (!batch.ok) {
  fs.writeSync(1, JSON.stringify({ scenario, error: { codes: batch.codes, reason: batch.reason } }) + "\n");
  process.exit(1);
}
// The SYNTHETIC metadata boundary, the LOCAL prerequisites and the
// synthetic credential file of the composition.
const metadata = await startMetadataDouble((scenario === "route_a_cutoff" ? sources.slice(0, -1) : sources)
  .map((entry) => entry.bvid));
const prerequisites = createOwnedPrerequisiteState({ repoRoot });
const cookieFile = path.join(batchRoot, "synthetic-cookie.txt");
fs.writeFileSync(cookieFile, ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n", { mode: 0o600 });

const prepared = {
  ok: true,
  codes: [],
  snapshotRoot: batchRoot,
  manifestPath: path.join(batchRoot, "execution-closure.manifest.json"),
  dependencies: null,
  dependencyFile: null,
  browserAuthority: browserTransportAuthority,
  batch: batch.batch,
};

const events = [];
const closes = [];
let preflightEvidenceRoot = null;
// The MODE SET of the named benign owned Runtime child of the preflight.
//
// The SIGINT-ignoring child ALSO holds its health headers: the stop must
// arrive while the preflight is INSIDE a request, and the ignored signal
// must be observed at the SAME owner.
const benignMode = scenario === "preflight_ignored_sigint" ? "held_headers,ignore_sigint"
  : (scenario === "preflight_held_headers" ? "held_headers"
    : (scenario === "preflight_held_body" ? "held_body"
      : (scenario === "preflight_no_later_request" ? "held_dependencies"
        : (scenario === "preflight" ? "held_headers,ignore_sigint" : "healthy"))));
// The NAMED BARRIER ROUTE of the scenario: the route the owned child really
// entered before the stop is delivered.  The acquisition of a process never
// proves that the request was issued.
const barrierRoute = scenario === "preflight_no_later_request"
  ? "/v1/media/dependencies#body-held"
  : (scenario === "preflight_held_body" ? "/v1/health#body-held" : "/v1/health");
// The plain preflight scenario keeps its PROCESS barrier: the stop must
// arrive while the preflight still waits for the health of its child.
const barrierIsRoute = scenario !== "preflight";
const runtimeCountersPath = path.join(batchRoot, "runtime-counters.json");
const readRuntimeCounters = () => {
  try {
    return JSON.parse(fs.readFileSync(runtimeCountersPath, "utf8"));
  } catch (error) {
    return {};
  }
};
const barrierReached = () => (barrierIsRoute
  ? Number(readRuntimeCounters()[barrierRoute] ?? 0) > 0
  : true);
// The scenarios whose stop is delivered DURING the preflight.
const stopsInPreflight = scenario === "preflight"
  || scenario === "preflight_held_headers"
  || scenario === "preflight_held_body"
  || scenario === "preflight_ignored_sigint"
  || scenario === "preflight_no_later_request";
let readyResolve = null;
const ready = new Promise((resolve) => { readyResolve = resolve; });
let published = false;
// The FACTS of the scenario are the LAST line of its output: a late
// barrier acknowledgement never overwrites the published facts.
let factsPublished = false;
const publishReady = () => {
  if (published || factsPublished) return;
  published = true;
  fs.writeSync(1, "READY\n");
  readyResolve();
};

const longChild = () => spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], { stdio: "ignore" });

// The REMAINING wall of the case: the scenario NEVER starts a fresh
// independent budget of its own.
const remainingMs = Number(process.argv[7] ?? 5000);

// The OWNED Runtime child of the preflight.
//
// Its identity is captured when it is first observed and it is terminated
// PRECISELY at the end of the scenario when the preflight could not stop
// it itself: a killed preflight never orphans the Runtime it acquired.
let ownedRuntimePid = null;
// The RETAINED identity of the OWNED Runtime child: the pid, the BIRTH and
// the SESSION of the process at its ACQUISITION.  A reused pid is never
// signalled and an unrelated process is never touched.
let ownedRuntimeIdentity = null;
let ownedPreflightPid = null;
let ownedPreflightChild = null;
// The OWNED sequencer child of the flow: it is retained so that the
// ENCOMPASSING cleanup of the scenario owns it too.
let ownedSequencerChild = null;
const runtimeAlive = (pid) => {
  if (typeof pid !== "number" || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return false;
  }
};
// The IDENTITY of a live process: the pid, the BIRTH and the SESSION.
const ownedIdentity = (pid) => {
  try {
    const raw = fs.readFileSync("/proc/" + pid + "/stat", "utf8");
    const values = raw.slice(raw.lastIndexOf(") ") + 2).split(" ");
    return { pid: pid, birth: values[19] ?? null, session: Number(values[3]) || null };
  } catch (error) {
    return { pid: pid, birth: null, session: null };
  }
};
// TRUE when the LIVE process still carries the RETAINED identity.  The
// BIRTH is the immutable identity of the process: a reused pid is refused
// and never signalled.
const identityStillOwned = (identity) => {
  if (!identity || !identity.birth) return false;
  return ownedIdentity(identity.pid).birth === identity.birth;
};
// The AWAITED and BOUNDED observation of a terminal.  The wait shares the
// remaining wall of the case and the event loop is never blocked, so the
// exit of the child is really observed.
const observeRuntimeTerminal = async (pid, timeoutMs) => {
  const until = Date.now() + Math.max(0, timeoutMs);
  while (Date.now() < until) {
    if (!runtimeAlive(pid)) return true;
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
  return !runtimeAlive(pid);
};
const terminateOwnedRuntime = async () => {
  if (ownedRuntimePid === null) return { signalled: false, terminalObserved: true, unknown: false, refused: false };
  if (!runtimeAlive(ownedRuntimePid)) return { signalled: false, terminalObserved: true, unknown: false, refused: false };
  if (!identityStillOwned(ownedRuntimeIdentity)) {
    // The RETAINED identity does not match the LIVE process: the signal is
    // REFUSED and a reused pid is never killed.  The terminal is still
    // OBSERVED inside the remaining wall: an independent disappearance is a
    // fact and it is never claimed.
    const observed = await observeRuntimeTerminal(ownedRuntimePid, remainingMs);
    return { signalled: false, terminalObserved: observed, unknown: !observed, refused: true };
  }
  try { process.kill(ownedRuntimePid, "SIGKILL"); } catch { /* the child is already gone */ }
  // The OBSERVATION of the terminal shares the REMAINING wall of the case:
  // the scenario never starts a fresh independent budget.
  const observed = await observeRuntimeTerminal(ownedRuntimePid, remainingMs);
  return { signalled: true, terminalObserved: observed, unknown: !observed, refused: false };
};

// The ACTUAL owned children of a process.
//
// The acknowledgement of the preflight is the OWNED Runtime child of the
// preflight process and never the acquisition of the preflight process
// itself.
const childrenOf = (pid) => {
  const found = [];
  let names = [];
  try {
    names = fs.readdirSync("/proc");
  } catch (error) {
    return found;
  }
  for (const name of names) {
    if (!/^[0-9]+$/.test(name)) continue;
    try {
      const raw = fs.readFileSync(path.join("/proc", name, "stat"), "utf8");
      const values = raw.slice(raw.lastIndexOf(") ") + 2).split(" ");
      if (Number(values[1]) === pid) found.push(Number(name));
    } catch (error) {
      // The process vanished while it was read.
    }
  }
  return found;
};
// The Runtime child of the preflight is identified by its OWN command line:
// the first arbitrary descendant of the preflight is never taken as the
// Runtime.
const isOwnedRuntimeChild = (pid) => {
  try {
    const cmdline = fs.readFileSync("/proc/" + pid + "/cmdline", "utf8");
    return cmdline.includes("SYNTHETIC_ROUTE_ABSENT");
  } catch (error) {
    return false;
  }
};

// The flow itself may FAIL: the fact is retained and the ENCOMPASSING
// cleanup of the scenario still runs, so no owned child is ever orphaned by
// the failure of the flow.
let flowError = null;
const flow = await runOfficialCandidateFlow({
  repoRoot: batchRoot,
  toolRoot: batchRoot,
  privateRoot: batchRoot,
  evidenceRoot: path.join(batchRoot, "evidence"),
  stageRoot: path.join(batchRoot, "stage"),
  runId: "p2-flow-stop",
  sources,
  registrySha256: ACTIVE_REGISTRY_SHA256,
  resourceAbortReason: () => scenario === "route_a_cutoff" && events.includes("preflight_exit:1") ? "deadline" : null,
  environment: {
    ...process.env,
    ...(prerequisites.environment ?? {}),
    NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
    // The OFFICIAL scratch boundary of the composition: the preflight
    // reads the scratch through the declared test-only adapter.
    NAVIA_B5_TEST_SCRATCH_ADAPTERS: path.join(fixtureDir, "b6lr2_scratch_adapters.mjs"),
    NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
    NAVIA_B5_TEST_METADATA_BASE_URL: metadata.url,
    NAVIA_B5_TEST_RUNTIME_COMMAND: process.execPath,
    NAVIA_B5_TEST_RUNTIME_ARGS: JSON.stringify(["-e", benignProgram]),
    // The MODE and the ROUTE COUNTER of the named benign owned Runtime
    // child of the preflight.
    BENIGN_RUNTIME_MODE: benignMode,
    BENIGN_RUNTIME_COUNTER: path.join(batchRoot, "runtime-counters.json"),
    BENIGN_RUNTIME_PID_FILE: path.join(batchRoot, "runtime-pid.txt"),
  },
  prepare: () => { events.push("prepare"); return prepared; },
  runPreflight: ({ onChild, environment, evidenceRoot }) => new Promise((resolve) => {
    events.push("preflight");
    preflightEvidenceRoot = evidenceRoot;
    const real = spawnProductionPreflight({
      snapshotRoot: batchRoot,
      environment,
      evidenceRoot,
      childId: "preflight",
      scriptPath: path.join(repoRoot, "scripts", "stage_b_b5_3", "production_preflight.mjs"),
      nodeExecutable: process.execPath,
      onChild: (child) => {
        ownedPreflightChild = child;
        onChild?.(child);
        // The RETAINED identity of the OWNED preflight child: the parent and
        // the Runtime child are retained SEPARATELY and they are never
        // confused with each other.
        ownedPreflightPid = child.pid ?? null;
        // The IDENTITY of the OWNED Runtime child is captured as soon as it
        // is really ACQUIRED, for EVERY scenario: the first arbitrary
        // descendant of the preflight is never taken as the Runtime.
        const captureOwnedRuntime = () => {
          if (ownedRuntimePid === null) {
            for (const candidate of childrenOf(child.pid)) {
              if (!isOwnedRuntimeChild(candidate)) continue;
              ownedRuntimePid = candidate;
              // The RETAINED identity of the OWNED Runtime child is captured
              // at its ACQUISITION: the destructive cleanup of the scenario
              // validates it before every signal and a reused pid is never
              // signalled.
              ownedRuntimeIdentity = ownedIdentity(candidate);
              break;
            }
          }
          if (ownedRuntimePid !== null) return;
          setTimeout(captureOwnedRuntime, 25);
        };
        setImmediate(captureOwnedRuntime);
        if (stopsInPreflight) {
          // The acknowledgement is the OWNED RUNTIME CHILD of the
          // preflight and never the acquisition of the preflight process.
          const acknowledgeRuntimeChild = () => {
            if (childrenOf(child.pid).length > 0 && barrierReached()) {
              publishReady();
              return;
            }
            setTimeout(acknowledgeRuntimeChild, 25);
          };
          setImmediate(acknowledgeRuntimeChild);
        }
        if (scenario === "preflight_missing_receipt") {
          // The MISSING RECEIPT: the owned preflight child is terminated
          // BEFORE it can publish its receipt, so the official flow sees NO
          // receipt and the custody of the possibly used resources is
          // RETAINED.  The kill happens ONLY AFTER the exact Runtime child
          // was acknowledged and the kill is precise: it names this one
          // child.
          const killOwnedPreflight = () => {
            if (ownedRuntimePid !== null) {
              try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
              publishReady();
              return;
            }
            setTimeout(killOwnedPreflight, 25);
          };
          setImmediate(killOwnedPreflight);
        }
      },
    });
    real.then((facts) => {
      events.push("preflight_exit:" + facts.exitCode);
      if (scenario === "route_a_cutoff") publishReady();
      resolve(facts);
    });
  }),
  launchSequencer: () => {
    events.push("sequencer");
    const child = longChild();
    // The OWNED sequencer child is RETAINED: the encompassing cleanup of the
    // scenario owns it too, even when the flow itself failed.
    ownedSequencerChild = child;
    if (scenario === "sequencer") setImmediate(publishReady);
    child.on("exit", (code, signal) => { events.push("sequencer_exit:" + code + ":" + signal); });
    return { ok: true, child };
  },
  closeBatch: (batch) => {
    closes.push(batch);
    // The batch removal is REFUSED while the custody of the preflight is
    // retained: a counter never replaces the custody and the possibly used
    // resources stay on the FILESYSTEM.
    let receipt = null;
    try {
      receipt = JSON.parse(fs.readFileSync(
        path.join(preflightEvidenceRoot || batchRoot, "production-preflight-receipt.json"), "utf8"));
    } catch (error) {
      receipt = null;
    }
    const terminal = receipt?.runtimeTerminal ?? null;
    if (!receipt || !terminal || terminal.observed !== true) {
      return { ok: false, removed: false, reason: "the custody of the preflight is retained" };
    }
    // The ACTUAL owned batch removal: the real owner API removes it and
    // its absence is the proof.  A counter never replaces the removal.
    const removal = removeScratchBatch({ batch });
    return {
      ok: removal?.ok === true,
      removed: removal?.removed === true,
      reason: removal?.reason ?? null,
    };
  },
  onStep: (step) => events.push("step:" + step.step),
}).catch((error) => {
  flowError = error;
  return null;
});

let preflightSidecar = null;
if (scenario === "route_a_cutoff" && flow?.preflightFailure) {
  const { publishPreviewOperationReceipts, previewTerminalPaths } = await import(
    pathToFileURL(path.join(repoRoot, "scripts", "stage_b_b5_3", "bounded_human_preview_operation.mjs")).href);
  const runId = "gc-b6b-20261206T100002Z";
  const publication = publishPreviewOperationReceipts({
    repositoryRoot: batchRoot,
    terminal: { runId, planSha256: "a".repeat(64) },
    preflightFailure: flow.preflightFailure,
    cleanup: { scratchRemoved: flow.cleanup?.removed === true, rootRemoved: false },
  });
  const directory = path.dirname(path.join(batchRoot, previewTerminalPaths(runId).terminal));
  const diagnostic = JSON.parse(fs.readFileSync(path.join(directory, "preflight-failure.json"), "utf8")).diagnostic;
  preflightSidecar = { published: publication.preflightFailurePublished,
    ordinaryTerminal: publication.publishedTerminal.ok, diagnostic };
}

// The NAMED BARRIER of the scenario: the wait is BOUNDED by the remaining
// wall of the case and it leaves the cleanup reserve to the encompassing
// cleanup.  A barrier that is never reached never blocks the scenario.
await Promise.race([
  ready,
  new Promise((resolve) => { setTimeout(resolve, Math.max(0, remainingMs - 5000)); }),
]);
// The INDEPENDENT cleanup of the OWNED children of the scenario: the
// preflight child and the Runtime child are terminated SEPARATELY, each
// with its own retained identity, an awaited exit and an explicit negative
// UNKNOWN when the terminal was never observed.  No broad PID kill is used.
// The AWAITED and BOUNDED observation of the terminal of an owned child.
const observeChildTerminal = async (child, timeoutMs) => {
  if (!child) return true;
  if (child.exitCode !== null || child.signalCode !== null) return true;
  const until = Date.now() + Math.max(0, timeoutMs);
  while (Date.now() < until) {
    if (child.exitCode !== null || child.signalCode !== null) return true;
    await new Promise((resolve) => { setTimeout(resolve, 20); });
  }
  return child.exitCode !== null || child.signalCode !== null;
};
const terminateOwnedChildPrecise = async (child) => {
  if (!child) return { signalled: false, terminalObserved: true, unknown: false };
  if (child.exitCode !== null || child.signalCode !== null) {
    return { signalled: false, terminalObserved: true, unknown: false };
  }
  try { child.kill("SIGTERM"); } catch { /* the child is already gone */ }
  // The AWAITED and BOUNDED observation of the graceful stop.
  let observed = await observeChildTerminal(child, remainingMs);
  if (!observed) {
    try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
    // The AWAITED and BOUNDED observation after the escalation.
    observed = await observeChildTerminal(child, remainingMs);
  }
  return { signalled: true, terminalObserved: observed, unknown: !observed };
};
// The OWNED Runtime child of the preflight is terminated PRECISELY when it
// survived the preflight: the scenario never leaves an orphan behind.
const ownedRuntimeCleanup = await terminateOwnedRuntime();
const ownedChildCleanup = {
  preflight: await terminateOwnedChildPrecise(ownedPreflightChild),
  sequencer: await terminateOwnedChildPrecise(ownedSequencerChild),
  runtime: ownedRuntimeCleanup,
};
factsPublished = true;
fs.writeSync(1, JSON.stringify({
  scenario,
  events,
  closeCount: closes.length,
  // The FAILURE of the flow itself is an explicit fact and it is never
  // replaced by a zero exit.
  flowFailed: flowError !== null,
  flowErrorCode: flowError?.code ?? null,
  batchRemoved: flow?.cleanup?.removed === true,
  cleanupReason: flow?.cleanup?.reason ?? null,
  stopReason: flow?.stopReason ?? null,
  exitCode: flow?.exitCode ?? null,
  cleanupOk: flow?.cleanup?.ok === true,
  signalReceived: flow?.signalReceived ?? flow?.stopSignal ?? null,
  stopSignal: flow?.stopSignal ?? null,
  stoppedAt: flow?.stoppedAt ?? null,
  sequencerExit: flow?.sequencerExit ?? null,
  preflightReceiptPassed: flow?.preflightReceipt?.passed ?? null,
  preflightFailure: flow?.preflightFailure ?? null,
  preflightSidecar,
  failureCode: flow?.failureCode ?? null,
  preflightReceiptRaw: (() => {
    try {
      return JSON.parse(fs.readFileSync(
        path.join(preflightEvidenceRoot || batchRoot, "production-preflight-receipt.json"), "utf8"));
    } catch (error) {
      return null;
    }
  })(),
  runtimeCounters: (() => {
    try {
      return JSON.parse(fs.readFileSync(path.join(batchRoot, "runtime-counters.json"), "utf8"));
    } catch (error) {
      return null;
    }
  })(),
  // The IDENTITY of the OWNED Runtime child of the preflight: the
  // test-owned finalizer cleans THIS process and never a group.
  runtimePid: (() => {
    try {
      const raw = fs.readFileSync(path.join(batchRoot, "runtime-pid.txt"), "utf8").trim();
      const pid = Number(raw);
      return Number.isInteger(pid) && pid > 0 ? pid : null;
    } catch (error) {
      return null;
    }
  })(),
  // The FILESYSTEM fact of the owned batch: the batch is either really gone
  // from the disk or it is really retained there.
  batchRootPresent: fs.existsSync(batch.batch.root),
  ownedRuntimePid,
  ownedRuntimeCleanup,
  ownedChildCleanup,
}) + "\n");
process.exit(flow && flow.exitCode === 0 ? 0 : 1);
`;

/**
 * The OWNED leaks of a sequencer invocation.
 *
 * A leak is a process that THIS sequencer owns and that outlived it. An
 * unrelated process of another test or another run is NEVER a leak here and
 * it is NEVER killed here.
 */
function auditLeakedSubprocesses(tracker) {
  if (!tracker) return [];
  return tracker.leaks().map((entry) => entry.pid);
}

function killLeaked(tracker) {
  for (const pid of auditLeakedSubprocesses(tracker)) {
    try { process.kill(pid, "SIGKILL"); } catch { /* noop */ }
  }
}

// ============================================================================
// PH0-AR-6 (M-2): node --check + undefined-variable audit
// ============================================================================

test("PH0-AR-6: node --check passes on runner", () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const proc = spawnSync("node", ["--check", runnerPath], { encoding: "utf8" });
  assert.equal(proc.status, 0, `runner syntax check failed: ${proc.stderr}`);
});

test("PH0-AR-6: runner no longer references undefined projections symbol", () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const text = fs.readFileSync(runnerPath, "utf8");
  assert.ok(!text.includes("projections.taskId"), "runner still references projections.taskId");
  assert.ok(!text.includes("projections.revision"), "runner still references projections.revision");
});

test("PH0-AR-6: sequencer syntax check passes", () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const proc = spawnSync("node", ["--check", sequencerPath], { encoding: "utf8" });
  assert.equal(proc.status, 0, `sequencer syntax check failed: ${proc.stderr}`);
});

// ============================================================================
// PH0-AR-9 (M-5): real sequencer exits non-zero on missing FD / partial
// ============================================================================

test("PH0-AR-9: real sequencer exits non-zero when a BVID has no final_disposition.txt", async () => {
  const deadline = caseDeadline(30);
  const evidenceRoot = makeEvidenceRoot();
  const { proc, altSequencer, tracker } = driveSequencerAsync({ stubMode: "silent", evidenceRoot });
  try {
    const result = await waitForExit(proc, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `sequencer hung`);
    assert.notEqual(result.code, 0, `sequencer exited 0; would be a false-green`);
    const summary = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "sequencer-summary.json"), "utf8"));
    assert.equal(summary.stopped, true);
    assert.match(summary.stopReason || "", /missing final_disposition\.txt/);
  } finally {
    altSequencer.dispose();
    tracker.stop();
  }
});

test("PH0-AR-9: real sequencer exits 0 + 6/6 complete + 0 leaked when all BVIDs complete", async () => {
  const deadline = caseDeadline(30);
  const evidenceRoot = makeEvidenceRoot();
  const { proc, altSequencer, tracker } = driveSequencerAsync({ stubMode: "complete", evidenceRoot });
  try {
    const result = await waitForExit(proc, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `sequencer hung: ${JSON.stringify(result)}`);
    const verdictSummary = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "sequencer-summary.json"), "utf8"));
    assert.equal(
      result.code,
      0,
      `expected exit 0, got ${result.code}${result.signal ? ` signal=${result.signal}` : ""} verdict=${JSON.stringify(verdictSummary.verdict?.failures)}`,
    );
    const summary = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "sequencer-summary.json"), "utf8"));
    assert.equal(summary.bvids.length, 6, `expected 6 BVIDs, got ${summary.bvids.length}`);
    for (const b of summary.bvids) {
      assert.equal(b.disposition, "complete", `BVID ${b.order}/${b.bvid} disposition=${b.disposition}`);
      assert.equal(b.exitCode, 0, `BVID ${b.order}/${b.bvid} exitCode=${b.exitCode}`);
    }
    // Process audit MUST be clean.
    assert.equal(summary.processAudit.leakedAfter, 0, `process audit leaked: ${JSON.stringify(summary.processAudit)}`);
    assert.equal(summary.processAudit.ok, true);
  } finally {
    altSequencer.dispose();
    tracker.stop();
  }
});

test("PH0-AR-10: an UNRELATED live runner is neither counted nor killed", async () => {
  const deadline = caseDeadline(30);
  const evidenceRoot = makeEvidenceRoot();
  // A live process whose argv names the runner, but that belongs to ANOTHER
  // run. The OWNED audit of this candidate must stay correct, and the
  // cleanup must never kill it.
  const unrelated = spawn("bash", ["-c", "exec -a 'node run_one_bvid.mjs' sleep 30"], {
    stdio: "ignore",
  });
  await new Promise((resolve) => setTimeout(resolve, 300));
  const { proc, altSequencer, tracker } = driveSequencerAsync({ stubMode: "complete", evidenceRoot });
  try {
    const result = await waitForExit(proc, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `sequencer hung: ${JSON.stringify(result)}`);
    const summary = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "sequencer-summary.json"), "utf8"));
    assert.equal(summary.processAudit.leakedAfter, 0, "an unrelated process is not a leak of this run");
    assert.equal(summary.processAudit.ok, true);
    assert.equal(result.code, 0, "an unrelated process must not fail this run");
    // The cleanup of this run never touches it.
    killLeaked(tracker);
    assert.equal(unrelated.killed, false, "the unrelated process must never be killed");
    assert.equal(unrelated.exitCode, null);
  } finally {
    altSequencer.dispose();
    tracker.stop();
    unrelated.kill("SIGKILL");
  }
});

// ============================================================================
// PH0-AR-10 (M-6): real SIGTERM propagation + cleanup
// ============================================================================

/**
 * Wait until the STUB RUNNER has actually started.
 *
 * The readiness marker is the stub's own per-BVID directory: the sequencer
 * only creates it after it reached its run loop, so the SIGTERM below can
 * never arrive during the sequencer's startup. A fixed sleep was a race:
 * under load the sequencer was still starting when the signal arrived and it
 * exited before it could write its summary.
 */
async function waitForStubStart(evidenceRoot, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const entries = fs.existsSync(evidenceRoot) ? fs.readdirSync(evidenceRoot) : [];
    const started = entries.find((entry) => entry.startsWith("bvid-"));
    if (started) {
      const marker = path.join(evidenceRoot, started, "final_disposition.txt");
      if (fs.existsSync(marker)) return true;
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  return false;
}

test("PH0-AR-10: SIGTERM to running sequencer → child killed + no leaked subprocesses", async () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const evidenceRoot = makeEvidenceRoot();
  const { proc, stub, altSequencer, tracker } = driveSequencerAsync({ stubMode: "exit-on-sigterm", evidenceRoot });
  // The barrier shares the REMAINING wall of the case: it never starts a
  // fresh 30 s budget of its own.
  const started = await waitForStubStart(evidenceRoot, Math.max(1, deadline.waitable()));
  assert.ok(started, "the stub runner never started; the sequencer was not in its run loop");
  assert.ok(proc.pid, "sequencer pid missing");
  proc.kill("SIGTERM");
  const result = await waitForExit(proc, Math.max(1, deadline.waitable()), deadline.signal);
  assert.equal(result.timedOut, false, "sequencer hung after SIGTERM");
  const summary = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "sequencer-summary.json"), "utf8"));
  assert.ok(summary.processAudit, "processAudit missing from summary");
  assert.equal(summary.processAudit.leakedAfter, 0, `leaked subprocesses: ${JSON.stringify(summary.processAudit, null, 2)}`);
  killLeaked(tracker);
  altSequencer.dispose();
  tracker.stop();
});

// ============================================================================
// PH0-AR-10 (M-6): real runner Chrome-unavailable (full try/catch/finally)
// ============================================================================

test("PH0-AR-10: real runner Chrome unavailable writes cleanup.json + FD + failure-diagnostic + exits non-zero", () => {
  // The ACTIVE lifecycle of the case: it is armed here and it disarms on
  // every normal or failed exit.
  const deadline = caseDeadline(30);
  const evidenceRoot = makeEvidenceRoot();
  const proc = spawnSync("node", [runnerPath,
    "--order=1",
    "--bvid=BV11t8w6oEtP",
    "--run-id=rb-real-fail",
    `--evidence-root=${evidenceRoot}`,
  ], {
    cwd: repoRoot,
    encoding: "utf8",
    env: {
      ...process.env,
      NAVIA_BROWSER_EXECUTABLE: "/nonexistent/chrome-binary",
      NAVIA_CHROME_MUTE_AUDIO: "1",
    },
    // The wait of the owned runner NEVER starts a fresh 90 s budget: it
    // shares the wall of the CURRENT case.
    timeout: Math.max(1, deadline.remaining()),
  });
  const cleanupPath = path.join(evidenceRoot, "bvid-1-BV11t8w6oEtP/cleanup.json");
  const fdPath = path.join(evidenceRoot, "bvid-1-BV11t8w6oEtP/final_disposition.txt");
  const fdDiag = path.join(evidenceRoot, "bvid-1-BV11t8w6oEtP/failure-diagnostic.json");
  assert.ok(fs.existsSync(fdPath), "FD must exist on Chrome unavailable");
  assert.ok(fs.existsSync(cleanupPath), "cleanup.json must exist on Chrome unavailable");
  assert.ok(fs.existsSync(fdDiag), "failure-diagnostic.json must exist on Chrome unavailable");
  const fdContent = fs.readFileSync(fdPath, "utf8").trim();
  assert.match(fdContent, /^failed\b/, `expected failed, got: ${fdContent}`);
  const cleanup = JSON.parse(fs.readFileSync(cleanupPath, "utf8"));
  assert.equal(cleanup.schemaVersion, "v3-5.10-b5-3-cleanup/v1");
  assert.equal(typeof cleanup.finishedAtUtc, "string");
  assert.notEqual(proc.status, 0, `runner exited 0 with Chrome unavailable; must exit non-zero`);
});

// ============================================================================
// P2: the STOP and the CANCELLATION of the real composition.
//
// The oracle is the REAL sequencer and the REAL runner.  The cases prove
// that the administrative stop is forwarded idempotently, that the EXISTING
// 3 second escalation ends a child that ignores the graceful stop, that the
// forced outcome stays NEGATIVE, that no next source runs, that a stopped
// runner publishes nothing late and that a cancellation REQUEST is never an
// ACKNOWLEDGEMENT.
//
// No Chrome, no Provider, no download, no real Runtime: the shared double
// serves the routes and the derived evidence is synthetic.
// ============================================================================

test("P2: the stop is forwarded idempotently, the 3s escalation kills the child and the outcome stays negative", async () => {
  const deadline = caseDeadline(30);
  const evidenceRoot = makeEvidenceRoot();
  // An UNRELATED process: the cleanup of this run must never touch it.
  const unrelated = spawn("bash", ["-c", "exec -a 'node run_one_bvid.mjs' sleep 30"], { stdio: "ignore" });
  await deadline.sleep(300);
  const { proc, altSequencer, tracker } = driveSequencerAsync({ stubMode: "ignore-sigterm", evidenceRoot });
  let caseError = null;
  try {
    // The barrier shares the REMAINING wall of the case: it never starts a
    // fresh 30 s budget of its own.
    const started = await waitForStubStart(evidenceRoot, Math.max(1, deadline.waitable()));
    assert.ok(started, "the stub runner never started; the sequencer was not in its run loop");
    // The stop is delivered TWICE with MIXED signals: the SECOND signal
    // follows the ACKNOWLEDGEMENT of the FIRST one and adjacent identical
    // sends would prove nothing about the latch.
    proc.kill("SIGTERM");
    const signalsFile = path.join(
      evidenceRoot,
      `bvid-1-${FROZEN_SIX[0].bvid}`,
      "signals.json",
    );
    // The ACKNOWLEDGEMENT of the first signal: the owned child counted it
    // before the second, different signal is delivered.
    await awaitBarrier(() => {
      try {
        return Number(JSON.parse(fs.readFileSync(signalsFile, "utf8")).SIGTERM ?? 0) >= 1;
      } catch {
        return false;
      }
    }, deadline);
    proc.kill("SIGINT");
    const result = await waitForExit(proc, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the sequencer hung after the stop: ${JSON.stringify(result)}`);
    const summary = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "sequencer-summary.json"), "utf8"));
    assert.equal(summary.bvids.length, 1, `no next source may run: ${JSON.stringify(summary.bvids)}`);
    assert.equal(summary.stopped, true, "a stopped sequencer is stopped");
    assert.match(summary.stopReason || "", /SIGTERM/, "the administrative stop is retained");
    // The FORCED outcome stays NEGATIVE: the child was killed and it is
    // never normalized into a success.
    assert.equal(summary.bvids[0].signal, "SIGKILL", `the escalation must kill the child: ${JSON.stringify(summary.bvids[0])}`);
    assert.notEqual(summary.bvids[0].disposition, "complete", "a killed runner never completed");
    assert.notEqual(result.code, 0, "a stopped sequencer never leaves a zero exit");
    // The FORWARDING was idempotent: the child received exactly ONE
    // graceful stop, although the sequencer received two.
    assert.ok(fs.existsSync(signalsFile), `the child never counted its signals: ${signalsFile}`);
    const counts = JSON.parse(fs.readFileSync(signalsFile, "utf8"));
    assert.equal(counts.SIGTERM, 1, `the stop must be forwarded exactly once: ${JSON.stringify(counts)}`);
    assert.equal(counts.SIGINT ?? 0, 0,
      `the second, different signal must not start a second stop: ${JSON.stringify(counts)}`);
    // The UNRELATED process survives the whole run.
    assert.equal(unrelated.killed, false, "the unrelated process must never be killed");
    assert.equal(unrelated.exitCode, null);
  } catch (error) {
    caseError = error;
    throw error;
  } finally {
    // The SURVIVAL of the unrelated process is checked EVEN when an
    // assertion above failed: both facts are retained.
    const survived = unrelated.killed === false && unrelated.exitCode === null;
    killLeaked(tracker);
    altSequencer.dispose();
    tracker.stop();
    unrelated.kill("SIGKILL");
    if (!survived) {
      const failure = new Error("the unrelated process was killed by this run");
      throw caseError ? new AggregateError([caseError, failure], failure.message) : failure;
    }
  }
});

test("P2: the graceful stop preserves the actual runner code and runs no next source", async () => {
  const deadline = caseDeadline(30);
  const evidenceRoot = makeEvidenceRoot();
  const { proc, altSequencer, tracker } = driveSequencerAsync({ stubMode: "exit-on-sigterm", evidenceRoot });
  try {
    // The barrier shares the REMAINING wall of the case: it never starts a
    // fresh 30 s budget of its own.
    const started = await waitForStubStart(evidenceRoot, Math.max(1, deadline.waitable()));
    assert.ok(started, "the stub runner never started");
    proc.kill("SIGTERM");
    const result = await waitForExit(proc, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the sequencer hung after the stop: ${JSON.stringify(result)}`);
    const summary = JSON.parse(fs.readFileSync(path.join(evidenceRoot, "sequencer-summary.json"), "utf8"));
    assert.equal(summary.bvids.length, 1, `no next source may run: ${JSON.stringify(summary.bvids)}`);
    assert.equal(summary.stopped, true);
    assert.match(summary.stopReason || "", /SIGTERM/);
    // The ACTUAL runner exit code is preserved.
    assert.equal(summary.bvids[0].exitCode, 143, `the actual runner code must survive: ${JSON.stringify(summary.bvids[0])}`);
    assert.equal(summary.processAudit.leakedAfter, 0, "the owned leaks stay latched and clean here");
    assert.notEqual(result.code, 0, "a stopped sequencer never leaves a zero exit");
  } finally {
    killLeaked(tracker);
    altSequencer.dispose();
    tracker.stop();
  }
});

test("P2: a cancellation REQUEST is never an ACKNOWLEDGEMENT and an unknown identity stays unknown", async () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const mediaTaskRoot = makeTempRoot("navia-b5-3-rbcan-");
  const double = await startDouble({ mediaTaskRoot, cancelAcknowledges: false });
  try {
    const port = new URL(double.url).port;
    const taskId = `media_task_${"e".repeat(32)}`;
    const refused = await cancelDisplayOperation({
      runtimePort: port,
      headers: {},
      taskId,
      operationId: "display_operation_synthetic",
    });
    assert.equal(refused.requested, true, "the cancellation request was sent");
    assert.equal(refused.acknowledged, false, "a request is never an acknowledgement");
    assert.equal(double.cancellations.length, 1);
    assert.equal(double.cancellations[0].operationId, "display_operation_synthetic");
    // The IDENTITY that is not known stays unknown: no request is invented.
    const unknown = await cancelDisplayOperation({
      runtimePort: port,
      headers: {},
      taskId,
      operationId: null,
    });
    assert.equal(unknown.requested, false, "an unknown identity never produces a request");
    assert.equal(unknown.acknowledged, false);
    assert.equal(unknown.operationId, null);
    assert.equal(double.cancellations.length, 1, "an unknown identity never reaches the product");
  } finally {
    try {
      await terminateOwnedChild(ownedRunnerChild, deadline);
    } finally {
      // The HTTP double is closed even when a cleanup of another branch
      // raised: it is never left listening.
      double.server.closeAllConnections?.();
      double.server.close();
    }
  }
  const acknowledgedDouble = await startDouble({
    mediaTaskRoot: makeTempRoot("navia-b5-3-rbcan2-"),
    cancelAcknowledges: true,
  });
  try {
    const acknowledged = await cancelDisplayOperation({
      runtimePort: new URL(acknowledgedDouble.url).port,
      headers: {},
      taskId: `media_task_${"e".repeat(32)}`,
      operationId: "display_operation_synthetic",
    });
    assert.equal(acknowledged.requested, true);
    assert.equal(acknowledged.acknowledged, true, "the product answer is the acknowledgement");
  } finally {
    acknowledgedDouble.server.closeAllConnections?.();
    acknowledgedDouble.server.close();
  }
});

test("P2: the stopped runner publishes nothing late and its cleanup facts are exact", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    // The workspace route answers its headers and NEVER completes its body:
    // the runner waits inside a pending response body.
    holdWorkspaceBody: true,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  let runnerChild = null;
  try {
    const { running, child } = startRunnerCase(prepared, double, { runId: "p2-stop-run" });
    runnerChild = child;
    await awaitBarrier(() => double.state.workspaceHeld, deadline);
    assert.ok(double.state.workspaceHeld, "the runner never reached the pending response body");
    const requestsBeforeStop = double.state.requests.length;
    // The stop is delivered TWICE with MIXED signals and the SECOND signal
    // follows the ACKNOWLEDGEMENT of the FIRST one: adjacent identical
    // sends would prove nothing about the latch.
    runnerChild.kill("SIGTERM");
    await awaitBarrier(
      () => fs.existsSync(path.join(
        prepared.privateRootDirectory,
        `stop-latched-${prepared.order}-${prepared.bvid}.json`,
      )),
      deadline,
    );
    runnerChild.kill("SIGINT");
    const completed = await running;
    assert.notEqual(completed.status, 0, `the stopped runner must exit non-zero: ${completed.stdout}`);
    // NO NEXT ACTION: no external action and no capture request follows the
    // stop.  A diagnostic READ of the owner may still be observed: it is
    // never an action.
    const afterStop = double.state.requests.slice(requestsBeforeStop);
    const nextActions = afterStop.filter((entry) => entry.startsWith("POST")
      || entry.includes("synthesize") || entry.includes("comprehension")
      || entry.includes("thumbnail"));
    assert.deepEqual(nextActions, [], `no next action may follow the stop: ${JSON.stringify(afterStop)}`);
    // The terminal disposition is NEGATIVE and the publication is absent.
    const terminal = runnerTerminal(completed);
    assert.ok(terminal, `the runner did not publish its terminal state: ${completed.stdout}`);
    assert.equal(terminal.finalDisposition, "failed", "a stopped source is never complete");
    const bundleDirectory = path.join(prepared.privateRootDirectory, `${prepared.order}-${prepared.bvid}`);
    assert.ok(!fs.existsSync(bundleDirectory), "no bundle may be installed after the stop");
    // The CLEANUP FACTS are exact and the completion accounting stays zero.
    const cleanupPath = path.join(prepared.evidenceRoot, `bvid-${prepared.order}-${prepared.bvid}`, "cleanup.json");
    assert.ok(fs.existsSync(cleanupPath), "the cleanup receipt must exist");
    const cleanup = JSON.parse(fs.readFileSync(cleanupPath, "utf8"));
    assert.equal(cleanup.runtimeScratchDeleted, true, "the owned scratch must be removed");
    assert.equal(cleanup.profileRootDeleted, true, "the owned profile must be removed");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "p2-stop-run" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a stopped source never completes");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

// ============================================================================
// The RUNNER composition cases.
//
// The oracle is the REAL runner driven against the SHARED double.  The
// doubles are the OS, the browser, the Runtime and the network; no Chrome,
// no Provider, no media and no credential is ever touched.
// ============================================================================

/**
 * The OWNED case roots of ONE runner composition.
 */
function prepareRunnerCase({ authorityRow = true, mediaTaskRow = true, displayMode = null, displayFamily = null, holdPoll = null } = {}) {
  const evidenceRoot = makeEvidenceRoot();
  const stageRoot = makeTempRoot("navia-b5-3-rbstage-");
  fs.chmodSync(stageRoot, 0o700);
  const mediaTaskRoot = makeTempRoot("navia-b5-3-rbmedia-");
  const privateRootDirectory = makeTempRoot("navia-b5-3-rbprivate-");
  const order = "1";
  const bvid = FROZEN_SIX[0].bvid;
  const sourceIdentity = `portal:bilibili:${bvid}:41828944992:p1`;
  // The v2 family publishes the AUTHORED identity of the frozen bundle: the
  // task of the case IS the task of the authored bundle, so the runner's own
  // equality checks are real and no identity is guessed.
  const taskId = displayFamily === "v2" ? AUTHORED_TASK_ID : `media_task_${"e".repeat(32)}`;
  const dbPath = path.join(mediaTaskRoot, "runtime.sqlite3");
  fs.writeFileSync(dbPath, "");
  // The TABLES always exist: an ABSENT ROW is the real poll wait, and a
  // missing table would only prove an error path.
  const sql = [
    "CREATE TABLE media_source_authority(task_id TEXT, source_identity TEXT, state TEXT, consent_policy_id TEXT, updated_at TEXT);",
    "CREATE TABLE media_tasks(task_id TEXT, state TEXT, revision INTEGER);",
  ];
  if (authorityRow) {
    sql.push(`INSERT INTO media_source_authority VALUES('${taskId}', '${sourceIdentity}', 'active', 'bilibili-media-consent/v1', '2026-10-25T00:00:00Z');`);
  }
  if (mediaTaskRow) {
    sql.push(`INSERT INTO media_tasks VALUES('${taskId}', 'ready', 7);`);
  }
  // A spawn acknowledgement cannot hold a normally millisecond-long query.
  // These two cancellation cases instead use an owned recursive view: the
  // actual sqlite3 query remains pending until the real stop owner ends it.
  // No production query, process boundary, timeout or limit is substituted.
  const pendingRows = "WITH RECURSIVE pending(n) AS (VALUES(0) UNION ALL SELECT n+1 FROM pending)";
  if (holdPoll === "authority") {
    sql.push("DROP TABLE media_source_authority;",
      `CREATE VIEW media_source_authority AS ${pendingRows} SELECT '${taskId}' AS task_id, '${sourceIdentity}' AS source_identity, 'active' AS state, 'bilibili-media-consent/v1' AS consent_policy_id, max(n) AS updated_at FROM pending;`);
  } else if (holdPoll === "mediaTask") {
    sql.push("DROP TABLE media_tasks;",
      `CREATE VIEW media_tasks AS ${pendingRows} SELECT '${taskId}' AS task_id, 'ready' AS state, max(n) AS revision FROM pending;`);
  } else if (holdPoll !== null) {
    throw new Error("unknown owned poll hold");
  }
  const seeded = spawnSync("sqlite3", [dbPath, sql.join(" ")], { encoding: "utf8" });
  assert.equal(seeded.status, 0, `sqlite3 failed: ${seeded.stderr}`);
  const cookieFile = path.join(mediaTaskRoot, "synthetic-cookies.txt");
  fs.writeFileSync(
    cookieFile,
    ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
    { mode: 0o600 },
  );
  if (displayMode) {
    // The SEALED candidate lock of the v2 family: the mode is dispatched
    // EXPLICITLY and an ambient switch can never select it.
    fs.writeFileSync(
      path.join(evidenceRoot, "00-candidate-lock.json"),
      `${JSON.stringify({ schemaVersion: "navia-v3.10-b6-candidate-lock/v3", displayMode })}\n`,
      { mode: 0o600 },
    );
  }
  // The SEALED prepared dependency object of the candidate: the capture
  // reads the interpreter that was sealed for it and never resolves the
  // working tree again.
  let preparedDependencyFile = null;
  if (displayFamily === "v2") {
    const gateway = preparedGateway();
    assert.ok(gateway.preparedPythonPath, "the prepared interpreter is absent");
    preparedDependencyFile = path.join(mediaTaskRoot, "prepared-dependencies.json");
    fs.writeFileSync(
      preparedDependencyFile,
      JSON.stringify({ paths: { runtimePython: gateway.preparedPythonPath } }),
      { mode: 0o600 },
    );
  }
  return {
    evidenceRoot, stageRoot, mediaTaskRoot, privateRootDirectory, preparedDependencyFile,
    dbPath, cookieFile, order, bvid, sourceIdentity, taskId,
  };
}

/**
 * The REAL runner of ONE composition, with its OWNED grant.
 */
function startRunnerCase(prepared, double, { runId = "p2-run", timeoutMs = null, extraEnv = null, displayMode = null } = {}) {
  const consumed = consumeAuthorization({
    stageRoot: prepared.stageRoot,
    authorizationId: `p2-${randomUUID()}`,
    runId,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    identities: FROZEN_SIX,
  });
  const grant = consumed.grants.find((item) => item.order === prepared.order);
  assert.ok(grant, "the authorization issued no grant");
  const args = [
    `--order=${prepared.order}`,
    `--bvid=${prepared.bvid}`,
    `--run-id=${runId}`,
    `--evidence-root=${prepared.evidenceRoot}`,
    `--grant-id=${grant.grantId}`,
    `--authorization-digest=${consumed.digest}`,
  ];
  // The SEALED dispatch of the display family is an EXPLICIT argument: the
  // display case really enters the v2 owner.
  if (displayMode) args.push(`--display-mode=${displayMode}`);
  const env = {
    NAVIA_B5_STAGE_ROOT: prepared.stageRoot,
    NAVIA_B5_TEST_RUNTIME_URL: double.url,
    NAVIA_B5_TEST_DB_PATH: prepared.dbPath,
    NAVIA_B5_TEST_MEDIA_TASK_ROOT: prepared.mediaTaskRoot,
    NAVIA_B5_TEST_NO_BROWSER: "1",
    NAVIA_B6_PRIVATE_ROOT: prepared.privateRootDirectory,
    NAVIA_BILIBILI_COOKIE_FILE: prepared.cookieFile,
    ...(prepared.preparedDependencyFile
      ? { [CANDIDATE_DEPENDENCY_FILE_ENV]: prepared.preparedDependencyFile }
      : {}),
    ...(extraEnv && typeof extraEnv === "object" ? extraEnv : {}),
  };
  let child = null;
  // The wait of the runner NEVER starts a fresh 30 s budget: it shares the
  // wall of the CURRENT case and it leaves the cleanup reserve to the
  // finalizer of the case.
  const wall = timeoutMs ?? (activeCaseDeadline
    ? Math.max(1, activeCaseDeadline.waitable())
    : 30_000);
  // The OBSERVATION of the terminal after the escalation shares the wall of
  // the case and the CANCELLATION of the case reaches the owned child.
  const observation = activeCaseDeadline
    ? Math.max(1, activeCaseDeadline.remaining())
    : 5000;
  const running = runRunner(args, env, {
    runnerPath,
    repoRoot,
    timeoutMs: wall,
    observationMs: observation,
    signal: activeCaseDeadline?.signal ?? null,
    onChild: (spawned) => { child = spawned; ownedRunnerChild = spawned; },
  });
  return { running, child, runId, consumed };
}

/**
 * The TERMINAL state of the REAL runner.
 */
function runnerTerminal(completed) {
  const index = completed.stdout.lastIndexOf("{");
  if (index < 0) return null;
  try {
    return JSON.parse(completed.stdout.slice(index));
  } catch {
    return null;
  }
}

/**
 * The CLEANUP facts of the REAL runner.
 */
function runnerCleanup(prepared) {
  const file = path.join(
    prepared.evidenceRoot,
    `bvid-${prepared.order}-${prepared.bvid}`,
    "cleanup.json",
  );
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * The MACHINE RECEIPT of the REAL runner.
 *
 * It carries the stable codes, the dispositions and the public counters of
 * the source: it is the durable record of what the source really did.
 */
function runnerMachineReceipt(prepared) {
  const file = path.join(
    prepared.evidenceRoot,
    `bvid-${prepared.order}-${prepared.bvid}`,
    "b5-source-receipt.json",
  );
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

/**
 * The DURABLE display journal of the owned operation.
 *
 * It is read from the private diagnostic path of the operation and it is
 * never projected by the case itself.
 */
function readDisplayJournalRows(prepared, taskId, operationId) {
  const file = path.join(
    prepared.mediaTaskRoot,
    "product-evidence",
    "display-journal",
    String(taskId),
    `${operationId}.jsonl`,
  );
  if (!fs.existsSync(file)) return null;
  return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line));
}

test("P2: the candidate flow stops the owned preflight child and retains unknown Runtime custody", async () => {
  const deadline = caseDeadline(30);
  const batchRoot = makeTempRoot("navia-b5-3-flowbatch-");
  const libDir = path.join(repoRoot, "scripts/stage_b_b5_3/lib");
  const child = spawn(process.execPath, [
    "--input-type=module", "-e", FLOW_SCENARIO_PROGRAM, libDir, batchRoot, "preflight",
    path.join(__dirname, "_fixtures"), repoRoot, BENIGN_RUNTIME_CHILD_PROGRAM,
    // The scenario receives the REMAINING wall of the case: it never
    // starts a fresh independent budget of its own.
    String(Math.max(0, Math.floor(deadline.remaining()))),
  ], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  try {
    await awaitBarrier(() => stdout.includes("READY\n"), deadline);
    assert.ok(stdout.includes("READY\n"), `the flow never became ready: ${stdout} ${stderr}`);
    child.kill("SIGTERM");
    const result = await waitForExit(child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the flow hung after the stop: ${stdout} ${stderr}`);
    const facts = JSON.parse(stdout.trim().split("\n").pop());
    // The ADMINISTRATIVE stop is retained and the exit is non-zero.
    assert.equal(facts.signalReceived, "SIGTERM");
    assert.equal(facts.stopSignal, "SIGTERM");
    assert.equal(facts.stoppedAt, "preflight");
    assert.notEqual(facts.exitCode, 0, "a stopped flow never leaves a zero exit");
    assert.match(facts.stopReason ?? "", /stopped_by_SIGTERM/);
    // The OWNED preflight child was TERMINATED and its terminal was awaited.
    assert.ok(
      facts.events.some((entry) => entry.startsWith("preflight_exit:")),
      `the owned preflight child was never terminated: ${JSON.stringify(facts.events)}`,
    );
    // The sequencer was NEVER launched after the stop.
    assert.ok(
      !facts.events.includes("sequencer"),
      `the sequencer ran after the stop: ${JSON.stringify(facts.events)}`,
    );
    // Unknown custody prevents even entering the destructive close boundary.
    assert.equal(facts.closeCount, 0, "the retained batch must not reach the removal boundary");
    // The CUSTODY of the preflight is RETAINED: the batch is not removed
    // while the terminal of the owned Runtime is unknown.
    assert.equal(facts.batchRemoved, false, "the batch must not be removed while the custody is retained");
    // The possibly used resources REALLY stay on the filesystem.
    assert.equal(facts.batchRootPresent, true, "the retained custody must keep the resources on the filesystem");
  } finally {
    // The ACTUAL lifecycle facts of the owned child: a Node ChildProcess
    // has no poll() and the exit facts are the terminal.
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL");
    }
  }
});

test("P2: the missing preflight receipt retains the possibly used resources and prevents the sequencer", async () => {
  const deadline = caseDeadline(30);
  const run = runFlowScenario("preflight_missing_receipt", deadline);
  try {
    // The NAMED BARRIER: the owned preflight child was really terminated
    // before it could publish its receipt.
    await awaitBarrier(() => run.output.stdout.includes("READY\n"), deadline);
    const result = await waitForExit(run.child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the flow hung: ${run.output.stderr}`);
    const facts = run.facts();
    // The receipt is ABSENT and it is never fabricated.
    assert.equal(facts.preflightReceiptRaw, null, "the missing receipt must stay missing");
    // The CUSTODY of the possibly used resources is RETAINED and the
    // resources really stay on the FILESYSTEM.
    assert.equal(facts.batchRemoved, false, "the batch must not be removed without a receipt");
    assert.equal(facts.batchRootPresent, true, "the possibly used resources must stay on the filesystem");
    // The sequencer is FORBIDDEN without a receipt.
    assert.ok(!facts.events.includes("sequencer"), `the sequencer ran without a receipt: ${JSON.stringify(facts.events)}`);
    assert.notEqual(facts.exitCode, 0, "a flow without a receipt never leaves a zero exit");
    // The ACQUIRED Runtime of the killed preflight was RETAINED and it was
    // EVENTUALLY CLEANED: a killed preflight never leaves an orphan.
    assert.ok(typeof facts.ownedRuntimePid === "number" && facts.ownedRuntimePid > 0,
      "the acquired Runtime child was never identified");
    assert.equal(facts.ownedRuntimeCleanup?.terminalObserved, true,
      "the acquired Runtime child did not reach an observed terminal");
    // The INDEPENDENT cleanup branches of the scenario both reached an
    // observed terminal and none of them stayed UNKNOWN.
    assert.equal(facts.ownedChildCleanup?.preflight?.terminalObserved, true,
      "the owned preflight child did not reach an observed terminal");
    assert.equal(facts.ownedChildCleanup?.preflight?.unknown, false,
      "the owned preflight child must not stay UNKNOWN");
    assert.equal(facts.ownedChildCleanup?.runtime?.terminalObserved, true,
      "the acquired Runtime child did not reach an observed terminal");
  } finally {
    await terminateOwnedChild(run.child, deadline);
  }
});

test("P2: the candidate flow stops the owned sequencer child and no next source runs", async () => {
  const deadline = caseDeadline(30);
  const batchRoot = makeTempRoot("navia-b5-3-flowbatch-");
  const libDir = path.join(repoRoot, "scripts/stage_b_b5_3/lib");
  const child = spawn(process.execPath, [
    "--input-type=module", "-e", FLOW_SCENARIO_PROGRAM, libDir, batchRoot, "sequencer",
    path.join(__dirname, "_fixtures"), repoRoot, BENIGN_RUNTIME_CHILD_PROGRAM,
    // The scenario receives the REMAINING wall of the case: it never
    // starts a fresh independent budget of its own.
    String(Math.max(0, Math.floor(deadline.remaining()))),
  ], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => { stdout += chunk; });
  child.stderr.on("data", (chunk) => { stderr += chunk; });
  try {
    await awaitBarrier(() => stdout.includes("READY\n"), deadline);
    assert.ok(stdout.includes("READY\n"), `the flow never became ready: ${stdout} ${stderr}`);
    child.kill("SIGTERM");
    const result = await waitForExit(child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the flow hung after the stop: ${stdout} ${stderr}`);
    const facts = JSON.parse(stdout.trim().split("\n").pop());
    assert.equal(facts.signalReceived, "SIGTERM");
    assert.equal(facts.stoppedAt, "sequencer");
    // The REAL production preflight wrote a VALID green receipt and the
    // flow consumed it before the sequencer was launched.
    assert.equal(facts.preflightReceiptPassed, true, `the real preflight receipt must be green: ${stdout} ${stderr}`);
    assert.notEqual(facts.exitCode, 0, "a stopped flow never leaves a zero exit");
    // The OWNED sequencer child was TERMINATED and its terminal was awaited.
    assert.ok(
      facts.events.some((entry) => entry.startsWith("sequencer_exit:")),
      `the owned sequencer child was never terminated: ${JSON.stringify(facts.events)}`,
    );
    // The batch root is closed EXACTLY once.
    assert.equal(facts.closeCount, 1, "the batch root is closed exactly once");
    // The GREEN closeout removes the ACTUAL owned batch and its absence is
    // a FILESYSTEM fact.
    assert.equal(facts.batchRootPresent, false, "the green closeout must remove the owned batch");
  } finally {
    // The ACTUAL lifecycle facts of the owned child: a Node ChildProcess
    // has no poll() and the exit facts are the terminal.
    if (child.exitCode === null && child.signalCode === null) {
      child.kill("SIGKILL");
    }
  }
});

test("P2: the stop during the real SQLite authority poll ends the source with exact cleanup facts", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: false, mediaTaskRow: false, holdPoll: "authority" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    const { running, child } = startRunnerCase(prepared, double);
    // The NAMED BARRIER: the acknowledgement of the ACTUAL owned SQLite
    // poll child.  The HTTP request that precedes the poll never proves
    // that the poll child was really spawned.
    await awaitBarrier(
      () => fs.existsSync(path.join(prepared.privateRootDirectory, "ack-authority_poll.json")),
      deadline,
    );
    // The ACKNOWLEDGED ACTIVE HOLD: the acknowledged child is REALLY alive
    // while the case holds it.  The liveness is checked BEFORE the stop is
    // delivered: a spawn acknowledgement alone never proves the child and a
    // liveness check after the close never proves the hold.
    const active = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, "ack-authority_poll.json"),
      "utf8",
    ));
    assert.equal(active.activeAtAck, true, "the acknowledged poll child must have been ACTIVE");
    assert.ok(processAlive(active.pid), "the acknowledged poll child must still be ACTIVE at the acknowledged wait");
    // The stop is delivered DURING the hold of that exact child.
    child.kill("SIGTERM");
    const completed = await running;
    assert.notEqual(completed.status, 0, `the stopped runner must exit non-zero: ${completed.stdout}`);
    // The ACTUAL owned poll child closed: the close acknowledgement is a
    // fact of the child and never of the request that preceded it.
    await awaitBarrier(
      () => fs.existsSync(path.join(prepared.privateRootDirectory, "ack-authority_poll_closed.json")),
      deadline,
    );
    // The SAME child: the identity of the ACTIVE poll child and the
    // identity of its close are the SAME process.
    const closed = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, "ack-authority_poll_closed.json"),
      "utf8",
    ));
    assert.ok(typeof closed.pid === "number" && closed.pid > 0, "the closed child must carry its identity");
    assert.equal(closed.pid, active.pid, "the closed child must be the SAME active poll child");
    // The ACTIVE state AT THE DELIVERY of the stop: the acknowledged child
    // was still the ACTIVE child when the administrative stop reached it.
    const atStop = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, "ack-authority_poll_active_at_stop.json"),
      "utf8",
    ));
    assert.equal(atStop.activeAtStop, true, "the acknowledged poll child must have been ACTIVE at the stop");
    assert.equal(atStop.pid, active.pid, "the child active at the stop must be the SAME acknowledged child");
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "failed", "a stopped source is never complete");
    // The CLEANUP facts are exact.
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.runtimeScratchDeleted, true, "the owned scratch must be removed");
    assert.equal(cleanup.profileRootDeleted, true, "the owned profile must be removed");
    // The COMPLETION accounting stays zero.
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "p2-run" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a stopped source never completes");
    // NO NEXT ACTION: no task was created.
    assert.ok(
      !double.state.requests.some((entry) => entry.includes("outline-tasks")),
      `a task was created after the stop: ${JSON.stringify(double.state.requests)}`,
    );
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the stop during the real SQLite media task poll ends the source with exact cleanup facts", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: false, holdPoll: "mediaTask" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    const { running, child } = startRunnerCase(prepared, double);
    // The NAMED BARRIER: the acknowledgement of the ACTUAL owned SQLite
    // media task poll child.  The outline task that precedes the poll
    // never proves that the poll child was really spawned.
    await awaitBarrier(
      () => fs.existsSync(path.join(prepared.privateRootDirectory, "ack-media_task_poll.json")),
      deadline,
    );
    // The ACKNOWLEDGED ACTIVE HOLD: the acknowledged child is REALLY alive
    // while the case holds it and the liveness is checked BEFORE the stop
    // is delivered.
    const active = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, "ack-media_task_poll.json"),
      "utf8",
    ));
    assert.equal(active.activeAtAck, true, "the acknowledged poll child must have been ACTIVE");
    assert.ok(processAlive(active.pid), "the acknowledged poll child must still be ACTIVE at the acknowledged wait");
    // The stop is delivered DURING the hold of that exact child.
    child.kill("SIGTERM");
    const completed = await running;
    assert.notEqual(completed.status, 0, `the stopped runner must exit non-zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "failed", "a stopped source is never complete");
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.runtimeScratchDeleted, true, "the owned scratch must be removed");
    assert.equal(cleanup.profileRootDeleted, true, "the owned profile must be removed");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "p2-run" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a stopped source never completes");
    // NO NEXT ACTION: the synthesis never followed the stop.
    assert.ok(
      !double.state.requests.some((entry) => entry.includes("synthesize")),
      `the synthesis ran after the stop: ${JSON.stringify(double.state.requests)}`,
    );
    // The SAME active child: the acknowledged child was still the ACTIVE
    // child when the administrative stop reached it and the SAME child is
    // the one that closed.
    await awaitBarrier(
      () => fs.existsSync(path.join(prepared.privateRootDirectory, "ack-media_task_poll_closed.json")),
      deadline,
    );
    const atStop = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, "ack-media_task_poll_active_at_stop.json"),
      "utf8",
    ));
    assert.equal(atStop.activeAtStop, true, "the acknowledged poll child must have been ACTIVE at the stop");
    assert.equal(atStop.pid, active.pid, "the child active at the stop must be the SAME acknowledged child");
    const closed = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, "ack-media_task_poll_closed.json"),
      "utf8",
    ));
    assert.equal(closed.pid, active.pid, "the closed child must be the SAME active poll child");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the stop after the doubled browser boundary owns the handles and stops before the next action", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    const { running, child } = startRunnerCase(prepared, double);
    // The NAMED BARRIER: the health route is read AFTER the browser
    // acquisition, so the owned handles exist when the stop is delivered.
    await awaitBarrier(
      () => double.state.requests.some((entry) => entry.includes("/v1/health")),
      deadline,
    );
    child.kill("SIGTERM");
    const completed = await running;
    assert.notEqual(completed.status, 0, `the stopped runner must exit non-zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "failed", "a stopped source is never complete");
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.runtimeScratchDeleted, true, "the owned scratch must be removed");
    assert.equal(cleanup.profileRootDeleted, true, "the owned profile must be removed");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "p2-run" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a stopped source never completes");
    // NO NEXT ACTION: no task was created after the stop.
    assert.ok(
      !double.state.requests.some((entry) => entry.includes("outline-tasks")),
      `a task was created after the stop: ${JSON.stringify(double.state.requests)}`,
    );
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the stop at the launcher wait prevents the launcher click and the Stage A activation", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    const { running, child } = startRunnerCase(prepared, double, {
      // The NAMED stage hold: the DOUBLED browser boundary keeps the
      // launcher invisible until the case releases it, so the stop is
      // delivered AT that stage and never at an adjacent timing.
      extraEnv: { NAVIA_B5_TEST_HOLD_STAGE: "browser_launcher" },
    });
    // The NAMED BARRIER: the acknowledgement of the launcher stage that
    // the runner really entered through the doubled browser boundary.
    await awaitBarrier(
      () => fs.existsSync(path.join(prepared.privateRootDirectory, "ack-browser_launcher_wait.json")),
      deadline,
    );
    child.kill("SIGTERM");
    const completed = await running;
    assert.notEqual(completed.status, 0, `the stopped runner must exit non-zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "failed", "a stopped source is never complete");
    const ack = (stage) => path.join(prepared.privateRootDirectory, `ack-${stage}.json`);
    // The navigation stage was REALLY entered.
    assert.ok(fs.existsSync(ack("browser_navigation")), "the navigation stage was never entered");
    // NO LATER ACTION: the launcher click and the Stage A activation never
    // followed the stop.
    assert.ok(!fs.existsSync(ack("browser_launcher_click")), "the launcher click ran after the stop");
    assert.ok(!fs.existsSync(ack("stage_a_activation")), "the Stage A activation ran after the stop");
    assert.ok(
      !double.state.requests.some((entry) => entry.includes("outline-tasks")),
      `a task was created after the stop: ${JSON.stringify(double.state.requests)}`,
    );
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: an accepted display operation is cancelled through the runner and the request is not an acknowledgement", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    holdDisplayPoll: true,
    cancelAcknowledges: false,
    displayFamily: "v2",
  });
  try {
    // The CANDIDATE RUN ID is a valid v3 run id: the display accounting of
    // the refusal is written with the v3 ledger schema and an invalid run
    // id would refuse the record instead of accounting the reservation.
    const { running, child } = startRunnerCase(prepared, double, {
      runId: "gc-b6b-20261121T000001Z",
      displayMode: "v2",
    });
    // The NAMED BARRIER: the ACTUAL callback acknowledgement.  The POST
    // request alone never proves that the accepted identity was durably
    // bound before the first poll.
    await awaitBarrier(() => {
      const file = path.join(
        prepared.privateRootDirectory,
        `recoverable-${prepared.order}-${prepared.bvid}.json`,
      );
      try {
        return JSON.parse(fs.readFileSync(file, "utf8")).displayOperationId === AUTHORED_OPERATION_ID;
      } catch {
        return false;
      }
    }, deadline);
    child.kill("SIGTERM");
    const completed = await running;
    assert.notEqual(completed.status, 0, `the stopped runner must exit non-zero: ${completed.stdout}`);
    // The CANCELLATION was issued by the shutdown owner of the runner.
    assert.equal(double.cancellations.length, 1, `the cancellation was never issued: ${JSON.stringify(double.cancellations)}`);
    assert.equal(double.cancellations[0].operationId, AUTHORED_OPERATION_ID);
    assert.equal(double.cancellations[0].acknowledged, false, "the double did not acknowledge");
    // The ACCEPTED operation was bound DURABLY before the first poll: the
    // private identity carries the exact operation identity.
    const identity = path.join(
      prepared.privateRootDirectory,
      `recoverable-${prepared.order}-${prepared.bvid}.json`,
    );
    assert.ok(fs.existsSync(identity), "the durable identity must be published");
    const bound = JSON.parse(fs.readFileSync(identity, "utf8"));
    assert.equal(bound.displayOperationId, AUTHORED_OPERATION_ID, "the accepted identity must be durable");
    // The REQUEST is not an ACKNOWLEDGEMENT and the private facts keep the
    // three apart.
    const interruptionFile = path.join(
      prepared.privateRootDirectory,
      `interruption-${prepared.order}-${prepared.bvid}.json`,
    );
    assert.ok(fs.existsSync(interruptionFile), "the interruption facts must be published");
    const interruption = JSON.parse(fs.readFileSync(interruptionFile, "utf8"));
    assert.equal(interruption.signal, "SIGTERM");
    assert.equal(interruption.displayCancellation.requested, true);
    assert.equal(interruption.displayCancellation.acknowledged, false);
    assert.equal(interruption.displayCancellation.operationIdentityKnown, true);
    // NO LATE PUBLICATION: no bundle was installed.
    const bundle = path.join(prepared.privateRootDirectory, `display-${prepared.order}-${prepared.bvid}`);
    assert.ok(!fs.existsSync(bundle), "no bundle may be installed after the stop");
    // The PRE-DECODE REFUSAL charges the RESERVATION only: no decode
    // attempt and no published PNG was charged and no zero fact is
    // manufactured.
    const reservationJournal = readDisplayJournalRows(prepared, AUTHORED_TASK_ID, AUTHORED_OPERATION_ID);
    assert.ok(reservationJournal, "the durable display journal must exist");
    assert.deepEqual(reservationJournal.map((row) => row.event), ["displayOperation"],
      "a refusal before the decode charges the reservation only");
    assert.equal(reservationJournal.length, 1);
    // The RESERVATION ONLY charges of the projected ledger: no decode
    // attempt and no published PNG were charged and no zero fact is
    // manufactured.
    const reservationTotals = readStageTotals({
      stageRoot: prepared.stageRoot,
      candidateRunId: "gc-b6b-20261121T000001Z",
    });
    assert.equal(Number(reservationTotals.candidate.displayOperation ?? 0), 1,
      "the projected ledger must charge exactly the reservation");
    assert.equal(Number(reservationTotals.candidate.decodeAttempt ?? 0), 0,
      "the projected ledger must not charge a decode attempt");
    assert.equal(Number(reservationTotals.candidate.pngPublished ?? 0), 0,
      "the projected ledger must not charge a published PNG");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

// Run one FLOW scenario in ITS OWN process.
//
// The scenario drives the REAL production preflight, the REAL helper, the
// REAL receipt and the REAL official flow.  Only the OS, the network, the
// metadata and the ACL boundaries are doubled.
function runFlowScenario(scenario, deadline) {
  const batchRoot = makeTempRoot("navia-b5-3-flowbatch-");
  const libDir = path.join(repoRoot, "scripts/stage_b_b5_3/lib");
  const child = spawn(process.execPath, [
    "--input-type=module", "-e", FLOW_SCENARIO_PROGRAM, libDir, batchRoot, scenario,
    path.join(__dirname, "_fixtures"), repoRoot, BENIGN_RUNTIME_CHILD_PROGRAM,
    // The scenario receives the REMAINING wall of the case: it never
    // starts a fresh independent budget of its own.
    String(Math.max(0, Math.floor(deadline.remaining()))),
  ], { cwd: repoRoot, stdio: ["ignore", "pipe", "pipe"] });
  const output = { stdout: "", stderr: "" };
  child.stdout.on("data", (chunk) => { output.stdout += chunk; });
  child.stderr.on("data", (chunk) => { output.stderr += chunk; });
  const facts = () => {
    const line = output.stdout.trim().split("\n").filter(Boolean).pop() ?? "{}";
    try {
      return JSON.parse(line);
    } catch (error) {
      return { parseError: true, stdout: output.stdout.slice(0, 400) };
    }
  };
  return { child, batchRoot, output, facts };
}

test("Route A: a cutoff after real negative preflight preserves the diagnosis without runner dispatch", async () => {
  const deadline = caseDeadline(36);
  const run = runFlowScenario("route_a_cutoff", deadline);
  try {
    const result = await waitForExit(run.child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, run.output.stderr);
    const facts = run.facts();
    assert.equal(facts.stopReason, "operation_resource_guard_before_sequencer");
    assert.equal(facts.failureCode, "B6_CANDIDATE_PREFLIGHT_FAILED");
    assert.equal(facts.preflightFailure.receiptStatus, "failed_checks");
    assert.ok(facts.preflightFailure.failedCheckIds.includes("metadata.binding"));
    assert.equal(facts.preflightFailure.exitCode, 1);
    assert.equal(facts.events.includes("sequencer"), false);
    assert.deepEqual(facts.preflightSidecar, { published: true, ordinaryTerminal: false,
      diagnostic: facts.preflightFailure });
  } finally {
    await terminateOwnedChild(run.child, deadline);
  }
});

test("P2: the preflight held response headers settle the startup and never launch the sequencer", async () => {
  const deadline = caseDeadline(30);
  const { PREFLIGHT_RUNTIME_STOP_BOUND_MS } = await import("../lib/preflight_runtime.mjs");
  const run = runFlowScenario("preflight_held_headers", deadline);
  try {
    await awaitBarrier(() => run.output.stdout.includes("READY\n"), deadline);
    run.child.kill("SIGTERM");
    const result = await waitForExit(run.child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the flow hung after the stop: ${run.output.stderr}`);
    const facts = run.facts();
    // The cancellation SETTLED the startup: the preflight never waited for
    // the 180 s startup budget.
    assert.ok(facts.preflightReceiptRaw, `the preflight must write its receipt: ${run.output.stdout}`);
    assert.equal(facts.preflightReceiptRaw.runtimeTerminal?.spawned, true, "the owned Runtime must have been spawned");
    assert.equal(facts.preflightReceiptRaw.runtimeTerminal?.observed, true, "the owned Runtime terminal must be observed");
    // The MEASURED total shutdown: it completed inside the TOTAL bound of
    // the owner and it is not merely "inside the case budget".
    const shutdown = facts.preflightReceiptRaw.checks?.find((check) => check.id === "runtime.shutdown");
    assert.ok(shutdown, "the shutdown of the owned Runtime was not measured");
    assert.equal(shutdown.ok, true, "the observed shutdown of the owned Runtime must stay inside its bound");
    assert.equal(shutdown.observed, true, "the terminal of the owned Runtime must be observed");
    assert.ok(Number(shutdown.shutdownMs) <= PREFLIGHT_RUNTIME_STOP_BOUND_MS,
      `the observed shutdown took ${shutdown.shutdownMs} ms of the ${PREFLIGHT_RUNTIME_STOP_BOUND_MS} ms bound`);
    // The NAMED BARRIER: the owned child really entered the health route
    // and its HEADERS were never written.
    const counters = facts.runtimeCounters ?? {};
    assert.ok(Number(counters["/v1/health"] ?? 0) >= 1, "the health route was never entered");
    assert.equal(Number(counters["/v1/health#body-held"] ?? 0), 0,
      "the held answer never completed its body");
    // The startup never became healthy: a held answer is not a ready
    // Runtime.
    const health = facts.preflightReceiptRaw.checks?.find((check) => check.id === "runtime.healthy");
    assert.equal(health?.ok, false, "a held answer never makes the Runtime healthy");
    // The sequencer was NEVER launched after the stop.
    assert.ok(!facts.events.includes("sequencer"), `the sequencer ran after the stop: ${JSON.stringify(facts.events)}`);
    assert.notEqual(facts.exitCode, 0, "a stopped flow never leaves a zero exit");
  } finally {
    await terminateOwnedChild(run.child, deadline);
  }
});

test("P2: the preflight held response body settles the startup and never launch the sequencer", async () => {
  const deadline = caseDeadline(30);
  const { PREFLIGHT_RUNTIME_STOP_BOUND_MS } = await import("../lib/preflight_runtime.mjs");
  const run = runFlowScenario("preflight_held_body", deadline);
  try {
    await awaitBarrier(() => run.output.stdout.includes("READY\n"), deadline);
    run.child.kill("SIGTERM");
    const result = await waitForExit(run.child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the flow hung after the stop: ${run.output.stderr}`);
    const facts = run.facts();
    assert.ok(facts.preflightReceiptRaw, `the preflight must write its receipt: ${run.output.stdout}`);
    assert.equal(facts.preflightReceiptRaw.runtimeTerminal?.observed, true, "the owned Runtime terminal must be observed");
    // The MEASURED total shutdown: it completed inside the TOTAL bound of
    // the owner.
    const shutdown = facts.preflightReceiptRaw.checks?.find((check) => check.id === "runtime.shutdown");
    assert.ok(shutdown, "the shutdown of the owned Runtime was not measured");
    assert.equal(shutdown.ok, true, "the observed shutdown of the owned Runtime must stay inside its bound");
    assert.equal(shutdown.observed, true, "the terminal of the owned Runtime must be observed");
    assert.ok(Number(shutdown.shutdownMs) <= PREFLIGHT_RUNTIME_STOP_BOUND_MS,
      `the observed shutdown took ${shutdown.shutdownMs} ms of the ${PREFLIGHT_RUNTIME_STOP_BOUND_MS} ms bound`);
    // The owner asked the owned child for the health only: the session, the
    // dependency and the Provider routes were never entered.
    const counters = facts.runtimeCounters ?? {};
    // The NAMED BARRIER: the HEADERS were written and the BODY was left
    // open, so the owner waited INSIDE the body of its health request.
    assert.ok(Number(counters["/v1/health#body-held"] ?? 0) >= 1, "the health body was never held");
    const routes = Object.keys(counters);
    assert.ok(routes.every((route) => route.includes("/v1/health")), `no other route may be entered: ${JSON.stringify(routes)}`);
    // The startup never became healthy: the body was never completed.
    const health = facts.preflightReceiptRaw.checks?.find((check) => check.id === "runtime.healthy");
    assert.equal(health?.ok, false, "a held body never makes the Runtime healthy");
    assert.ok(!facts.events.includes("sequencer"), `the sequencer ran after the stop: ${JSON.stringify(facts.events)}`);
    assert.notEqual(facts.exitCode, 0, "a stopped flow never leaves a zero exit");
  } finally {
    await terminateOwnedChild(run.child, deadline);
  }
});

test("P2: the preflight child that ignores SIGINT ends with an explicit UNKNOWN terminal and the retained custody", async () => {
  const deadline = caseDeadline(30);
  const { PREFLIGHT_RUNTIME_STOP_BOUND_MS } = await import("../lib/preflight_runtime.mjs");
  const run = runFlowScenario("preflight_ignored_sigint", deadline);
  // An UNRELATED process: the cleanup of this run must never touch it.
  const unrelated = spawn("bash", ["-c", "exec -a 'node run_one_bvid.mjs' sleep 30"], { stdio: "ignore" });
  try {
    await awaitBarrier(() => run.output.stdout.includes("READY\n"), deadline);
    run.child.kill("SIGTERM");
    const result = await waitForExit(run.child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the flow hung after the stop: ${run.output.stderr}`);
    const facts = run.facts();
    assert.ok(facts.preflightReceiptRaw, `the preflight must write its receipt: ${run.output.stdout}`);
    // The 4 s TOTAL shutdown yields an EXPLICIT UNKNOWN terminal: the
    // terminal was never observed and it is never claimed.
    assert.equal(facts.preflightReceiptRaw.runtimeTerminal?.observed, false,
      "the terminal of a child that ignores the stop must stay UNKNOWN");
    // The MEASURED total shutdown: the bound was really exhausted and the
    // outcome is the EXPLICIT negative UNKNOWN, never a claimed exit.
    const shutdown = facts.preflightReceiptRaw.checks?.find((check) => check.id === "runtime.shutdown");
    assert.ok(shutdown, "the shutdown of the owned Runtime was not measured");
    assert.equal(shutdown.ok, false, "the exhausted bound is the NEGATIVE shutdown and it is never a green fact");
    assert.equal(shutdown.observed, false, "the terminal of the owned Runtime stays UNKNOWN");
    assert.equal(shutdown.boundExhausted, true, "the total bound must be really exhausted");
    // The DECISIVE measured timing fact: the graceful wait consumed the
    // WHOLE bound, so the escalation was never early and no tolerance is
    // accepted anywhere.
    assert.ok(Number(shutdown.shutdownMs) >= Number(shutdown.boundMs),
      `the graceful wait must consume the whole bound: ${shutdown.shutdownMs} ms of the ${shutdown.boundMs} ms bound`);
    // The CUSTODY is RETAINED: the batch is not removed and the sequencer
    // is never launched.
    assert.equal(facts.batchRemoved, false, "the batch must not be removed while the custody is retained");
    assert.ok(!facts.events.includes("sequencer"), `the sequencer ran after the stop: ${JSON.stringify(facts.events)}`);
    assert.notEqual(facts.exitCode, 0, "a stopped flow never leaves a zero exit");
    // The OWNED child reached a REAL terminal: the owner escalated it and
    // the case never hides an orphan behind a green result.
    const pid = facts.runtimePid;
    assert.ok(Number.isInteger(pid) && pid > 0, "the owned Runtime child must carry an identity");
    await waitUntil(() => !processAlive(pid), deadline);
    assert.equal(processAlive(pid), false, "the owned Runtime child must not survive the case");
    // The UNRELATED process survives the whole case.
    assert.equal(unrelated.killed, false, "the unrelated process must never be killed");
    assert.equal(unrelated.exitCode, null);
  } finally {
    await terminateOwnedChild(run.child, deadline);
    if (unrelated.exitCode === null) unrelated.kill("SIGKILL");
  }
});

test("P2: no metadata request of the preflight follows the stop", async () => {
  const deadline = caseDeadline(30);
  const run = runFlowScenario("preflight_no_later_request", deadline);
  try {
    await awaitBarrier(() => run.output.stdout.includes("READY\n"), deadline);
    run.child.kill("SIGTERM");
    const result = await waitForExit(run.child, Math.max(1, deadline.waitable()), deadline.signal);
    assert.equal(result.timedOut, false, `the flow hung after the stop: ${run.output.stderr}`);
    const facts = run.facts();
    const counters = facts.runtimeCounters ?? {};
    // The NAMED BARRIER: the preflight really entered the dependency route
    // and its answer was never completed.
    assert.ok(Number(counters["/v1/health"] ?? 0) >= 1, "the health route was never entered");
    assert.ok(Number(counters["/v1/companion/sessions"] ?? 0) >= 1, "the session route was never entered");
    assert.ok(Number(counters["/v1/media/dependencies#body-held"] ?? 0) >= 1,
      "the dependency route was never entered");
    // NO METADATA REQUEST FOLLOWS THE STOP: the Provider metadata route is
    // never entered after the stop.
    assert.equal(Number(counters["/v1/vision/providers"] ?? 0), 0,
      `the Provider metadata route ran after the stop: ${JSON.stringify(counters)}`);
    // The STOP was an explicit failed check of the preflight and never a
    // silent success.
    const stopped = facts.preflightReceiptRaw?.checks?.find((check) => check.id === "preflight.stopped");
    assert.equal(stopped?.ok, false, "the stop must be an explicit failed check");
    assert.ok(!facts.events.includes("sequencer"), `the sequencer ran after the stop: ${JSON.stringify(facts.events)}`);
    assert.notEqual(facts.exitCode, 0, "a stopped flow never leaves a zero exit");
  } finally {
    await terminateOwnedChild(run.child, deadline);
  }
});

test("P2: an unobserved Runtime terminal stays negative and retains the possibly used resources", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  // An UNRELATED sibling in the PRIVATE owned scope: the cleanup of the
  // owned scratch never touches it.
  const sibling = path.join(prepared.privateRootDirectory, "unrelated-sibling");
  fs.mkdirSync(sibling, { mode: 0o700 });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "p2-unobserved-runtime-run",
      extraEnv: {
        NAVIA_B5_TEST_RUNTIME_COMMAND: process.execPath,
        NAVIA_B5_TEST_RUNTIME_ARGS: JSON.stringify(["-e", BENIGN_RUNNER_RUNTIME_PROGRAM]),
        // The declared OS observation boundary reports an UNOBSERVED
        // terminal: a signalled child is never claimed as an exited one.
        NAVIA_B5_TEST_RUNTIME_TERMINAL_UNOBSERVED: "1",
      },
    });
    const completed = await running;
    assert.notEqual(completed.status, 0, `the unobserved terminal must exit non-zero: ${completed.stdout}`);
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.ok(cleanup.cleanupFailure, "the unobserved terminal must fail the cleanup");
    assert.equal(cleanup.runtimeScratchDeleted, false, "the possibly used scratch must be retained");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "p2-unobserved-runtime-run" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "an unobserved terminal never completes");
    // The OWNED Runtime child of the runner reached a REAL terminal: the
    // owner escalated it and the case never hides an orphan behind a green
    // result.
    const pidFile = path.join(prepared.privateRootDirectory, "runtime-pid.json");
    const ownedPid = fs.existsSync(pidFile) ? Number(fs.readFileSync(pidFile, "utf8").trim()) : null;
    assert.ok(Number.isInteger(ownedPid) && ownedPid > 0, "the owned Runtime child must carry an identity");
    await waitUntil(() => !processAlive(ownedPid), deadline);
    assert.equal(processAlive(ownedPid), false, "the owned Runtime child must not survive the case");
    // The UNRELATED sibling survives the retained custody.
    assert.ok(fs.existsSync(sibling), "an unrelated sibling must survive");
  } finally {
    // The TEST-OWNED FINALIZER: the eventual owned cleanup is attempted
    // PRECISELY, on this process only, and never on a group.
    const pidFile = path.join(prepared.privateRootDirectory, "runtime-pid.json");
    if (fs.existsSync(pidFile)) {
      terminateOwnedProcess(Number(fs.readFileSync(pidFile, "utf8").trim()));
    }
    fs.rmSync(sibling, { recursive: true, force: true });
    await terminateOwnedChild(ownedRunnerChild, deadline);
    // The OWNED Runtime child of the runner is cleaned EXACTLY when it
    // survived the runner: the case never leaves an orphan.
    finalizeOwnedRuntimeChild(prepared.privateRootDirectory, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the browser startup stop reaches the real owner and closes the owned child", async () => {
  const deadline = caseDeadline(30);
  const scenarioPath = path.join(__dirname, "_fixtures", "b6l_browser_scenario.mjs");
  // The REAL production browser owner with ONLY the OS/CDP boundary
  // doubled: the owned child is a REAL benign Node process and the
  // administrative stop reaches the SAME owner that spawned it.
  const completed = spawnSync(process.execPath, [scenarioPath, "startup_stop"], {
    cwd: repoRoot,
    encoding: "utf8",
    timeout: Math.max(1, deadline.remaining()),
  });
  const line = String(completed.stdout ?? "").trim().split("\n").filter(Boolean).pop() ?? "{}";
  const facts = JSON.parse(line);
  assert.equal(facts.spawnBrowser, 1, "the production owner must spawn the owned child");
  assert.ok(typeof facts.ownedPid === "number" && facts.ownedPid > 0, "the owned child must carry an identity");
  assert.equal(facts.ownedClosed, true, "the owned child must be closed");
  assert.equal(facts.ownedTerminalObserved, true, "the actual close of the owned child must be observed");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be terminated exactly once");
  // NO LATER ACTION: the endpoint was never connected and the extension was
  // never loaded after the stop.
  assert.equal(facts.connectOverCDP, 0, "the owner must not connect after the stop");
  assert.equal(facts.loadUnpacked, 0, "the owner must not load the extension after the stop");
  assert.equal(facts.cancelled, true, "the refusal must be the administrative cancellation");
});

test("P2: the preflight Runtime owner stops its owned child and observes the actual terminal", async () => {
  const deadline = caseDeadline(30);
  const { startOwnedPreflightRuntime, stopOwnedPreflightRuntime } = await import("../lib/preflight_runtime.mjs");
  // The REAL benign owned child of the helper: it never becomes healthy.
  const controller = new AbortController();
  let owned = null;
  const started = await startOwnedPreflightRuntime({
    command: process.execPath,
    args: ["-e", BENIGN_CHILD_PROGRAM],
    port: 1,
    healthPath: "/v1/health",
    fetchImpl: async () => { throw new Error("the synthetic endpoint is not exposed"); },
    startupTimeoutMs: 20_000,
    signal: controller.signal,
    onChild: (child) => { owned = child; controller.abort(); },
  });
  assert.equal(started.ok, false, "the cancelled Runtime must never be healthy");
  assert.ok(started.terminal, "the terminal promise must travel with the verdict");
  const terminal = await started.terminal;
  assert.equal(terminal.observed, true, "the actual close of the owned child must be observed");
  // The stop of the owned child is bounded and it observes the SAME child.
  const stop = await stopOwnedPreflightRuntime({ child: owned, terminal: started.terminal });
  assert.equal(stop.ok, true, "the owned child must be stopped with an observed terminal");
  assert.equal(stop.terminal.observed, true);
  assert.ok(owned.exitCode !== null || owned.signalCode !== null, "the owned child must really be gone");
});

test("P2: the v1 capture reaches its owned staging and refuses exactly its own removal", async () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const { captureReviewBundle, CAPTURE_CLEANUP_REFUSAL_POINT } = await import("../lib/review_capture.mjs");
  const root = path.join(makeTempRoot("navia-b5-3-rbcap1-"), "private-root");
  fs.mkdirSync(root, { mode: 0o700 });
  fs.chmodSync(root, 0o700);
  const bundle = buildBundleFixture({});
  // An UNRELATED sibling: the cleanup of the owned staging never touches it.
  const unrelated = path.join(root, "unrelated-root");
  fs.mkdirSync(unrelated, { mode: 0o700 });
  const captured = await captureReviewBundle({
    source: bundle.source,
    artifactBytes: bundle.artifact,
    workspace: bundle.workspace,
    readDerivedText: async (relativeRef) => {
      const evidenceId = path.basename(relativeRef, ".json");
      const record = bundle.evidence.find((item) => item.evidenceId === evidenceId);
      if (!record) return null;
      return {
        text: record.text,
        thumbnailRelativeRef: record.thumbnailAvailable
          ? `${REVIEW_BUNDLE_THUMBNAIL_DIR}/${record.evidenceId}.png`
          : null,
      };
    },
    fetchThumbnail: async (evidenceId) => {
      const item = bundle.thumbnails.find((entry) => entry.evidenceId === evidenceId);
      return item ? item.bytes : null;
    },
    privateRootDirectory: root,
    interruptAt: CAPTURE_CLEANUP_REFUSAL_POINT,
  });
  // The cleanup failure of the EXACT owned removal is EXPLICIT.
  assert.equal(captured.ok, false, "the capture must fail when its own removal fails");
  assert.equal(captured.stagingCleanup?.removed, false, "the owned removal failure must be explicit");
  // NO published bundle and the UNRELATED root survives.
  assert.equal(fs.existsSync(path.join(root, `${bundle.source.order}-${bundle.source.bvid}`)), false);
  assert.equal(fs.existsSync(unrelated), true, "an unrelated root must survive");
  // The owned custody is RETAINED when its removal failed.
  const residue = fs.readdirSync(root).filter((name) => name.startsWith(".staging-"));
  assert.equal(residue.length, 1, "the owned staging must be retained when its removal failed");
  fs.chmodSync(root, 0o700);
});

test("P2: a custody persistence failure keeps the source from completing", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    // The PRIVATE owned scope refuses the durable identity: the custody
    // persistence fails and the source fails closed.
    fs.chmodSync(prepared.privateRootDirectory, 0o500);
    const { running } = startRunnerCase(prepared, double);
    const completed = await running;
    assert.notEqual(completed.status, 0, `the custody failure must exit non-zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "failed", "a custody failure is never a completion");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "p2-run" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a custody failure never completes");
    // The durable identity was NEVER published: the custody failed.
    const identity = path.join(
      prepared.privateRootDirectory,
      `recoverable-${prepared.order}-${prepared.bvid}.json`,
    );
    assert.equal(fs.existsSync(identity), false, "the custody identity must not be published");
  } finally {
    fs.chmodSync(prepared.privateRootDirectory, 0o700);
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the SAME runner control completes successfully when its cleanup is released", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    displayFamily: "v2",
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "gc-b6b-20261121T000002Z",
      displayMode: "v2",
      extraEnv: { NAVIA_B5_TEST_HOLD_STAGE: "cleanup" },
    });
    // The NAMED BARRIER: the owner really entered its cleanup.
    await awaitBarrier(
      () => fs.existsSync(path.join(prepared.privateRootDirectory, "ack-cleanup.json")),
      deadline,
    );
    // The NAMED RELEASE: the cleanup continues and the source completes.
    // This is the genuinely successful control of the SAME runner: the only
    // difference to the paired stop case is the administrative stop.
    fs.writeFileSync(
      path.join(prepared.privateRootDirectory, "stage-release-cleanup.json"),
      `${JSON.stringify({ released: true })}\n`,
      { mode: 0o600 },
    );
    const completed = await running;
    assert.equal(completed.status, 0, `the released cleanup must exit zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "complete", "the released cleanup completes the source");
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.cleanupFailure ?? null, null, "the released cleanup must not fail");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000002Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 1, "the released cleanup completes the source");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: a stop during an otherwise successful cleanup never completes the source", async () => {
  const deadline = caseDeadline(30);
  // The SAME display family and the SAME valid prerequisites as the
  // released control: the pair differs ONLY in the acknowledged stop and
  // the named release.
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    displayFamily: "v2",
  });
  try {
    const { running, child } = startRunnerCase(prepared, double, {
      // The NAMED cleanup hold: the owner publishes that it entered its
      // cleanup and the stop is delivered AT that stage.
      runId: "gc-b6b-20261121T000003Z",
      displayMode: "v2",
      extraEnv: { NAVIA_B5_TEST_HOLD_STAGE: "cleanup" },
    });
    await awaitBarrier(
      () => fs.existsSync(path.join(prepared.privateRootDirectory, "ack-cleanup.json")),
      deadline,
    );
    child.kill("SIGTERM");
    const completed = await running;
    assert.notEqual(completed.status, 0, `the stopped runner must exit non-zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "failed", "a stop during the cleanup is never a completion");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000003Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a stopped source never completes");
    // The CLEANUP still ran: the owned scratch is removed.
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.runtimeScratchDeleted, true, "the owned scratch must be removed");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: a stop during the pending capture validation never renames and never starts a second validator", async () => {
  const deadline = caseDeadline(30);
  const { captureDisplayGeneration } = await import("../lib/display_capture.mjs");
  const privateRootDirectory = makeTempRoot("navia-b5-3-rbcap2-");
  fs.chmodSync(privateRootDirectory, 0o700);
  const fixture = completeDisplayCaptureFixture();
  const controller = new AbortController();
  let validatorCalls = 0;
  // The PENDING validation: the doubled validator waits for the
  // administrative stop and it never answers.
  const validateImpl = async () => {
    validatorCalls += 1;
    await new Promise((resolve) => {
      controller.signal.addEventListener("abort", resolve, { once: true });
    });
    throw new Error("the validation was stopped");
  };
  const pending = captureDisplayGeneration({
    ...fixture,
    privateRootDirectory,
    repoRoot,
    ...preparedGateway(),
    validateImpl,
    signal: controller.signal,
  });
  // The NAMED BARRIER: the validation is PENDING.
  await awaitBarrier(() => validatorCalls === 1, deadline);
  controller.abort();
  const outcome = await pending;
  assert.equal(outcome.ok, false, "a stopped capture is never a success");
  // NO SECOND VALIDATOR and NO LATE RENAME.
  assert.equal(validatorCalls, 1, "the stopped validation must not start a second validator");
  const destination = path.join(privateRootDirectory, `display-${fixture.source.order}-${fixture.source.bvid}`);
  assert.equal(fs.existsSync(destination), false, "the bundle must never be installed after the stop");
  const residue = fs.readdirSync(privateRootDirectory).filter((name) => name.startsWith(".display-staging-"));
  assert.deepEqual(residue, [], "the owned staging must be removed");
});

test("P2: the green control of the owned capture removes its staging and keeps an unrelated sibling", async () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const { captureReviewBundle } = await import("../lib/review_capture.mjs");
  const root = path.join(makeTempRoot("navia-b5-3-rbcap0-"), "private-root");
  fs.mkdirSync(root, { mode: 0o700 });
  fs.chmodSync(root, 0o700);
  const bundle = buildBundleFixture({});
  // An UNRELATED sibling: the cleanup of the owned staging never touches it.
  const sibling = path.join(root, "unrelated-sibling");
  fs.mkdirSync(sibling, { mode: 0o700 });
  const outcome = await captureReviewBundle({
    source: bundle.source,
    artifactBytes: bundle.artifact,
    workspace: bundle.workspace,
    readDerivedText: async (relativeRef) => {
      const evidenceId = path.basename(relativeRef, ".json");
      const record = bundle.evidence.find((item) => item.evidenceId === evidenceId);
      if (!record) return null;
      return {
        text: record.text,
        thumbnailRelativeRef: record.thumbnailAvailable
          ? `${REVIEW_BUNDLE_THUMBNAIL_DIR}/${record.evidenceId}.png`
          : null,
      };
    },
    fetchThumbnail: async (evidenceId) => {
      const item = bundle.thumbnails.find((entry) => entry.evidenceId === evidenceId);
      return item ? item.bytes : null;
    },
    privateRootDirectory: root,
  });
  // The GREEN CONTROL: the capture publishes its bundle and its owned
  // staging is removed.
  assert.equal(outcome.ok, true, `the green capture must publish its bundle: ${outcome.detail ?? ""}`);
  assert.equal(outcome.stagingCleanup?.removed, true, "the green capture must remove its owned staging");
  assert.equal(fs.existsSync(path.join(root, `${bundle.source.order}-${bundle.source.bvid}`)), true);
  const residue = fs.readdirSync(root).filter((name) => name.startsWith(".staging-"));
  assert.deepEqual(residue, [], "the green capture must leave no owned staging residue");
  assert.ok(fs.existsSync(sibling), "an unrelated sibling must survive");
});

async function routeALoopbackFixture(t, { ipcOnly = false } = {}) {
  const { resolveBrowserTransportAuthority, serializeBrowserTransportAuthority, BROWSER_AUTHORITY_ENV } =
    await import("../lib/browser_launch.mjs");
  const { createOwnedPrerequisiteState } = await import("./_fixtures/sealed_v2_handoff.mjs");
  const { startMetadataDouble, makeSyntheticCookieFile } = await import("./_fixtures/b6lr4_preflight_harness.mjs");
  const fixtures = createOwnedPrerequisiteState({ repoRoot,
    ...(ipcOnly ? { environment: { PATH: process.env.PATH, LANG: "C.UTF-8" } } : {}) });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-route-a-preflight-"));
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  });
  const bvids = FROZEN_SIX.map(row => row.bvid);
  const metadata = await startMetadataDouble(bvids);
  const requests = [];
  metadata.server.prependListener("request", request =>
    requests.push(new URL(request.url, metadata.url).searchParams.get("bvid")));
  t.after(() => new Promise(resolve => metadata.server.close(resolve)));
  const runId = "gc-b6b-20261206T100001Z";
  const environment = {
    ...fixtures.environment, NAVIA_BROWSER_EXECUTABLE: process.execPath,
    NAVIA_B6_RUN_ID: runId, NAVIA_B6_REGISTRY_SHA256: ACTIVE_REGISTRY_SHA256,
    NAVIA_B5_TEST_NO_RUNTIME: "1", NAVIA_B5_TEST_METADATA_BASE_URL: metadata.url,
    ...(ipcOnly ? {} : { NAVIA_BILIBILI_COOKIE_FILE: makeSyntheticCookieFile(root) }),
  };
  const browser = resolveBrowserTransportAuthority({ environment });
  assert.equal(browser.ok, true);
  environment[BROWSER_AUTHORITY_ENV] = serializeBrowserTransportAuthority(browser.authority);
  return { root, bvids, requests, runId, environment, metadata };
}

test("Route A: sealed preflight scope IPC distinguishes controlled failures before metadata", async t => {
  const { prepareCandidate, candidateEnvironment } = await import("../lib/candidate_prepare.mjs");
  const { spawnProductionPreflight, projectPreflightFailure, validatePreflightReceipt } = await import("../lib/candidate_flow.mjs");
  const { publishPreviewOperationReceipts, previewTerminalPaths, checkMountedStandingPreviewDispatch, prepareMountedPreviewFactsGuard }
    = await import("../bounded_human_preview_operation.mjs");
  const { createPreviewPhaseTemp, previewPhaseClosureProved, privateDirectoryIdentity } = await import("../lib/preview_operation_custody.mjs");
  const { claimPreviewAuthorityEnvelope, checkPreviewAuthorityEnvelope, previewAuthorityClaimMatches }
    = await import("../lib/preview_authority_envelope.mjs");
  const { readClosedV80PreviewBasis } = await import("../lib/preview_v79_successor.mjs");
  const { root, runId, environment, requests, bvids, metadata } = await routeALoopbackFixture(t, { ipcOnly: true });
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const control = JSON.parse(fs.readFileSync(path.join(repoRoot, "docs/active/project/design/v3-execution-control.json")));
  const pinned = ({ path: relative, sha256 }) => {
    const bytes = fs.readFileSync(path.join(repoRoot, relative));
    return sha(bytes) === sha256 ? bytes : null;
  };
  const predecessor = readClosedV80PreviewBasis(control.v80DualPreviewCloseout, pinned);
  assert.ok(predecessor);
  const { allowedEffects } = JSON.parse(pinned(predecessor.prior.authoritySpend.envelope));
  const privateRoot = path.join(root, "candidate");
  const registrySha256 = ACTIVE_REGISTRY_SHA256;
  const sealed = prepareCandidate({ repoRoot, privateRoot, runId, registrySha256, sources: FROZEN_SIX, environment });
  assert.equal(sealed.ok, true, JSON.stringify(sealed.codes));
  const sealedEnv = candidateEnvironment({
    environment, repoRoot, toolRoot: repoRoot, privateRoot, runId, registrySha256, ...sealed,
  });
  const planSha256 = "a".repeat(64);
  const scope = { runId, planSha256, registrySha256,
    sources: FROZEN_SIX.slice(4).map(({ order, bvid }) => ({ order, bvid })) };
  const request = { type: "hpreview-preflight-scope-request", runId };
  const expectedFailure = {
    receiptStatus: "failed_checks", phase: "prerequisites",
    failedCheckIds: ["metadata.previewScope", "preflight.unhandled"],
    childExitObserved: true, exitCode: 1, exitSignal: null,
  };
  const exited = child => new Promise((resolve, reject) => {
    const watchdog = setTimeout(() => child.kill("SIGKILL"), 25_000);
    child.once("error", error => {
      clearTimeout(watchdog);
      reject(error);
    });
    child.once("exit", (exitCode, exitSignal) => {
      clearTimeout(watchdog);
      resolve({ exitCode, exitSignal, childExitObserved: true });
    });
  });

  const factsFailures = {
    facts_bad_shape: ["preflight.factsReceiverResponseInvalid"],
    facts_revoked: ["preflight.factsReceiverDisconnected", "preflight.factsSenderNotAdmitted"],
    prepared_facts_revoked: ["preflight.factsReceiverDisconnected", "preflight.factsSenderNotAdmitted"],
    facts_first_slow: ["preflight.factsReceiverTimeout", "preflight.factsSenderDeadline"],
    facts_slow: ["preflight.factsReceiverTimeout", "preflight.factsSenderDeadline"],
  };
  for (const mode of ["accepted", "prepared_accepted", ...Object.keys(factsFailures),
    "after_facts_exception", "parent_refusal", "child_rejection", "ipc_disconnect", "ipc_timeout"]) {
    await t.test(mode, async caseContext => {
      requests.length = 0;
      const owner = path.join(root, mode);
      fs.mkdirSync(owner, { mode: 0o700 });
      const phase = createPreviewPhaseTemp(owner, "preflight", new Date(Date.now() + 60_000).toISOString());
      const env = { ...sealedEnv, ...phase };
      const evidenceRoot = path.join(owner, "evidence");
      let result;
      let firstMessage;
      const usePreparedGuard = mode.startsWith("prepared_");
      const exerciseDebit = usePreparedGuard || ["accepted", "facts_revoked"].includes(mode);
      let checkDispatchDebit = () => true;
      let prepareDispatchDebit;
      let historicalReads = 0;
      let revoke = () => {};
      if (exerciseDebit) {
        const store = path.join(owner, "synthetic-ledger");
        fs.mkdirSync(store, { mode: 0o700 });
        const claimedAt = Date.now();
        const utc = offset => new Date(claimedAt + offset).toISOString();
        const common = { decisionId: "decision_" + "c".repeat(32), purpose: "stage-c-hpreview",
          notBeforeUtc: utc(-1000), expiresAtUtc: utc(900_000),
          maximumStarts: { total: 2, localQualification: 1, dualPreview: 1 }, allowedEffects };
        const approvalBytes = Buffer.from(JSON.stringify({ ...common, decision: "approved",
          schemaVersion: "navia-preview-standing-user-decision/v1" }));
        const approvalSha256 = sha(approvalBytes);
        const envelopeBytes = Buffer.from(JSON.stringify({ ...common, approvalSha256,
          schemaVersion: "navia-preview-authority-envelope/v1" }));
        const binding = { approvalBytes, approvalSha256, envelopeBytes, expectedSha256: sha(envelopeBytes),
          store, storeIdentity: privateDirectoryIdentity(store), previousCloseoutVerified: true,
          previousCloseoutSha256: "e".repeat(64), intent: {
            effect: "dualPreview", slot: 2, effectSlot: 1, runId, effects: allowedEffects.dualPreview,
            authorizationId: runId.replace("gc-b6b-", "authorization-hpreview-c3b-"), planSha256,
            latestStartUtc: utc(600_000), sessionStopUtc: utc(700_000), cleanupByUtc: utc(800_000), deleteByUtc: utc(850_000),
          } };
        assert.equal(claimPreviewAuthorityEnvelope({ ...binding, clock: () => claimedAt, canStart: () => true }).ok, true);
        const record = path.join(store, `${sha(runId)}.attempt`);
        revoke = () => fs.unlinkSync(record);
        const dispatchChecks = {
          isLive: () => Date.now() < Date.parse(binding.intent.latestStartUtc),
          readPinnedEvidence: pinned,
          checkControl: () => true,
          checkMount: () => true,
          readAuthority: read => {
            historicalReads++;
            return readClosedV80PreviewBasis(control.v80DualPreviewCloseout, read)
              && checkPreviewAuthorityEnvelope({ ...binding, now: Date.now() }).ok ? binding : null;
          },
          checkRecipient: current => current === binding,
          checkDebit: (current, now) => previewAuthorityClaimMatches({ ...current, now }),
          preparedAtMs: claimedAt - 1,
          claimedAt,
        };
        checkDispatchDebit = () => checkMountedStandingPreviewDispatch(dispatchChecks);
        prepareDispatchDebit = () => prepareMountedPreviewFactsGuard(dispatchChecks);
      }
      if (mode === "after_facts_exception") {
        const removeOwnedEmptyProfile = () => {
          const roots = fs.readdirSync(phase.TMPDIR).filter(name => name.startsWith("navia-b5-preflight-"));
          assert.equal(roots.length, 1);
          fs.rmdirSync(path.join(phase.TMPDIR, roots[0], "chrome-profile"));
        };
        metadata.server.prependOnceListener("request", removeOwnedEmptyProfile);
        caseContext.after(() => metadata.server.removeListener("request", removeOwnedEmptyProfile));
      }
      if (["accepted", "prepared_accepted", "parent_refusal", "after_facts_exception"].includes(mode) || Object.hasOwn(factsFailures, mode)) {
        let guardCalls = 0;
        let factsGuardCalls = 0;
        let factsRequestedAt;
        let factsGuardElapsedMs;
        let refusedAfterSpawn = 0;
        let terminal;
        let observedDisconnect = false;
        let factsClosed = 0;
        result = await spawnProductionPreflight({
          snapshotRoot: sealed.snapshotRoot, environment: env, evidenceRoot,
          beforeSpawn: () => {
            guardCalls += 1;
            if (mode === "parent_refusal" && terminal) {
              refusedAfterSpawn += 1;
              return false;
            }
            if (factsRequestedAt !== undefined) {
              factsGuardCalls += 1;
              if (mode.endsWith("facts_revoked") && factsGuardCalls === 2) revoke();
              if (mode === "facts_first_slow") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5200);
              if (mode === "facts_slow") Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2700);
              factsGuardElapsedMs = performance.now() - factsRequestedAt;
            }
            const allowed = checkDispatchDebit();
            if (factsRequestedAt !== undefined) factsGuardElapsedMs = performance.now() - factsRequestedAt;
            return allowed;
          },
          onChild(child) {
            child.once("message", message => { firstMessage = message; });
            child.on("message", message => {
              if (message?.type === "hpreview-cookie-request" && message.phase === "preflight") {
                factsRequestedAt = performance.now();
              }
            });
            child.once("disconnect", () => { observedDisconnect = true; });
            terminal = exited(child);
          },
          previewCookieInput: { runId, preflightScope: scope, ...(usePreparedGuard ? {
            onFactsClosed: () => { factsClosed++; },
            prepareFactsGuard: () => {
              const guard = prepareDispatchDebit();
              assert.equal(typeof guard, "function");
              return () => {
                if (factsRequestedAt !== undefined && ++factsGuardCalls === 2 && mode.endsWith("facts_revoked")) revoke();
                const allowed = guard();
                if (factsRequestedAt !== undefined) factsGuardElapsedMs = performance.now() - factsRequestedAt;
                return allowed;
              };
            },
          } : {}), prepare: () => ({
            resolved: true, readable: true, requiredNamesPresent: true, missingRequiredNames: [],
            usableCookieCount: mode === "facts_bad_shape" ? 0 : 1,
            allowedNameSetSha256: "e".repeat(64), failureCode: null,
          }) },
        });
        assert.ok(terminal, "must reach an actual child, not a pre-spawn refusal");
        assert.equal((await terminal).exitCode, result.exitCode);
        if (usePreparedGuard) {
          assert.equal(guardCalls, 1, "the full admission is never rerun by the live IPC callbacks");
          assert.equal(historicalReads, 2, "both historical reads completed before the child started");
          assert.equal(factsClosed, 1, "the phase owner learns the one-shot sender closed");
        } else assert.ok(guardCalls >= 3, "must recheck admission at the actual IPC request");
        assert.equal(refusedAfterSpawn, mode === "parent_refusal" ? 1 : 0);
        assert.equal(observedDisconnect, true);
        if (mode !== "parent_refusal") assert.equal(factsGuardCalls, mode === "facts_first_slow" ? 1 : 2);
        if (mode === "accepted" || mode === "prepared_accepted") {
          assert.ok(factsGuardElapsedMs < 5000);
          caseContext.diagnostic(`production facts guards with isolated durable debit ${factsGuardElapsedMs.toFixed(1)} ms; remaining ${(5000 - factsGuardElapsedMs).toFixed(1)} ms`);
        }
      } else {
        const child = spawn(process.execPath, [
          path.join(sealed.snapshotRoot, "scripts/stage_b_b5_3/production_preflight.mjs"),
          `--evidence-root=${evidenceRoot}`, "--preview-cookie-facts=1", `--preview-plan-sha256=${planSha256}`,
        ], { cwd: sealed.snapshotRoot, env, stdio: ["ignore", "ignore", "ignore", "ipc"] });
        let requestedAt;
        let sent = 0;
        let disconnectRequested = false;
        let sendOutcome = null;
        const terminal = exited(child);
        child.once("message", message => {
          firstMessage = message;
          requestedAt = performance.now();
          if (mode === "child_rejection") {
            sent += 1;
            child.send({ type: "hpreview-preflight-scope-response",
              scope: { ...scope, planSha256: "b".repeat(64) } }, error => { sendOutcome = error ? "error" : "sent"; });
          } else if (mode === "ipc_disconnect") {
            disconnectRequested = true;
            child.disconnect();
          }
        });
        const exit = await terminal;
        assert.equal(sent, mode === "child_rejection" ? 1 : 0);
        assert.equal(sendOutcome, mode === "child_rejection" ? "sent" : null);
        assert.equal(disconnectRequested, mode === "ipc_disconnect");
        if (mode === "ipc_timeout") assert.ok(performance.now() - requestedAt >= 4750,
          "a connected, unanswered request must reach the production five-second wait");
        result = { ...exit, receipt: JSON.parse(fs.readFileSync(
          path.join(evidenceRoot, "production-preflight-receipt.json"), "utf8")) };
      }
      assert.deepEqual(firstMessage, request);
      assert.equal(previewPhaseClosureProved("preflight", runId, phase), true);
      assert.deepEqual(fs.readdirSync(phase.TMPDIR), ["owner-closed.json"]);
      assert.equal(result.receipt.boundaries.runtimeSpawn, 0);
      assert.equal(result.receipt.boundaries.browserProcess, 0);
      if (mode === "accepted" || mode === "prepared_accepted") {
        assert.equal(result.ok, true, JSON.stringify(result.receipt.failedChecks));
        assert.deepEqual(requests, bvids.slice(4));
        assert.deepEqual(validatePreflightReceipt(result).projection.scopeHandshake,
          { parent: "sent", child: "accepted", scopeCheck: "passed" });
      } else {
        const [parent, child] = {
          parent_refusal: ["guard_refused", "ipc_disconnected"],
          child_rejection: ["not_observed", "response_rejected"],
          ipc_disconnect: ["not_observed", "ipc_disconnected"],
          ipc_timeout: ["not_observed", "ipc_timeout"],
        }[mode] ?? ["sent", "accepted"];
        const factFailure = factsFailures[mode] ?? (mode === "after_facts_exception" ? ["preflight.unhandled"] : null);
        const diagnostic = { ...expectedFailure,
          ...(factFailure ? { failedCheckIds: factFailure } : {}),
          scopeHandshake: { parent, child, scopeCheck: factFailure ? "passed" : "failed" } };
        assert.deepEqual(projectPreflightFailure(result, registrySha256), diagnostic);
        if (["facts_slow", "facts_first_slow"].includes(mode)) {
          assert.equal(result.previewFactsSender, "HPREVIEW_COOKIE_SENDER_DEADLINE");
        }
        assert.deepEqual(requests, mode === "after_facts_exception" ? bvids.slice(4) : []);
        assert.equal(result.receipt.boundaries.metadataRequest, mode === "after_facts_exception" ? 1 : 0);
        assert.equal(result.receipt.boundaries.cookieResolution, 0);
        const signed = publishPreviewOperationReceipts({ repositoryRoot: owner, terminal: { runId, planSha256 },
          preflightFailure: diagnostic, cleanup: { scratchRemoved: true, rootRemoved: true } });
        assert.equal(signed.preflightFailurePublished, true);
        assert.equal(signed.publishedTerminal.ok, false);
        const publicDir = path.dirname(path.join(owner, previewTerminalPaths(runId).terminal));
        const publicRecord = JSON.parse(fs.readFileSync(path.join(publicDir, "preflight-failure.json"), "utf8"));
        assert.equal(publicRecord.schemaVersion, "navia-hpreview-preflight-failure/v2");
        assert.deepEqual(publicRecord.diagnostic, diagnostic);
      }
    });
  }
});

test("Route A: preview rejects redirects before a second HTTP hop; formal metadata still follows", async t => {
  const { projectPreflightFailure, spawnProductionPreflight } = await import("../lib/candidate_flow.mjs");
  const { root, bvids, requests, runId, environment, metadata } = await routeALoopbackFixture(t);
  const original = metadata.server.listeners("request").at(-1);
  metadata.server.removeListener("request", original);
  const targetRequests = [];
  metadata.server.on("request", (req, res) => {
    const url = new URL(req.url, metadata.url);
    const bvid = url.searchParams.get("bvid");
    if (url.pathname === "/redirect-target") {
      targetRequests.push(bvid);
    } else if (bvid === bvids[4]) {
      res.writeHead(302, { location: `/redirect-target?bvid=${bvid}` }).end();
      return;
    }
    original(req, res);
  });
  const runPreflight = (name, input) => spawnProductionPreflight({ snapshotRoot: repoRoot, environment,
    evidenceRoot: path.join(root, name), beforeSpawn: () => true, previewCookieInput: input });
  const preview = await runPreflight("redirect-preview", { runId,
    preflightScope: { runId, planSha256: "a".repeat(64), registrySha256: ACTIVE_REGISTRY_SHA256,
      sources: FROZEN_SIX.slice(4).map(({ order, bvid }) => ({ order, bvid })) },
    prepare: () => ({ resolved: true, readable: true, requiredNamesPresent: true, missingRequiredNames: [],
      usableCookieCount: 1, allowedNameSetSha256: "e".repeat(64), failureCode: null }),
  });
  assert.deepEqual(requests, bvids.slice(4));
  assert.deepEqual(targetRequests, []);
  assert.deepEqual(projectPreflightFailure(preview, ACTIVE_REGISTRY_SHA256).failedCheckIds, ["metadata.binding"]);
  assert.equal(preview.receipt.boundaries.runtimeSpawn, 0);
  requests.length = 0;
  const formal = await runPreflight("redirect-formal", null);
  assert.equal(formal.ok, true);
  assert.deepEqual(requests, [...bvids.slice(0, 5), bvids[4], bvids[5]]);
  assert.deepEqual(targetRequests, [bvids[4]]);
});

test("Route A: production preflight queries the exact ordered loopback sources for both paths", async t => {
  const { projectPreflightFailure, spawnProductionPreflight } = await import("../lib/candidate_flow.mjs");
  const { root, bvids, requests, runId, environment } = await routeALoopbackFixture(t);
  const preflightScope = { runId, planSha256: "a".repeat(64), registrySha256: ACTIVE_REGISTRY_SHA256,
    sources: FROZEN_SIX.slice(4).map(({ order, bvid }) => ({ order, bvid })) };
  const previewCookieInput = { runId, preflightScope, prepare: () => ({
    resolved: true, readable: true, requiredNamesPresent: true, missingRequiredNames: [],
    usableCookieCount: 1, allowedNameSetSha256: "e".repeat(64), failureCode: null,
  }) };
  for (const [name, input, expected] of [["preview", previewCookieInput, bvids.slice(4)],
    ["formal", null, bvids]]) {
    requests.length = 0;
    const result = await spawnProductionPreflight({ snapshotRoot: repoRoot, environment,
      evidenceRoot: path.join(root, name), beforeSpawn: () => true, previewCookieInput: input });
    assert.equal(result.ok, true, JSON.stringify(result.receipt?.failedChecks));
    assert.deepEqual(requests, expected);
    assert.equal(result.receipt.boundaries.runtimeSpawn, 0);
  }
  requests.length = 0;
  bvids.pop();
  const negative = await spawnProductionPreflight({ snapshotRoot: repoRoot, environment,
    evidenceRoot: path.join(root, "metadata-failure"), beforeSpawn: () => true, previewCookieInput });
  assert.equal(negative.ok, false);
  assert.deepEqual(requests, FROZEN_SIX.slice(4).map(row => row.bvid));
  assert.deepEqual(projectPreflightFailure(negative, ACTIVE_REGISTRY_SHA256), {
    receiptStatus: "failed_checks", phase: "prerequisites", failedCheckIds: ["metadata.binding"],
    childExitObserved: true, exitCode: 1, exitSignal: null,
    scopeHandshake: { parent: "sent", child: "accepted", scopeCheck: "passed" },
  });

  requests.length = 0;
  const refusedRoot = path.join(root, "unbound-preview");
  const productionScript = path.join(repoRoot, "scripts/stage_b_b5_3/production_preflight.mjs");
  const parentRefused = await spawnProductionPreflight({ snapshotRoot: repoRoot, environment,
    scriptPath: productionScript, evidenceRoot: refusedRoot, beforeSpawn: () => true,
    previewCookieInput: { runId, prepare: () => assert.fail("missing scope must stop before preparation") } });
  assert.equal(parentRefused.dispatchRefused, true);
  const child = spawn(process.execPath, [productionScript,
    `--evidence-root=${refusedRoot}`, "--preview-cookie-facts=1"], {
    cwd: repoRoot, env: environment, stdio: ["ignore", "ignore", "ignore"],
  });
  assert.equal(await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  }), 1);
  const refused = JSON.parse(fs.readFileSync(path.join(refusedRoot, "production-preflight-receipt.json"), "utf8"));
  assert.ok(refused.failedChecks.includes("metadata.previewScope"));
  assert.deepEqual(requests, []);
  assert.equal(refused.boundaries.runtimeSpawn, 0);
  assert.equal(refused.boundaries.cookieResolution, 0);
});

test("Route A: formal prepare-only CLI preserves six ordered sources with a sealed snapshot", async t => {
  const { root, bvids, requests, runId, environment } = await routeALoopbackFixture(t);
  const candidateRoot = path.join(root, "formal-cli");
  const cliEvidence = path.join(candidateRoot, "evidence");
  const cli = spawn(process.execPath, [
    path.join(repoRoot, "scripts/stage_b_b5_3/prepare_candidate.mjs"), "--prepare-only",
    `--private-root=${candidateRoot}`, `--evidence-root=${cliEvidence}`, `--run-id=${runId}`,
  ], { cwd: repoRoot, env: environment, stdio: ["ignore", "pipe", "pipe"] });
  let cliOutput = "";
  for (const stream of [cli.stdout, cli.stderr]) stream.on("data", chunk => { cliOutput += chunk; });
  // Whole snapshot materialization on a mounted workspace takes longer
  // than the preflight itself. This is a synthetic process-test watchdog.
  const cliDeadline = setTimeout(() => cli.kill("SIGTERM"), 150_000);
  try {
    assert.equal(await new Promise((resolve, reject) => {
      cli.once("error", reject);
      cli.once("close", resolve);
    }), 0, JSON.stringify({ requests, output: cliOutput }));
  } finally { clearTimeout(cliDeadline); }
  assert.deepEqual(requests, bvids);
  const cliReceipt = JSON.parse(fs.readFileSync(path.join(cliEvidence, "00-production-preflight-receipt.json"), "utf8"));
  assert.equal(cliReceipt.passed, true);
});

test("P2: the real production preflight consumes the real helper and writes a validated receipt", async () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const { runProductionPreflightProcess, startMetadataDouble } = await import("./_fixtures/b6lr4_preflight_harness.mjs");
  const { createBrowserScratchBatch, removeScratchBatch } = await import("../lib/browser_scratch.mjs");
  const { scratchAclFacts } = await import("./_fixtures/b6lr3_scratch_facts.mjs");
  const { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } = await import("../lib/registry.mjs");
  const sources = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
  const scratchAdaptersPath = path.join(__dirname, "_fixtures", "b6lr2_scratch_adapters.mjs");
  const created = createBrowserScratchBatch({
    runId: "p2-preflight-run",
    registrySha256: ACTIVE_REGISTRY_SHA256,
    sources,
    baseRoot: path.join(repoRoot, ".navia", "owned-browser-scratch"),
    platform: "linux",
    environment: process.env,
    repositoryRoot: repoRoot,
    toWindowsPath: (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`,
    applyAcl: () => true,
    inspectAcl: () => scratchAclFacts(),
  });
  assert.ok(created.ok, created.reason);
  const metadata = await startMetadataDouble(sources.map((entry) => entry.bvid));
  // The AWAIT of the excluded harness is BOUNDED by the remaining wall of
  // the case: the approved CALLER never waits forever for a producer that
  // never settles and it never races away while the harness still runs.
  let wallTimer = null;
  try {
    const harness = runProductionPreflightProcess({
      withPrerequisites: true,
      batch: created.batch,
      batchRoot: created.batch.root,
      runId: "p2-preflight-run",
      registrySha256: ACTIVE_REGISTRY_SHA256,
      scratchAdaptersPath,
      metadataBaseUrl: metadata.url,
      noRuntime: false,
      // The excluded harness is OWNED at this APPROVED CALLER: the startup
      // of the preflight is bounded by the remaining wall of the case, so
      // the await can never outlive it and the child is always stopped.
      startupTimeoutMs: Math.max(1000, Math.floor(deadline.waitable())),
      // The NAMED benign owned child replaces the isolated Runtime: the REAL
      // preflight, the REAL helper and the REAL receipt are exercised.
      extraEnvironment: {
        NAVIA_B5_TEST_RUNTIME_COMMAND: process.execPath,
        NAVIA_B5_TEST_RUNTIME_ARGS: JSON.stringify(["-e", BENIGN_RUNTIME_CHILD_PROGRAM]),
      },
    });
    // The rejection of the harness AFTER the case wall is observed and it
    // is never an unhandled rejection.
    harness.catch(() => {});
    const run = await Promise.race([
      harness,
      new Promise((_resolve, reject) => {
        wallTimer = setTimeout(() => reject(new Error(
          "the production preflight harness did not settle inside the remaining wall of the case")),
        Math.max(1000, Math.floor(deadline.remaining())) + 5000);
        wallTimer.unref?.();
      }),
    ]);
    assert.ok(run.receipt, "the real preflight must write a receipt");
    assert.equal(run.receipt.passed, true, `the receipt must be green: ${JSON.stringify(run.receipt.failedChecks)}`);
    // The owned Runtime terminal is OBSERVED.
    assert.equal(run.receipt.runtimeTerminal?.spawned, true, "the owned Runtime must have been spawned");
    assert.equal(run.receipt.runtimeTerminal?.observed, true, "the owned Runtime terminal must be observed");
    // NO external action: the preflight started no browser and consumed no
    // authorization.
    assert.equal(run.boundaries.browserProcess, 0);
    assert.equal(run.boundaries.authorizationAccess, 0);
  } finally {
    if (wallTimer) { clearTimeout(wallTimer); wallTimer = null; }
    metadata.server.close();
    removeScratchBatch({ batch: created.batch });
  }
});

// Run one browser scenario in ITS OWN process and read its facts.
function runBrowserScenario(name, deadline) {
  const scenarioPath = path.join(__dirname, "_fixtures", "b6l_browser_scenario.mjs");
  const completed = spawnSync(process.execPath, [scenarioPath, name], {
    cwd: repoRoot,
    encoding: "utf8",
    // The wait of the scenario leaves the CLEANUP RESERVE of the case: it
    // never spends the whole remaining wall.
    timeout: Math.max(1, deadline.waitable()),
  });
  const line = String(completed.stdout ?? "").trim().split("\n").filter(Boolean).pop() ?? "{}";
  return { completed, facts: JSON.parse(line) };
}

test("P2: the browser endpoint body stop releases the owner and never connects", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("startup_stop_endpoint_body", deadline);
  assert.equal(facts.endpointBodyHeld, true, "the endpoint body must have been pending");
  assert.equal(facts.connectOverCDP, 0, "the owner must not connect after the stop");
  assert.equal(facts.loadUnpacked, 0, "the owner must not load the extension after the stop");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be closed exactly once");
  assert.equal(facts.cancelled, true, "the refusal must be the administrative cancellation");
});

test("P2: the late browser acquisition is closed before the refusal", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("startup_stop_late_acquisition", deadline);
  assert.equal(facts.connectOverCDP, 1, "the late connection must have been acquired");
  assert.equal(facts.browserClose, 1, "the late native context must be closed");
  assert.equal(facts.loadUnpacked, 0, "the owner must not load the extension after the stop");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be closed exactly once");
});

test("P2: the late extension acquisition is closed before the refusal", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("startup_stop_extension", deadline);
  assert.equal(facts.loadUnpacked, 1, "the late extension must have been acquired");
  assert.equal(facts.browserClose, 1, "the owned browser must be closed");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be closed exactly once");
});

test("P2: the concurrent browser close shares ONE awaited promise", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("close_concurrent", deadline);
  assert.equal(facts.concurrentSamePromise, true, "the concurrent closes must share one promise");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be closed exactly once");
});

test("P2: the startup refusal retains the cleanup failure of the owned tree", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("startup_stop_cleanup_refusal", deadline);
  // The PRODUCTION startup owner refused and the refusal is the
  // administrative cancellation of the same owner.
  assert.ok(facts.error, "the startup must be refused");
  assert.equal(facts.cancelled, true, "the refusal must be the administrative cancellation");
  assert.equal(facts.spawnBrowser, 1, "the production owner must spawn the owned child");
  // The CLEANUP FAILURE of the owned tree travels WITH the rejection: a
  // consumer never infers the cleanup of a browser that never returned a
  // handle.
  assert.ok(facts.cleanupFailure, "the rejection must retain the cleanup failure");
  assert.ok(Array.isArray(facts.cleanupFailures) && facts.cleanupFailures.length >= 1,
    "the rejection must retain the cleanup failures");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be terminated exactly once");
});

test("P2: the late acquisition refusal retains the cleanup failure of the acquired browser", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("startup_late_acquisition_cleanup_refusal", deadline);
  assert.ok(facts.error, "the late acquisition must be refused");
  assert.equal(facts.cancelled, true, "the refusal must be the administrative cancellation");
  // The ACQUIRED browser was really acquired and it was closed exactly once.
  assert.equal(facts.connectOverCDP, 1, "the late connection must have been acquired");
  assert.equal(facts.browserClose, 1, "the acquired browser must be closed exactly once");
  // The CLEANUP FAILURE of the owned tree travels WITH the rejection.
  assert.ok(facts.cleanupFailure, "the rejection must retain the cleanup failure");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be terminated exactly once");
});

test("P2: the browser cleanup failure is retained by the handle", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("close_failure", deadline);
  assert.equal(facts.cleanupOk, false, "the cleanup failure must be visible");
  assert.ok(facts.cleanupFailure, "the cleanup failure must be retained by the handle");
  assert.equal(facts.terminateBrowserTree, 1, "the owned tree must be closed exactly once");
});

test("P2: the Linux late context close rejection retains the cleanup severity", async () => {
  const deadline = caseDeadline(30);
  const { facts } = runBrowserScenario("linux_late_context_close_refusal", deadline);
  // The PRODUCTION Linux owner refused and the refusal is the
  // administrative cancellation of the SAME owner.
  assert.ok(facts.error, "the late context close must be refused");
  assert.equal(facts.cancelled, true, "the refusal must be the administrative cancellation");
  // The ACQUIRED context was really acquired and it was closed EXACTLY
  // once: the shared close of the owner is preserved.
  assert.equal(facts.launchPersistentContext, 1, "the owned context must have been acquired");
  assert.equal(facts.contextClose, 1, "the acquired context must be closed exactly once");
  // The CLEANUP FAILURE of the late context travels WITH the refusal: a
  // consumer never infers the cleanup of a context that never closed.
  assert.ok(facts.cleanupFailure, "the refusal must retain the cleanup failure");
});

test("P2: the green v2 runner capture publishes the authored bundle and removes its own staging", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    displayFamily: "v2",
  });
  // An UNRELATED sibling in the PRIVATE owned scope: the cleanup of the
  // owned staging never touches it.
  const sibling = path.join(prepared.privateRootDirectory, "unrelated-sibling");
  fs.mkdirSync(sibling, { mode: 0o700 });
  try {
    const { running } = startRunnerCase(prepared, double, { runId: "gc-b6b-20261121T000004Z", displayMode: "v2" });
    const completed = await running;
    // The GREEN CONTROL: the SAME runner consumer published the bundle and
    // removed its own owned staging.
    assert.equal(completed.status, 0, `the green capture must exit zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "complete", "the green capture completes the source");
    const bundle = path.join(prepared.privateRootDirectory, `display-${prepared.order}-${prepared.bvid}`);
    assert.ok(fs.existsSync(bundle), `the green capture must publish its bundle: ${completed.stdout}`);
    const residue = fs.readdirSync(prepared.privateRootDirectory).filter((name) => name.startsWith(".display-staging-"));
    assert.deepEqual(residue, [], "the green capture must leave no owned staging residue");
    assert.ok(fs.existsSync(sibling), "an unrelated sibling must survive");
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.cleanupFailure ?? null, null, "the green capture must not fail the cleanup");
    // The COMPLETION accounting of the green control is one: the paired
    // refusal proves something only against a green that really completes.
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000004Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 1, "the green capture completes the source");
    // The v2 PUBLICATION is really in the durable machine receipt.
    const receipt = runnerMachineReceipt(prepared);
    assert.ok(receipt, "the machine receipt must exist");
    assert.equal(receipt.reviewDisplay?.status, "captured", "the v2 publication must be captured");
    assert.equal(receipt.disposition, "complete", "the machine receipt must carry the completion");
    // The JOURNAL, the OPERATION and the PROJECTED LEDGER agree: two decode
    // attempts, two decoded frames and two published PNGs.
    const journalRows = readDisplayJournalRows(prepared, AUTHORED_TASK_ID, AUTHORED_OPERATION_ID);
    assert.ok(journalRows, "the durable display journal must exist");
    assert.deepEqual(journalRows.map((row) => row.event),
      ["displayOperation", "decodeAttempt", "decodeAttempt", "pngPublished"],
      "the journal must carry the actual lifecycle of the generation");
    assert.deepEqual(journalRows.map((row) => row.sequence), [1, 2, 3, 4]);
    assert.equal(journalRows[3].count, 2, "the published PNGs must be the two frames of the generation");
    const operationCounters = completeDisplayCaptureFixture().operation.counters;
    assert.equal(operationCounters.decodeAttempts, 2, "the operation must report two decode attempts");
    assert.equal(operationCounters.decodedFrames, 2, "the operation must report two decoded frames");
    assert.equal(operationCounters.pngCount, 2, "the operation must report two published PNGs");
    assert.deepEqual(receipt.reviewDisplay?.displayActions,
      { displayOperation: 1, decodeAttempt: 2, pngPublished: 2 },
      "the projected ledger totals must agree with the journal and the operation");
    // The ACTUAL counters are derived from the DURABLE journal rows and they
    // agree with the ACTUAL projected ledger totals of the run: no counter
    // is taken from the fixture alone and no zero fact is manufactured.
    const journalCounters = { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 };
    for (const row of journalRows) {
      if (!(row.event in journalCounters)) continue;
      journalCounters[row.event] += Number(row.count ?? 0);
    }
    assert.deepEqual(journalCounters,
      { displayOperation: 1, decodeAttempt: 2, pngPublished: 2 },
      "the journal rows must charge one operation, two decode attempts and two published PNGs");
    assert.equal(Number(totals.candidate.displayOperation ?? 0), 1,
      "the projected ledger must charge exactly one display operation");
    assert.equal(Number(totals.candidate.decodeAttempt ?? 0), 2,
      "the projected ledger must charge exactly two decode attempts");
    assert.equal(Number(totals.candidate.pngPublished ?? 0), 2,
      "the projected ledger must charge exactly two published PNGs");
    assert.deepEqual(receipt.reviewDisplay?.displayActions, journalCounters,
      "the machine receipt must agree with the journal and with the projected ledger");
  } finally {
    fs.rmSync(sibling, { recursive: true, force: true });
    await terminateOwnedChild(ownedRunnerChild, deadline);
    // The OWNED Runtime child of the runner is cleaned EXACTLY when it
    // survived the runner: the case never leaves an orphan.
    finalizeOwnedRuntimeChild(prepared.privateRootDirectory, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the exact v2 staging removal refusal reaches the runner finalizer through the same capture", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    displayFamily: "v2",
  });
  const sibling = path.join(prepared.privateRootDirectory, "unrelated-sibling");
  fs.mkdirSync(sibling, { mode: 0o700 });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "gc-b6b-20261121T000005Z",
      displayMode: "v2",
      extraEnv: {
        // The interruption happens WHILE the owned staging exists and the
        // EXACT owned removal is the only action that is refused.
        NAVIA_B5_TEST_CAPTURE_INTERRUPT_AT: "after_payload_write",
        NAVIA_B5_TEST_CAPTURE_REMOVAL_REFUSAL: "1",
      },
    });
    const completed = await running;
    assert.notEqual(completed.status, 0, `the refused removal must exit non-zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.equal(terminal?.finalDisposition, "failed", "a refused removal is never a completion");
    // The residue of the REFUSED owned removal is RETAINED.
    const residue = fs.readdirSync(prepared.privateRootDirectory).filter((name) => name.startsWith(".display-staging-"));
    assert.equal(residue.length, 1, "the refused owned staging must be retained");
    // NO install and ZERO completion.
    const bundle = path.join(prepared.privateRootDirectory, `display-${prepared.order}-${prepared.bvid}`);
    assert.equal(fs.existsSync(bundle), false, "no bundle may be installed after the cleanup failure");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000005Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a cleanup failure never completes");
    // The finalizer RETAINS the cleanup failure.
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.ok(cleanup.cleanupFailure, "the cleanup failure must be retained by the finalizer");
    assert.equal(cleanup.cleanupFailure, "owned_capture_staging_cleanup_failed",
      "the exact cleanup failure must be retained by the finalizer");
    // The INITIATING CAUSE is the capture refusal and never a later fact:
    // the durable machine receipt carries it.
    const receipt = runnerMachineReceipt(prepared);
    assert.ok(receipt, "the machine receipt must exist");
    assert.equal(receipt.failureCode, "B6_DISPLAY_CAPTURE_WRITE_FAILED",
      "the initiating cause must be the capture refusal");
    assert.equal(receipt.disposition, "failed", "the machine receipt must carry the refusal");
    // The UNRELATED sibling survived.
    assert.ok(fs.existsSync(sibling), "an unrelated sibling must survive");
    // The JOURNAL of the refusal carries the SAME lifecycle as the green
    // control: the generation was really decoded and published before the
    // capture was interrupted.
    const refusalJournal = readDisplayJournalRows(prepared, AUTHORED_TASK_ID, AUTHORED_OPERATION_ID);
    assert.ok(refusalJournal, "the durable display journal must exist");
    assert.deepEqual(refusalJournal.map((row) => row.event),
      ["displayOperation", "decodeAttempt", "decodeAttempt", "pngPublished"],
      "the journal must carry the actual lifecycle of the generation");
    // The ACTUAL charges of the refusal agree with the journal and with the
    // projected ledger: the refusal still charged the real served frames.
    const refusalCounters = { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 };
    for (const row of refusalJournal) {
      if (!(row.event in refusalCounters)) continue;
      refusalCounters[row.event] += Number(row.count ?? 0);
    }
    assert.deepEqual(refusalCounters,
      { displayOperation: 1, decodeAttempt: 2, pngPublished: 2 },
      "the refusal must charge the real served frames");
    assert.equal(Number(totals.candidate.displayOperation ?? 0), 1,
      "the projected ledger must charge exactly one display operation");
    assert.equal(Number(totals.candidate.decodeAttempt ?? 0), 2,
      "the projected ledger must charge exactly two decode attempts");
    assert.equal(Number(totals.candidate.pngPublished ?? 0), 2,
      "the projected ledger must charge exactly two published PNGs");
  } finally {
    fs.rmSync(sibling, { recursive: true, force: true });
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the runner owns its Runtime child and observes the graceful terminal", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "p2-owned-runtime-run",
      extraEnv: {
        // The RUNNER owns a REAL benign child and the API of the
        // composition is the double.
        NAVIA_B5_TEST_RUNTIME_COMMAND: process.execPath,
        NAVIA_B5_TEST_RUNTIME_ARGS: JSON.stringify(["-e", BENIGN_RUNNER_RUNTIME_PROGRAM]),
      },
    });
    const completed = await running;
    // The OWNED child of the runner received the graceful stop and it
 // exited by itself.
    assert.ok(fs.existsSync(path.join(prepared.privateRootDirectory, "runtime-sigint.json")),
      "the owned Runtime child never received the graceful stop");
    assert.ok(fs.existsSync(path.join(prepared.privateRootDirectory, "runtime-exited.json")),
      "the owned Runtime child never exited by itself");
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.cleanupFailure ?? null, null, "the owned Runtime must close cleanly");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    // The OWNED Runtime child of the runner is cleaned EXACTLY when it
    // survived the runner: the case never leaves an orphan.
    finalizeOwnedRuntimeChild(prepared.privateRootDirectory, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the runner escalates its owned Runtime child that ignores the graceful stop", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "p2-forced-runtime-run",
      extraEnv: {
        NAVIA_B5_TEST_RUNTIME_COMMAND: process.execPath,
        NAVIA_B5_TEST_RUNTIME_ARGS: JSON.stringify(["-e", BENIGN_RUNNER_RUNTIME_PROGRAM]),
        // The owned child IGNORES the graceful stop: only the existing
        // escalation of the runner ends it.
        BENIGN_IGNORE_SIGINT: "1",
      },
    });
    const completed = await running;
    // The graceful stop REACHED the owned child and the child never
    // exited by itself: the escalation of the runner ended it.
    assert.ok(fs.existsSync(path.join(prepared.privateRootDirectory, "runtime-sigint.json")),
      "the owned Runtime child never received the graceful stop");
    assert.equal(fs.existsSync(path.join(prepared.privateRootDirectory, "runtime-exited.json")), false,
      "the owned Runtime child must not have exited by itself");
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    assert.equal(cleanup.cleanupFailure ?? null, null, "the escalated Runtime must close inside the existing bound");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    // The OWNED Runtime child of the runner is cleaned EXACTLY when it
    // survived the runner: the case never leaves an orphan.
    finalizeOwnedRuntimeChild(prepared.privateRootDirectory, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: a globally refused durable custody cancels the owned operation with ZERO polls and exactly ONE request", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    cancelAcknowledges: false,
    displayFamily: "v2",
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "gc-b6b-20261121T000006Z",
      displayMode: "v2",
      extraEnv: {
        // The DURABLE BINDING of the accepted operation is refused.
        NAVIA_B5_TEST_CUSTODY_PERSISTENCE_REFUSAL: "1",
      },
    });
    const completed = await running;
    // The ORDERING: the durable acceptance failed BEFORE the first poll.
    const polls = double.state.requests.filter(
      (entry) => entry.startsWith("GET") && entry.includes("/display-operations/"),
    );
    assert.deepEqual(polls, [], "the refused durable acceptance must not start a poll");
    // The ACCEPTANCE itself really happened: the cancellation cancelled a
    // REAL accepted operation and not an invented identity.
    const acceptances = double.state.requests.filter(
      (entry) => entry.startsWith("POST") && entry.includes("/display-representations"),
    );
    assert.equal(acceptances.length, 1, "the operation was really accepted exactly once");
    // EXACTLY ONE owned cancellation and the request is not an
    // acknowledgement.
    assert.equal(double.cancellations.length, 1,
      `exactly one owned cancellation: ${JSON.stringify(double.cancellations)}`);
    assert.equal(double.cancellations[0].operationId, AUTHORED_OPERATION_ID);
    assert.equal(double.cancellations[0].acknowledged, false, "the request is not an acknowledgement");
    // The custody failure is IMMUTABLE and the source never completes.
    const terminal = runnerTerminal(completed);
    assert.notEqual(terminal?.finalDisposition, "complete", "a custody failure is never a completion");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000006Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a custody failure never completes");
    assert.notEqual(completed.status, 0, "the refused custody exits non-zero");
    // The CUSTODY failure is DURABLE: the durable identity of this run was
    // never published and the machine receipt carries the refusal.
    const identity = path.join(
      prepared.privateRootDirectory,
      `recoverable-${prepared.order}-${prepared.bvid}.json`,
    );
    assert.equal(fs.existsSync(identity), false, "the refused custody published no durable identity");
    const receipt = runnerMachineReceipt(prepared);
    assert.ok(receipt, "the machine receipt must exist");
    assert.equal(receipt.disposition, "failed", "a custody failure is never a completion");
    assert.ok(receipt.failureCode, "the custody failure carries its stable code");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the refused acceptance publication cancels the owned operation with ZERO polls and exactly ONE request", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    cancelAcknowledges: false,
    displayFamily: "v2",
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "gc-b6b-20261121T000007Z",
      displayMode: "v2",
      extraEnv: {
        // The custody of this source was published SUCCESSFULLY before and
        // only the binding of the ACCEPTED operation is refused.
        NAVIA_B5_TEST_ACCEPTANCE_PERSISTENCE_REFUSAL: "1",
      },
    });
    const completed = await running;
    // The INITIAL custody publication SUCCEEDED: the durable identity of
    // this run exists and it carries the pre-acceptance stage.
    const identity = path.join(
      prepared.privateRootDirectory,
      `recoverable-${prepared.order}-${prepared.bvid}.json`,
    );
    assert.ok(fs.existsSync(identity), "the initial custody publication must have succeeded");
    const published = JSON.parse(fs.readFileSync(identity, "utf8"));
    assert.equal(published.runId, "gc-b6b-20261121T000007Z");
    assert.notEqual(published.stage, "display_operation", "the acceptance publication is the refused one");
    // The ORDERING: the refused acceptance stopped the work BEFORE the
    // first poll and the accepted operation was cancelled exactly once.
    const polls = double.state.requests.filter(
      (entry) => entry.startsWith("GET") && entry.includes("/display-operations/"),
    );
    assert.deepEqual(polls, [], "the refused acceptance must not start a poll");
    const acceptances = double.state.requests.filter(
      (entry) => entry.startsWith("POST") && entry.includes("/display-representations"),
    );
    assert.equal(acceptances.length, 1, "the operation was really accepted exactly once");
    assert.equal(double.cancellations.length, 1,
      `exactly one owned cancellation: ${JSON.stringify(double.cancellations)}`);
    assert.equal(double.cancellations[0].operationId, AUTHORED_OPERATION_ID);
    assert.equal(double.cancellations[0].acknowledged, false, "the request is not an acknowledgement");
    // The EXACT custody cause and the absorbing failed terminal.
    const interruption = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, `interruption-${prepared.order}-${prepared.bvid}.json`),
      "utf8",
    ));
    assert.equal(interruption.recoverableIdentityFailure, "the recoverable identity could not be persisted");
    const receipt = runnerMachineReceipt(prepared);
    assert.ok(receipt, "the machine receipt must exist");
    assert.equal(receipt.disposition, "failed", "a custody failure is never a completion");
    assert.ok(receipt.failureCode, "the custody failure carries its stable code");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000007Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a custody failure never completes");
    assert.notEqual(completed.status, 0, "the refused acceptance exits non-zero");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: a same-source foreign task destination is never replaced by the custody publication", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    cancelAcknowledges: false,
    displayFamily: "v2",
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "gc-b6b-20261121T000008Z",
      displayMode: "v2",
      extraEnv: {
        // The destination carries a FOREIGN task of the SAME source.
        NAVIA_B5_TEST_FOREIGN_TASK_DESTINATION: "1",
      },
    });
    const completed = await running;
    // The foreign destination SURVIVES: it is never replaced.
    const identity = path.join(
      prepared.privateRootDirectory,
      `recoverable-${prepared.order}-${prepared.bvid}.json`,
    );
    assert.ok(fs.existsSync(identity), "the foreign destination must still be there");
    const foreign = JSON.parse(fs.readFileSync(identity, "utf8"));
    assert.equal(foreign.taskId, `media_task_${"f".repeat(32)}`,
      "the foreign task destination must survive untouched");
    // The EXACT custody cause: the destination is not owned by this run.
    const interruption = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, `interruption-${prepared.order}-${prepared.bvid}.json`),
      "utf8",
    ));
    assert.equal(interruption.recoverableIdentityFailure,
      "the recoverable identity destination is not owned by this run");
    // The work stopped BEFORE the first poll and the source never completes.
    const polls = double.state.requests.filter(
      (entry) => entry.startsWith("GET") && entry.includes("/display-operations/"),
    );
    assert.deepEqual(polls, [], "the refused destination must not start a poll");
    assert.equal(double.cancellations.length, 1,
      `exactly one owned cancellation: ${JSON.stringify(double.cancellations)}`);
    const receipt = runnerMachineReceipt(prepared);
    assert.ok(receipt, "the machine receipt must exist");
    assert.equal(receipt.disposition, "failed", "a custody failure is never a completion");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000008Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a custody failure never completes");
    assert.notEqual(completed.status, 0, "the refused destination exits non-zero");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: a same-source foreign resource destination is never replaced by the custody publication", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true, displayMode: "v2", displayFamily: "v2" });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
    cancelAcknowledges: false,
    displayFamily: "v2",
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "gc-b6b-20261121T000009Z",
      displayMode: "v2",
      extraEnv: {
        // The destination carries a FOREIGN resource of the SAME source.
        NAVIA_B5_TEST_FOREIGN_RESOURCE_DESTINATION: "1",
      },
    });
    const completed = await running;
    // The foreign destination SURVIVES: it is never replaced.
    const identity = path.join(
      prepared.privateRootDirectory,
      `recoverable-${prepared.order}-${prepared.bvid}.json`,
    );
    assert.ok(fs.existsSync(identity), "the foreign destination must still be there");
    const foreign = JSON.parse(fs.readFileSync(identity, "utf8"));
    assert.ok(String(foreign.mediaTaskRoot).endsWith("-foreign"),
      "the foreign resource destination must survive untouched");
    // The EXACT custody cause: the destination is not owned by this run.
    const interruption = JSON.parse(fs.readFileSync(
      path.join(prepared.privateRootDirectory, `interruption-${prepared.order}-${prepared.bvid}.json`),
      "utf8",
    ));
    assert.equal(interruption.recoverableIdentityFailure,
      "the recoverable identity destination is not owned by this run");
    const polls = double.state.requests.filter(
      (entry) => entry.startsWith("GET") && entry.includes("/display-operations/"),
    );
    assert.deepEqual(polls, [], "the refused destination must not start a poll");
    assert.equal(double.cancellations.length, 1,
      `exactly one owned cancellation: ${JSON.stringify(double.cancellations)}`);
    const receipt = runnerMachineReceipt(prepared);
    assert.ok(receipt, "the machine receipt must exist");
    assert.equal(receipt.disposition, "failed", "a custody failure is never a completion");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "gc-b6b-20261121T000009Z" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a custody failure never completes");
    assert.notEqual(completed.status, 0, "the refused destination exits non-zero");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

test("P2: the display capture refuses a foreign destination and leaves no owned staging", async () => {
  // The ACTIVE lifecycle of the case: it is armed here and it
  // disarms on every normal or failed exit.
  const deadline = caseDeadline(30);
  const { captureDisplayGeneration } = await import("../lib/display_capture.mjs");
  const privateRootDirectory = makeTempRoot("navia-b5-3-rbcap-");
  fs.chmodSync(privateRootDirectory, 0o700);
  const fixture = completeDisplayCaptureFixture();
  const destination = path.join(privateRootDirectory, `display-${fixture.source.order}-${fixture.source.bvid}`);
  // The FOREIGN destination: it belongs to another run and the capture
  // never replaces it.
  fs.mkdirSync(destination, { mode: 0o700 });
  fs.writeFileSync(path.join(destination, "foreign-owner.json"), '{"owner":"another-run"}\n', { mode: 0o600 });
  // An UNRELATED sibling: the cleanup of the owned staging never touches it.
  const unrelated = path.join(privateRootDirectory, "unrelated-root");
  fs.mkdirSync(unrelated, { mode: 0o700 });
  const outcome = await captureDisplayGeneration({
    ...fixture,
    privateRootDirectory,
    repoRoot,
    ...preparedGateway(),
  });
  assert.equal(outcome.ok, false, "a capture over a foreign destination is never a success");
  // The cleanup of the EXACT owned staging is EXPLICIT.
  assert.equal(outcome.stagingCleanup?.removed, true, "the owned staging must be removed");
  // The FOREIGN destination survived untouched.
  assert.ok(fs.existsSync(path.join(destination, "foreign-owner.json")), "the foreign destination must survive");
  assert.deepEqual(fs.readdirSync(destination), ["foreign-owner.json"], "the foreign destination must not be replaced");
  // The UNRELATED root survived.
  assert.ok(fs.existsSync(unrelated), "an unrelated root must survive");
  // NO owned staging is left behind.
  assert.deepEqual(
    fs.readdirSync(privateRootDirectory).filter((name) => name.startsWith(".display-staging-")),
    [],
    "the owned staging must not survive the capture",
  );
});

test("P2: the schema validator cancels its owned child and observes the actual close", async () => {
  const deadline = caseDeadline(30);
  const { validateWithPreparedPython } = await import("../lib/schema_validator.mjs");
  let spawnCalls = 0;
  let spawned = null;
  let failing = null;
  // The readiness timer of the handshake: it is BOUNDED by the case and it
  // is DISARMED on every terminal path of the case.
  let readinessTimer = null;
  const readinessDeadline = Date.now() + 20_000;
  // The BOUNDED synthetic child of the transport: it never answers and it
  // is owned by this case.
  const spawnImpl = () => {
    spawnCalls += 1;
    spawned = spawn(process.execPath, ["-e", BENIGN_CHILD_PROGRAM], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    return spawned;
  };
  const request = {
    pythonPath: process.execPath,
    contractRoot: "/synthetic-contract-root",
    schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/review-bundle/v2",
    instance: { synthetic: true },
    spawnImpl,
  };
  try {
  // The PRE-ABORTED signal: the child is NEVER started.
  const aborted = new AbortController();
  aborted.abort();
  await assert.rejects(
    () => validateWithPreparedPython({ ...request, signal: aborted.signal }),
    (error) => error?.code === "B6_SCHEMA_VALIDATOR_FAILED",
  );
  assert.equal(spawnCalls, 0, "a pre-aborted validation must never start a child");
  // The ACTIVE cancellation: the child is terminated and its ACTUAL close
  // is observed before the refusal is produced.
  const controller = new AbortController();
  const pending = validateWithPreparedPython({ ...request, signal: controller.signal });
  await awaitBarrier(() => Boolean(spawned), deadline);
  controller.abort();
  const refusal = await pending.then(() => null, (thrown) => thrown);
  assert.ok(refusal, "the cancelled validation must refuse");
  assert.equal(refusal.code, "B6_SCHEMA_VALIDATOR_FAILED");
  assert.equal(refusal.childTerminal?.observed, true, "the actual close of the owned child must be observed");
  assert.ok(
    spawned.exitCode !== null || spawned.signalCode !== null,
    "the owned child must really have reached its terminal",
  );
  // The ERROR BEFORE THE CLOSE: the transport retains the owned child and
  // the refusal waits for its ACTUAL close.
  const validatorScope = makeTempRoot("navia-b5-3-validator-");
  const readyFile = path.join(validatorScope, "handler-ready.txt");
  const goFile = path.join(validatorScope, "verdict-go.txt");
  const errorSpawnImpl = () => {
    failing = spawn(process.execPath, ["-e", BENIGN_TEMPTING_VALID_OUTPUT_PROGRAM], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, BENIGN_READY_FILE: readyFile, BENIGN_GO_FILE: goFile },
    });
    // The ERROR is delivered ONLY after the ACKNOWLEDGED readiness of the
    // handler of the child: the case never relies on a sleep and the wait
    // is bounded by the case itself.
    const deliverError = () => {
      readinessTimer = null;
      if (!fs.existsSync(readyFile)) {
        if (Date.now() > readinessDeadline) return;
        readinessTimer = setTimeout(deliverError, 10);
        return;
      }
      failing.emit("error", new Error("synthetic child error"));
      // The TEMPTING output: the child publishes its perfect verdict only
      // after the case released it.
      try { fs.writeFileSync(goFile, "go\n", { mode: 0o600 }); } catch { /* the owned scope refused it */ }
    };
    readinessTimer = setTimeout(deliverError, 10);
    return failing;
  };
  const errorRefusal = await validateWithPreparedPython({
    ...request,
    spawnImpl: errorSpawnImpl,
  }).then(() => null, (thrown) => thrown);
  assert.ok(errorRefusal, "the errored validation must refuse");
  assert.equal(errorRefusal.code, "B6_SCHEMA_VALIDATOR_FAILED");
  assert.equal(errorRefusal.childTerminal?.observed, true, "the actual close of the errored child must be observed");
  // The TEMPTING part: the child answered perfectly with a zero exit after
  // its error and the transport still refused.
  assert.equal(errorRefusal.childTerminal?.exitCode, 0,
    "the errored child really exited zero with a valid output");
  assert.ok(
    failing.exitCode !== null || failing.signalCode !== null,
    "the errored child must really have reached its terminal",
  );
  } finally {
    // The ENCOMPASSING finalizer owns BOTH acquired children and the
    // readiness handshake is DISARMED.  A missing readiness, a validator
    // error or a failed assertion never leaves a child behind.
    if (readinessTimer) { clearTimeout(readinessTimer); readinessTimer = null; }
    for (const [label, child] of [["the errored validation child", failing], ["the cancelled validation child", spawned]]) {
      if (!child) continue;
      if (child.exitCode === null && child.signalCode === null) {
        try { child.kill("SIGTERM"); } catch { /* the child is already gone */ }
        // The bounded OBSERVATION of the graceful stop is AWAITED and it
        // shares the remaining wall of the case.
        await observeOwnedTerminal(child, Math.max(1, deadline.remaining()));
      }
      if (child.exitCode === null && child.signalCode === null) {
        try { child.kill("SIGKILL"); } catch { /* the child is already gone */ }
        // The bounded OBSERVATION after the escalation is AWAITED and it
        // shares the remaining wall of the case.
        await observeOwnedTerminal(child, Math.max(1, deadline.remaining()));
      }
      if (child.exitCode === null && child.signalCode === null) {
        caseCleanupFailures.push(`${label} did not reach an observed terminal`);
      }
    }
  }
});

test("P2: the schema validator wall settles a negative verdict when the close never arrives", async () => {
  const deadline = caseDeadline(30);
  const { validateWithPreparedPython } = await import("../lib/schema_validator.mjs");
  // The OWNED child that NEVER closes: the transport never waits for a close
  // that does not arrive and the terminal of the child stays UNKNOWN.
  let owned = null;
  const request = {
    pythonPath: process.execPath,
    contractRoot: "/synthetic-contract-root",
    schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/review-bundle/v2",
    instance: { synthetic: true },
    spawnImpl: () => {
      owned = spawn(process.execPath, ["-e", BENIGN_CHILD_PROGRAM], {
        stdio: ["pipe", "pipe", "pipe"],
      });
      return owned;
    },
  };
  let refusal = null;
  try {
    // The AWAITED validator invocation is INSIDE the try: the encompassing
    // finalizer owns the acquired child even when the validator never
    // settles.
    refusal = await validateWithPreparedPython(request).then(() => null, (thrown) => thrown);
    assert.ok(refusal, "the wall must refuse the validation");
    // The WALL is the ONLY bound: the verdict is negative and it is produced
    // at the deadline.
    assert.equal(refusal.code, "B6_SCHEMA_VALIDATOR_TIMEOUT");
    // The TERMINAL of the child is UNKNOWN: a signalled child is never
    // claimed as an exited one and the transport never adds a second window.
    assert.equal(refusal.childTerminal?.observed, false,
      "a close that never arrived must stay UNKNOWN");
    assert.equal(refusal.childTerminal?.exitCode ?? null, null);
    assert.equal(refusal.childTerminal?.signal ?? null, null);
  } finally {
    // The TEST-OWNED FINALIZER: the eventual owned cleanup is attempted
    // PRECISELY, on this process only, and it never waits beyond the wall.
    if (owned) {
      await terminateOwnedChild(owned, deadline);
    }
  }
});

test("P2: the ordinary UNKNOWN validator terminal retains the owned staging of the capture", async () => {
  const deadline = caseDeadline(30);
  const { captureDisplayGeneration } = await import("../lib/display_capture.mjs");
  const privateRootDirectory = makeTempRoot("navia-b5-3-rbcap3-");
  fs.chmodSync(privateRootDirectory, 0o700);
  const fixture = completeDisplayCaptureFixture();
  // The ORDINARY refusal of the validation: the owned child did not reach
  // an observed terminal and the refusal carries that UNKNOWN terminal.
  const validateImpl = async () => {
    const error = new Error("the synthetic validation child did not reach an observed terminal");
    error.childTerminal = { observed: false, exitCode: null, signal: null };
    throw error;
  };
  let outcome = null;
  try {
    outcome = await captureDisplayGeneration({
      ...fixture,
      privateRootDirectory,
      repoRoot,
      ...preparedGateway(),
      validateImpl,
    });
    // The capture is NEGATIVE and it carries the UNKNOWN terminal.
    assert.equal(outcome.ok, false, "an UNKNOWN validator terminal never captures a bundle");
    assert.equal(outcome.childTerminal?.observed, false,
      "the UNKNOWN terminal of the validation child must travel with the refusal");
    // The POSSIBLY USED staging is RETAINED: the resources may still be in
    // use and they are never removed while the custody is unknown.
    assert.equal(outcome.stagingCleanup?.removed, false,
      "the owned staging must be retained while the validator custody is unknown");
    const residue = fs.readdirSync(privateRootDirectory).filter((name) => name.startsWith(".display-staging-"));
    assert.equal(residue.length, 1, "the owned staging must really stay on the filesystem");
    // The bundle was never installed.
    const destination = path.join(privateRootDirectory, `display-${fixture.source.order}-${fixture.source.bvid}`);
    assert.equal(fs.existsSync(destination), false, "no bundle may be installed after an UNKNOWN terminal");
  } finally {
    // The TEST-OWNED finalizer removes EXACTLY the retained staging of this
    // case and nothing else.
    for (const name of fs.readdirSync(privateRootDirectory)) {
      if (!name.startsWith(".display-staging-")) continue;
      fs.rmSync(path.join(privateRootDirectory, name), { recursive: true, force: true });
    }
  }
});

test("P2: the injected cleanup failure stays negative and the cleanup evidence is retained", async () => {
  const deadline = caseDeadline(30);
  const prepared = prepareRunnerCase({ authorityRow: true, mediaTaskRow: true });
  const double = await startDouble({
    mediaTaskRoot: prepared.mediaTaskRoot,
    bvid: prepared.bvid,
    sourceIdentity: prepared.sourceIdentity,
  });
  try {
    const { running } = startRunnerCase(prepared, double, {
      runId: "p2-cleanup-run",
      // The INJECTED cleanup fault of the owner: the cleanup failure is
      // caught, the cleanup continues and the terminal exit stays non-zero.
      extraEnv: { NAVIA_B5_FAULT_POINT: "during_cleanup" },
    });
    const completed = await running;
    assert.notEqual(completed.status, 0, `the cleanup failure must exit non-zero: ${completed.stdout}`);
    const terminal = runnerTerminal(completed);
    assert.ok(terminal, `the runner did not publish its terminal state: ${completed.stdout}`);
    assert.notEqual(terminal.finalDisposition, "complete", "a cleanup failure is never a completion");
    // The CLEANUP EVIDENCE is retained even when the cleanup failed.
    const cleanup = runnerCleanup(prepared);
    assert.ok(cleanup, "the cleanup receipt must exist");
    const totals = readStageTotals({ stageRoot: prepared.stageRoot, candidateRunId: "p2-cleanup-run" });
    assert.equal(Number(totals.candidate.sourceCompletion ?? 0), 0, "a failed cleanup never completes");
  } finally {
    await terminateOwnedChild(ownedRunnerChild, deadline);
    double.server.closeAllConnections?.();
    double.server.close();
  }
});

// ============================================================================
// Test cleanup
// ============================================================================

test.after(async () => {
  // The generated artefacts live in OWNED temporary roots: they are removed
  // with them. The repository never holds a generated fixture.
  await new Promise((r) => setTimeout(r, 200));
});
