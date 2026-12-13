// The GC-B6L-R2 batch-closeout SCENARIO.
//
// It runs the PRODUCTION candidate flow (`lib/candidate_flow.mjs`) with the
// external boundaries doubled: the preparation, the preflight and the
// sequencer are injected doubles, and the batch closeout is the REAL one.
//
// It is used by the SIGNAL case: the parent sends SIGTERM to this process
// and the batch root must still be closed.
//
// Usage:
//   node test/_fixtures/b6lr2_flow_scenario.mjs <case>
//
// It prints one JSON line with its facts and exits 0.

import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";

const here = path.dirname(new URL(import.meta.url).pathname);
const libDir = path.resolve(here, "..", "..", "lib");

const { runOfficialCandidateFlow } = await import(path.join(libDir, "candidate_flow.mjs"));
const { resolveBrowserTransportAuthority } = await import(path.join(libDir, "browser_launch.mjs"));

const scenario = process.argv[2] ?? "";
const batchRoot = process.argv[3] ?? "";

/** A GREEN preflight receipt: every external counter is zero. */
function GREEN_RECEIPT() {
  const browserTransportAuthority = resolveBrowserTransportAuthority({
    environment: { NAVIA_BROWSER_EXECUTABLE: "/mnt/c/synthetic/chrome.exe" },
    platform: "linux",
  }).authority;
  return {
    schemaVersion: "v3-5.10-b5-production-preflight/v1",
    passed: true,
    failedChecks: [],
    checks: [{ id: "chrome.launchPlan", ok: true }],
    browserTransportAuthority,
    browserScratchChild: { bound: true, removed: true, cleanupOk: true },
    // This injected preflight models an already reaped Runtime.
    runtimeTerminal: { observed: true, exitCode: 0, signal: null, spawned: true },
    actions: {
      chromeLaunchCount: 0,
      visibleWindowCount: 0,
      runtimeMediaWorkCount: 0,
      providerCallCount: 0,
      downloadCount: 0,
      importCount: 0,
      mediaTaskCount: 0,
      cookieInjectionCount: 0,
      audioOutputCount: 0,
      tabCaptureCount: 0,
      focusEventCount: 0,
      realSourceCompletionCount: 0,
    },
    browserLaunch: { transportClass: "windows_cdp" },
    dependencies: { schemaVersion: "v3-5.10-b6-candidate-dependencies/v1", identities: {} },
    activeRegistrySha256: null,
    frozenSix: [],
  };
}

const events = [];

/**
 * The READY publication of this scenario.
 *
 * It is ONE complete line on the SAME synchronous fd channel as the
 * final facts: the parent drains a pipe and an asynchronous write could
 * be lost by the exit.  The publication is scheduled with setImmediate
 * from the launch double, so it happens AFTER the production launch
 * returned, bound its child and registered its signal handlers: that
 * production code is synchronous up to its first await.  There is no
 * sleep, no retry and no production change.
 */
let readyPublished = false;
let resolveReady = null;
const readyPublication = new Promise((resolve) => { resolveReady = resolve; });

function publishReady() {
  if (readyPublished) return;
  readyPublished = true;
  fs.writeSync(1, "READY\n");
  if (resolveReady) resolveReady();
}

const prepared = {
  ok: true,
  codes: [],
  snapshotRoot: batchRoot,
  manifestPath: path.join(batchRoot, "execution-closure.manifest.json"),
  dependencies: null,
  dependencyFile: null,
  browserAuthority: GREEN_RECEIPT().browserTransportAuthority,
  batch: {
    root: batchRoot,
    pathDigest: "b6lr2-synthetic-batch-digest",
    identity: { schemaVersion: "v3-5.10-b6-browser-scratch/v2" },
    childIds: [],
    children: {},
  },
};

const sequencerChild = spawn(process.execPath, ["-e", "setTimeout(() => {}, 60000)"], {
  stdio: "ignore",
});

const flow = await runOfficialCandidateFlow({
  repoRoot: batchRoot,
  toolRoot: batchRoot,
  privateRoot: batchRoot,
  evidenceRoot: path.join(batchRoot, "evidence"),
  stageRoot: path.join(batchRoot, "stage"),
  runId: "b6lr2-signal",
  sources: [],
  environment: { PATH: process.env.PATH ?? "" },
  prepare: () => {
    events.push("prepare");
    return prepared;
  },
  runPreflight: async () => {
    events.push("preflight");
    return { ok: true, code: null, exitCode: 0, receipt: GREEN_RECEIPT() };
  },
  launchSequencer: () => {
    events.push("sequencer");
    // The READY is published AFTER the production ownership is
    // established: the production launch return, the child binding and
    // the signal registration are synchronous before its first await.
    setImmediate(publishReady);
    return { ok: true, child: sequencerChild };
  },
  onStep: (step) => events.push(`step:${step.step}`),
});

// The READY is always published BEFORE the final facts: the facts are
// last on the SAME channel.
await readyPublication;
fs.writeSync(1, `${JSON.stringify({
  scenario,
  events,
  stopReason: flow.stopReason ?? null,
  exitCode: flow.exitCode,
  cleanupOk: flow.cleanup?.ok === true,
  batchRootPresent: fs.existsSync(batchRoot),
  signalReceived: flow.signalReceived ?? null,
  sequencerExit: flow.sequencerExit ?? null,
  sequencerChildPid: sequencerChild.pid ?? null,
})}\n`);
process.exit(flow.exitCode === 0 ? 0 : 1);
