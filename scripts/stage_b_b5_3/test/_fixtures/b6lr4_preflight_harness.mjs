// The GC-B6L-R4 preflight harness.
//
// It runs the REAL production preflight in its own process with the Windows,
// the OS and the network boundaries doubled. The public view endpoint is
// answered by a LOCAL double: no public metadata request ever leaves the
// machine.
//
// The harness also exposes the BOUNDARY counters of the receipt, so a case
// can prove that a boundary was NOT ENTERED and not merely that the final
// action counters are zero.

import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createOwnedPrerequisiteState } from "./sealed_v2_handoff.mjs";
import { BENIGN_RUNTIME_CHILD_PROGRAM } from "./b6_runtime_double.mjs";
import { makeTempRoot } from "../../lib/temp_roots.mjs";
import { stopOwnedPreflightRuntime } from "../../lib/preflight_runtime.mjs";

import {
  BROWSER_AUTHORITY_ENV,
  resolveBrowserTransportAuthority,
  serializeBrowserTransportAuthority,
} from "../../lib/browser_launch.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const harnessDir = path.resolve(here, "..", "..");
const repoRoot = path.resolve(harnessDir, "../..");
const preflightPath = path.join(harnessDir, "production_preflight.mjs");
const defaultScratchAdaptersPath = path.join(here, "b6lr2_scratch_adapters.mjs");

/** The BOUNDARIES that the production preflight counts. */
export const PREFLIGHT_BOUNDARIES = Object.freeze([
  "dependencyProbe",
  "metadataRequest",
  "cookieResolution",
  "runtimeSpawn",
  "fixtureWrite",
  "providerMetadataRead",
  "browserProcess",
  "authorizationAccess",
]);

/** Own error/close and stream drainage before a fixture removes its files. */
export function observeFixtureChild(child) {
  let closed = false;
  let spawnError = null;
  child.once("error", (error) => { spawnError = error.code ?? "spawn_failed"; });
  const completion = new Promise((resolve) => child.once("close", (code, signal) => {
    closed = true;
    resolve({ exitCode: spawnError || signal ? 1 : code ?? 1, spawnError, signal });
  }));
  return {
    completion,
    async stop() {
      if (!closed) await stopOwnedPreflightRuntime({ child });
      await completion;
    },
  };
}

/** The metadata double of the public view endpoint. */
export async function startMetadataDouble(bvids) {
  const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const bvid = url.searchParams.get("bvid");
    const known = bvids.includes(bvid);
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({
      code: known ? 0 : -404,
      data: known ? { bvid, pay: 0, ugc_pay: 0, download: 1 } : {},
    }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}

/** The SYNTHETIC cookie file of the preflight. */
export function makeSyntheticCookieFile(root) {
  const cookieFile = path.join(root, "synthetic-cookies.txt");
  fs.writeFileSync(
    cookieFile,
    ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
    { mode: 0o600 },
  );
  return cookieFile;
}

/**
 * Run the REAL production preflight in its own process.
 *
 * @returns the exit code, the receipt, the boundaries of the receipt and the
 *   owned roots of the case.
 */
export async function runProductionPreflightProcess({
  batch = null,
  batchRoot = null,
  runId = null,
  registrySha256 = null,
  childId = "preflight",
  cleanupFault = false,
  metadataBaseUrl = null,
  scratchAdaptersPath = defaultScratchAdaptersPath,
  ownedRoot = null,
  extraEnvironment = {},
  extraArgs = [],
  noRuntime = null,
  benignRuntime = false,
  withPrerequisites = false,
  browserTransport = "windows",
  startupTimeoutMs = 180_000,
} = {}) {
  const root = ownedRoot ?? makeTempRoot("navia-b6lr4-preflight-");
  let prerequisites = null;
  let observation = null;
  let returning = false;
  try {
    const evidenceRoot = path.join(root, "evidence");
    fs.mkdirSync(evidenceRoot, { recursive: true, mode: 0o700 });
    const cookieFile = makeSyntheticCookieFile(root);
    // Only cases asserting a later branch opt in; authority refusal cases keep
    // their original untouched prerequisites and zero-entry observations.
    prerequisites = withPrerequisites ? createOwnedPrerequisiteState({ repoRoot }) : null;
    const effectiveRunId = runId ?? batch?.runId ?? null;
    const effectiveRegistrySha256 = registrySha256 ?? batch?.registrySha256 ?? null;
    const args = [
      preflightPath,
      `--evidence-root=${evidenceRoot}`,
      ...(effectiveRunId ? [`--run-id=${effectiveRunId}`] : []),
      ...(effectiveRegistrySha256 ? [`--registry-sha256=${effectiveRegistrySha256}`] : []),
      ...extraArgs,
      ...(startupTimeoutMs !== 180_000 ? [`--startup-timeout-ms=${startupTimeoutMs}`] : []),
    ];
    const environment = {
      ...process.env,
      ...prerequisites?.environment,
      NAVIA_B6_RUN_ID: effectiveRunId ?? "",
      NAVIA_B6_REGISTRY_SHA256: effectiveRegistrySha256 ?? "",
      NAVIA_B5_TEST_SCRATCH_ADAPTERS: scratchAdaptersPath ?? "",
      NAVIA_B5_TEST_NO_RUNTIME: (noRuntime ?? !withPrerequisites) ? "1" : "0",
      NAVIA_B5_TEST_RUNTIME_COMMAND: "",
      NAVIA_B5_TEST_RUNTIME_ARGS: "",
      ...((benignRuntime || (noRuntime === null && withPrerequisites)) ? {
        NAVIA_B5_TEST_RUNTIME_COMMAND: process.execPath,
        NAVIA_B5_TEST_RUNTIME_ARGS: JSON.stringify(["-e", BENIGN_RUNTIME_CHILD_PROGRAM]),
      } : {}),
      NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
      ...(metadataBaseUrl ? { NAVIA_B5_TEST_METADATA_BASE_URL: metadataBaseUrl } : {}),
      ...(cleanupFault ? { NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT: "1" } : {}),
      ...extraEnvironment,
    };
    if (browserTransport === "windows" && !environment.NAVIA_BROWSER_EXECUTABLE) {
      environment.NAVIA_BROWSER_EXECUTABLE = "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe";
    }
    if (browserTransport === "linux") {
      delete environment.NAVIA_BROWSER_EXECUTABLE;
    }
    const browserAuthority = resolveBrowserTransportAuthority({ environment, platform: "linux" });
    if (!environment[BROWSER_AUTHORITY_ENV] && browserAuthority.ok) {
      environment[BROWSER_AUTHORITY_ENV] = serializeBrowserTransportAuthority(browserAuthority.authority);
    }
    const effectiveBatchRoot = batchRoot ?? batch?.root ?? null;
    if (effectiveBatchRoot) {
      environment.NAVIA_B6_BROWSER_SCRATCH = effectiveBatchRoot;
      environment.NAVIA_B6_BROWSER_SCRATCH_DIGEST = batch.pathDigest;
      environment.NAVIA_B6_BROWSER_SCRATCH_CHILD = childId;
    } else {
      delete environment.NAVIA_B6_BROWSER_SCRATCH;
      delete environment.NAVIA_B6_BROWSER_SCRATCH_DIGEST;
      delete environment.NAVIA_B6_BROWSER_SCRATCH_CHILD;
    }
    const child = spawn(process.execPath, args, {
      cwd: repoRoot,
      env: environment,
      stdio: ["ignore", "pipe", "pipe"],
    });
    observation = observeFixtureChild(child);
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += String(chunk); });
    child.stderr.on("data", (chunk) => { stderr += String(chunk); });
    const { exitCode } = await observation.completion;
    let receipt = null;
    try {
      receipt = JSON.parse(fs.readFileSync(
        path.join(evidenceRoot, "production-preflight-receipt.json"),
        "utf8",
      ));
    } catch { /* the receipt is absent */ }
    const boundaries = receipt?.boundaries ?? null;
    const entered = boundaries
      ? PREFLIGHT_BOUNDARIES.filter((key) => Number(boundaries[key]) > 0)
      : [];
    returning = true;
    return {
      exitCode,
      receipt,
      boundaries,
      entered,
      stdout,
      stderr,
      ownedRoot: root,
      evidenceRoot,
    };
  } finally {
    await observation?.stop();
    if (prerequisites) fs.rmSync(prerequisites.root, { recursive: true, force: true });
    if (!returning && ownedRoot === null) fs.rmSync(root, { recursive: true, force: true });
  }
}
