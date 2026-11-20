// GC-B6AE-C: the SMALL REAL vertical slice.
//
//   sealed owned roots
//    -> the REAL Runtime (uvicorn) with the REAL companion session
//    -> the REAL authenticated display routes
//    -> the PRODUCTION capture (the complete frozen bundle)
//    -> the COMPLETE re-read of the written bundle
//    -> the REAL machine row and the REAL stage ledger
//    -> the REAL publisher CLI
//    -> the REAL refusals of a tampered bundle
//
// Every root is EXPLICIT and OWNED: the database, the media task root, the
// ASR task root, the download cache root and the Provider database of this
// run are fresh directories.  The default roots and the historical data are
// never read and never written.
//
// The source of the slice is the FROZEN registry order 1.  The publisher
// reads the frozen order, so a slice that used another identity would never
// be consumed: the bundle would be written for a source that the publisher
// never looks at.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { closeOwnedRuntime } from "./_fixtures/six_source_composition.mjs";

import { captureDisplayGeneration, readDisplayBundle, readDisplayReviewBundle,
  evidenceCatalogDigest } from "../lib/display_capture.mjs";
import { crc32, decodePngRgb24 } from "../lib/png_reader.mjs";
import { isStrictPng, normalizeEvidenceText } from "../lib/review_bundle.mjs";
import { readRuntimeDerivedText } from "../lib/review_capture.mjs";
import { validateV21Artifact } from "../lib/v21_artifact.mjs";
import { validateFrozenDocument, V2_SCHEMA_IDS } from "../lib/schema_validator.mjs";
import { productSeekTargetDigests } from "../lib/product_seek.mjs";
import {
  DISPLAY_BODY_LIMITS,
  DISPLAY_SCHEMA_VERSIONS,
  canonicalBytes,
  bundleSha256,
  deriveDisplayIdempotencyKey,
  fetchBounded,
  readDisplayJournal,
  readDisplayWorkspace,
  readSemanticDerivative,
  reviewBindingSha256,
  runDisplayGeneration,
} from "../lib/display_v2.mjs";
import { reviewProtocolForFamily } from "../lib/review_protocol_v2.mjs";
import { syntheticLock } from "./_fixtures/b6hr_public_evidence.mjs";
import { buildValidatedReviewPrecommitV2 } from "../lib/review_protocol_v2.mjs";
import {
  computeContractIdentities,
  newTaskNamespace,
  writeDisplayLedger,
  writeSingleSourceEvidence,
} from "./_fixtures/seed_machine_row.mjs";
import {
  CANDIDATE_DEPENDENCY_ENV,
  resolveCandidateDependencies,
  writeCandidateDependencyFile,
} from "../lib/candidate_dependencies.mjs";
import { redactAbsolutePaths } from "../lib/privacy.mjs";
import { harnessFetch } from "../lib/http_client.mjs";
import { buildOperatorPythonEnvironment } from "./_fixtures/operator_python_environment.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const RUNTIME_ROOT = path.join(REPO_ROOT, "services/local-runtime");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");
const ACCEPTANCE_ROOT = path.join(CONTRACT_ROOT, "acceptance");
const SEEDER = path.join(HERE, "_fixtures", "seed_display_task.py");
const PUBLISHER = path.join(HERE, "..", "publish_public_evidence.mjs");
const TEST_EXTENSION_ID = "b".repeat(32);
const RUN_ID = "gc-b6b-20260101T000000Z";
//: The FROZEN registry order 1.  The slice never invents a source.
const ORDER = "1";
const BVID = "BV11t8w6oEtP";
//: The OTHER FROZEN sources.  They are NOT attempted and they have no row.
const OTHER_SOURCES = Object.freeze([
  { order: "2", bvid: "BV1QcYx6VEAj" },
  { order: "3", bvid: "BV1v58B6GEan" },
  { order: "4", bvid: "BV1M5tJ6kEvw" },
  { order: "5", bvid: "BV1HTbi6LERi" },
  { order: "6", bvid: "BV1qM9fB8Eb2" },
]);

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
      const response = await harnessFetch(`http://127.0.0.1:${port}/v1/health`);
      if (response.ok) return;
    } catch { /* still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the runtime on port ${port} did not become healthy`);
}

function makeOwnedRoot(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

/** The five OWNED roots of this run. */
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
    NAVIA_LOCAL_FILES_EXTENSION_ID: TEST_EXTENSION_ID,
    NAVIA_B6_AUTHORED_INPUT_FILE: path.join(mediaTaskRoot, "authored-input-facts.json"),
    // The prepared dependency resolution never reads the DEFAULT Provider
    // database of the machine: it reads THIS run's own database.
    NAVIA_WP_B_VISION_PROVIDER_DB: providerDb
  };
}

/** Read a response body exactly once. */
async function readJson(response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function preparedPython() {
  const candidates = [
    process.env.NAVIA_B5_TEST_RUNTIME_PYTHON,
    path.join(REPO_ROOT, "services/local-runtime/.venv/bin/python"),
    "/usr/bin/python3"
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

/** The Runtime interpreter: the DECLARED environment of the product. */
const RUNTIME_PYTHON = preparedPython();
assert.ok(RUNTIME_PYTHON, "the prepared runtime interpreter is required");

/**
 * The attempt log of ONE attempt.
 *
 * Every attempt writes its OWN log and its OWN raw exit receipt, so an
 * earlier attempt is never overwritten by a later one.  The log is REDACTED
 * before it is written: an absolute path never enters a retained file.
 *
 * The logs live in a PRIVATE root OUTSIDE the repository: the publisher
 * writes absolute paths into its diagnostics, and a retained log must never
 * enter the public evidence tree.  Every RUN gets its OWN directory, so a
 * later run never overwrites the bytes of an earlier one.
 */
function attemptLogger() {
  const configured = process.env.NAVIA_B6AE_C_ATTEMPT_LOG_ROOT ?? null;
  const base = configured
    ? path.resolve(configured)
    : path.join(os.tmpdir(), "navia-b6ae-c-attempts");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "Z");
  const root = path.join(base, `${stamp}-${process.pid}`);
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  const attempts = [];
  return {
    root,
    attempts,
    write(name, { command, exitCode, signal, stdout, stderr }) {
      const safeStdout = redactAbsolutePaths(String(stdout ?? ""));
      const safeStderr = redactAbsolutePaths(String(stderr ?? ""));
      const logPath = path.join(root, `${name}.log`);
      fs.writeFileSync(
        logPath,
        `# command: ${command}\n# exit: ${exitCode}${signal ? ` signal ${signal}` : ""}\n`
        + `--- stdout ---\n${safeStdout}\n--- stderr ---\n${safeStderr}\n`,
        { mode: 0o600 }
      );
      const receipt = {
        attempt: name,
        command,
        exitCode: exitCode ?? null,
        signal: signal ?? null,
        stdoutByteLength: Buffer.byteLength(safeStdout, "utf8"),
        stderrByteLength: Buffer.byteLength(safeStderr, "utf8"),
        logFile: path.basename(logPath),
        retained: Boolean(configured)
      };
      fs.writeFileSync(
        path.join(root, `${name}.exit.json`),
        `${JSON.stringify(receipt, null, 2)}\n`,
        { mode: 0o600 }
      );
      attempts.push(receipt);
      return receipt;
    }
  };
}

test("the real route -> capture -> complete re-read -> publisher slice", async (t) => {
  const root = makeOwnedRoot("navia-b6ae-c-slice-");
  let runtime = null;
  t.after(() => closeOwnedRuntime(runtime, root));
  const environment = ownedEnvironment(root);
  const privateRoot = path.join(root, "private-bundles");
  fs.mkdirSync(privateRoot, { mode: 0o700, recursive: true });
  const evidenceRoot = path.join(root, "evidence");
  fs.mkdirSync(evidenceRoot, { mode: 0o700, recursive: true });
  const outputRoot = path.join(root, "public");
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700, recursive: true });
  const logger = attemptLogger();

  // 1. The REAL seeded task: a real catalog, a real semantic generation and
  //    a real source consumption receipt, under the FROZEN order 1 identity.
  const seededResult = spawnSync(
    RUNTIME_PYTHON,
    [SEEDER],
    {
      cwd: REPO_ROOT,
      encoding: "utf8",
      env: buildOperatorPythonEnvironment({
        childEnvironment: { ...process.env, ...environment },
        runtimeImportRoot: RUNTIME_ROOT
      })
    }
  );
  logger.write("01-seed", {
    command: `python ${SEEDER}`,
    exitCode: seededResult.status,
    signal: seededResult.signal,
    stdout: seededResult.stdout,
    stderr: seededResult.stderr
  });
  assert.equal(seededResult.status, 0, `the seeder must succeed: ${seededResult.stderr}`);
  const seeded = JSON.parse(String(seededResult.stdout).trim().split("\n").pop());
  assert.equal(seeded.bvid, BVID, "the seeder must seed the FROZEN order 1 identity");
  const taskId = seeded.taskId;
  const port = await freePort();
    const runtimeEnvironment = {
      ...process.env,
      ...environment,
      PYTHONPATH: ".",
      // The ONE environment owner: the verified guard root and the explicit
      // Runtime import root, or nothing at all when no operator authority is
      // bound.
    };

  runtime = spawn(RUNTIME_PYTHON, [path.join(HERE, "_fixtures/authored_display_runtime.py"), String(port)], {
    cwd: RUNTIME_ROOT,
    env: buildOperatorPythonEnvironment({
      // The FINAL authored child environment.
      childEnvironment: runtimeEnvironment,
      runtimeImportRoot: RUNTIME_ROOT
    }),
    stdio: ["ignore", "pipe", "pipe"],
  });
  let runtimeStderr = "";
  runtime.stderr.on("data", (chunk) => { runtimeStderr += String(chunk); });

  await waitForRuntime(port);


  // 2. The REAL companion session: the AUTHENTICATION the product needs.
  const sessionResponse = await harnessFetch(`http://127.0.0.1:${port}/v1/companion/sessions`, {
    method: "POST",
    headers: { origin: `chrome-extension://${TEST_EXTENSION_ID}` }
  });
  assert.equal(sessionResponse.status, 201);
  const bearer = (await readJson(sessionResponse))?.data?.token;
  assert.ok(bearer, "the companion session must issue a bearer");
  const headers = {
    origin: `chrome-extension://${TEST_EXTENSION_ID}`,
    authorization: `Bearer ${bearer}`
  };

  // 3. The REAL authenticated workspace through the PRODUCTION bounded
  //    transport: the binding and the projection.
  const workspace = await readDisplayWorkspace({
    runtimePort: port,
    headers,
    taskId,
    deadlineAt: Date.now() + 120_000
  });
  assert.ok(workspace?.binding, "the workspace must carry the authoritative binding");
  assert.equal(workspace.binding.sourceIdentity, seeded.sourceIdentity);
  assert.equal(workspace.binding.taskRevision, seeded.taskRevision);
  const semanticProjection = workspace.semanticProjection;
  assert.ok(semanticProjection, "the workspace must carry the semantic projection");
  assert.equal(semanticProjection.schemaVersion, "navia-semantic-projection/v1");

  // 4. The REAL display generation through the PRODUCTION owner: ONE POST,
  //    the bounded poll, the manifest and the frames.
  const generation = await runDisplayGeneration({
    runtimePort: port,
    headers,
    taskId,
    binding: workspace.binding,
    idempotencyKey: deriveDisplayIdempotencyKey({
      order: ORDER,
      bvid: BVID,
      taskId
    }),
    pollMilliseconds: 100,
    waitMilliseconds: 120_000
  });
  assert.equal(
    generation.ok,
    true,
    `the display operation must commit: ${generation.failureCode} ${JSON.stringify(generation.operation)}\n${runtimeStderr.slice(-3000)}`
  );
  const operation = generation.operation;
  const operationId = operation.operationId;
  const manifest = generation.manifest;
  const frames = generation.frames;
  const generationId = operation.displayGenerationId;
  assert.equal(manifest.schemaVersion, "navia-display-manifest/v1");
  assert.ok(manifest.frames.length >= 2, "the manifest must carry the frames");

  // 5. The REAL derivative bytes through the PRODUCTION transport.
  const derivative = await readSemanticDerivative({
    runtimePort: port,
    headers,
    taskId,
    generationId: workspace.binding.semanticGenerationId,
    deadlineAt: Date.now() + 120_000
  });
  const derivativeBytes = derivative.bytes;
  assert.equal(
    createHash("sha256").update(derivativeBytes).digest("hex"),
    workspace.binding.derivativeSha256
  );

  // 6. The REAL thumbnails of the catalog.
  const thumbnails = [];
  for (const record of semanticProjection.evidenceCatalog) {
    if (!record.thumbnailAvailable) continue;
    const bytes = await fetchBounded({
      url: `http://127.0.0.1:${port}/v1/media/tasks/${encodeURIComponent(taskId)}/evidence/${encodeURIComponent(record.evidenceId)}/thumbnail`,
      init: { headers },
      deadlineAt: Date.now() + 120_000,
      maxBytes: DISPLAY_BODY_LIMITS.thumbnail
    });
    thumbnails.push({ evidenceId: record.evidenceId, bytes });
  }
  assert.ok(thumbnails.length >= 1, "the catalog must carry a thumbnail");

  // 7. The PRODUCTION capture: the complete frozen bundle.
  // Use the same declared-artifact consumption as the production runner.
  // Workspace excerpts are not the immutable full evidence text.
  const evidenceRecords = semanticProjection.evidenceCatalog.map((record) => {
    const metadata = readRuntimeDerivedText(
      path.join(environment.NAVIA_MEDIA_TASK_ROOT, "product-evidence"),
      record.relativeArtifactRef,
      DISPLAY_BODY_LIMITS.derivative
    );
    assert.equal(typeof metadata?.text, "string", "declared derived evidence must contain full text");
    assert.equal(
      createHash("sha256").update(Buffer.from(normalizeEvidenceText(metadata.text), "utf8")).digest("hex"),
      record.contentSha256,
      "full evidence text must match the unchanged catalog commitment"
    );
    return {
      evidenceId: record.evidenceId, taskId: record.taskId, kind: record.kind,
      timestampStartMs: record.timestampStartMs, timestampEndMs: record.timestampEndMs,
      contentSha256: record.contentSha256, text: metadata.text,
      thumbnailAvailable: Boolean(record.thumbnailAvailable)
    };
  });
  const protocol = reviewProtocolForFamily({
    family: "v2",
    contractRoot: ACCEPTANCE_ROOT
  });
  assert.equal(protocol.ok, true, "the sealed v2 protocol must load");
  const capture = await captureDisplayGeneration({
    source: {
      runId: RUN_ID,
      registrySha256: "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454",
      order: ORDER,
      bvid: BVID,
      taskId: workspace.binding.taskId,
      taskRevision: workspace.binding.taskRevision,
      sourceIdentity: workspace.binding.sourceIdentity,
      sourceBindingId: workspace.binding.sourceBindingId,
      dependencyGeneration: workspace.binding.dependencyGeneration,
      displayGenerationId: generationId
    },
    manifest,
    frames,
    derivativeBytes,
    semanticProjection,
    evidence: evidenceRecords,
    thumbnails,
    operation,
    protocol: protocol.protocol,
    privateRootDirectory: privateRoot,
    preparedPythonPath: preparedPython(),
    contractRoot: CONTRACT_ROOT
  });
  assert.equal(capture.ok, true, JSON.stringify(capture.receipt?.closure ?? capture.detail));
  assert.equal(capture.receipt.status, "captured");

  // 8. The COMPLETE re-read of the written bundle.
  const bundleDirectory = path.join(privateRoot, `display-${ORDER}-${BVID}`);
  const reread = readDisplayBundle({ directory: bundleDirectory,
    preparedPythonPath: RUNTIME_PYTHON, contractRoot: CONTRACT_ROOT });
  assert.equal(reread.ok, true, String(reread.detail));
  assert.equal(reread.receipt.status, "captured");
  assert.equal(reread.counts.displayFrames, manifest.frames.length);
  assert.equal(reread.digests.bundleSha256, capture.bundle.bundleSha256);
  // The bundle names the FROZEN source and the REAL generation.
  assert.equal(reread.bundle.source.runId, RUN_ID);
  assert.equal(reread.bundle.source.order, ORDER);
  assert.equal(reread.bundle.source.bvid, BVID);
  assert.equal(reread.bundle.reviewBinding.displayGenerationId, generationId);
  assert.equal(reread.bundle.reviewBinding.binding.taskId, taskId);
  // The thirteen members of the frozen bundle are all present.
  for (const member of [
    "artifact.json", "source.json", "semantic-projection.json", "evidence.jsonl",
    "display-manifest.json", "display-operation.json", "seek-map.json",
    "capture-manifest.json", "review-binding.json", "capture-receipt.json",
    "PRIVATE_MANIFEST.sha256"
  ]) {
    assert.ok(fs.existsSync(path.join(bundleDirectory, member)), member);
  }

  // 9. The DURABLE journal of the real operation.  It is the ONLY source
  //    of the display events: the ledger is projected from it.
  const journal = readDisplayJournal({
    privateRoot: path.join(environment.NAVIA_MEDIA_TASK_ROOT, "product-evidence"),
    taskId,
    operationId
  });
  assert.equal(journal.state, "valid", `the durable display journal must be valid: ${journal.reason}`);

  // 10. The Runtime is stopped BEFORE the cleanup receipt is written: the
  //     receipt may only state what has already happened.
  runtime.kill("SIGTERM");
  const runtimeExit = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ code: null, signal: "SIGKILL" }), 10_000);
    runtime.once("exit", (code, signal) => { clearTimeout(timer); resolve({ code, signal }); });
  });
  assert.ok(runtimeExit.code !== null || runtimeExit.signal, "the Runtime must stop");

  // 11. The REAL stage ledger: the v3 display records of the real journal.
  const ledgerRecords = writeDisplayLedger({
    stageRoot,
    runId: RUN_ID,
    order: ORDER,
    operationId,
    journal
  });
  assert.ok(ledgerRecords.length >= 2, "the ledger must carry the real display events");
  const journalActions = { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 };
  for (const row of journal.rows) journalActions[row.event] += Number(row.count);

  // 12. The REAL machine row of the attempted source.
  const contractInputs = computeContractIdentities(REPO_ROOT);
  const taskNamespace = newTaskNamespace();
  const startedAtUtc = "2026-01-01T00:00:00.000Z";
  const finishedAtUtc = "2026-01-01T00:01:00.000Z";
  writeSingleSourceEvidence({
    evidenceRoot,
    runId: RUN_ID,
    order: ORDER,
    bvid: BVID,
    taskId,
    taskNamespace,
    taskRevision: workspace.binding.taskRevision,
    sourceIdentity: workspace.binding.sourceIdentity,
    dependencyGeneration: workspace.binding.dependencyGeneration,
    contractInputs,
    startedAtUtc,
    finishedAtUtc,
    operationId,
    displayGenerationId: generationId,
    semanticGenerationId: workspace.binding.semanticGenerationId,
  });

  // 13. The SEALED prepared dependency object of this candidate: the
  //     publisher consumes it and never resolves the working tree again.
  const preparedDependencyFile = path.join(root, "candidate-dependencies.json");
  const prepared = resolveCandidateDependencies({
    repositoryRoot: REPO_ROOT,
    environment: {
      ...process.env,
      ...environment,
      [CANDIDATE_DEPENDENCY_ENV.RUNTIME_PYTHON]: RUNTIME_PYTHON
    },
    ownedRoot: root
  });
  writeCandidateDependencyFile(preparedDependencyFile, prepared);
  const publisherEnvironment = {
    ...process.env,
    ...environment,
    NAVIA_B6_CANDIDATE_DEPENDENCIES: preparedDependencyFile
  };

  // 14. The lock and the precommit of this slice.
  const lock = syntheticLock();
  lock.runId = RUN_ID;
  lock.displayMode = "v2";
  // The REAL identities of the declared runtime-loaded contracts: the rows
  // and the lock carry the SAME identities, so the binding between them is
  // exercised for real.
  lock.executionClosure.contractInputs = contractInputs;
  lock.executionClosure.fileCount = contractInputs.length;
  fs.writeFileSync(
    path.join(evidenceRoot, "00-candidate-lock.json"),
    `${JSON.stringify(lock, null, 2)}\n`,
    { mode: 0o600 }
  );
  // The v2 candidate carries the v2 PRECOMMIT: the sealed v2 rubric and
  // prompt of the frozen acceptance package.  The v1 precommit is never
  // relabelled as a v2 one.
  const reviewOrder = ["1", "2", "3", "4", "5", "6"];
  const precommitBuilt = buildValidatedReviewPrecommitV2({
    runId: RUN_ID,
    registryOrder: reviewOrder,
    reviewOrder,
    firstSessionId: "b6ae-c-first-session",
    secondSessionId: "b6ae-c-second-session",
    secondPassSentinelPosition: 4,
    contractRoot: ACCEPTANCE_ROOT
  });
  assert.equal(precommitBuilt.ok, true, `the v2 precommit must be valid: ${precommitBuilt.codes.join(",")}`);
  fs.writeFileSync(
    path.join(evidenceRoot, "00-review-precommit.json"),
    `${JSON.stringify(precommitBuilt.precommit, null, 2)}\n`,
    { mode: 0o600 }
  );
  fs.writeFileSync(
    path.join(evidenceRoot, "sequencer-summary.json"),
    `${JSON.stringify({
      schemaVersion: "v3-5.10-b5-3-sequencer/v1",
      runId: RUN_ID,
      startedAtUtc: "2026-01-01T00:00:00.000Z",
      finishedAtUtc: "2026-01-01T00:01:00.000Z",
      stopped: false,
      stopReason: null,
      bvids: [],
      verdict: { positive: false, counts: {}, threshold: {}, failures: [] }
    }, null, 2)}\n`,
    { mode: 0o600 }
  );

  const runPublisher = (name, output, privateRootArgument = privateRoot) => {
    const result = spawnSync(
      process.execPath,
      [
        PUBLISHER,
        `--run-id=${RUN_ID}`,
        `--evidence-root=${evidenceRoot}`,
        `--private-root=${privateRootArgument}`,
        `--output-root=${output}`,
        `--stage-root=${stageRoot}`
      ],
      { cwd: REPO_ROOT, encoding: "utf8", env: publisherEnvironment }
    );
    const receipt = logger.write(name, {
      command: `node publish_public_evidence.mjs --run-id=${RUN_ID} --output-root=${output}`,
      exitCode: result.status,
      signal: result.signal,
      stdout: result.stdout,
      stderr: result.stderr
    });
    return { ...result, receipt };
  };

  // 15. The REAL publisher CLI: it re-reads the bundle and publishes.
  const published = runPublisher("02-publisher-positive", outputRoot);
  assert.equal(published.status, 0, `the publisher must succeed: ${published.stdout}\n${published.stderr}`);
  const projectionPath = path.join(outputRoot, "08-display-projection.json");
  assert.ok(fs.existsSync(projectionPath), "the publisher must emit the display projection");
  const projection = JSON.parse(fs.readFileSync(projectionPath, "utf8"));
  assert.equal(projection.schemaVersion, DISPLAY_SCHEMA_VERSIONS.publicProjection);
  assert.equal(projection.sources.length, 6);

  // 15a. The captured source IS the captured one, and its facts are the
  //      facts of THIS capture.
  const capturedRow = projection.sources.find((source) => source.order === ORDER);
  assert.ok(capturedRow, "the projection must carry the six rows");
  assert.equal(capturedRow.bvid, BVID);
  assert.equal(capturedRow.attempted, true);
  assert.equal(capturedRow.displayState, "captured");
  assert.equal(capturedRow.failureCode, null);
  assert.equal(capturedRow.cleanupState, "complete");
  assert.deepEqual(capturedRow.counts, capture.receipt.counts);
  assert.deepEqual(capturedRow.digests, capture.receipt.digests);
  assert.deepEqual(capturedRow.closure, capture.receipt.closure);
  assert.deepEqual(capturedRow.displayActions, journalActions);
  assert.equal(projection.summary.attempted, 1);
  assert.equal(projection.summary.captured, 1);
  assert.equal(projection.summary.notAttempted, 5);
  assert.equal(projection.summary.blocked, 1);
  assert.equal(projection.machineGatePositive, false);

  // 15b. The other five sources are honestly NOT attempted.
  for (const other of OTHER_SOURCES) {
    const row = projection.sources.find((source) => source.order === other.order);
    assert.ok(row, `the projection must carry the row of the order ${other.order}`);
    assert.equal(row.bvid, other.bvid);
    assert.equal(row.attempted, false);
    assert.equal(row.disposition, "not_attempted");
    assert.equal(row.displayState, "not_attempted");
    assert.equal(row.failureCode, null);
    assert.equal(row.cleanupState, "not_started");
    assert.equal(row.counts, null);
    assert.equal(row.digests, null);
    assert.equal(row.closure, null);
    assert.deepEqual(row.displayActions, { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 });
    assert.ok(
      !fs.existsSync(path.join(evidenceRoot, `bvid-${other.order}-${other.bvid}`)),
      `the order ${other.order} was not attempted and has no evidence directory`
    );
  }

  // 16. The NEGATIVE: a bundle whose BYTES were changed is not the evidence
  //     of this source any more.  The publisher must refuse.
  //
  //     The tampered bundle lives in its OWN private root: the publisher is
  //     pointed at that root, so the positive bundle of the run is never
  //     touched.
  const negativeARoot = path.join(root, "negative-a-private");
  const negativeABundle = path.join(negativeARoot, `display-${ORDER}-${BVID}`);
  fs.mkdirSync(negativeARoot, { mode: 0o700, recursive: true });
  fs.cpSync(bundleDirectory, negativeABundle, { recursive: true });
  const receiptPath = path.join(negativeABundle, "capture-receipt.json");
  const receiptBytes = fs.readFileSync(receiptPath);
  fs.writeFileSync(receiptPath, Buffer.concat([receiptBytes, Buffer.from(" ")]));
  const negativeAOutput = path.join(root, "public-negative-a");
  const refusedA = runPublisher("03-publisher-negative-bytes", negativeAOutput, negativeARoot);
  assert.notEqual(refusedA.status, 0, "a drifted display bundle must be refused");
  assert.ok(
    /display bundle of source 1 exists and cannot be re-read/i.test(
      `${refusedA.stdout}\n${refusedA.stderr}`
    ),
    `the refusal must name the corrupted bundle: ${refusedA.stdout}\n${refusedA.stderr}`
  );

  // 17. The NEGATIVE: a bundle that names ANOTHER identity is the evidence
  //     of another attempt.  Its own digests are repaired, so the bundle is
  //     INTERNALLY consistent and only its identity is wrong.
  const negativeBRoot = path.join(root, "negative-b-private");
  const negativeBBundle = path.join(negativeBRoot, `display-${ORDER}-${BVID}`);
  fs.mkdirSync(negativeBRoot, { mode: 0o700, recursive: true });
  fs.cpSync(bundleDirectory, negativeBBundle, { recursive: true });
  const bindingPath = path.join(negativeBBundle, "review-binding.json");
  const binding = JSON.parse(fs.readFileSync(bindingPath, "utf8"));
  binding.binding.taskId = `media_task_${"0".repeat(32)}`;
  const bindingBytes = Buffer.from(JSON.stringify(binding), "utf8");
  fs.writeFileSync(bindingPath, bindingBytes);
  const newBindingDigest = reviewBindingSha256(binding);
  const newBundleDigest = bundleSha256({
    captureManifestSha256: capture.receipt.digests.captureManifestSha256,
    reviewBindingSha256: newBindingDigest
  });
  const receiptDocument = JSON.parse(fs.readFileSync(receiptPath, "utf8"));
  receiptDocument.digests.reviewBindingSha256 = newBindingDigest;
  receiptDocument.digests.bundleSha256 = newBundleDigest;
  const repairedReceiptBytes = Buffer.from(JSON.stringify(receiptDocument), "utf8");
  fs.writeFileSync(path.join(negativeBBundle, "capture-receipt.json"), repairedReceiptBytes);
  // Repair the outer inventory so refusal must also check internal binding.
  const inventoryPath = path.join(negativeBBundle, "PRIVATE_MANIFEST.sha256");
  const inventoryLines = fs.readFileSync(inventoryPath, "utf8").split("\n").filter(Boolean);
  const repairedInventory = inventoryLines.map((line) => {
    const separator = line.indexOf("  ");
    const relative = line.slice(separator + 2);
    if (relative === "review-binding.json") {
      return `${createHash("sha256").update(bindingBytes).digest("hex")}  ${relative}`;
    }
    if (relative === "capture-receipt.json") {
      return `${createHash("sha256").update(repairedReceiptBytes).digest("hex")}  ${relative}`;
    }
    return line;
  }).join("\n") + "\n";
  fs.writeFileSync(inventoryPath, repairedInventory, { mode: 0o600 });
  // The altered review binding no longer matches the semantic/manifest binding.
  const repairedRead = readDisplayBundle({ directory: negativeBBundle,
    preparedPythonPath: RUNTIME_PYTHON, contractRoot: CONTRACT_ROOT });
  assert.equal(repairedRead.ok, false, "rehashed bytes cannot excuse an inconsistent binding");
  assert.equal(repairedRead.code, "B6_DISPLAY_BUNDLE_INVALID");
  const negativeBOutput = path.join(root, "public-negative-b");
  const refusedB = runPublisher("04-publisher-negative-identity", negativeBOutput, negativeBRoot);
  assert.notEqual(refusedB.status, 0, "a display bundle of another identity must be refused");
  assert.ok(
    /B6_DISPLAY_BUNDLE_INVALID/.test(`${refusedB.stdout}\n${refusedB.stderr}`),
    `the refusal must retain the invalid bundle cause: ${refusedB.stdout}\n${refusedB.stderr}`
  );
  assert.equal(fs.existsSync(negativeBOutput), false, "invalid binding must not publish a package");

  // 18. The retained attempts are the facts of this run.
  assert.equal(logger.attempts.length, 4);
  assert.equal(logger.attempts[1].exitCode, 0);
  assert.notEqual(logger.attempts[2].exitCode, 0);
  assert.notEqual(logger.attempts[3].exitCode, 0);

  // Original T20: six byte faults in copies of THIS authenticated product
  // capture. No authored replacement baseline and no additional Runtime.
  const gateway = { preparedPythonPath: RUNTIME_PYTHON, contractRoot: CONTRACT_ROOT };
  const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
  const domainHash = (label, value) => sha(Buffer.concat([
    Buffer.from(`navia/gc-b6ae/acceptance/${label}\0`), canonicalBytes(value)
  ]));
  const read = (directory, relative) => JSON.parse(fs.readFileSync(path.join(directory, relative), "utf8"));
  const write = (directory, relative, value) => fs.writeFileSync(path.join(directory, relative), canonicalBytes(value));
  const inventoryEntries = (directory) => {
    const raw = fs.readFileSync(path.join(directory, "PRIVATE_MANIFEST.sha256"), "utf8");
    assert.ok(raw.endsWith("\n"));
    const entries = raw.slice(0, -1).split("\n").map((line) => {
      assert.match(line, /^[a-f0-9]{64}  [^\r\n]+$/);
      return { sha256: line.slice(0, 64), path: line.slice(66) };
    });
    assert.deepEqual(entries.map((entry) => entry.path), [...new Set(entries.map((entry) => entry.path))].sort());
    return entries;
  };
  const targets = (directory) => {
    const m = read(directory, "display-manifest.json"), b = read(directory, "review-binding.json");
    return productSeekTargetDigests(m.chapters.map((chapter) => ({
      binding: m.binding, displayGenerationId: b.displayGenerationId,
      manifestSha256: sha(fs.readFileSync(path.join(directory, "display-manifest.json"))),
      chapterId: chapter.chapterId, frameId: chapter.frameId, seekTarget: chapter.seekTarget
    })), gateway);
  };
  const repairBindingDAG = (directory) => {
    const manifest = read(directory, "display-manifest.json");
    const manifestDigest = sha(fs.readFileSync(path.join(directory, "display-manifest.json")));
    const operation = read(directory, "display-operation.json");
    operation.manifestSha256 = manifestDigest;
    write(directory, "display-operation.json", operation);
    const seek = read(directory, "seek-map.json");
    // Keep deliberately corrupted target digests, but repair their transport.
    seek.displayManifestSha256 = manifestDigest;
    seek.chapters = manifest.chapters;
    write(directory, "seek-map.json", seek);
    const captureManifest = read(directory, "capture-manifest.json");
    captureManifest.files.forEach((entry) => {
      const bytes = fs.readFileSync(path.join(directory, entry.path));
      entry.sha256 = sha(bytes); entry.byteLength = bytes.length;
    });
    write(directory, "capture-manifest.json", captureManifest);
    const binding = read(directory, "review-binding.json");
    binding.displayManifestSha256 = manifestDigest;
    binding.captureManifestSha256 = domainHash("capture-manifest/v2", captureManifest);
    write(directory, "review-binding.json", binding);
    const receipt = read(directory, "capture-receipt.json");
    Object.assign(receipt.digests, {
      artifactSha256: sha(fs.readFileSync(path.join(directory, "artifact.json"))),
      evidenceCatalogSha256: evidenceCatalogDigest(fs.readFileSync(path.join(directory, "evidence.jsonl"), "utf8").trimEnd().split("\n").map(JSON.parse)),
      displayManifestSha256: manifestDigest,
      captureManifestSha256: binding.captureManifestSha256,
      seekMapSha256: domainHash("seek-map/v2", seek),
      reviewBindingSha256: domainHash("review-binding/v2", binding),
      bundleSha256: domainHash("review-bundle/v2", {
        captureManifestSha256: binding.captureManifestSha256,
        reviewBindingSha256: domainHash("review-binding/v2", binding)
      })
    });
    write(directory, "capture-receipt.json", receipt);
    const entries = inventoryEntries(directory);
    fs.writeFileSync(path.join(directory, "PRIVATE_MANIFEST.sha256"), entries.map((entry) =>
      `${sha(fs.readFileSync(path.join(directory, entry.path)))}  ${entry.path}\n`).join(""));
  };
  const checkTransport = async (directory) => {
    const entries = inventoryEntries(directory);
    const actual = fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
      ? fs.readdirSync(path.join(directory, entry.name)).map((file) => `${entry.name}/${file}`) : [entry.name]);
    assert.deepEqual(actual.filter((file) => file !== "PRIVATE_MANIFEST.sha256").sort(), entries.map((entry) => entry.path));
    for (const entry of entries) {
      const file = path.join(directory, entry.path), metadata = fs.lstatSync(file);
      assert.ok(metadata.isFile() && !metadata.isSymbolicLink() && metadata.nlink === 1);
      assert.equal(sha(fs.readFileSync(file)), entry.sha256, entry.path);
    }
    const cm = read(directory, "capture-manifest.json"), rb = read(directory, "review-binding.json");
    const receipt = read(directory, "capture-receipt.json"), seek = read(directory, "seek-map.json");
    const derived = new Set(["capture-manifest.json", "review-binding.json", "capture-receipt.json"]);
    assert.deepEqual(cm.files.map((entry) => entry.path), entries.filter((entry) => !derived.has(entry.path)).map((entry) => entry.path));
    for (const entry of cm.files) {
      const bytes = fs.readFileSync(path.join(directory, entry.path));
      assert.equal(entry.sha256, sha(bytes)); assert.equal(entry.byteLength, bytes.length);
    }
    const md = sha(fs.readFileSync(path.join(directory, "display-manifest.json")));
    assert.equal(read(directory, "display-operation.json").manifestSha256, md);
    assert.equal(seek.displayManifestSha256, md);
    assert.deepEqual(seek.chapters, read(directory, "display-manifest.json").chapters);
    assert.equal(rb.displayManifestSha256, md);
    assert.equal(rb.captureManifestSha256, domainHash("capture-manifest/v2", cm));
    assert.equal(receipt.digests.artifactSha256, sha(fs.readFileSync(path.join(directory, "artifact.json"))));
    assert.equal(receipt.digests.evidenceCatalogSha256, evidenceCatalogDigest(fs.readFileSync(path.join(directory, "evidence.jsonl"), "utf8").trimEnd().split("\n").map(JSON.parse)));
    assert.equal(receipt.digests.displayManifestSha256, md);
    assert.equal(receipt.digests.captureManifestSha256, rb.captureManifestSha256);
    assert.equal(receipt.digests.seekMapSha256, domainHash("seek-map/v2", seek));
    assert.equal(receipt.digests.reviewBindingSha256, domainHash("review-binding/v2", rb));
    assert.equal(receipt.digests.bundleSha256, domainHash("review-bundle/v2", {
      captureManifestSha256: rb.captureManifestSha256, reviewBindingSha256: receipt.digests.reviewBindingSha256
    }));
    const document = structuredClone(reread.bundle.bundleDocument);
    document.artifactBase64 = fs.readFileSync(path.join(directory, "artifact.json")).toString("base64");
    document.evidence = fs.readFileSync(path.join(directory, "evidence.jsonl"), "utf8").trimEnd().split("\n").map(JSON.parse);
    for (const [key, file] of [["source", "source.json"], ["semanticProjection", "semantic-projection.json"],
      ["displayManifest", "display-manifest.json"], ["seekMap", "seek-map.json"],
      ["captureManifest", "capture-manifest.json"], ["reviewBinding", "review-binding.json"], ["captureReceipt", "capture-receipt.json"]]) document[key] = read(directory, file);
    document.displayPngs.forEach((png) => { png.pngBase64 = fs.readFileSync(path.join(directory, "display", `${png.frameId}.png`)).toString("base64"); });
    const operation = read(directory, "display-operation.json");
    document.displayOperation = Object.fromEntries(["operationId", "state", "cleanupState", "failureCode", "counters"].map((key) => [key, operation[key]]));
    for (const frame of document.displayManifest.frames) {
      const bytes = fs.readFileSync(path.join(directory, "display", `${frame.frameId}.png`));
      assert.equal(isStrictPng(bytes), true, "display PNG structure/CRC must not be the refusal cause");
      assert.equal(frame.pngSha256, sha(bytes)); assert.equal(frame.byteLength, bytes.length);
    }
    for (const [bytes, schemaId] of [[canonicalBytes(document), V2_SCHEMA_IDS.reviewBundle],
      [canonicalBytes(operation), "https://navia.local/contracts/gc-b6ae/product/operation/v1"],
      [canonicalBytes(document.displayManifest), "https://navia.local/contracts/gc-b6ae/product/manifest/v1"],
      [canonicalBytes(document.semanticProjection), "https://navia.local/contracts/gc-b6ae/product/semantic-projection/v1"],
      ...[["captureManifest", V2_SCHEMA_IDS.captureManifest], ["reviewBinding", V2_SCHEMA_IDS.reviewBinding],
        ["captureReceipt", V2_SCHEMA_IDS.captureReceipt], ["seekMap", V2_SCHEMA_IDS.seekMap]].map(([key, id]) => [canonicalBytes(document[key]), id])]) {
      const verdict = await validateFrozenDocument({ bytes, schemaId, ...gateway });
      assert.equal(verdict.ok, true, JSON.stringify(verdict));
    }
    assert.equal(validateV21Artifact(JSON.parse(Buffer.from(document.artifactBase64, "base64"))).ok, true);
  };
  const oneByte = (directory, relative, value, hexadecimal = false) => {
    const file = path.join(directory, relative), before = fs.readFileSync(file), after = Buffer.from(before);
    const needle = Buffer.from(JSON.stringify(value)), found = before.indexOf(needle);
    assert.ok(found >= 0 && before.indexOf(needle, found + 1) === -1, "primary field string must be unique");
    const eligible = [...needle.keys()].filter((index) => index > 0 && index < needle.length - 1
      && (hexadecimal ? /[a-f0-9]/ : /[A-Za-z]/).test(String.fromCharCode(needle[index])));
    // A CJK-only production string needs no ASCII substitution or producer
    // change: flip the final continuation byte of one encoded scalar. XOR 1
    // keeps it in 0x80..0xbf and does not change any leading-byte constraint.
    const continuation = [...needle.keys()].find((index) => index > 0 && index < needle.length - 1
      && (needle[index] & 0xc0) === 0x80 && (needle[index + 1] & 0xc0) !== 0x80);
    const local = hexadecimal ? eligible.at(-1) : (continuation ?? eligible[0]);
    assert.ok(local > 0, "actual field needs a mutable ASCII or UTF-8 scalar byte");
    const at = found + local;
    if (!hexadecimal && continuation !== undefined) after[at] ^= 1;
    else after[at] = after[at] === 97 ? 98 : 97;
    assert.equal(after.length, before.length);
    assert.equal([...before].filter((byte, index) => byte !== after[index]).length, 1);
    const strictUtf8 = new TextDecoder("utf-8", { fatal: true });
    strictUtf8.decode(after);
    const changedValue = JSON.parse(strictUtf8.decode(after.subarray(found, found + needle.length)));
    assert.equal(typeof changedValue, "string");
    assert.notEqual(changedValue, value, "the parsed target string must actually change");
    fs.writeFileSync(file, after);
  };
  const baselineBytes = new Map(["PRIVATE_MANIFEST.sha256", ...inventoryEntries(bundleDirectory).map((entry) => entry.path)]
    .map((relative) => [relative, fs.readFileSync(path.join(bundleDirectory, relative))]));
  for (const kind of ["artifact", "catalog", "manifest", "PNG", "seek", "binding"]) await t.test(`T20 production one-byte ${kind} after transport repair`, async () => {
    const privateDirectory = path.join(root, `t20-${kind}-private`);
    const directory = path.join(privateDirectory, `display-${ORDER}-${BVID}`);
    fs.mkdirSync(privateDirectory, { mode: 0o700 });
    fs.cpSync(bundleDirectory, directory, { recursive: true });
    assert.equal(readDisplayBundle({ directory, ...gateway }).ok, true);
    if (kind === "artifact") {
      const original = read(directory, "artifact.json");
      oneByte(directory, "artifact.json", original.brief.text);
      const changed = read(directory, "artifact.json");
      assert.notEqual(changed.brief.text, original.brief.text);
      assert.notDeepEqual(changed.brief, read(directory, "semantic-projection.json").grounded.brief);
      // Repair derivative digest references, not the immutable projection.
      const digest = sha(fs.readFileSync(path.join(directory, "artifact.json")));
      for (const relative of ["display-manifest.json", "display-operation.json", "review-binding.json"]) {
        const value = read(directory, relative); value.binding.derivativeSha256 = digest; write(directory, relative, value);
      }
    } else if (kind === "catalog") {
      const original = fs.readFileSync(path.join(directory, "evidence.jsonl"), "utf8").trimEnd().split("\n").map(JSON.parse);
      oneByte(directory, "evidence.jsonl", original[0].text);
      const changed = fs.readFileSync(path.join(directory, "evidence.jsonl"), "utf8").trimEnd().split("\n").map(JSON.parse);
      assert.notEqual(changed[0].text, original[0].text);
      assert.equal(changed[0].contentSha256, original[0].contentSha256);
      const normalized = normalizeEvidenceText(changed[0].text);
      assert.notEqual(sha(Buffer.from(normalized)), changed[0].contentSha256);
      assert.deepEqual(read(directory, "artifact.json"), JSON.parse(baselineBytes.get("artifact.json")));
    } else if (kind === "manifest") {
      const manifest = read(directory, "display-manifest.json");
      oneByte(directory, "display-manifest.json", manifest.frames[0].pixelSha256, true);
      const frame = read(directory, "display-manifest.json").frames[0];
      const bytes = fs.readFileSync(path.join(directory, "display", `${frame.frameId}.png`));
      assert.equal(sha(bytes), frame.pngSha256);
      assert.notEqual(sha(decodePngRgb24(bytes).rgb), frame.pixelSha256);
    } else if (kind === "PNG") {
      const manifest = read(directory, "display-manifest.json"), frame = manifest.frames[0];
      const file = path.join(directory, "display", `${frame.frameId}.png`);
      const before = fs.readFileSync(file), bytes = Buffer.from(before);
      let offset = 8, changed = false;
      while (offset < bytes.length) {
        const length = bytes.readUInt32BE(offset), end = offset + 8 + length;
        if (bytes.toString("ascii", offset + 4, offset + 8) === "IDAT") {
          assert.ok(length >= 2);
          bytes[offset + 8] ^= 1; // zlib CMF method 8 -> 9: invalid compressed image.
          assert.equal([...before].filter((byte, index) => byte !== bytes[index]).length, 1);
          bytes.writeUInt32BE(crc32(bytes.subarray(offset + 4, end)), end);
          changed = true; break;
        }
        offset = end + 4;
      }
      assert.ok(changed); assert.equal(bytes.length, before.length);
      fs.writeFileSync(file, bytes);
      assert.equal(isStrictPng(bytes), true, "PNG structure and every CRC remain valid");
      assert.throws(() => decodePngRgb24(bytes));
      frame.pngSha256 = sha(bytes); frame.byteLength = bytes.length;
      write(directory, "display-manifest.json", manifest);
    } else if (kind === "seek") {
      const seek = read(directory, "seek-map.json");
      oneByte(directory, "seek-map.json", seek.targetChecks[0].targetSha256, true);
    } else {
      const binding = read(directory, "review-binding.json");
      oneByte(directory, "review-binding.json", binding.binding.taskId, true);
      assert.notEqual(read(directory, "review-binding.json").binding.taskId, read(directory, "display-manifest.json").binding.taskId);
    }
    // Product target hashes depend on a changed manifest's actual bytes.
    // Only the seek case preserves its deliberately wrong target digest.
    if (kind !== "seek") {
      const seek = read(directory, "seek-map.json"), expected = targets(directory);
      seek.targetChecks.forEach((check, index) => { check.targetSha256 = expected[index]; });
      write(directory, "seek-map.json", seek);
    }
    repairBindingDAG(directory);
    await checkTransport(directory);
    const expectedTargets = targets(directory), actualSeek = read(directory, "seek-map.json");
    if (kind === "seek") assert.notEqual(actualSeek.targetChecks[0].targetSha256, expectedTargets[0]);
    else assert.deepEqual(actualSeek.targetChecks.map((check) => check.targetSha256), expectedTargets);
    for (const verdict of [readDisplayBundle({ directory, ...gateway }), await readDisplayReviewBundle({ directory, ...gateway })]) {
      assert.equal(verdict.ok, false); assert.equal(verdict.code, "B6_DISPLAY_BUNDLE_INVALID");
      assert.equal(verdict.receipt, null); assert.equal(verdict.bundle, null);
    }
    const output = path.join(root, `public-t20-${kind}`);
    const refused = runPublisher(`t20-${kind}-refusal`, output, privateDirectory);
    assert.notEqual(refused.status, 0);
    assert.match(`${refused.stdout}\n${refused.stderr}`, /B6_DISPLAY_BUNDLE_INVALID/);
    assert.equal(fs.existsSync(output), false, "no public output or review decision from a corrupt bundle");
    for (const [relative, bytes] of baselineBytes) assert.deepEqual(fs.readFileSync(path.join(bundleDirectory, relative)), bytes);
    assert.equal(readDisplayBundle({ directory: bundleDirectory, ...gateway }).ok, true);
    assert.equal((await readDisplayReviewBundle({ directory: bundleDirectory, ...gateway })).ok, true);
  });
});
