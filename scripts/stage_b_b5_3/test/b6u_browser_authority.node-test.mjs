// GC-B6U browser transport authority and scratch-parity regressions.
// No browser, Runtime, Cookie, Provider, network or authorization boundary is
// entered by this suite.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  BROWSER_AUTHORITY_ENV,
  BROWSER_FAILURE,
  BROWSER_TRANSPORT,
  browserTransportAuthorityDefects,
  resolveBrowserTransportAuthority,
  serializeBrowserTransportAuthority,
  verifyBrowserTransportAuthority,
} from "../lib/browser_launch.mjs";
import {
  buildCandidateLock,
  candidateEnvironment,
  resolveCandidateBrowserScratch,
} from "../lib/candidate_prepare.mjs";
import { validatePreflightReceipt } from "../lib/candidate_flow.mjs";
import { validateCandidateLock } from "../lib/public_evidence.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import {
  BROWSER_SCRATCH_CHILD_ENV,
  BROWSER_SCRATCH_ENV,
  BROWSER_SCRATCH_IDENTITY_ENV,
} from "../lib/browser_scratch.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";
import {
  PREFLIGHT_BOUNDARIES,
  runProductionPreflightProcess,
  startMetadataDouble,
} from "./_fixtures/b6lr4_preflight_harness.mjs";
import { RUN_ID, syntheticLock } from "./_fixtures/b6hr_public_evidence.mjs";

const linux = () => resolveBrowserTransportAuthority({ environment: {}, platform: "linux" }).authority;
const here = path.dirname(fileURLToPath(import.meta.url));
const windowsEnvironment = Object.freeze({
  NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
});
const windows = () => resolveBrowserTransportAuthority({
  environment: windowsEnvironment,
  platform: "linux",
}).authority;

const zeroActions = Object.freeze({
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

function receipt(authority, scratch) {
  return {
    passed: true,
    checks: [],
    failedChecks: [],
    actions: { ...zeroActions },
    browserLaunch: null,
    browserTransportAuthority: authority,
    browserScratchChild: scratch,
    failureCode: null,
    dependencies: { schemaVersion: "v3-5.10-b6-candidate-dependencies/v1" },
    activeRegistrySha256: "a".repeat(64),
    frozenSix: [1, 2, 3, 4, 5, 6],
  };
}

test("U1: an absent configured executable seals an explicit Linux authority", () => {
  const result = resolveBrowserTransportAuthority({ environment: {}, platform: "linux" });
  assert.equal(result.ok, true);
  assert.equal(result.authority.transportClass, BROWSER_TRANSPORT.LINUX_PLAYWRIGHT);
  assert.equal(result.authority.scratchRequired, false);
  assert.equal(result.authority.configured, false);
  assert.equal(browserTransportAuthorityDefects(result.authority).ok, true);
  assert.equal(detectAbsolutePaths(JSON.stringify(result.authority)).length, 0);
});

test("U1: a supported Windows executable seals a scratch-required authority", () => {
  const result = resolveBrowserTransportAuthority({ environment: windowsEnvironment, platform: "linux" });
  assert.equal(result.ok, true);
  assert.equal(result.authority.transportClass, BROWSER_TRANSPORT.WINDOWS_CDP);
  assert.equal(result.authority.scratchRequired, true);
  assert.equal(result.authority.executable.basename, "chrome.exe");
  assert.equal(detectAbsolutePaths(JSON.stringify(result.authority)).length, 0);
});

test("U1: missing, malformed, extra-key and digest-drifted authorities fail closed", () => {
  assert.deepEqual(
    verifyBrowserTransportAuthority({ environment: {}, platform: "linux" }).codes,
    [BROWSER_FAILURE.AUTHORITY_MISSING],
  );
  assert.deepEqual(
    verifyBrowserTransportAuthority({
      environment: { [BROWSER_AUTHORITY_ENV]: "{" },
      platform: "linux",
    }).codes,
    [BROWSER_FAILURE.AUTHORITY_INVALID],
  );
  const extra = { ...linux(), extra: true };
  assert.deepEqual(browserTransportAuthorityDefects(extra).codes, [BROWSER_FAILURE.AUTHORITY_INVALID]);
  const drifted = { ...linux(), digest: "0".repeat(64) };
  assert.deepEqual(browserTransportAuthorityDefects(drifted).codes, [BROWSER_FAILURE.AUTHORITY_INVALID]);
});

test("U2/U3: prepared Linux and child Windows, and prepared Windows and child Linux, are drift", () => {
  const preparedLinux = serializeBrowserTransportAuthority(linux());
  const preparedWindows = serializeBrowserTransportAuthority(windows());
  assert.deepEqual(verifyBrowserTransportAuthority({
    environment: { ...windowsEnvironment, [BROWSER_AUTHORITY_ENV]: preparedLinux },
    platform: "linux",
  }).codes, [BROWSER_FAILURE.AUTHORITY_DRIFTED]);
  assert.deepEqual(verifyBrowserTransportAuthority({
    environment: { [BROWSER_AUTHORITY_ENV]: preparedWindows },
    platform: "linux",
  }).codes, [BROWSER_FAILURE.AUTHORITY_DRIFTED]);
});

test("U2: Linux preparation creates no scratch and removes ambient scratch bindings", () => {
  const authority = linux();
  const scratch = resolveCandidateBrowserScratch({ browserAuthority: authority });
  assert.equal(scratch.ok, true);
  assert.equal(scratch.batch, null);
  const environment = candidateEnvironment({
    environment: {
      [BROWSER_SCRATCH_ENV]: "/synthetic/stale",
      [BROWSER_SCRATCH_IDENTITY_ENV]: "stale",
      [BROWSER_SCRATCH_CHILD_ENV]: "stale",
    },
    repoRoot: "/repo",
    toolRoot: "/tool",
    snapshotRoot: "/snapshot",
    manifestPath: "/private/manifest.json",
    browserAuthority: authority,
  });
  assert.equal(environment[BROWSER_SCRATCH_ENV], undefined);
  assert.equal(environment[BROWSER_SCRATCH_IDENTITY_ENV], undefined);
  assert.equal(environment[BROWSER_SCRATCH_CHILD_ENV], undefined);
  assert.equal(verifyBrowserTransportAuthority({ environment, platform: "linux" }).ok, true);
});

test("U2: the candidate lock binds the safe authority", () => {
  const authority = linux();
  const lock = buildCandidateLock({ browserAuthority: authority });
  assert.equal(lock.browserAuthority.digest, authority.digest);
  assert.equal(lock.browserAuthority.transportClass, authority.transportClass);
  assert.equal(Object.hasOwn(lock.browserAuthority, "executable"), false);
  assert.equal(detectAbsolutePaths(JSON.stringify(lock.browserAuthority)).length, 0);
});

test("U5: the production candidate lock passes the deterministic public validator", () => {
  const built = buildCandidateLock({ browserAuthority: linux() });
  const lock = { ...syntheticLock(), browserAuthority: built.browserAuthority };
  assert.equal(validateCandidateLock(lock, {
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
  }).ok, true);
  const missing = { ...lock };
  delete missing.browserAuthority;
  assert.equal(validateCandidateLock(missing, {
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
  }).ok, false);
  assert.equal(validateCandidateLock({
    ...lock,
    browserAuthority: { ...lock.browserAuthority, extra: true },
  }, {
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
  }).ok, false);
});

test("U5: static wiring preserves browser authority across prepared-lock reuse and fallback", () => {
  const source = fs.readFileSync(path.resolve(here, "../sequencer.mjs"), "utf8");
  const verifyAt = source.indexOf("const browserAuthorityVerdict = snapshotRequiredHere");
  const lockAt = source.indexOf("const candidateLock = preparedCandidateLock ?? buildCandidateLock");
  const consumeAt = source.indexOf("const authorization = consumeAuthorization");
  assert.ok(verifyAt >= 0 && verifyAt < lockAt && lockAt < consumeAt);
  const failedAuthorityAt = source.indexOf("if (!browserAuthorityVerdict.ok)", verifyAt);
  const refusalAt = source.indexOf("process.exit(1)", failedAuthorityAt);
  assert.ok(verifyAt < failedAuthorityAt && failedAuthorityAt < refusalAt && refusalAt < lockAt);
  const writeGuardAt = source.indexOf("if (preparedCandidateLock === null)", lockAt);
  const writeAt = source.indexOf("fs.writeFileSync(", writeGuardAt);
  assert.ok(lockAt < writeGuardAt && writeGuardAt < writeAt && writeAt < consumeAt);
  assert.match(source, /browserAuthority:\s*browserAuthorityVerdict\.authority/);
});

test("U3: Linux preflight receipts require no child but do require cleanup truth", () => {
  const valid = validatePreflightReceipt({
    receipt: receipt(linux(), { bound: false, removed: true, cleanupOk: true }),
  });
  assert.equal(valid.ok, true, valid.codes.join(","));
  const contradictory = validatePreflightReceipt({
    receipt: receipt(linux(), { bound: true, removed: true, cleanupOk: true }),
  });
  assert.equal(contradictory.ok, false);
});

test("U3: Windows preflight receipts require a bound, removed child", () => {
  assert.equal(validatePreflightReceipt({
    receipt: receipt(windows(), { bound: true, removed: true, cleanupOk: true }),
  }).ok, true);
  assert.equal(validatePreflightReceipt({
    receipt: receipt(windows(), { bound: false, removed: true, cleanupOk: true }),
  }).ok, false);
});

test("U4: the exact Linux preflight regression crosses scratch authority without scratch", async () => {
  const metadata = await startMetadataDouble(FROZEN_SIX.map((entry) => entry.bvid));
  let run = null;
  try {
    run = await runProductionPreflightProcess({
      browserTransport: "linux",
      runId: "b6u-linux-preflight",
      registrySha256: ACTIVE_REGISTRY_SHA256,
      metadataBaseUrl: metadata.url,
    });
    assert.ok(run.receipt, "the process must write a final receipt");
    const checks = new Map(run.receipt.checks.map((check) => [check.id, check.ok]));
    assert.equal(checks.get("chrome.browserTransportAuthority"), true);
    assert.equal(checks.get("chrome.browserScratchAuthority"), true);
    assert.notEqual(run.receipt.failureCode, "B6_BROWSER_SCRATCH_MISSING");
    assert.notEqual(run.receipt.phase, "scratch-authority");
    assert.deepEqual(run.receipt.browserScratchChild, {
      bound: false,
      removed: true,
      cleanupOk: true,
    });
    assert.ok(run.boundaries.dependencyProbe > 0, "the next local prerequisite boundary is reached");
  } finally {
    metadata.server.close();
    if (run?.ownedRoot) fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  }
});

test("U3: a cross-transport sealed authority is refused before every preflight boundary", async () => {
  const run = await runProductionPreflightProcess({
    browserTransport: "linux",
    runId: "b6u-cross-transport",
    registrySha256: ACTIVE_REGISTRY_SHA256,
    extraEnvironment: {
      [BROWSER_AUTHORITY_ENV]: serializeBrowserTransportAuthority(windows()),
    },
  });
  try {
    assert.notEqual(run.exitCode, 0);
    assert.equal(run.receipt.failureCode, BROWSER_FAILURE.AUTHORITY_DRIFTED);
    for (const boundary of PREFLIGHT_BOUNDARIES) {
      assert.equal(run.boundaries[boundary], 0, `${boundary} must remain unentered`);
    }
  } finally {
    fs.rmSync(run.ownedRoot, { recursive: true, force: true });
  }
});
