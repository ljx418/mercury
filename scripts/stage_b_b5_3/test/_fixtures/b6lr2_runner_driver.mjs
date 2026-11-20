// The GC-B6L-R2 runner driver.
//
// It drives the REAL runner (`run_one_bvid.mjs`) against the SHARED Runtime
// double with an OFFICIAL browser scratch BATCH that carries ONE source
// child for the driven source.
//
// The batch is real, the child is real, the binding is real and the removal
// in the runner's finally path is real. Only the Windows ACL boundary is
// doubled, so the case never contacts the Windows host.
//
// No Chrome, no Provider, no download and no real Runtime media task.

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  browserScratchChildId,
  createBrowserScratchBatch,
  readScratchState,
} from "../../lib/browser_scratch.mjs";
import { consumeAuthorization } from "../../lib/authorization.mjs";
import {
  BROWSER_AUTHORITY_ENV,
  resolveBrowserTransportAuthority,
  serializeBrowserTransportAuthority,
} from "../../lib/browser_launch.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../../lib/registry.mjs";
import { makeTempRoot } from "../../lib/temp_roots.mjs";
import { runRunner, startDouble } from "./b6_runtime_double.mjs";
import { scratchAclFacts } from "./b6lr3_scratch_facts.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const harnessDir = path.resolve(here, "..", "..");
const repoRoot = path.resolve(harnessDir, "../..");
const runnerPath = path.join(harnessDir, "run_one_bvid.mjs");
const scratchAdaptersPath = path.join(here, "b6lr2_scratch_adapters.mjs");

const RUN_ID = "b6lr2-run";
const ORDER = "1";
const BVID = FROZEN_SIX[0].bvid;
const TASK_ID = `media_task_${"e".repeat(32)}`;
const SOURCE_IDENTITY = `portal:bilibili:${BVID}:41828944992:p1`;

/**
 * Drive the REAL runner with an OFFICIAL browser scratch child.
 *
 * @returns the completion, the machine receipt, the evidence directory and
 *   the child root of the batch.
 */
export async function driveRunner({
  scratchCleanupFault = false,
  order = ORDER,
  bvid = BVID,
} = {}) {
  const evidenceRoot = makeTempRoot("navia-b6lr2-evidence-");
  const stageRoot = makeTempRoot("navia-b6lr2-stage-");
  const mediaTaskRoot = makeTempRoot("navia-b6lr2-media-");
  const privateRootDirectory = makeTempRoot("navia-b6lr2-private-");
  const batchBase = makeTempRoot("navia-b6lr2-batch-");

  // The OFFICIAL batch: six predeclared source children and one preflight
  // child. The batch of THIS case carries the child of the driven source.
  const created = createBrowserScratchBatch({
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    sources: FROZEN_SIX.map((entry) => ({ order: String(entry.order), bvid: entry.bvid })),
    baseRoot: batchBase,
    platform: "linux",
    mountDetector: () => true,
    toWindowsPath: (value) => `C:/navia${String(value).replace(/^\/tmp/, "")}`,
    applyAcl: () => true,
    inspectAcl: () => scratchAclFacts(),
  });
  if (!created.ok) {
    throw new Error(`the browser scratch batch could not be created: ${created.codes.join(",")}`);
  }
  const batch = created.batch;
  const childId = browserScratchChildId({ kind: "source", order, bvid });
  const scratchChildRoot = path.join(batch.root, childId);

  const dbPath = path.join(mediaTaskRoot, "runtime.sqlite3");
  fs.writeFileSync(dbPath, "");
  const sql = [
    "CREATE TABLE media_source_authority(task_id TEXT, source_identity TEXT, state TEXT, consent_policy_id TEXT, updated_at TEXT);",
    `INSERT INTO media_source_authority VALUES('${TASK_ID}', '${SOURCE_IDENTITY}', 'active', 'bilibili-media-consent/v1', '2026-10-25T00:00:00Z');`,
    "CREATE TABLE media_tasks(task_id TEXT, state TEXT, revision INTEGER);",
    `INSERT INTO media_tasks VALUES('${TASK_ID}', 'ready', 7);`,
  ].join(" ");
  const seeded = spawnSync("sqlite3", [dbPath, sql], { encoding: "utf8" });
  if (seeded.status !== 0) throw new Error(`sqlite3 failed: ${seeded.stderr}`);
  // The SYNTHETIC cookie file. No real Cookie material is read.
  const cookieFile = path.join(mediaTaskRoot, "synthetic-cookies.txt");
  fs.writeFileSync(
    cookieFile,
    ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
    { mode: 0o600 },
  );
  const { server, url } = await startDouble({ mediaTaskRoot, bvid, sourceIdentity: SOURCE_IDENTITY });
  const consumed = consumeAuthorization({
    stageRoot,
    authorizationId: `b6lr2-${Math.random().toString(36).slice(2)}`,
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    identities: FROZEN_SIX,
  });
  const grant = consumed.grants.find((item) => item.order === order);
  try {
    const browserEnvironment = {
      NAVIA_BROWSER_EXECUTABLE: "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
    };
    const browserAuthority = resolveBrowserTransportAuthority({
      environment: browserEnvironment,
      platform: "linux",
    }).authority;
    const runnerArgs = [
      `--order=${order}`,
      `--bvid=${bvid}`,
      `--run-id=${RUN_ID}`,
      `--evidence-root=${evidenceRoot}`,
      `--grant-id=${grant.grantId}`,
      `--authorization-digest=${consumed.digest}`,
    ];
    const completed = await runRunner(runnerArgs, {
      NAVIA_B5_STAGE_ROOT: stageRoot,
      NAVIA_B5_TEST_RUNTIME_URL: url,
      NAVIA_B5_TEST_DB_PATH: dbPath,
      NAVIA_B5_TEST_MEDIA_TASK_ROOT: mediaTaskRoot,
      NAVIA_B5_TEST_NO_BROWSER: "1",
      NAVIA_B6_PRIVATE_ROOT: privateRootDirectory,
      NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
      ...browserEnvironment,
      [BROWSER_AUTHORITY_ENV]: serializeBrowserTransportAuthority(browserAuthority),
      // The OFFICIAL browser scratch binding of THIS source.
      NAVIA_B6_BROWSER_SCRATCH: batch.root,
      NAVIA_B6_BROWSER_SCRATCH_DIGEST: batch.pathDigest,
      NAVIA_B6_BROWSER_SCRATCH_CHILD: childId,
      // The TEST-ONLY ACL boundary doubles.
      NAVIA_B5_TEST_SCRATCH_ADAPTERS: scratchAdaptersPath,
      ...(scratchCleanupFault ? { NAVIA_B5_TEST_SCRATCH_CLEANUP_FAULT: "1" } : {}),
    }, { runnerPath, repoRoot });
    const bvidDir = path.join(evidenceRoot, `bvid-${order}-${bvid}`);
    const receipt = fs.existsSync(path.join(bvidDir, "b5-source-receipt.json"))
      ? JSON.parse(fs.readFileSync(path.join(bvidDir, "b5-source-receipt.json"), "utf8"))
      : null;
    // The consumption state of the batch BEFORE the driver removes it: it is
    // the evidence that the source closeout reached `consumed`.
    const state = readScratchState({ batchRoot: batch.root });
    return {
      completed,
      receipt,
      evidenceRoot,
      bvidDir,
      batch,
      state,
      scratchChildRoot,
      batchBase,
    };
  } finally {
    server.close();
    fs.rmSync(batchBase, { recursive: true, force: true });
  }
}
