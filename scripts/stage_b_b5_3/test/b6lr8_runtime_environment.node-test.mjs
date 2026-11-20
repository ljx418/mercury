// GC-B6L-R8 — the Runtime ENVIRONMENT corrective matrix.
//
// The six required groups:
//
//   R8.1 the Runtime dependency identity binds the BINARY, the Python
//        implementation and version and a deterministic installed
//        distribution identity;
//   R8.2 the prepared and the child side recompute that identity and reject a
//        package or environment drift BEFORE the authorization;
//   R8.3 the SEALED-SNAPSHOT integration enters `runtimeSpawn` exactly once
//        and starts the REAL local Runtime with the prepared interpreter;
//   R8.4 the integration proves the local health, session, dependency and
//        Provider-metadata routes and then the exact Runtime, port, preflight
//        root and browser-scratch cleanup, with zero media and Provider calls;
//   R8.5 a mutation that keeps the interpreter BINARY but changes the
//        ENVIRONMENT identity is rejected;
//   R8.6 the R2-R7 regressions stay green.
//
// One owned isolated local Runtime is started, only inside the sealed
// snapshot integration. No Chrome, no real Cookie content, no external
// Provider, no download, no real BVID, no review, no sentinel and no
// authorization is created or consumed. The candidate entrypoints are never
// invoked.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  CANDIDATE_DEPENDENCY_CODE,
  CANDIDATE_DEPENDENCY_ENV,
  CANDIDATE_DEPENDENCY_KIND,
  REQUIRED_RUNTIME_DISTRIBUTIONS,
  candidateDependencyDefects,
  dependencyChildEnvironment,
  publicDependencyIdentities,
  resolveCandidateDependencies,
  resolveRuntimePython,
} from "../lib/candidate_dependencies.mjs";
import {
  BROWSER_AUTHORITY_ENV,
  resolveBrowserTransportAuthority,
  serializeBrowserTransportAuthority,
} from "../lib/browser_launch.mjs";
import {
  buildExecutionClosureManifest,
  materializeExecutionSnapshot,
} from "../lib/execution_closure.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import {
  createBrowserScratchBatch,
  removeScratchBatch,
} from "../lib/browser_scratch.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { createOwnedPrerequisiteState } from "./_fixtures/sealed_v2_handoff.mjs";
import { scratchAclFacts } from "./_fixtures/b6lr3_scratch_facts.mjs";
import { startMetadataDouble, observeFixtureChild } from "./_fixtures/b6lr4_preflight_harness.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const harnessDir = path.join(repoRoot, "scripts/stage_b_b5_3");
const scratchBase = path.join(repoRoot, ".navia", "owned-browser-scratch");
const scratchAdaptersPath = path.join(__dirname, "_fixtures", "b6lr2_scratch_adapters.mjs");

const SIX = FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid }));
const REGISTRY = ACTIVE_REGISTRY_SHA256;

/** TRUE when a TCP port accepts no connection. */
function portIsFree(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host });
    const done = (free) => {
      try { socket.destroy(); } catch { /* the socket is already gone */ }
      resolve(free);
    };
    socket.setTimeout(1500);
    socket.once("connect", () => done(false));
    socket.once("timeout", () => done(true));
    socket.once("error", () => done(true));
  });
}

/** The prepared dependency object of the tool root. */
let dependencyState;
function prepareDependencies({ ownedRoot = null, environment = null } = {}) {
  dependencyState ??= createOwnedPrerequisiteState({ repoRoot });
  const probeRoot = ownedRoot ?? fs.mkdtempSync(path.join(os.tmpdir(), "b6lr8-dep-"));
  const resolved = resolveCandidateDependencies({
    repositoryRoot: repoRoot,
    environment: environment ?? dependencyState.environment,
    ownedRoot: probeRoot,
  });
  fs.rmSync(probeRoot, { recursive: true, force: true });
  return resolved;
}

// ---------------------------------------------------------------------------
// R8.1 — the environment identity
// ---------------------------------------------------------------------------

test("R8.1: the Runtime identity binds the binary, the implementation and the distributions", () => {
  const resolved = prepareDependencies();
  const identity = resolved.dependencies[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON];
  assert.ok(identity, "the Runtime Python must be a declared dependency");
  assert.equal(identity.present, true);
  assert.equal(identity.executable, true);
  assert.match(identity.binarySha256, /^[0-9a-f]{64}$/);
  // The IMPLEMENTATION and the VERSION come from the interpreter itself.
  assert.equal(typeof identity.implementation, "string");
  assert.ok(identity.implementation.length > 0);
  assert.match(identity.version, /^\d+\.\d+\.\d+$/);
  // The DISTRIBUTION identity is a count and a digest.
  assert.ok(identity.distributionCount > 0);
  assert.match(identity.distributionsSha256, /^[0-9a-f]{64}$/);
  assert.equal(identity.requiredMissingCount, 0, "no required distribution may be absent");

  // The SAFE projection publishes no path, no package location, no
  // environment variable and no command output.
  const projected = publicDependencyIdentities(resolved.dependencies);
  const entry = projected[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON];
  assert.deepEqual(Object.keys(entry).sort(), [
    "binarySha256", "distributionCount", "distributionsSha256", "executable",
    "implementation", "kind", "present", "requiredMissingCount", "version",
  ]);
  const serialized = JSON.stringify(projected);
  for (const forbidden of ["/mnt/", "/usr/", "site-packages", "NAVIA_", "=="]) {
    assert.equal(serialized.includes(forbidden), false, `the projection may not carry ${forbidden}`);
  }
});

test("R8.1: the environment identity is DETERMINISTIC", () => {
  const first = prepareDependencies();
  const second = prepareDependencies();
  const kind = CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON;
  assert.deepEqual(
    first.dependencies[kind],
    second.dependencies[kind],
    "two resolutions of the SAME interpreter must produce the SAME identity",
  );
  // The drift comparison of two independent resolutions is clean.
  const verdict = candidateDependencyDefects(second, { expected: first, mode: "identity" });
  assert.equal(verdict.ok, true, verdict.codes.join(","));
});

// ---------------------------------------------------------------------------
// R8.2 / R8.5 — the parity and the drift
// ---------------------------------------------------------------------------

test("R8.2: the prepared and the child side recompute the SAME identity", () => {
  const prepared = prepareDependencies();
  const child = prepareDependencies();
  const verdict = candidateDependencyDefects(child, { expected: prepared, mode: "identity" });
  assert.equal(verdict.ok, true, `the parity must hold: ${verdict.codes.join(",")}`);
  // The environment identity is part of the comparison.
  const kind = CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON;
  assert.equal(
    child.dependencies[kind].distributionsSha256,
    prepared.dependencies[kind].distributionsSha256,
  );
});

test("R8.5: an UNCHANGED binary with a CHANGED environment identity is rejected", () => {
  const prepared = prepareDependencies();
  const kind = CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON;
  // The binary identity is UNCHANGED; only the environment identity moves.
  const drifted = {
    ...prepared,
    dependencies: {
      ...prepared.dependencies,
      [kind]: {
        ...prepared.dependencies[kind],
        distributionsSha256: "0".repeat(64),
        distributionCount: prepared.dependencies[kind].distributionCount + 1,
      },
    },
  };
  const verdict = candidateDependencyDefects(drifted, { expected: prepared, mode: "identity" });
  assert.equal(verdict.ok, false, "the environment drift must be rejected");
  assert.ok(
    verdict.codes.includes(CANDIDATE_DEPENDENCY_CODE.DRIFTED),
    `the stable drift code: ${verdict.codes.join(",")}`,
  );
});

test("R8.2: a missing required distribution and an invocation failure are stable refusals", () => {
  const prepared = prepareDependencies();
  const kind = CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON;

  // A REQUIRED distribution is absent from the environment.
  const missingPackage = {
    ...prepared,
    dependencies: {
      ...prepared.dependencies,
      [kind]: {
        ...prepared.dependencies[kind],
        requiredMissingCount: REQUIRED_RUNTIME_DISTRIBUTIONS.length,
      },
    },
  };
  const missingVerdict = candidateDependencyDefects(missingPackage, { mode: "identity" });
  assert.equal(missingVerdict.ok, false);
  assert.ok(missingVerdict.codes.includes(CANDIDATE_DEPENDENCY_CODE.MISSING));

  // The PROBE fails: the identity is not exact.
  const failedProbe = {
    ...prepared,
    dependencies: {
      ...prepared.dependencies,
      [kind]: {
        ...prepared.dependencies[kind],
        implementation: null,
        version: null,
        distributionsSha256: null,
        distributionCount: 0,
      },
    },
  };
  const probeVerdict = candidateDependencyDefects(failedProbe, { mode: "identity" });
  assert.equal(probeVerdict.ok, false);
  assert.ok(probeVerdict.codes.includes(CANDIDATE_DEPENDENCY_CODE.ENV_INCOMPLETE));
});

test("R8.2: the dependency check happens BEFORE the authorization is consumed", () => {
  const sequencer = fs.readFileSync(path.join(harnessDir, "sequencer.mjs"), "utf8");
  const dependencyIndex = sequencer.indexOf("verifyCandidateDependencies(");
  const consumptionIndex = sequencer.indexOf("consumeAuthorization(");
  assert.ok(dependencyIndex > 0);
  assert.ok(consumptionIndex > 0);
  assert.ok(
    dependencyIndex < consumptionIndex,
    "the dependency parity must be checked before the authorization is consumed",
  );
});

// ---------------------------------------------------------------------------
// R8.3 / R8.4 — the real sealed-snapshot integration
// ---------------------------------------------------------------------------

test("R8.3: the SEALED snapshot preflight starts the REAL local Runtime with the prepared interpreter", async () => {
  const privateRoot = makeTempRoot("navia-b6lr8-snapshot-");
  let readiness = null;
  let created = null;
  let metadata = null;
  let observation = null;
  try {
    readiness = createOwnedPrerequisiteState({ repoRoot, readiness: true });
    const snapshotRoot = path.join(privateRoot, "snapshot-b6lr8");
    const manifest = buildExecutionClosureManifest({ repoRoot, runId: "b6lr8-run" });
    const materialized = materializeExecutionSnapshot({
      manifest,
      repoRoot,
      toolRoot: repoRoot,
      snapshotRoot,
    });
    assert.ok(materialized.ok, "the real execution closure must materialize");
    assert.ok(fs.existsSync(path.join(snapshotRoot, "services/local-runtime/navia_runtime")));
    assert.equal(
      fs.existsSync(path.join(snapshotRoot, "services/local-runtime/.venv")),
      false,
      "the snapshot must not carry the virtual environment",
    );

    // The prepared dependency object binds the REAL interpreter and its
    // environment.
    const dependencyFile = path.join(privateRoot, "candidate-dependencies.json");
    const resolved = prepareDependencies({
      ownedRoot: path.join(privateRoot, "dependency-probe"), environment: readiness.environment,
    });
    const { writeCandidateDependencyFile } = await import("../lib/candidate_dependencies.mjs");
    writeCandidateDependencyFile(dependencyFile, resolved);
    const interpreter = resolved.paths[CANDIDATE_DEPENDENCY_KIND.RUNTIME_PYTHON];
    assert.ok(fs.existsSync(interpreter), "the prepared interpreter must exist");

    created = createBrowserScratchBatch({
      runId: "b6lr8-run",
      registrySha256: REGISTRY,
      sources: SIX,
      baseRoot: scratchBase,
      platform: "linux",
      environment: process.env,
      repositoryRoot: repoRoot,
      toWindowsPath: (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`,
      applyAcl: () => true,
      inspectAcl: () => scratchAclFacts(),
    });
    assert.ok(created.ok, created.reason);

    metadata = await startMetadataDouble(SIX.map((entry) => entry.bvid));
    const cookieFile = path.join(privateRoot, "synthetic-cookies.txt");
    fs.writeFileSync(
      cookieFile,
      ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
      { mode: 0o600 },
    );
    const evidenceRoot = path.join(privateRoot, "preflight-evidence");
    const ownedBefore = fs.readdirSync(os.tmpdir()).filter((entry) => entry.startsWith("navia-b5-preflight-"));
    const browserEnvironment = {
      NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
    };
    const browserAuthority = resolveBrowserTransportAuthority({
      environment: browserEnvironment,
      platform: "linux",
    }).authority;

    // The SNAPSHOT's own production preflight runs with the prepared
    // interpreter. The Runtime is NOT doubled.
    const child = spawn(process.execPath, [
      path.join(snapshotRoot, "scripts/stage_b_b5_3/production_preflight.mjs"),
      `--evidence-root=${evidenceRoot}`,
      "--run-id=b6lr8-run",
      `--registry-sha256=${REGISTRY}`,
      `--dependencies=${dependencyFile}`,
    ], {
      cwd: snapshotRoot,
      env: {
        ...process.env,
        ...readiness.environment,
        ...dependencyChildEnvironment(resolved),
        NAVIA_B6_CANDIDATE_DEPENDENCIES: dependencyFile,
        NAVIA_B5_TEST_SCRATCH_ADAPTERS: scratchAdaptersPath,
        NAVIA_B5_TEST_METADATA_BASE_URL: metadata.url,
        NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
        ...browserEnvironment,
        [BROWSER_AUTHORITY_ENV]: serializeBrowserTransportAuthority(browserAuthority),
        NAVIA_B6_BROWSER_SCRATCH: created.batch.root,
        NAVIA_B6_BROWSER_SCRATCH_DIGEST: created.batch.pathDigest,
        NAVIA_B6_BROWSER_SCRATCH_CHILD: "preflight",
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    observation = observeFixtureChild(child);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    const { exitCode } = await observation.completion;
    const receiptPath = path.join(evidenceRoot, "production-preflight-receipt.json");
    assert.ok(
      fs.existsSync(receiptPath),
      `the snapshot preflight must write a receipt: ${stdout} ${stderr}`,
    );
    const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
    assert.equal(exitCode, 0, `the snapshot preflight must exit zero: ${stdout} ${stderr}`);
    assert.equal(receipt.passed, true, `the receipt must be green: ${JSON.stringify(receipt.failedChecks)}`);

    // R8.3: the REAL Runtime boundary was entered exactly once.
    assert.equal(receipt.boundaries.runtimeSpawn, 1, "the Runtime boundary must be entered exactly once");
    // The doubled boundaries are the only ones that are doubled.
    assert.equal(receipt.boundaries.browserProcess, 0);
    assert.equal(receipt.boundaries.authorizationAccess, 0);

    // R8.4: the LOCAL routes of the isolated Runtime really answered.
    const green = new Map(receipt.checks.map((check) => [check.id, check.ok]));
    for (const id of [
      "runtime.healthy",
      "runtime.session",
      "dependencies.verified",
      "dependencies.digests",
      "provider.single",
      "provider.selectedId",
      "provider.endpointClass",
    ]) {
      assert.equal(green.get(id), true, `the local route check ${id} must be green`);
    }
    // ZERO media and Provider actions.
    for (const [key, value] of Object.entries(receipt.actions)) {
      assert.equal(value, 0, `the action counter ${key} must be zero`);
    }

    // R8.4: the exact cleanup.
    assert.equal(receipt.browserScratchChild.removed, true, "the preflight child must be removed");
    assert.equal(receipt.browserScratchChild.cleanupOk, true);
    assert.equal(
      fs.existsSync(path.join(created.batch.root, "preflight")),
      false,
      "the preflight browser scratch child must be absent",
    );
    const ownedAfter = fs.readdirSync(os.tmpdir()).filter((entry) => entry.startsWith("navia-b5-preflight-"));
    assert.deepEqual(
      ownedAfter.filter((entry) => !ownedBefore.includes(entry)),
      [],
      "the preflight must not leak its owned root",
    );
    assert.equal(
      await portIsFree(17861),
      true,
      "the isolated Runtime port must be free after the preflight",
    );
  } finally {
    await observation?.stop();
    if (metadata) await new Promise((resolve) => metadata.server.close(resolve));
    if (created?.ok) removeScratchBatch({ batch: created.batch });
    fs.rmSync(privateRoot, { recursive: true, force: true });
    if (readiness) fs.rmSync(readiness.root, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// R8.6 — the authorization proof
// ---------------------------------------------------------------------------

test("R8.6: the Stage B authorization receipt remains unconsumed", () => {
  const receiptPath = path.join(
    repoRoot,
    "docs/active/project/evidence/v3_media_companion/v3-completion",
    "gc-stage-b-authorization-2026-11-01/00-authorization-receipt.json",
  );
  assert.ok(fs.existsSync(receiptPath));
  const receipt = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  assert.equal(receipt.authorizationId, "authorization-stageb-20261101T042445Z");
  assert.equal(receipt.status, "issued_unconsumed");
  assert.equal(receipt.consumption.candidateConsumed, false);
  assert.equal(receipt.consumption.runId, null);
  assert.equal(receipt.consumption.hostReviewConsumed, false);
  assert.equal(receipt.consumption.b7Consumed, false);
});

test("R8.6: no candidate entrypoint was invoked by this batch", () => {
  const source = fs.readFileSync(path.join(harnessDir, "production_preflight.mjs"), "utf8");
  for (const name of ["prepare_candidate", "sequencer.mjs", "run_one_bvid"]) {
    assert.equal(source.includes(name), false, `the preflight may never invoke ${name}`);
  }
});
