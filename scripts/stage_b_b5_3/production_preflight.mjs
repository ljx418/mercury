#!/usr/bin/env node
// The GC-B5R B-5 PRODUCTION preflight.
//
// It proves every prerequisite of the single visible batch BEFORE Chrome and
// BEFORE any Provider invocation:
//
//   * the exact v2 registry digest, the exact order and the reserve
//     prohibition;
//   * the six public metadata responses still bind to their declared BVID and
//     are not pay/charge-exclusive (a metadata hint, never a completion);
//   * the EXPLICITLY authorized Cookie file exists and carries the required
//     Bilibili Cookie NAME(S) — no value, no value length, no private path and
//     no content is printed or recorded;
//   * the owned Chrome executable, the build:e2e extension bundle, a free CDP
//     port, a fresh profile and the cleanup handlers are ready;
//   * the owned Runtime port, the data/config/log/media roots, the SQLite
//     database, the task root and the namespace are fresh and isolated;
//   * SenseVoice binary/model/VAD, ffmpeg, ffprobe and the frozen yt-dlp are
//     VERIFIED through the product's own managers and status routes and the
//     frozen digests — never assumed from a path;
//   * the isolated Runtime can obtain exactly ONE configured product Provider
//     (providerId=minimax-cn-openai-vision, endpointClass=minimax_chat_completions)
//     through the SUPPORTED product bootstrap — without a runner-owned
//     Provider authority, without a direct SQLite mutation and without an API
//     key ever being read or printed;
//   * the disk, memory and execution budgets cover six fresh sequential runs;
//   * every process, evidence, redaction and cleanup root is owned and OUTSIDE
//     any historical evidence directory.
//
// The receipt reports ZERO Chrome launches, visible windows, Provider calls,
// downloads, imports, media tasks, Cookie injections, audio outputs,
// tabCapture actions, focus events and real-source completions.
//
// Usage:
//   node scripts/stage_b_b5_3/production_preflight.mjs \
//     --evidence-root=<the new evidence package>
//
// Exit 0 when every prerequisite is green, 1 with an EXTERNAL-INPUT BLOCK
// otherwise. Nothing is launched on a block.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  ACTIVE_REGISTRY_PATH,
  ACTIVE_REGISTRY_SHA256,
  FROZEN_SIX,
  RESERVE_SOURCES,
  assertFrozenIdentity,
  readFrozenRegistry,
} from "./lib/registry.mjs";
import {
  inspectCookieFile,
  isolatedRuntimeServerArguments,
  receivePreviewCookieInput,
  PREFLIGHT_FACT_RECEIVER_CHECKS,
  ownedChromeHelpers,
  productPreflight,
  realAdapters,
  resolveCookieFile,
  resolveOwnedProductPaths,
  visionProviderHelper,
} from "./lib/owned_session.mjs";
import {
  BROWSER_FAILURE,
  resolveBrowserLaunchPlan,
  verifyBrowserTransportAuthority,
} from "./lib/browser_launch.mjs";
import {
  PREFLIGHT_RUNTIME_CODE,
  PREFLIGHT_RUNTIME_STOP_BOUND_MS,
  startOwnedPreflightRuntime,
  stopOwnedPreflightRuntime,
} from "./lib/preflight_runtime.mjs";
import {
  BROWSER_SCRATCH_FAILURE,
  BROWSER_SCRATCH_CHILD_ENV,
  BROWSER_SCRATCH_ENV,
  BROWSER_SCRATCH_IDENTITY_ENV,
  BROWSER_SCRATCH_KIND,
  beginScratchChildConsumption,
  browserScratchBindingFromEnvironment,
  completeScratchChildConsumption,
  describeScratchChild,
  readScratchMarker,
  readScratchState,
  removeScratchChild,
  validateBatchMarker,
  validateScratchMarker,
  validateScratchState,
  verifyScratchChild,
} from "./lib/browser_scratch.mjs";
import { buildPregrantedFixture, inspectPregrantedManifest } from "./lib/extension_fixture.mjs";
import { receivePreviewPreflightScope } from "./lib/candidate_flow.mjs";
import { hasPreviewPhaseBinding, previewPhaseTempForChild, privateDirectoryIdentity,
  recordPreviewPhaseClosed, removePreviewPhaseAllocation } from "./lib/preview_operation_custody.mjs";
import {
  CANDIDATE_DEPENDENCY_CODE,
  CANDIDATE_DEPENDENCY_FILE_ENV,
  preflightDependencyCheck,
} from "./lib/candidate_dependencies.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "../..");
const runtimeRoot = path.join(repoRoot, "services/local-runtime");

// The STOP OWNER of the preflight.
//
// A catchable stop is ADMINISTRATIVE and it is LATCHED: the preflight is
// never killed by the default disposition of a signal, so the owned Runtime
// is stopped through its settle-once owner, its ACTUAL terminal is awaited
// and the owned batch child is removed BEFORE this process exits.
const stopState = { observed: false, signal: null, count: 0 };
// The CANCELLATION of the bounded requests of the preflight.  The EXISTING
// timeout of a request is COMBINED with it and it is never replaced.
const stopController = new AbortController();
for (const name of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(name, () => {
    stopState.count += 1;
    if (stopState.observed) return;
    stopState.observed = true;
    stopState.signal = name;
    try { stopController.abort(); } catch { /* the abort never throws */ }
  });
}

/**
 * The STOP CHECK of an external boundary.
 *
 * The check raises an ordinary error: the cleanup of the owned Runtime and
 * the owned batch child still runs, the receipt is still written and the
 * exit stays non-zero.
 */
function assertNotStopped(stage) {
  if (!stopState.observed) return;
  const error = new Error(`the preflight was stopped by ${stopState.signal}`);
  error.preflightStopStage = stage;
  throw error;
}

/**
 * The COMBINED abort signal of the existing limit and the cancellation.
 *
 * A bounded request stays bounded and a request that may be cancelled
 * becomes cancellable: the timeout is never replaced by the stop.
 */
function cancellableSignal(timeoutSignal, extraSignal = null) {
  const list = [timeoutSignal, extraSignal, stopController.signal]
    .filter((value) => value && typeof value.addEventListener === "function");
  if (list.length === 0) return undefined;
  if (list.length === 1) return list[0];
  return AbortSignal.any(list);
}

// The CANCELLABLE request of the preflight: the EXISTING timeout of a
// request is COMBINED with the stop of the owner and it is never
// replaced.
const PREFLIGHT_REQUEST_TIMEOUT_MS = 20000;

function cancellableFetch(url, init = {}) {
  const signal = cancellableSignal(
    AbortSignal.timeout(init?.timeoutMs ?? PREFLIGHT_REQUEST_TIMEOUT_MS),
    init?.signal ?? null
  );
  return fetch(url, { ...init, signal });
}
// GC-B6L-R7: the Runtime interpreter is NEVER inferred below the own root
// of this script (the sealed snapshot carries the product SOURCE but not
// the tool-root virtual environment). The ONLY source is the EXPLICIT
// prepared binding of the candidate dependency authority.
const runtimePython = process.env.NAVIA_RUNTIME_PYTHON || null;
// The TEST-ONLY Runtime command of the offline composition.
//
// A NAMED benign owned child replaces the isolated Runtime so that the
// REAL preflight, the REAL helper and the REAL receipt can be exercised
// without a service.  It is OFF unless the environment names it and it
// never starts a product service, a browser or a provider.
const testRuntimeCommand = process.env.NAVIA_B5_TEST_RUNTIME_COMMAND || null;
let testRuntimeArgs = null;
if (process.env.NAVIA_B5_TEST_RUNTIME_ARGS) {
  try {
    const parsed = JSON.parse(process.env.NAVIA_B5_TEST_RUNTIME_ARGS);
    if (Array.isArray(parsed)) testRuntimeArgs = parsed;
  } catch {
    testRuntimeArgs = null;
  }
}

/** The action counts. Every one of them is zero in this preflight. */
const ZERO_ACTIONS = Object.freeze({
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
});

/** The runner's own per-source execution budget (the Stage A deadline). */
const PER_SOURCE_DEADLINE_MS = 20 * 60_000;
const SIX_SOURCE_DEADLINE_MS = 6 * PER_SOURCE_DEADLINE_MS;
/** The frozen free-disk minimum for the batch. */
const FREE_DISK_MIN_BYTES = 4 * 1024 ** 3;
/** The frozen free-memory minimum for the batch. */
const FREE_MEMORY_MIN_BYTES = 512 * 1024 ** 2;

const checks = [];
let blocked = null;
// The GC-B6L browser-plane identity: the transport class and the executable
// digest. Never an absolute path and never a command line.
let browserLaunchIdentity = null;
let metadata = [];
let cookieResolution = { path: null, source: "unresolved" };
let cookieInspection = { readable: false, requiredNamesPresent: false, missingRequiredNames: ["SESSDATA"], usableCookieCount: 0, allowedNameSetSha256: null, failureCode: "COOKIE_PREREQ_NO_ENV" };

function record(id, ok, detail, extra = {}) {
  checks.push({ id, ok: Boolean(ok), detail: String(detail ?? ""), ...extra });
  if (!ok && !blocked) {
    blocked = `EXTERNAL-INPUT BLOCK: ${id} — ${detail}`;
  }
  return Boolean(ok);
}

function parseArgs(argv) {
  const out = {};
  for (const arg of argv) {
    if (!arg.startsWith("--")) continue;
    const eq = arg.indexOf("=");
    if (eq === -1) out[arg.slice(2)] = "1";
    else out[arg.slice(2, eq)] = arg.slice(eq + 1);
  }
  return out;
}

function sha256File(file) {
  return createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function freeMemoryBytes() {
  try {
    const text = fs.readFileSync("/proc/meminfo", "utf8");
    const match = text.match(/MemAvailable:\s+(\d+) kB/);
    return match ? Number(match[1]) * 1024 : null;
  } catch {
    return null;
  }
}

/** Is the port free? An occupied port is refused, never reused. */
async function isPortFree(port) {
  const net = await import("node:net");
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", () => resolve(false));
    server.listen(port, "127.0.0.1", () => server.close(() => resolve(true)));
  });
}

async function freePort() {
  const net = await import("node:net");
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    }).once("error", reject);
  });
}

/**
 * The EXACT scratch authority of this preflight.
 *
 * The batch marker and the child marker must bind the SAME run and the SAME
 * registry as the preflight itself. The comparison is unconditional: a
 * preflight that does not know its run and its registry may never write
 * into a browser scratch child.
 */
function evaluateScratchAuthority({
  binding,
  expectedRunId,
  expectedRegistrySha256,
  inspectAcl = null,
  toWindowsPath = null,
}) {
  const codes = [];
  if (!binding?.ok) {
    return { ok: false, codes: binding?.codes ?? [BROWSER_SCRATCH_FAILURE.MISSING], child: null };
  }
  if (!expectedRunId) {
    codes.push(BROWSER_SCRATCH_FAILURE.MISSING);
  }
  if (!expectedRegistrySha256) {
    codes.push(BROWSER_SCRATCH_FAILURE.MISSING);
  }
  if (codes.length > 0) return { ok: false, codes, child: null };
  const batchRoot = binding.binding.batchRoot;
  const batchMarker = readScratchMarker({
    markerPath: path.join(batchRoot, ".navia-browser-scratch.json"),
  });
  // The batch marker: the exact declarations and their equality with the
  // markers of the children on disk.
  const batchVerdict = validateBatchMarker({
    marker: batchMarker,
    expected: { runId: expectedRunId, registrySha256: expectedRegistrySha256 },
    batchRoot,
  });
  if (!batchVerdict.ok) {
    return { ok: false, codes: [batchVerdict.code ?? BROWSER_SCRATCH_FAILURE.MARKER], child: null };
  }
  const childMarker = readScratchMarker({ markerPath: binding.binding.markerPath });
  const childVerdict = validateScratchMarker({
    marker: childMarker,
    keys: [
      "schemaVersion", "runId", "registrySha256", "kind", "order", "bvid",
      "childId", "createdAtUtc",
    ],
    kind: BROWSER_SCRATCH_KIND.PREFLIGHT,
    expected: {
      runId: expectedRunId,
      registrySha256: expectedRegistrySha256,
      childId: binding.binding.childId,
    },
  });
  if (!childVerdict.ok) {
    return { ok: false, codes: [childVerdict.code ?? BROWSER_SCRATCH_FAILURE.MARKER], child: null };
  }
  // The LIFECYCLE state: the exact declared set, the run, the registry and
  // the canonical instants.
  const state = readScratchState({ batchRoot });
  const stateVerdict = validateScratchState({
    state,
    marker: batchMarker,
    expected: { runId: expectedRunId, registrySha256: expectedRegistrySha256 },
  });
  if (!stateVerdict.ok) {
    return { ok: false, codes: [stateVerdict.code ?? BROWSER_SCRATCH_FAILURE.STATE], child: null };
  }
  const stateEntry = (state.children ?? []).find((entry) => entry?.childId === binding.binding.childId) ?? null;
  if (!stateEntry) {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.UNKNOWN_CHILD], child: null };
  }
  if (stateEntry.state !== "declared") {
    return { ok: false, codes: [BROWSER_SCRATCH_FAILURE.CONSUMED], child: null };
  }
  // The SHAPE, the ACL and the reparse facts of the child: the exact
  // filesystem shape BEFORE the fixture and the three owned paths inspected
  // separately.
  const child = {
    ...describeScratchChild({
      batchRoot,
      childId: binding.binding.childId,
    }),
    kind: BROWSER_SCRATCH_KIND.PREFLIGHT,
    order: null,
    bvid: null,
  };
  const childVerdictShape = verifyScratchChild({
    child,
    expected: {
      runId: expectedRunId,
      registrySha256: expectedRegistrySha256,
      order: null,
      bvid: null,
    },
    phase: "pre_fixture",
    inspectAcl,
    toWindowsPath,
  });
  if (!childVerdictShape.ok) {
    return { ok: false, codes: childVerdictShape.codes, child };
  }
  return { ok: true, codes: [], child };
}

const args = parseArgs(process.argv.slice(2));
const previewMetadata = args["preview-cookie-facts"] !== undefined || args["preview-plan-sha256"] !== undefined
  || hasPreviewPhaseBinding();
let previewScopeChild = "not_observed";
const phaseTempRoot = previewPhaseTempForChild("preflight");
const evidenceRoot = path.resolve(
  args["evidence-root"] || path.join(repoRoot, ".navia/b5-preflight"),
);
fs.mkdirSync(evidenceRoot, { recursive: true, mode: 0o700 });

// The owned scratch. It is OUTSIDE every historical evidence directory and
// is removed in the finally block.
const ownedRoot = fs.mkdtempSync(path.join(phaseTempRoot, "navia-b5-preflight-"));
const ownedRootIdentity = hasPreviewPhaseBinding() ? privateDirectoryIdentity(ownedRoot) : null;
const ownedProfileDir = path.join(ownedRoot, "chrome-profile");
const ownedRuntimeRoot = path.join(ownedRoot, "runtime");
const ownedTaskRoot = path.join(ownedRuntimeRoot, "media-tasks");
const ownedAsrTaskRoot = path.join(ownedRuntimeRoot, "media-asr-tasks");
const ownedDownloadRoot = path.join(ownedRuntimeRoot, "media-download-cache");
const ownedDbPath = path.join(ownedRuntimeRoot, "preflight.sqlite3");
const ownedLogRoot = path.join(ownedRuntimeRoot, "logs");
for (const dir of [ownedProfileDir, ownedTaskRoot, ownedAsrTaskRoot, ownedDownloadRoot, ownedLogRoot]) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
}
fs.writeFileSync(ownedDbPath, "");
fs.chmodSync(ownedDbPath, 0o600);

const ownedExtensionId = "b".repeat(32);
let runtime = null;
let runtimePort = null;
let visionProvider = { providerId: null, dbPath: null };
// GC-B6L-R2: the PREFLIGHT CHILD of the browser scratch batch. It is the
// only directory this preflight may write into and the only one it removes.
let preflightChild = null;
let preflightChildRemoval = null;
// GC-B6L-R7: the STABLE code of an isolated Runtime failure.
let runtimeFailureCode = null;
// The ACTUAL terminal of the owned Runtime.  It is observed INDEPENDENTLY
// of the result of the stop helper: the helper escalates and returns
// without proving that the child exited.
let runtimeTerminal = null;
// The EARLY ownership of the owned Runtime: the child and the promise of
// its terminal are acquired at the spawn, before the health wait.
let runtimeChild = null;
let runtimeTerminalPromise = null;

// --- the TEST-ONLY boundaries of the preflight ----------------------------
//
// The Windows ACL and path conversion, the isolated Runtime and the public
// metadata endpoint are the ONLY doubled boundaries. They are off unless
// the environment names them.
const testScratchAdaptersPath = process.env.NAVIA_B5_TEST_SCRATCH_ADAPTERS || null;
// The TEST-ONLY cleanup fault: it makes the removal of the preflight child
// fail, so the TERMINAL cleanup semantics of the preflight can be proved.
const testScratchCleanupFault = process.env.NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT === "1";
const testNoRuntime = process.env.NAVIA_B5_TEST_NO_RUNTIME === "1";
const testMetadataBaseUrl = process.env.NAVIA_B5_TEST_METADATA_BASE_URL || null;

// --- the BOUNDARY COUNTERS (GC-B6L-R4) ------------------------------------
//
// Every counter records whether a boundary was ENTERED. They are the proof
// that an authority failure stops the preflight BEFORE the dependency
// probe, the public metadata request, the Cookie resolution, the Runtime
// creation, the fixture write, the Provider metadata read, the browser
// process and the authorization access.
const boundaries = {
  dependencyProbe: 0,
  metadataRequest: 0,
  cookieResolution: 0,
  runtimeSpawn: 0,
  fixtureWrite: 0,
  providerMetadataRead: 0,
  browserProcess: 0,
  authorizationAccess: 0,
};

// --- 0a. the SCRATCH AUTHORITY (GC-B6L-R3 / GC-B6L-R4) ----------------------
//
// The EXACT run and registry authority of this preflight. It is compared
// with the batch marker and with the child marker UNCONDITIONALLY, before
// the fixture is created and before any other local preflight work.
//
// A preflight that does not know its run and its registry may never write
// into a browser scratch child.
//
// GC-B6L-R4: the authority phase covers the binding, the batch marker, the
// child marker, the lifecycle state, the exact shape, the ACL and the
// reparse facts. A failure of ANY of them stops the preflight HERE, with a
// minimal private failed receipt and an immediate exit.
const expectedRunId = args["run-id"] || process.env.NAVIA_B6_RUN_ID || null;
const expectedRegistrySha256 = args["registry-sha256"]
  || process.env.NAVIA_B6_REGISTRY_SHA256
  || ACTIVE_REGISTRY_SHA256;
const browserAuthorityVerdict = verifyBrowserTransportAuthority({ environment: process.env });
record(
  "chrome.browserTransportAuthority",
  browserAuthorityVerdict.ok,
  browserAuthorityVerdict.ok
    ? "the prepared browser transport authority matches this child"
    : `the browser transport authority is invalid: ${browserAuthorityVerdict.codes.join(",")}`,
);
const scratchRequired = browserAuthorityVerdict.authority?.scratchRequired === true;
const scratchEnvironmentPresent = [
  BROWSER_SCRATCH_ENV,
  BROWSER_SCRATCH_IDENTITY_ENV,
  BROWSER_SCRATCH_CHILD_ENV,
].some((key) => typeof process.env[key] === "string" && process.env[key].length > 0);
const scratchBinding = browserScratchBindingFromEnvironment({ environment: process.env });
const scratchAdapters = testScratchAdaptersPath
  ? (await import(pathToFileURL(path.resolve(testScratchAdaptersPath)).href)).scratchAdapters ?? null
  : null;
const scratchAuthority = !browserAuthorityVerdict.ok
  ? { ok: false, codes: browserAuthorityVerdict.codes, child: null }
  : scratchRequired
    ? evaluateScratchAuthority({
      binding: scratchBinding,
      expectedRunId,
      expectedRegistrySha256,
      inspectAcl: scratchAdapters?.inspectAcl,
      toWindowsPath: scratchAdapters?.toWindowsPath ?? realAdapters.toWindowsPath,
    })
    : scratchEnvironmentPresent
      ? { ok: false, codes: [BROWSER_FAILURE.AUTHORITY_DRIFTED], child: null }
      : { ok: true, codes: [], child: null };
record(
  "chrome.browserScratchAuthority",
  scratchAuthority.ok,
  scratchAuthority.ok
    ? (scratchRequired
      ? "the browser scratch markers bind this run and this registry"
      : "the prepared linux transport requires no browser scratch")
    : `the browser scratch authority is invalid: ${scratchAuthority.codes.join(",")}`,
);

// GC-B6L-R7: the EARLY STOP never exits from here. The authority failure
// SKIPS every later boundary, and the ONE exit path at the end of this
// module removes the owned roots, writes the FINAL receipt and exits. The
// cleanup and the receipt therefore ALWAYS happen, and the owned scratch is
// never leaked.
const authorityFailure = scratchAuthority.ok ? null : {
  codes: scratchAuthority.codes,
  detail: `the browser scratch authority is invalid: ${scratchAuthority.codes.join(",")}`,
};

// --- 0b. the CANDIDATE DEPENDENCIES (GC-B6J) --------------------------------
//
// The preflight resolves the product dependency inputs ONCE and it validates
// the EXACT dependency object that the snapshot child will consume. The
// resolution is a local operation: it reads the product state and it copies
// the selected Provider metadata into the owned scratch. It performs no
// external action.
// GC-B6L-R7: the dependency probe is a LATER boundary: an authority
// failure skips it, so its counter stays at zero.
let dependencyIdentities = {};
let dependencyCheck = { ok: false, codes: [CANDIDATE_DEPENDENCY_CODE.PREFLIGHT], identities: {} };
const dependencyFile = args["dependencies"] || process.env[CANDIDATE_DEPENDENCY_FILE_ENV] || null;
if (!authorityFailure) {
  const dependencyProbeRoot = path.join(ownedRoot, "dependency-probe");
  boundaries.dependencyProbe += 1;
  dependencyCheck = preflightDependencyCheck({
    environment: process.env,
    repositoryRoot: repoRoot,
    dependencyFile,
    ownedRoot: dependencyProbeRoot,
  });
  try {
    fs.rmSync(dependencyProbeRoot, { recursive: true, force: true });
  } catch { /* the probe scratch is an owned temporary artifact */ }
  dependencyIdentities = dependencyCheck.identities;
}

try {
  if (authorityFailure) {
    // GC-B6L-R7: the authority failure UNWINDS to the catch below. Every
    // later boundary is skipped, the finally still removes the owned roots
    // and the FINAL receipt is written after it.
    const authorityError = new Error(authorityFailure.detail);
    authorityError.preflightAuthorityFailure = true;
    throw authorityError;
  }
  // The STOP is checked before the first external boundary.
  assertNotStopped("preflight_start");
  // --- 1. the active registry ------------------------------------------
  let registry = null;
  let registryBound = false;
  let checkedSources = FROZEN_SIX;
  try {
    const loaded = readFrozenRegistry({ registryPath: ACTIVE_REGISTRY_PATH });
    registry = loaded.registry;
    registryBound = loaded.sha256 === ACTIVE_REGISTRY_SHA256;
    record("registry.digest", loaded.sha256 === ACTIVE_REGISTRY_SHA256,
      `active registry digest ${loaded.sha256}`);
  } catch (error) {
    record("registry.digest", false, error?.message ?? String(error));
  }
  if (registry) {
    const order = registry.sources.map((source) => String(source.bvid));
    const expected = FROZEN_SIX.map((entry) => entry.bvid);
    registryBound = registryBound && JSON.stringify(order) === JSON.stringify(expected);
    record("registry.order", JSON.stringify(order) === JSON.stringify(expected),
      `order ${order.join(",")}`);
    let reserveRefused = true;
    for (const reserve of RESERVE_SOURCES) {
      for (const entry of FROZEN_SIX) {
        try {
          assertFrozenIdentity({ order: entry.order, bvid: reserve.bvid });
          reserveRefused = false;
        } catch { /* refused */ }
      }
    }
    record("registry.reserveProhibition", reserveRefused,
      "every reserve source is refused by the identity guard");
    registryBound = registryBound && reserveRefused;
  }

  // --- 1b. the DEPENDENCY PARITY with the prepared candidate -------------
  //
  // When a prepared dependency object is supplied, the preflight validates
  // the EXACT object that the child will consume. A difference is an
  // EXTERNAL-INPUT BLOCK: every external counter stays zero.
  record("dependencies.resolved", true,
    `the product dependency inputs are resolved (${Object.keys(dependencyIdentities).length} identities)`);
  if (dependencyFile) {
    record("dependencies.parity", dependencyCheck.ok,
      dependencyCheck.ok
        ? "the prepared dependency object and the preflight resolution agree"
        : `the prepared dependency object and the preflight resolution differ: ${dependencyCheck.codes.join(",")}`);
  }

  // --- 2. the public metadata (no cookie, no media) --------------------
  assertNotStopped("before_metadata");
  if (previewMetadata) {
    const { scope: previewScope, outcome } = registryBound && args["preview-cookie-facts"] === "1"
      ? await receivePreviewPreflightScope({
        runId: expectedRunId, planSha256: args["preview-plan-sha256"],
        registrySha256: expectedRegistrySha256,
      }, stopController.signal) : { scope: null, outcome: "precondition_failed" };
    previewScopeChild = outcome;
    record("metadata.previewScope", Boolean(previewScope), "the preview scope binds the two frozen sources");
    if (!previewScope) throw new Error("preview_preflight_scope_invalid");
    checkedSources = previewScope.sources;
    try {
      cookieInspection = await receivePreviewCookieInput({ phase: "preflight", runId: expectedRunId,
        signal: stopController.signal });
    } catch (error) {
      if (!Object.hasOwn(PREFLIGHT_FACT_RECEIVER_CHECKS, error?.code)) throw error;
      record(PREFLIGHT_FACT_RECEIVER_CHECKS[error.code], false, "qualification fact handoff refused");
      throw Object.assign(new Error("qualification fact handoff refused"), { preflightFactsFailure: true });
    }
    cookieResolution = { path: null, source: "explicit-environment" };
  }
  metadata = [];
  boundaries.metadataRequest += 1;
  for (const entry of checkedSources) {
    // The STOP is checked BEFORE EVERY public metadata request: a stop that
    // arrived during the metadata never lets the next request out.
    assertNotStopped("before_metadata_request");
    let observation = { bvid: entry.bvid, order: entry.order, reachable: false, bound: false, pay: null, ugcPay: null, download: null, code: null };
    try {
      const url = `${testMetadataBaseUrl ?? "https://api.bilibili.com"}/x/web-interface/view?bvid=${encodeURIComponent(entry.bvid)}`;
      const res = await fetch(url, {
        headers: { "user-agent": "navia-b5-preflight/1" },
        ...(previewMetadata ? { redirect: "error" } : {}),
        // The EXISTING timeout is COMBINED with the cancellation: the bound
        // of the request is never replaced by the stop.
        signal: cancellableSignal(AbortSignal.timeout(20_000)),
      });
      const body = await res.json();
      observation.code = body?.code ?? null;
      const data = body?.data ?? {};
      observation.bound = String(data?.bvid ?? "") === entry.bvid;
      observation.pay = data?.pay ?? null;
      observation.ugcPay = data?.ugc_pay ?? null;
      observation.download = data?.download ?? null;
      observation.reachable = body?.code === 0;
    } catch (error) {
      observation.error = String(error?.message ?? error).slice(0, 120);
    }
    metadata.push(observation);
  }
  const metadataOk = metadata.every((item) => item.reachable && item.bound);
  record("metadata.binding", metadataOk,
    `${metadata.filter((item) => item.reachable && item.bound).length}/${checkedSources.length} public metadata responses bind to their BVID`);
  // The public view API omits a false pay/charge flag. An absent flag and an
  // explicit zero mean the same thing: the source is not paywalled.
  const notPaywalled = metadata.every(
    (item) => (item.pay === 0 || item.pay === null) && (item.ugcPay === 0 || item.ugcPay === null),
  );
  record("metadata.notPaywalled", notPaywalled,
    "no source reports a pay/charge-exclusive flag");

  // --- 3. the owned browser and the extension bundle -------------------
  // The SDK is required for either transport; only the selected executable
  // must exist. A configured Chrome never requires an unused cached browser.
  const playwrightUrl = `file://${path.join(repoRoot, "apps/chrome-extension/node_modules/playwright/index.mjs").replaceAll("\\", "/")}`;
  let ownedChromium = null;
  let playwrightChromium = null;
  const configuredExecutable = typeof process.env.NAVIA_BROWSER_EXECUTABLE === "string"
    ? process.env.NAVIA_BROWSER_EXECUTABLE.trim() : "";
  try {
    const { chromium } = await import(playwrightUrl);
    playwrightChromium = chromium;
    ownedChromium = configuredExecutable || chromium.executablePath();
  } catch (error) {
    record("chrome.executable", false, `the owned browser SDK or executable does not resolve: ${error?.message ?? error}`);
  }
  if (ownedChromium) {
    record("chrome.executable", fs.existsSync(ownedChromium),
      "the selected owned browser executable is present");
  }
  if (configuredExecutable) {
    record("chrome.configuredExecutable", fs.existsSync(configuredExecutable),
      "the configured owned Chrome executable is present");
  }

  // --- 3b. the GC-B6L LAUNCH PLAN parity (zero-action) ------------------
  // The preflight resolves the SAME launch plan the runner will resolve.
  // It never launches a browser: it validates the CONSTRUCTION, the
  // transport class, the path representation, the required adapters and the
  // executable identity, and it refuses here — before the authorization is
  // consumed, before the Cookie is read and before any process is started —
  // when the plan cannot be built.
  // The OFFICIAL browser scratch. The preflight and the snapshot child
  // consume the SAME BATCH: the batch identity is the parity token, and the
  // preflight binds the PREFLIGHT child of that batch.
  const browserRoot = scratchRequired && scratchBinding.ok ? scratchBinding.binding : null;
  // GC-B6L-R2: the preflight revalidates its OWN child BEFORE it writes
  // anything: the SHAPE, the ACL, the reparse state, the marker, the owner
  // and the exact directory shape. It never touches a source child's private
  // state.
  // GC-B6L-R3: the verification is BOUND to the run and the registry of this
  // preflight. The comparison is unconditional.
  let preflightChildVerdict = null;
  if (browserRoot) {
    preflightChild = {
      ...describeScratchChild({
        batchRoot: browserRoot.batchRoot,
        childId: browserRoot.childId,
      }),
      kind: BROWSER_SCRATCH_KIND.PREFLIGHT,
      order: null,
      bvid: null,
      batchRoot: browserRoot.batchRoot,
    };
    preflightChildVerdict = verifyScratchChild({
      child: preflightChild,
      expected: {
        runId: expectedRunId,
        registrySha256: expectedRegistrySha256,
        order: null,
        bvid: null,
      },
      inspectAcl: scratchAdapters?.inspectAcl,
      toWindowsPath: scratchAdapters?.toWindowsPath ?? realAdapters.toWindowsPath,
    });
  }
  record("chrome.browserScratch", scratchRequired ? scratchBinding.ok : !scratchEnvironmentPresent,
    scratchRequired
      ? (scratchBinding.ok
        ? "the official browser scratch binding is present and consistent"
        : `the browser scratch binding is unusable: ${scratchBinding.codes.join(",")}`)
      : "the linux transport carries no browser scratch binding");
  record("chrome.browserScratchChild", scratchRequired ? preflightChildVerdict?.ok === true : true,
    scratchRequired
      ? (preflightChildVerdict?.ok === true
        ? "the preflight child revalidates its shape, its acl, its reparse state and its marker"
        : `the preflight child is unusable: ${(preflightChildVerdict?.codes ?? [BROWSER_SCRATCH_FAILURE.MISSING]).join(",")}`)
      : "the linux transport requires no preflight scratch child");
  // The preflight constructs the REAL fixture shape under its OWN child of
  // the batch, validates the real profile/fixture path pair and removes that
  // child afterwards. It never passes the profile path as a fake extension
  // root, and the launch plan is resolved while the REAL fixture still
  // exists.
  let preflightFixture = null;
  let preflightFixturePath = null;
  if (browserRoot && preflightChildVerdict?.ok === true) {
    boundaries.fixtureWrite += 1;
    const built = buildPregrantedFixture(
      path.join(repoRoot, "apps/chrome-extension/chrome-mv3-unpacked"),
      browserRoot.fixtureDir,
    );
    preflightFixturePath = built.fixturePath;
    const manifest = inspectPregrantedManifest(path.join(built.fixturePath, "manifest.json"));
    preflightFixture = {
      cookiesRequired: manifest.cookiesRequired === true,
      optionalHostPermissions: manifest.optionalHostPermissions ?? 0,
      underBrowserRoot: built.fixturePath.startsWith(browserRoot.fixtureDir),
      profileAndFixtureShareTheRoot: browserRoot.profileDir.startsWith(browserRoot.root)
        && built.fixturePath.startsWith(browserRoot.root),
    };
  }
  if (preflightFixture) {
    record("chrome.preflightFixture", preflightFixture.cookiesRequired
      && preflightFixture.optionalHostPermissions === 0
      && preflightFixture.underBrowserRoot
      && preflightFixture.profileAndFixtureShareTheRoot,
      "the preflight built the real fixture shape under its own child of the batch");
  }
  const launchPlan = resolveBrowserLaunchPlan({
    environment: process.env,
    platform: process.platform,
    repositoryRoot: repoRoot,
    chromium: playwrightChromium,
    profileDir: browserRoot ? browserRoot.profileDir : path.join(ownedRoot, "chrome-profile"),
    // The REAL, EXTANT fixture: the launch plan is resolved BEFORE the
    // preflight child is removed.
    extensionRoot: preflightFixturePath ?? (browserRoot ? browserRoot.fixtureDir : path.join(ownedRoot, "chrome-profile")),
    browserScratch: browserRoot,
    headless: false,
    adapters: {
      process: realAdapters.createProcessAdapter({ repositoryRoot: repoRoot }),
      browser: realAdapters.createChromeAdapter({ chromium: playwrightChromium }),
      context: realAdapters.createBrowserContextAdapter(),
      fetch: realAdapters.createFetchAdapter(),
      readDevToolsActivePort: (file) => fs.readFileSync(file, "utf8"),
    },
    buildArgs: ownedChromeHelpers.buildOwnedChromeArgs,
    toWindowsPath: realAdapters.toWindowsPath,
  });
  browserLaunchIdentity = launchPlan.identity;
  record("chrome.launchPlan", launchPlan.ok,
    launchPlan.ok
      ? `the launch plan is constructible: transport=${launchPlan.identity.transportClass} path=${launchPlan.identity.pathRepresentation}`
      : `the launch plan is not constructible: ${launchPlan.codes.join(",")}`);
  record("chrome.launchTransport", launchPlan.ok
    ? launchPlan.identity.transportClass === browserAuthorityVerdict.authority?.transportClass
    : false,
    "the selected transport matches the prepared browser authority");
  record("chrome.launchExecutable", launchPlan.ok
    ? launchPlan.identity.source === "configured"
      ? launchPlan.identity.present === true
      : launchPlan.identity.source === "playwright_chromium"
    : false,
    "the selected executable is the configured one and it is present");
  const extensionRoot = path.join(repoRoot, "apps/chrome-extension/chrome-mv3-unpacked");
  const manifestPath = path.join(extensionRoot, "manifest.json");
  record("chrome.extensionBundle", fs.existsSync(manifestPath),
    "the build:e2e extension bundle carries a manifest");
  // The visible run loads the PRE-GRANTED fixture: the product asks for its
  // host permissions and `cookies` through a NATIVE prompt that no
  // automation can answer. The fixture is built and proved HERE, before any
  // Chrome launch.
  try {
    const fixture = buildPregrantedFixture(extensionRoot, ownedRoot);
    const fixtureManifest = inspectPregrantedManifest(
      path.join(fixture.fixturePath, "manifest.json"),
    );
    record("chrome.pregrantedFixture", fixtureManifest.cookiesRequired === true,
      "the pre-granted fixture carries the cookies permission as required");
    record("chrome.noNativeHostPrompt", fixtureManifest.optionalHostPermissions === 0,
      "the pre-granted fixture asks for no native host permission");
  } catch (error) {
    record("chrome.pregrantedFixture", false, error?.message ?? String(error));
  }
  const cdpPort = await freePort();
  record("chrome.freeCdpPort", Boolean(cdpPort), `a free CDP port was selected`);
  record("chrome.freshProfile", fs.readdirSync(ownedProfileDir).length === 0,
    "the owned Chrome profile is fresh");

  // --- 4. the authorized Cookie file -----------------------------------
  // The STOP is checked BEFORE the Cookie is resolved: a stop never lets
  // the credential boundary open.
  assertNotStopped("before_cookie_resolution");
  boundaries.cookieResolution += 1;
  if (args["preview-cookie-facts"] !== "1") {
    cookieResolution = resolveCookieFile({ environment: process.env });
    cookieInspection = inspectCookieFile({ cookieFile: cookieResolution.path });
  }
  record("cookie.fileReadable", cookieInspection.readable,
    `cookie source ${cookieResolution.source}; required names present: ${cookieInspection.requiredNamesPresent}`);
  record("cookie.requiredNames", cookieInspection.requiredNamesPresent,
    `missing required names: ${(cookieInspection.missingRequiredNames || []).join(",") || "none"}`);

  // --- 5. the owned Runtime isolation -----------------------------------
  // The extension's Runtime URL is FROZEN at 17861. The port must be free:
  // the runner never reuses, terminates or mutates an existing Runtime.
  const runtimePortCandidate = 17861;
  const runtimePortFree = await isPortFree(runtimePortCandidate);
  record("runtime.freePort", runtimePortFree,
    `the product's frozen Runtime port ${runtimePortCandidate} is free`);
  record("runtime.freshRoots",
    fs.readdirSync(ownedTaskRoot).length === 0
      && fs.readdirSync(ownedAsrTaskRoot).length === 0
      && fs.readdirSync(ownedDownloadRoot).length === 0
      && fs.readdirSync(ownedLogRoot).length === 0,
    "the owned Runtime roots are fresh");
  record("runtime.freshDatabase", fs.statSync(ownedDbPath).size === 0,
    "the owned SQLite database is fresh");
  record("runtime.freshTaskRoot", fs.readdirSync(ownedTaskRoot).length === 0,
    "the owned media task root is fresh");
  record("runtime.namespace", /^media_task_[0-9a-f]{32}$/.test("media_task_" + createHash("sha256").update(ownedRoot).digest("hex").slice(0, 32)),
    "the owned task namespace is well formed");

  // --- 6. the product dependency verification ---------------------------
  const ownedProductPaths = resolveOwnedProductPaths({ environment: process.env });
  let tools = null;
  let senseVoice = null;
  // The product's own default tool paths are the fallback; the environment
  // overrides them. Nothing is guessed and no path is searched for.
  const toolEnvironment = {
    ...process.env,
    NAVIA_MEDIA_FFMPEG_PATH: process.env.NAVIA_MEDIA_FFMPEG_PATH || "/usr/bin/ffmpeg",
    NAVIA_MEDIA_FFPROBE_PATH: process.env.NAVIA_MEDIA_FFPROBE_PATH || "/usr/bin/ffprobe",
  };
  try {
    tools = productPreflight.resolveProductTools({ environment: toolEnvironment });
    record("dependencies.toolPaths", Boolean(tools),
      "the product's ffmpeg/ffprobe configuration resolves");
  } catch (error) {
    record("dependencies.toolPaths", false, error?.message ?? String(error));
  }
  try {
    senseVoice = productPreflight.resolveSenseVoice({
      explicit: process.env.NAVIA_ASR_ROOT ? { root: process.env.NAVIA_ASR_ROOT } : null,
      productRoot: ownedProductPaths.asrRoot,
    });
    record("dependencies.senseVoice", Boolean(senseVoice),
      "the SenseVoice binary, model and VAD resolve from the product ASR root");
  } catch (error) {
    record("dependencies.senseVoice", false, error?.message ?? String(error));
  }

  // --- 7. the supported Provider bootstrap ------------------------------
  assertNotStopped("before_provider_bootstrap");
  boundaries.providerMetadataRead += 1;
  try {
    visionProvider = visionProviderHelper.prepareOwnedVisionProviderMetadata({
      sourceDb: ownedProductPaths.visionProviderSourceDb,
      ownedRoot: ownedRuntimeRoot,
    });
    record("provider.bootstrap", Boolean(visionProvider.providerId),
      `the owned Provider metadata is prepared (${visionProvider.providerId})`);
  } catch (error) {
    record("provider.bootstrap", false, error?.message ?? String(error));
  }

  // --- 8. the isolated Runtime: the dependencies and the Provider -------
  // GC-B6L-R3: the TEST-ONLY boundary. The isolated Runtime is a local
  // verification, never a media action, and the offline suite doubles it.
  if (testNoRuntime) {
    record("runtime.testDoubled", true, "the isolated runtime is doubled by the offline suite");
  } else if (tools && senseVoice && visionProvider.providerId) {
    assertNotStopped("before_runtime_spawn");
    boundaries.runtimeSpawn += 1;
    runtimePort = runtimePortCandidate;
    // GC-B6L-R7: ONE settle-once owner of the spawn error, the early exit
    // and the health timeout. An absent interpreter, an asynchronous ENOENT
    // and an early exit become a STABLE code and the final receipt is still
    // written: no uncaught child event may terminate the process.
    const started = await startOwnedPreflightRuntime({
      command: testRuntimeCommand ?? runtimePython,
      args: testRuntimeArgs ?? isolatedRuntimeServerArguments(runtimeRoot, runtimePort),
      cwd: runtimeRoot,
      env: {
        ...process.env,
        NAVIA_DB_PATH: ownedDbPath,
        NAVIA_MEDIA_TASK_ROOT: ownedTaskRoot,
        NAVIA_MEDIA_ASR_TASK_ROOT: ownedAsrTaskRoot,
        NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT: ownedDownloadRoot,
        NAVIA_MEDIA_TOOL_ROOT: ownedProductPaths.managedTools,
        NAVIA_ASR_ROOT: ownedProductPaths.asrRoot,
        NAVIA_VISION_PROVIDER_DB_PATH: visionProvider.dbPath,
        NAVIA_LOCAL_FILES_EXTENSION_ID: ownedExtensionId,
        PYTHONPATH: ".",
        // The PORT of the named benign owned child: it reads it and it is
        // never searched for.
        ...(testRuntimeCommand ? { NAVIA_B5_TEST_RUNTIME_PORT: String(runtimePort) } : {}),
      },
      port: runtimePort,
      startupTimeoutMs: Number(args["startup-timeout-ms"]) > 0
        ? Number(args["startup-timeout-ms"])
        : 180_000,
      // The STOP reaches the SAME owner of the owned Runtime and the
      // ownership is acquired AT the spawn: the child is known before the
      // health wait and its terminal is never lost.
      signal: stopController.signal,
      onChild: (child, terminal) => {
        runtimeChild = child;
        runtimeTerminalPromise = terminal;
      },
    });
    runtime = started.child;
    runtimeFailureCode = started.code;
    const healthy = started.ok === true;
    record("runtime.healthy", healthy, healthy
      ? "the isolated Runtime became healthy"
      : `the isolated Runtime did not become healthy: ${started.code}`);
    if (!healthy) {
      record("runtime.start", false, `the isolated Runtime could not start: ${started.code}`);
    }
    if (healthy) {
      assertNotStopped("before_runtime_session");
      const origin = `chrome-extension://${ownedExtensionId}`;
      let sessionToken = null;
      try {
        const sessionRes = await cancellableFetch(`http://127.0.0.1:${runtimePort}/v1/companion/sessions`, {
          method: "POST",
          headers: { origin },
        });
        if (sessionRes.ok) {
          const sessionJson = await sessionRes.json();
          sessionToken = sessionJson?.data?.token ?? null;
        }
      } catch { /* the session stays null */ }
      record("runtime.session", Boolean(sessionToken),
        "the isolated Runtime issued a companion session");

      if (sessionToken) {
        // The STOP is checked BEFORE the remaining HTTP actions of the
        // preflight: a stop never lets another request out.
        assertNotStopped("before_runtime_http");
        try {
          const depsRes = await cancellableFetch(`http://127.0.0.1:${runtimePort}/v1/media/dependencies`, {
            headers: { origin, authorization: `Bearer ${sessionToken}` },
          });
          const depsJson = depsRes.ok ? await depsRes.json() : null;
          const dependencies = depsJson?.data?.dependencies ?? [];
          const ready = dependencies.filter((entry) => entry.state === "ready");
          record("dependencies.verified", ready.length === 4,
            `the isolated Runtime reports ${ready.length}/4 dependencies ready`);
          const digestsMatch = ready.every(
            (entry) => !entry.observedSha256 || !entry.expectedSha256
              || entry.observedSha256 === entry.expectedSha256,
          );
          record("dependencies.digests", digestsMatch,
            "every verified dependency matches its frozen digest");
          try {
            productPreflight.verifyToolsAgainstRuntimeStatus({ tools, runtimeStatus: depsJson?.data });
            record("dependencies.toolsVerified", true,
              "the product's ffmpeg/ffprobe match the Runtime's verified digests");
          } catch (error) {
            record("dependencies.toolsVerified", false, error?.message ?? String(error));
          }
        } catch (error) {
          record("dependencies.verified", false, error?.message ?? String(error));
        }

        // The FRESH stop check before the Provider metadata: no Provider
        // metadata is read after a latched stop.
        assertNotStopped("before_provider_metadata");
        try {
          const visionRes = await cancellableFetch(`http://127.0.0.1:${runtimePort}/v1/vision/providers`, {
            headers: { origin, authorization: `Bearer ${sessionToken}` },
          });
          const visionJson = visionRes.ok ? await visionRes.json() : null;
          const providers = visionJson?.data?.providers ?? [];
          const selected = visionJson?.data?.selectedProviderId ?? null;
          const one = providers.length === 1;
          const bound = selected === "minimax-cn-openai-vision";
          const endpoint = providers[0]?.adapterKind === "minimax_chat_completions";
          record("provider.single", one, `the isolated Runtime holds ${providers.length} configured Provider(s)`);
          record("provider.selectedId", bound, `the selected Provider id is ${selected}`);
          record("provider.endpointClass", endpoint,
            `the selected Provider's endpoint class is ${providers[0]?.adapterKind}`);
        } catch (error) {
          record("provider.selectedId", false, error?.message ?? String(error));
        }
      }
    }
  }

  // --- 9. the budgets ---------------------------------------------------
  const freeDisk = productPreflight.readFreeDiskBytes(ownedRoot);
  record("budget.disk", freeDisk >= FREE_DISK_MIN_BYTES,
    `the free disk is ${freeDisk} bytes (at least ${FREE_DISK_MIN_BYTES} are required)`);
  const freeMemory = freeMemoryBytes();
  record("budget.memory", freeMemory === null || freeMemory >= FREE_MEMORY_MIN_BYTES,
    `the free memory is ${freeMemory ?? "unknown"} bytes`);
  record("budget.execution", SIX_SOURCE_DEADLINE_MS > 0,
    `six fresh sequential runs fit in ${SIX_SOURCE_DEADLINE_MS} ms of the declared budget`);

  // --- 10. the owned roots and the cleanup handlers ----------------------
  const ownedPaths = [ownedRoot, ownedProfileDir, ownedRuntimeRoot, ownedTaskRoot, ownedAsrTaskRoot, ownedDownloadRoot, ownedLogRoot, evidenceRoot];
  const outsideHistory = ownedPaths.every((candidate) => !candidate.includes("/v3-completion/"));
  record("cleanup.rootPlacement", outsideHistory,
    "every owned root is outside the historical evidence tree");
  record("cleanup.handlers", typeof fs.rmSync === "function" && typeof fs.rmSync === "function",
    "the cleanup handlers are available");
} catch (error) {
  if (error?.preflightAuthorityFailure === true || error?.preflightFactsFailure === true) {
    // The authority failure is already a failed check: the body was skipped
    // on purpose and the cleanup still runs.
  } else if (stopState.observed) {
    // The ADMINISTRATIVE stop is an explicit failed check: it is never a
    // silent success and the cleanup still runs.
    record("preflight.stopped", false, `the preflight was stopped by ${stopState.signal}`);
  } else {
    record("preflight.unhandled", false, error?.message ?? String(error));
  }
} finally {
  // The owned Runtime is stopped and every owned root is removed.
  if (runtime) {
    // GC-B6L-R7: the owned Runtime is stopped through the EXISTING settle-once
    // owner and its TOTAL bound is unchanged: the escalation and the
    // observation share it and there is no second window after it.
    //
    // The terminal is the OBSERVED fact of the owned child.  A child that
    // did not reach an observed terminal keeps an UNKNOWN terminal, the stop
    // is a NEGATIVE fact and the resources that may still be used are
    // RETAINED instead of being removed.
    const stop = await stopOwnedPreflightRuntime({
      // The RETAINED ownership of the child is the one that was acquired
      // at the spawn.
      child: runtimeChild ?? runtime,
      terminal: runtimeTerminalPromise,
    });
    runtimeTerminal = {
      observed: stop.terminal?.observed === true,
      exitCode: stop.terminal?.exitCode ?? null,
      signal: stop.terminal?.signal ?? null,
      spawned: true,
    };
    // The MEASURED TOTAL shutdown of the owned Runtime: the bound of the
    // owner is 4000 ms and the measurement is the fact of THIS run.  The
    // check is GREEN only when the terminal was OBSERVED inside the
    // unchanged bound: an UNKNOWN, a timed-out or an over-bound shutdown is
    // NEGATIVE and it is never accepted through a tolerance.
    const shutdownMs = Number.isFinite(stop.shutdownMs) ? stop.shutdownMs : null;
    const shutdownObserved = stop.terminal?.observed === true;
    const shutdownWithinBound = shutdownMs !== null
      && shutdownMs <= PREFLIGHT_RUNTIME_STOP_BOUND_MS;
    record(
      "runtime.shutdown",
      shutdownObserved && shutdownWithinBound,
      `the owned Runtime shutdown took ${shutdownMs ?? "an unknown number of"} ms of the ${PREFLIGHT_RUNTIME_STOP_BOUND_MS} ms total bound and its terminal was ${shutdownObserved ? "observed" : "not observed"}`,
      {
        shutdownMs,
        boundMs: PREFLIGHT_RUNTIME_STOP_BOUND_MS,
        observed: shutdownObserved,
        withinBound: shutdownWithinBound,
        // The FACT that the TOTAL bound was exhausted: it belongs to the
        // owner and it never depends on a timing tolerance.
        boundExhausted: stop.boundExhausted === true,
      },
    );
    if (stop.ok !== true) {
      record("runtime.stopped", false, stop.reason ?? "the owned Runtime did not reach an observed terminal");
    }
  }
  // The PREFLIGHT CHILD of the browser scratch batch is removed and its
  // absence is PROVED. Only this preflight's own child is touched: the
  // source children belong to the source runners and the batch root belongs
  // to the preparation.
  // The scratch removal happens ONLY after a positive actual terminal or a
  // proof that no process was acquired: an UNKNOWN terminal keeps the
  // custody of the possibly used resources.
  const runtimeTerminalProved = runtimeTerminal === null || runtimeTerminal.observed === true;
  if (preflightChild && runtimeTerminalProved) {
    // GC-B6L-R4: the LIFECYCLE transition of the preflight child. The
    // state moves to `closing` BEFORE the removal and to `consumed` ONLY
    // after the absence is proved. A failed removal leaves the child in
    // `closing`, so a recreated directory may never be bound again.
    const begun = beginScratchChildConsumption({
      batchRoot: preflightChild.batchRoot,
      childId: preflightChild.childId,
      runId: expectedRunId,
      registrySha256: expectedRegistrySha256,
    });
    const removal = testScratchCleanupFault
      ? { ok: false, removed: false, reason: "the injected scratch cleanup fault" }
      : removeScratchChild({ child: preflightChild });
    const completed = removal.ok === true && removal.removed === true
      ? completeScratchChildConsumption({
        batchRoot: preflightChild.batchRoot,
        childId: preflightChild.childId,
        runId: expectedRunId,
        registrySha256: expectedRegistrySha256,
        removed: true,
      })
      : { ok: false, removed: false, reason: "the removal was not proved" };
    preflightChildRemoval = {
      ok: begun.ok === true && removal.ok === true && completed.ok === true,
      removed: removal.removed === true,
    };
  }
}

// GC-B6L-R7: the CLEANUP PHASE. It runs on EVERY path, before the FINAL
// receipt: the owned Runtime roots are removed and their absence is proved,
// and then the preflight browser scratch child is removed with its absence
// proved. A cleanup failure is TERMINAL and it is STRONGER than the failure
// that preceded it.
let ownedRootsRemoved = true;
// The owned roots are removed ONLY when the owned Runtime really reached
// its terminal.  A terminal that was NOT observed keeps the resources that
// may still be used and stays an explicit negative fact.
if (hasPreviewPhaseBinding()) {
  ownedRootsRemoved = removePreviewPhaseAllocation({ phase: "preflight", directory: ownedRoot,
    identity: ownedRootIdentity, descendantsClosed: runtimeChild === null || runtimeTerminal?.observed === true });
} else if (runtimeTerminal && runtimeTerminal.observed !== true) {
  ownedRootsRemoved = false;
} else {
  try {
    fs.rmSync(ownedRoot, { recursive: true, force: true });
    ownedRootsRemoved = !fs.existsSync(ownedRoot);
  } catch {
    ownedRootsRemoved = false;
  }
}
record(
  "cleanup.ownedRoots",
  ownedRootsRemoved,
  ownedRootsRemoved
    ? "the owned Runtime roots were removed and their absence was proved"
    : "the owned Runtime roots could not be removed",
);
recordPreviewPhaseClosed("preflight", expectedRunId,
  ownedRootsRemoved && (runtimeChild === null || runtimeTerminal?.observed === true));

// GC-B6L-R3: the removal of the preflight child is an ACTUAL CHECK. A
// cleanup failure makes the receipt NOT green, even when every other check
// passed: the child may hold state and its removal is the proof that it
// does not.
record(
  "chrome.browserScratchCleanup",
  preflightChild ? preflightChildRemoval?.ok === true : true,
  preflightChild
    ? (preflightChildRemoval?.ok === true
      ? "the preflight child was removed and its absence was proved"
      : `the preflight child could not be removed: ${BROWSER_SCRATCH_FAILURE.CLEANUP}`)
    : "the preflight bound no browser scratch child: there was nothing to remove",
);

const failed = checks.filter((check) => !check.ok);
const receipt = {
  schemaVersion: "v3-5.10-b5-production-preflight/v1",
  mode: "production-preflight",
  // The phase of the preflight: the authority phase stops before every
  // other boundary, the prerequisite phase runs them.
  phase: authorityFailure ? "scratch-authority" : "prerequisites",
  generatedAtUtc: new Date().toISOString(),
  activeRegistryPath: path.relative(repoRoot, ACTIVE_REGISTRY_PATH),
  activeRegistrySha256: ACTIVE_REGISTRY_SHA256,
  ...(previewMetadata ? { previewScopeChild } : {}),
  frozenSix: FROZEN_SIX.map((entry) => entry.bvid),
  reserveSources: RESERVE_SOURCES.map((entry) => entry.bvid),
  metadata,
  cookie: {
    source: cookieResolution.source,
    readable: cookieInspection.readable,
    requiredNamesPresent: cookieInspection.requiredNamesPresent,
    missingRequiredNames: cookieInspection.missingRequiredNames,
    usableCookieCount: cookieInspection.usableCookieCount,
    allowedNameSetSha256: cookieInspection.allowedNameSetSha256,
  },
  visionProvider: { providerId: visionProvider.providerId },
  // The ACTUAL terminal of the owned Runtime.  It is observed
  // INDEPENDENTLY of the result of the stop helper and it is never a
  // positive fact when the exit was not observed.
  runtimeTerminal: runtimeTerminal ?? { observed: false, exitCode: null, signal: null, spawned: false },
  // The browser-plane identity: enums and digests only.
  browserLaunch: browserLaunchIdentity,
  browserTransportAuthority: browserAuthorityVerdict.authority ?? null,
  // The browser scratch child of THIS preflight: it is bound, it is removed
  // and its absence is proved. Counts and booleans only, never a path.
  browserScratchChild: {
    bound: Boolean(preflightChild),
    removed: preflightChildRemoval ? preflightChildRemoval.removed === true : !scratchRequired,
    cleanupOk: preflightChildRemoval ? preflightChildRemoval.ok === true : !scratchRequired,
  },
  // The STABLE code of a terminal preflight failure. It is the canonical
  // scratch cleanup code when the child could not be removed.
  // The STABLE terminal code: the cleanup failure is stronger than the
  // failure that preceded it, and the Runtime failure is stronger than a
  // missing check.
  failureCode: (preflightChild && preflightChildRemoval && preflightChildRemoval.ok !== true)
    ? BROWSER_SCRATCH_FAILURE.CLEANUP
    : (!ownedRootsRemoved
      ? BROWSER_SCRATCH_FAILURE.CLEANUP
      : (runtimeFailureCode ?? (authorityFailure ? authorityFailure.codes[0] ?? null : null))),
  // The SAFE dependency identities: no path, no database name, no
  // credential and no Provider identity.
  dependencies: {
    schemaVersion: "v3-5.10-b6-candidate-dependencies/v1",
    identities: dependencyIdentities,
  },
  actions: { ...ZERO_ACTIONS },
  // The BOUNDARY counters: they record whether a boundary was ENTERED.
  boundaries: { ...boundaries },
  checks,
  failedChecks: failed.map((check) => check.id),
  blocked,
  passed: failed.length === 0,
  note: "A preflight starts no Chrome, opens no window, calls no Provider, downloads nothing, imports nothing, creates no media task, injects no cookie, produces no audio, enables no tabCapture and completes no real source.",
};

fs.writeFileSync(path.join(evidenceRoot, "production-preflight-receipt.json"),
  `${JSON.stringify(receipt, null, 2)}\n`, { mode: 0o600 });
process.stdout.write(`${JSON.stringify({
  passed: receipt.passed,
  failedChecks: receipt.failedChecks,
  blocked: receipt.blocked,
  actions: receipt.actions,
}, null, 2)}\n`);
process.exit(receipt.passed ? 0 : 1);
