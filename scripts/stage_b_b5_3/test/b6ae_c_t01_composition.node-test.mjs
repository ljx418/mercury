// GC-B6AE-C (D0/T01): the original semantic bytes survive the display
// generation, for two, eight and twelve chapters.
//
// The proof drives the REAL owners: the portal fixture seeder writes the
// REAL cache entry, the REAL evidence catalog, the REAL V2.1 semantic
// generation and the REAL source consumption receipt; the REAL Runtime
// serves the REAL authenticated routes; the REAL display service produces
// the REAL generation; the PRODUCTION capture writes the frozen bundle.
//
// The DUTY: the original derivative (D), the evidence catalog (C), the
// provider receipt and the citations are UNCHANGED by the display
// generation.  The comparison re-reads every fact from the store and from
// the authenticated route AFTER the generation; it never compares a
// remembered dictionary with itself.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import { captureDisplayGeneration, readDisplayBundle } from "../lib/display_capture.mjs";
import { readRuntimeDerivedText } from "../lib/review_capture.mjs";
import { normalizeEvidenceText } from "../lib/review_bundle.mjs";
import {
  deriveDisplayIdempotencyKey,
  DISPLAY_BODY_LIMITS,
  fetchBounded,
  readDisplayWorkspace,
  readSemanticDerivative,
  runDisplayGeneration
} from "../lib/display_v2.mjs";
import { reviewProtocolForFamily } from "../lib/review_protocol_v2.mjs";
import { closeOwnedRuntime } from "./_fixtures/six_source_composition.mjs";
import { buildOperatorPythonEnvironment } from "./_fixtures/operator_python_environment.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const RUNTIME_ROOT = path.join(REPO_ROOT, "services/local-runtime");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");
const ACCEPTANCE_ROOT = path.join(CONTRACT_ROOT, "acceptance");
const SEEDER = path.join(HERE, "_fixtures", "seed_display_task.py");
const AUTHORED_RUNTIME = path.join(HERE, "_fixtures", "authored_display_runtime.py");
const TEST_EXTENSION_ID = "b".repeat(32);
const RUN_ID = "gc-b6b-20260101T000000Z";
const BVID = "BV11t8w6oEtP";

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    }).once("error", reject);
  });
}

async function waitForRuntime(port, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/v1/health`);
      if (response.ok) return;
    } catch { /* still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the runtime on port ${port} did not become healthy`);
}

function ownedEnvironment(root) {
  const dbPath = path.join(root, "runtime.sqlite3");
  fs.writeFileSync(dbPath, "");
  fs.chmodSync(dbPath, 0o600);
  const mediaTaskRoot = path.join(root, "media-tasks");
  const asrTaskRoot = path.join(root, "media-asr-tasks");
  const downloadCacheRoot = path.join(root, "media-downloads");
  const providerDb = path.join(root, "vision-provider.sqlite3");
  for (const directory of [mediaTaskRoot, asrTaskRoot, downloadCacheRoot]) {
    fs.mkdirSync(directory, { mode: 0o700, recursive: true });
  }
  return {
    NAVIA_DB_PATH: dbPath,
    NAVIA_MEDIA_TASK_ROOT: mediaTaskRoot,
    NAVIA_MEDIA_ASR_TASK_ROOT: asrTaskRoot,
    NAVIA_MEDIA_DOWNLOAD_CACHE_ROOT: downloadCacheRoot,
    NAVIA_VISION_PROVIDER_DB_PATH: providerDb,
    NAVIA_WP_B_VISION_PROVIDER_DB: providerDb,
    NAVIA_B6_AUTHORED_INPUT_FILE: path.join(mediaTaskRoot, "authored-input-facts.json"),
    NAVIA_LOCAL_FILES_EXTENSION_ID: TEST_EXTENSION_ID
  };
}

function preparedPython() {
  const candidates = [
    process.env.NAVIA_B5_TEST_RUNTIME_PYTHON,
    path.join(REPO_ROOT, "services/local-runtime/.venv/bin/python"),
    "/usr/bin/python3"
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

const RUNTIME_PYTHON = preparedPython();
assert.ok(RUNTIME_PYTHON, "the prepared runtime interpreter is required");


/**
 * Read the rows of the Runtime DATABASE with the sqlite3 client.
 *
 * The production facts of the task are read from the durable store of the
 * Runtime, never from a dictionary the test remembers.
 */
function databaseRows(databasePath, query) {
  const output = execFileSync("sqlite3", ["-json", databasePath, query], { encoding: "utf8" });
  const text = String(output || "").trim();
  return text ? JSON.parse(text) : [];
}

for (const chapterCount of [2, 8, 12]) {
  test(`the original semantic bytes survive the display generation (${chapterCount} chapters)`, async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), `navia-b6ae-c-t01-${chapterCount}-`));
    let runtime = null;
    t.after(() => closeOwnedRuntime(runtime, root));
    const environment = ownedEnvironment(root);
    const privateRoot = path.join(root, "private-bundles");
    fs.mkdirSync(privateRoot, { mode: 0o700, recursive: true });
    // 1. The portal fixture: the REAL cache entry, the REAL catalog, the
    //    REAL V2.1 generation and the REAL consumption receipt.
    const frameCount = Math.max(12, chapterCount * 3);
    const seededResult = spawnSync(RUNTIME_PYTHON, [
      SEEDER,
      `--bvid=${BVID}`,
      `--task-seed=${String(chapterCount).padStart(32, "0")}`,
      `--chapters=${chapterCount}`,
      `--frames=${frameCount}`
    ], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      env: buildOperatorPythonEnvironment({
        childEnvironment: { ...process.env, ...environment },
        runtimeImportRoot: RUNTIME_ROOT
      })
    });
    assert.equal(seededResult.status, 0, `the seeder must succeed: ${seededResult.stderr}`);
    const seeded = JSON.parse(String(seededResult.stdout).trim().split("\n").pop());
    const port = await freePort();
    runtime = spawn(RUNTIME_PYTHON, [AUTHORED_RUNTIME, String(port)], {
      cwd: RUNTIME_ROOT,
      env: buildOperatorPythonEnvironment({
        // The FINAL authored child environment.
        childEnvironment: { ...process.env, ...environment, PYTHONPATH: "." },
        runtimeImportRoot: RUNTIME_ROOT
      }),
      stdio: ["ignore", "pipe", "pipe"],
    });
    let runtimeStderr = "";
    runtime.stderr.on("data", (chunk) => { runtimeStderr += String(chunk); });
    // The cleanup WAITS for the actual close of the child before the roots
    // are removed: a SIGKILL followed by an immediate rm is not a proved
    // cleanup receipt.
    await waitForRuntime(port);


    // 2. The companion session and the authenticated routes.
    const sessionResponse = await fetch(`http://127.0.0.1:${port}/v1/companion/sessions`, {
      method: "POST",
      headers: { origin: `chrome-extension://${TEST_EXTENSION_ID}` }
    });
    assert.equal(sessionResponse.status, 201);
    const bearer = (await sessionResponse.json())?.data?.token;
    assert.ok(bearer, "the companion session must issue a bearer");
    const headers = {
      origin: `chrome-extension://${TEST_EXTENSION_ID}`,
      authorization: `Bearer ${bearer}`
    };

    // 3. The FIXTURE's own contract facts, validated BEFORE the proof uses
    //    them as the positive: the seeded chapter count, the clip duration,
    //    the catalog digest, the receipt digest and the citations.
    assert.equal(seeded.expectedChapterCount, chapterCount, "the fixture must seed the requested chapters");
    assert.equal(seeded.expectedDurationMs, frameCount * 100, "the clip duration must be the authored one");
    assert.ok(seeded.expectedCatalogSha256, "the fixture must publish a real catalog digest");
    assert.ok(seeded.expectedProviderReceiptSha256, "the fixture must publish a real receipt digest");
    assert.ok(seeded.expectedCitations.length >= 1, "the fixture must publish real citations");
    const semanticBefore = databaseRows(
      environment.NAVIA_DB_PATH,
      `SELECT relative_path, derivative_sha256 FROM media_semantic_objects WHERE task_id='${seeded.taskId}'`
    );
    assert.equal(semanticBefore.length, 1, "the fresh fixture has exactly one published semantic object");
    assert.equal(semanticBefore[0].relative_path, seeded.derivativeRelativePath);
    assert.equal(semanticBefore[0].derivative_sha256, seeded.derivativeSha256);
    const productEvidenceRoot = path.join(environment.NAVIA_MEDIA_TASK_ROOT, "product-evidence");
    assert.equal(path.isAbsolute(seeded.derivativeRelativePath), false);
    const seededDerivativePath = path.resolve(productEvidenceRoot, seeded.derivativeRelativePath);
    assert.ok(seededDerivativePath.startsWith(`${path.resolve(productEvidenceRoot)}${path.sep}`));
    const seededDerivativeBytes = fs.readFileSync(seededDerivativePath);
    const seededDerivative = JSON.parse(seededDerivativeBytes.toString("utf8"));
    assert.equal(seededDerivative.binding.evidenceCatalogSha256, seeded.expectedCatalogSha256);
    assert.equal(seededDerivative.binding.mediaDurationMs, seeded.expectedDurationMs);
    assert.equal(seededDerivative.chapters.length, chapterCount);
    assert.deepEqual(
      seededDerivative.chapters.map((chapter) => [chapter.startMs, chapter.endMs]),
      Array.from({ length: chapterCount }, (unused, index) => [
        index * (seeded.expectedDurationMs / chapterCount),
        (index + 1) * (seeded.expectedDurationMs / chapterCount)
      ]),
      "the chapter windows must cover the authored clip"
    );
    assert.deepEqual(
      seededDerivative.claims.map((claim) => claim.evidenceIds),
      seeded.expectedCitations
    );

    // 4. The REAL display generation over the REAL routes.
    const before = await readDisplayWorkspace({ runtimePort: port, headers, taskId: seeded.taskId }).catch((error) => {
      throw new Error(`${error.code ?? "workspace failed"}\n${runtimeStderr}`, { cause: error });
    });
    assert.equal(before.binding.taskRevision, seeded.taskRevision);
    assert.equal(before.binding.derivativeSha256, seeded.derivativeSha256);
    const generation = await runDisplayGeneration({
      runtimePort: port,
      headers,
      taskId: seeded.taskId,
      binding: before.binding,
      idempotencyKey: deriveDisplayIdempotencyKey({
        order: "1",
        bvid: BVID,
        taskId: seeded.taskId
      }),
      pollMilliseconds: 100,
      waitMilliseconds: 120_000
    });
    assert.equal(
      generation.ok,
      true,
      `the display generation must close: ${generation.failureCode} ${JSON.stringify(generation.operation)}\n${runtimeStderr.slice(-2000)}`
    );
    assert.equal(generation.manifest.chapters.length, chapterCount, "the manifest must carry the chapters");
    assert.equal(generation.manifest.frames.length, chapterCount, "the manifest must carry one frame per chapter");

    // 5. The PRODUCTION state, read AGAIN from the store and from the
    //    route AFTER the display generation.
    const after = await readDisplayWorkspace({
      runtimePort: port,
      headers,
      taskId: seeded.taskId,
      deadlineAt: Date.now() + 120_000
    });
    const afterDerivative = await readSemanticDerivative({
      runtimePort: port,
      headers,
      taskId: seeded.taskId,
      generationId: after.binding.semanticGenerationId,
      deadlineAt: Date.now() + 120_000
    });
    const afterClaims = JSON.parse(afterDerivative.bytes.toString("utf8")).claims;
    // The DURABLE production facts of the task, read from the DATABASE of
    // the Runtime: the published generation and the evidence catalog.
    const published = databaseRows(
      environment.NAVIA_DB_PATH,
      `SELECT relative_path, evidence_catalog_sha256, derivative_sha256, provider_receipt_sha256 `
      + `FROM media_semantic_objects WHERE task_id='${seeded.taskId}'`
    )[0];
    const catalog = databaseRows(
      environment.NAVIA_DB_PATH,
      `SELECT evidence_id, content_sha256, start_ms, end_ms FROM media_evidence_refs `
      + `WHERE task_id='${seeded.taskId}' ORDER BY start_ms, end_ms, evidence_id`
    );

    // 6. The DUTY: the derivative bytes, the catalog digest, the provider
    //    receipt and the citations are the FIXTURE's facts, unchanged.
    assert.equal(
      createHash("sha256").update(afterDerivative.bytes).digest("hex"),
      seeded.derivativeSha256,
      "the derivative bytes must be the published ones"
    );
    assert.deepEqual(afterDerivative.bytes, Buffer.from(seededDerivativeBytes), "the derivative bytes must be unchanged");
    assert.equal(after.binding.derivativeSha256, seeded.derivativeSha256);
    assert.equal(after.binding.evidenceCatalogSha256, seeded.expectedCatalogSha256, "the catalog digest must be the published one");
    assert.equal(after.binding.providerReceiptSha256, seeded.expectedProviderReceiptSha256, "the provider receipt digest must be the published one");
    assert.equal(published.provider_receipt_sha256, seeded.expectedProviderReceiptSha256, "the DURABLE receipt must be unchanged");
    assert.equal(published.evidence_catalog_sha256, seeded.expectedCatalogSha256, "the DURABLE catalog digest must be unchanged");
    assert.equal(published.derivative_sha256, seeded.derivativeSha256, "the DURABLE derivative must be unchanged");
    assert.equal(published.relative_path, semanticBefore[0].relative_path, "the published path must remain unchanged");
    assert.deepEqual(
      catalog.map((record) => record.evidence_id),
      seeded.expectedEvidenceIds,
      "the DURABLE catalog must be unchanged"
    );
    assert.deepEqual(
      afterClaims.map((claim) => claim.evidenceIds),
      seeded.expectedCitations,
      "the citations must be unchanged"
    );
    assert.deepEqual(afterClaims, seededDerivative.claims, "the claims must be unchanged");

    // 7. The PRODUCTION capture of the same generation still closes.
    const protocol = reviewProtocolForFamily({ family: "v2", contractRoot: ACCEPTANCE_ROOT });
    assert.equal(protocol.ok, true);
    const thumbnails = [];
    const evidenceRecords = after.semanticProjection.evidenceCatalog.map((record) => {
      const metadata = readRuntimeDerivedText(productEvidenceRoot, record.relativeArtifactRef, DISPLAY_BODY_LIMITS.derivative);
      assert.equal(typeof metadata?.text, "string", "the declared evidence ref must contain its full text");
      assert.equal(createHash("sha256").update(Buffer.from(normalizeEvidenceText(metadata.text), "utf8")).digest("hex"),
        record.contentSha256, "the full derived text must match the unchanged catalog commitment");
      return {
        evidenceId: record.evidenceId, taskId: record.taskId, kind: record.kind,
        timestampStartMs: record.timestampStartMs, timestampEndMs: record.timestampEndMs,
        contentSha256: record.contentSha256, text: metadata.text,
        thumbnailAvailable: Boolean(record.thumbnailAvailable)
      };
    });
    for (const record of after.semanticProjection.evidenceCatalog) {
      if (!record.thumbnailAvailable) continue;
      thumbnails.push({ evidenceId: record.evidenceId, bytes: await fetchBounded({
        url: `http://127.0.0.1:${port}/v1/media/tasks/${seeded.taskId}/evidence/${record.evidenceId}/thumbnail`,
        init: { headers }, maxBytes: DISPLAY_BODY_LIMITS.thumbnail,
        deadlineAt: Date.now() + 20_000
      }) });
    }
    const capture = await captureDisplayGeneration({
      source: {
        runId: RUN_ID,
        registrySha256: "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454",
        order: "1",
        bvid: BVID,
        taskId: after.binding.taskId,
        taskRevision: after.binding.taskRevision,
        sourceIdentity: after.binding.sourceIdentity,
        sourceBindingId: after.binding.sourceBindingId,
        dependencyGeneration: after.binding.dependencyGeneration,
        displayGenerationId: generation.operation.displayGenerationId
      },
      manifest: generation.manifest,
      frames: generation.frames,
      derivativeBytes: afterDerivative.bytes,
      semanticProjection: after.semanticProjection,
      evidence: evidenceRecords,
      thumbnails,
      operation: generation.operation,
      protocol: protocol.protocol,
      privateRootDirectory: privateRoot,
      preparedPythonPath: RUNTIME_PYTHON,
      contractRoot: CONTRACT_ROOT
    });
    assert.equal(capture.ok, true, JSON.stringify(capture.detail ?? capture.receipt?.closure));
    const reread = readDisplayBundle({ directory: path.join(privateRoot, `display-1-${BVID}`),
      preparedPythonPath: RUNTIME_PYTHON, contractRoot: CONTRACT_ROOT });
    assert.equal(reread.ok, true, String(reread.detail));
    assert.equal(reread.receipt.status, "captured");
    assert.equal(reread.counts.displayFrames, chapterCount);
  });
}
