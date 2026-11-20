// The SIX SOURCE composition of the GC-B6AE-C acceptance proofs.
//
// ONE owner of the six source composition: the positive proof and the
// negative machine combinations build the SAME real composition from it.
//
// The composition is REAL: six seeded tasks (the portal fixture owner),
// six ISOLATED Runtimes with the REAL authenticated routes, six REAL display
// generations, six REAL frozen bundles, six REAL machine rows and one REAL
// durable ledger.  The Provider identity of the rows is the SYNTHETIC
// local double of the fixture: no Provider was called and no network was
// touched. Input dependency facts are explicitly authored, not proof of
// production ASR or managed-tool readiness.

import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createHash } from "node:crypto";

import { captureDisplayGeneration, readBlindBundle, readDisplayBundle } from "../../lib/display_capture.mjs";
import { readRuntimeDerivedText } from "../../lib/review_capture.mjs";
import { normalizeEvidenceText } from "../../lib/review_bundle.mjs";
import {
  deriveDisplayIdempotencyKey,
  DISPLAY_BODY_LIMITS,
  fetchBounded,
  readDisplayJournal,
  readDisplayWorkspace,
  readSemanticDerivative,
  runDisplayGeneration
} from "../../lib/display_v2.mjs";
import { buildBlindProjectionV2, projectionPrivacyDefectsV2 } from "../../lib/blind_projection_v2.mjs";
import { buildAuthorityV2FromDisplaySources } from "../../lib/b6_authority_v2.mjs";
import { reviewProtocolForFamily, buildValidatedReviewPrecommitV2 } from "../../lib/review_protocol_v2.mjs";
import { FROZEN_SIX } from "../../lib/registry.mjs";
import { syntheticLock } from "./b6hr_public_evidence.mjs";
import {
  computeContractIdentities,
  newTaskNamespace,
  writeCompleteSourceEvidence,
  writeDisplayLedger
} from "./seed_machine_row.mjs";
import {
  CANDIDATE_DEPENDENCY_ENV,
  resolveCandidateDependencies,
  writeCandidateDependencyFile
} from "../../lib/candidate_dependencies.mjs";
import { harnessFetch } from "../../lib/http_client.mjs";
import { appendLedgerEvent, LEDGER_SCHEMA_V2 } from "../../lib/action_ledger.mjs";
import { collectSourceRows, readAttemptedSources } from "../../lib/source_rows.mjs";
import { evaluateB6AggregateV2 } from "../../lib/b6_aggregate_v2.mjs";
import { buildOperatorPythonEnvironment } from "./operator_python_environment.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../../..");
const RUNTIME_ROOT = path.join(REPO_ROOT, "services/local-runtime");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");
const ACCEPTANCE_ROOT = path.join(CONTRACT_ROOT, "acceptance");
const SEEDER = path.join(HERE, "seed_display_task.py");
const AUTHORED_RUNTIME = path.join(HERE, "authored_display_runtime.py");
const TEST_EXTENSION_ID = "b".repeat(32);
export const RUN_ID = "gc-b6b-20260101T000000Z";
export const BVID = "BV11t8w6oEtP";
export const DOUBLE_PROVIDER_ID = "minimax-cn-openai-vision";
export const DOUBLE_ENDPOINT_CLASS = "minimax_chat_completions";
export const DOUBLE_MODEL_ID = "minimax-cn-vision-offline-double";
export const REGISTRY_SHA256 = "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454";

export function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    }).once("error", reject);
  });
}

export async function waitForRuntime(port, timeoutMs = 120_000, child = null) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (child?.spawnError || (child && (child.exitCode !== null || child.signalCode !== null))) {
      throw new Error(`The owned Runtime exited before health: ${child.spawnError?.message ?? child.exitCode ?? child.signalCode}`);
    }
    try {
      const response = await harnessFetch(`http://127.0.0.1:${port}/v1/health`);
      if (response.ok) return;
    } catch { /* still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the runtime on port ${port} did not become healthy`);
}

export function makeOwnedRoot(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function ownedEnvironment(root) {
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
    NAVIA_B6_AUTHORED_INPUT_FILE: path.join(mediaTaskRoot, "authored-input-facts.json"),
    NAVIA_VISION_PROVIDER_DB_PATH: providerDb,
    NAVIA_WP_B_VISION_PROVIDER_DB: providerDb,
    NAVIA_LOCAL_FILES_EXTENSION_ID: TEST_EXTENSION_ID
  };
}

export function preparedPython() {
  const candidates = [
    process.env.NAVIA_B5_TEST_RUNTIME_PYTHON,
    path.join(REPO_ROOT, "services/local-runtime/.venv/bin/python"),
    "/usr/bin/python3"
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
}

export const RUNTIME_PYTHON = preparedPython();

export function attemptLogger() {
  const configured = process.env.NAVIA_B6AE_C_ATTEMPT_LOG_ROOT ?? null;
  const base = configured ? path.resolve(configured) : path.join(os.tmpdir(), "navia-b6ae-c-attempts");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\..+/, "Z");
  fs.mkdirSync(base, { recursive: true, mode: 0o700 });
  const root = fs.mkdtempSync(path.join(base, `${stamp}-${process.pid}-`));
  const attempts = [];
  return {
    root,
    attempts,
    write(name, { command, exitCode, signal, stdout, stderr }) {
      const safeStdout = String(stdout ?? "");
      const safeStderr = String(stderr ?? "");
      fs.writeFileSync(
        path.join(root, `${name}.log`),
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
        logFile: `${name}.log`,
        retained: true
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

/** Observe real synthetic-judgment evaluation without changing its result. */
export function publisherEntryProbe(root, name) {
  const entriesFile = path.join(root, `${name}-entries.jsonl`);
  const loaderFile = path.join(root, `${name}-loader.mjs`);
  const registerFile = path.join(root, `${name}-register.mjs`);
  fs.writeFileSync(entriesFile, "", { mode: 0o600 });
  const targets = Object.fromEntries([
    ["b6_aggregate.mjs", "evaluateB6Aggregate"],
    ["b6_aggregate_v2.mjs", "evaluateB6AggregateV2"]
  ].map(([file, exported]) => [pathToFileURL(path.join(HERE, "../../lib", file)).href, exported]));
  fs.writeFileSync(loaderFile, `
const targets = ${JSON.stringify(targets)};
export async function load(url, context, nextLoad) {
  const exported = targets[url];
  if (!exported) return nextLoad(url, context);
  const original = JSON.stringify(url + "?entry-probe-original");
  const source = [
    "export * from " + original + ";",
    "import { " + exported + " as evaluate } from " + original + ";",
    "import fs from 'node:fs';",
    "export function " + exported + "(input) {",
    "fs.appendFileSync(" + ${JSON.stringify(JSON.stringify(entriesFile))}
      + ", JSON.stringify({review: 1, sentinel: Array.isArray(input?.sentinel?.reviews) ? input.sentinel.reviews.length : 0}) + String.fromCharCode(10));",
    "return evaluate(input);",
    "}"
  ].join(String.fromCharCode(10));
  return { format: "module", source, shortCircuit: true };
}
`, { mode: 0o600 });
  fs.writeFileSync(registerFile,
    `import { register } from "node:module";\nregister(${JSON.stringify(pathToFileURL(loaderFile).href)}, import.meta.url);\n`,
    { mode: 0o600 });
  return {
    arguments: ["--import", registerFile],
    read: () => fs.readFileSync(entriesFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line))
  };
}


/**
 * Close the OWNED Runtime and then remove its roots.
 *
 * The cleanup WAITS for the ACTUAL close of the child: a SIGKILL followed
 * by an immediate removal is not a proved cleanup receipt.  A close that
 * never happens leaves the roots in place and the fact is reported.
 */
export async function closeOwnedRuntime(runtime, root) {
  // exitCode alone does not prove stdio has closed. An already reaped
  // child's pipes must also be closed; otherwise await close before removal.
  const alreadyClosed = () => (runtime.exitCode !== null || runtime.signalCode !== null)
    && (runtime.stdio ?? []).filter(Boolean).every((stream) => stream.closed === true);
  const waitForClose = (signal) => new Promise((resolve) => {
    if (alreadyClosed()) return resolve(true);
    const onClose = () => { clearTimeout(timer); resolve(true); };
    const timer = setTimeout(() => {
      runtime.removeListener("close", onClose);
      resolve(false);
    }, 5000);
    runtime.once("close", onClose);
    if (signal && runtime.exitCode === null && runtime.signalCode === null) runtime.kill(signal);
  });
  let closed = !runtime || alreadyClosed();
  if (!closed) closed = await waitForClose("SIGTERM");
  if (!closed) closed = await waitForClose("SIGKILL");
  if (!closed) throw new Error("The owned Runtime did not close; its roots were retained");
  if (root) {
    const rootStat = fs.lstatSync(root, { throwIfNoEntry: false });
    if (!rootStat) return closed;
    const temporaryRoot = path.resolve(os.tmpdir());
    const relative = path.relative(temporaryRoot, path.resolve(root));
    assert.ok(relative && !path.isAbsolute(relative) && relative.split(path.sep)[0].startsWith("navia-b6ae-c-"),
      "cleanup may remove only the GC-B6AE-C owned temporary roots");
    assert.ok(rootStat.isDirectory() && !rootStat.isSymbolicLink(),
      "cleanup refuses a substituted owned root");
    assert.equal(fs.realpathSync(root), path.join(fs.realpathSync(temporaryRoot), relative),
      "cleanup refuses substituted parent paths");
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.lstatSync(root, { throwIfNoEntry: false }), undefined,
      "the owned Runtime roots must be absent after removal");
  }
  return closed;
}

/**
 * Build the REAL six source composition.
 *
 * The returned object carries every fact the proofs need: the owned roots,
 * the Runtime, the six real captures, the six real machine rows, the v2
 * authority, the review rows, the sentinel reviews and the sealed
 * candidate documents.
 */
export async function buildSixSourceComposition(options = {}) {
  const { onCleanup = null } = options;
  const root = makeOwnedRoot("navia-b6ae-c-six-");
  const privateRoot = path.join(root, "private-bundles");
  fs.mkdirSync(privateRoot, { mode: 0o700, recursive: true });
  const evidenceRoot = path.join(root, "evidence");
  fs.mkdirSync(evidenceRoot, { mode: 0o700, recursive: true });
  const outputRoot = path.join(root, "public");
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700, recursive: true });
  const logger = options.logger ?? attemptLogger();

  assert.ok(RUNTIME_PYTHON, "the prepared Runtime interpreter is required");
  const isolatedSources = [];
  const cleanup = async () => {
    const failures = [];
    for (const source of isolatedSources) {
      if (source.cleanupFailure) failures.push(source.cleanupFailure);
      try { await closeOwnedRuntime(source.runtime, null); }
      catch (error) { failures.push(error); }
    }
    if (failures.length) throw new AggregateError(failures, "Owned Runtime cleanup failed; all composition roots retained");
    await closeOwnedRuntime(null, root);
  };
  assert.equal(typeof onCleanup, "function", "the caller must own composition cleanup even on setup failure");
  onCleanup(cleanup);

  const protocol = reviewProtocolForFamily({ family: "v2", contractRoot: ACCEPTANCE_ROOT });
  assert.equal(protocol.ok, true, "the sealed v2 protocol must load");
  const contractInputs = computeContractIdentities(REPO_ROOT);

  const captures = [];
  const sources = [];
  let previousBearer = null;
  let environment = null;

  for (const source of FROZEN_SIX) {
    const order = String(source.order);
    const bvid = source.bvid;
    const taskSeed = String(source.order).padStart(32, "0");
    const sourceRoot = path.join(root, `source-${order}`);
    fs.mkdirSync(sourceRoot, { mode: 0o700 });
    const environment = ownedEnvironment(sourceRoot);
    // Seed before app startup: recovery must see and charge the existing
    // derivative, and the explicit authored input must precede all reads.
    const seededResult = spawnSync(RUNTIME_PYTHON, [
      SEEDER,
      `--bvid=${bvid}`,
      `--task-seed=${taskSeed}`,
      `--provider-id=${DOUBLE_PROVIDER_ID}`,
      `--endpoint-class=${DOUBLE_ENDPOINT_CLASS}`,
      `--model-id=${DOUBLE_MODEL_ID}`,
      `--attempt-seed=${String(source.order).repeat(16).slice(0, 32)}`
    ], {
      cwd: REPO_ROOT,
      encoding: "utf8",
      env: buildOperatorPythonEnvironment({
        childEnvironment: { ...process.env, ...environment },
        runtimeImportRoot: RUNTIME_ROOT
      })
    });
    logger.write(`seed-order-${order}`, {
      command: `python seed_display_task.py --bvid=${bvid}`,
      exitCode: seededResult.status,
      signal: seededResult.signal,
      stdout: seededResult.stdout,
      stderr: seededResult.stderr
    });
    assert.equal(seededResult.status, 0, `the seeder of the order ${order} must succeed: ${seededResult.stderr}`);
    const seeded = JSON.parse(String(seededResult.stdout).trim().split("\n").pop());
    assert.equal(seeded.bvid, bvid);
    assert.equal(seeded.receipt.providerId, DOUBLE_PROVIDER_ID);
    const authoredInputPath = environment.NAVIA_B6_AUTHORED_INPUT_FILE;
    assert.ok(fs.lstatSync(authoredInputPath).isFile() && !fs.lstatSync(authoredInputPath).isSymbolicLink());
    const authoredInputFacts = JSON.parse(fs.readFileSync(authoredInputPath, "utf8"));
    assert.deepEqual(authoredInputFacts, {
      schemaVersion: "navia-authored-display-input/v1",
      taskId: seeded.taskId,
      sourceIdentity: seeded.sourceIdentity,
      dependencyGeneration: seeded.dependencyGeneration
    });
    const port = await freePort();
      const runtimeEnvironment = {
        ...process.env,
        ...environment,
        PYTHONPATH: ".",
        // The ONE environment owner: the verified guard root and the
        // explicit Runtime import root, or nothing at all when no operator
        // authority is bound.
      };

    const runtime = spawn(RUNTIME_PYTHON, [AUTHORED_RUNTIME, String(port)], {
      cwd: RUNTIME_ROOT,
      env: buildOperatorPythonEnvironment({
        // The FINAL authored child environment.
        childEnvironment: runtimeEnvironment,
        runtimeImportRoot: RUNTIME_ROOT
      }),
      stdio: ["ignore", "pipe", "pipe"]
    });
    runtime.on("error", (error) => { runtime.spawnError = error; });
    let runtimeStdout = "";
    let runtimeStderr = "";
    runtime.stdout.on("data", (chunk) => { runtimeStdout += String(chunk); });
    runtime.stderr.on("data", (chunk) => { runtimeStderr += String(chunk); });
    const isolated = { order, bvid, root: sourceRoot, environment, authoredInputFacts, port, runtime, closed: false };
    isolatedSources.push(isolated);
    runtime.once("close", (exitCode, signal) => logger.write(`runtime-order-${order}`, {
      command: `python authored_display_runtime.py ${port} (real app; authored input-dependency boundary only)`,
      exitCode, signal, stdout: runtimeStdout, stderr: runtimeStderr
    }));
    await waitForRuntime(port, 120_000, runtime);
    const sessionResponse = await harnessFetch(`http://127.0.0.1:${port}/v1/companion/sessions`, {
      method: "POST", headers: { origin: `chrome-extension://${TEST_EXTENSION_ID}` }
    });
    assert.equal(sessionResponse.status, 201);
    const session = (await sessionResponse.json()).data;
    assert.ok(session?.token, "each isolated Runtime must issue its own session");
    isolated.sessionSha256 = createHash("sha256").update(session.token).digest("hex");
    isolated.runtimeInstanceId = session.runtimeInstanceId;
    assert.ok(isolated.runtimeInstanceId, "the session must identify its Runtime process");
    const authHeaders = {
      origin: `chrome-extension://${TEST_EXTENSION_ID}`,
      authorization: `Bearer ${session.token}`
    };

    isolated.taskId = seeded.taskId;
    if (previousBearer) {
      const foreignSession = await harnessFetch(`http://127.0.0.1:${port}/v1/media/tasks/${seeded.taskId}/comprehension`, {
        headers: { origin: authHeaders.origin, authorization: `Bearer ${previousBearer}` }
      });
      assert.equal(foreignSession.status, 401, "a different Runtime's session cannot read this source");
      await foreignSession.arrayBuffer();
      isolated.foreignSessionRefused = true;
    }
    previousBearer = session.token;

    // 2. The REAL workspace through the PRODUCTION bounded transport: the
    //    binding of THIS task, read with the strict reader.
    const workspace = await readDisplayWorkspace({
      runtimePort: port,
      headers: authHeaders,
      taskId: seeded.taskId,
      deadlineAt: Date.now() + 120_000
    });
    assert.ok(workspace?.binding, "the workspace must carry the authoritative binding");
    assert.equal(workspace.binding.taskId, seeded.taskId);
    assert.equal(workspace.binding.taskRevision, seeded.taskRevision);
    assert.equal(workspace.binding.evidenceCatalogSha256, seeded.expectedCatalogSha256);
    assert.equal(workspace.binding.derivativeSha256, seeded.derivativeSha256);
    assert.equal(workspace.binding.providerReceiptSha256, seeded.expectedProviderReceiptSha256);
    assert.equal(workspace.binding.sourceIdentity, authoredInputFacts.sourceIdentity);
    assert.equal(workspace.binding.dependencyGeneration, authoredInputFacts.dependencyGeneration);

    // 3. The REAL display generation through the PRODUCTION owner: ONE
    //    POST, the bounded poll, the manifest and the frames.
    const generation = await runDisplayGeneration({
      runtimePort: port,
      headers: authHeaders,
      taskId: seeded.taskId,
      binding: workspace.binding,
      idempotencyKey: deriveDisplayIdempotencyKey({
        order,
        bvid,
        taskId: seeded.taskId
      }),
      pollMilliseconds: 100,
      waitMilliseconds: 120_000
    });
    assert.equal(
      generation.ok,
      true,
      `the display generation of the order ${order} must close: ${generation.failureCode} ${JSON.stringify(generation.operation)}`
    );
    const operation = generation.operation;
    const operationId = operation.operationId;
    const manifest = generation.manifest;
    const frames = generation.frames;
    const generationId = operation.displayGenerationId;

    // 4. The REAL derivative bytes and the REAL thumbnails, read through
    //    the same bounded transport.
    const derivative = await readSemanticDerivative({
      runtimePort: port,
      headers: authHeaders,
      taskId: seeded.taskId,
      generationId: workspace.binding.semanticGenerationId,
      deadlineAt: Date.now() + 120_000
    });
    const derivativeBytes = derivative.bytes;
    assert.equal(
      createHash("sha256").update(derivativeBytes).digest("hex"),
      workspace.binding.derivativeSha256
    );
    const semanticProjection = workspace.semanticProjection;
    const publishedDerivative = JSON.parse(derivativeBytes.toString("utf8"));
    const outlineChapterIds = semanticProjection.outline.chapters.map((chapter) => chapter.chapterId);
    const derivativeChapterIds = publishedDerivative.chapters.map((chapter) => chapter.chapterId);
    assert.deepEqual(outlineChapterIds, derivativeChapterIds,
      "the new semantic projection must preserve immutable derivative chapter identities in order");
    assert.equal(semanticProjection.task.outlineId, semanticProjection.outline.outlineId);
    assert.equal(semanticProjection.timeline.outlineId, semanticProjection.outline.outlineId);
    assert.equal(semanticProjection.mindmap.outlineId, semanticProjection.outline.outlineId);
    assert.deepEqual(semanticProjection.timeline.chapterIds, derivativeChapterIds);
    assert.deepEqual(semanticProjection.timeline.moments.filter((moment) => moment.kind === "chapter")
      .map((moment) => moment.chapterId), derivativeChapterIds);
    assert.deepEqual(semanticProjection.mindmap.nodes.filter((node) => node.kind === "chapter")
      .map((node) => node.chapterId), derivativeChapterIds);
    for (const moment of semanticProjection.timeline.moments) {
      assert.ok(derivativeChapterIds.includes(moment.chapterId), "timeline moments must reference preserved chapter IDs");
    }
    for (const node of semanticProjection.mindmap.nodes) {
      if (node.kind === "root") assert.equal(node.chapterId, null);
      else assert.ok(derivativeChapterIds.includes(node.chapterId), "mindmap nodes must reference preserved chapter IDs");
    }
    const evidenceRecords = semanticProjection.evidenceCatalog.map((record) => {
      const metadata = readRuntimeDerivedText(
        path.join(environment.NAVIA_MEDIA_TASK_ROOT, "product-evidence"),
        record.relativeArtifactRef,
        DISPLAY_BODY_LIMITS.derivative
      );
      assert.equal(typeof metadata?.text, "string", "the declared derived evidence must contain full text");
      assert.equal(
        createHash("sha256").update(Buffer.from(normalizeEvidenceText(metadata.text), "utf8")).digest("hex"),
        record.contentSha256,
        "the full derived text must match the unchanged catalog digest"
      );
      return {
        evidenceId: record.evidenceId,
        taskId: record.taskId,
        kind: record.kind,
        timestampStartMs: record.timestampStartMs,
        timestampEndMs: record.timestampEndMs,
        contentSha256: record.contentSha256,
        text: metadata.text,
        thumbnailAvailable: Boolean(record.thumbnailAvailable),
      };
    });
    const thumbnails = [];
    for (const record of semanticProjection.evidenceCatalog) {
      if (!record.thumbnailAvailable) continue;
      const bytes = await fetchBounded({
        url: `http://127.0.0.1:${port}/v1/media/tasks/${encodeURIComponent(seeded.taskId)}/evidence/${encodeURIComponent(record.evidenceId)}/thumbnail`,
        init: { headers: authHeaders },
        deadlineAt: Date.now() + 120_000,
        maxBytes: DISPLAY_BODY_LIMITS.thumbnail
      });
      thumbnails.push({ evidenceId: record.evidenceId, bytes });
    }

    // 5. The PRODUCTION capture: the complete frozen bundle.
    const captureInput = {
      source: {
        runId: RUN_ID,
        registrySha256: REGISTRY_SHA256,
        order,
        bvid,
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
      preparedPythonPath: RUNTIME_PYTHON,
      contractRoot: CONTRACT_ROOT
    };
    const capture = await captureDisplayGeneration(captureInput);
    assert.equal(capture.ok, true, `the capture of the order ${order} must close: ${JSON.stringify(capture.detail ?? capture.receipt?.closure)}`);
    const afterCapture = await readDisplayWorkspace({
      runtimePort: port, headers: authHeaders, taskId: seeded.taskId,
      deadlineAt: Date.now() + 120_000
    });
    assert.deepEqual(afterCapture.binding, workspace.binding, "capture must not mix or replace the semantic generation");

    // 6. The DURABLE journal and the REAL stage ledger.
    const journal = readDisplayJournal({
      privateRoot: path.join(environment.NAVIA_MEDIA_TASK_ROOT, "product-evidence"),
      taskId: seeded.taskId,
      operationId
    });
    assert.equal(journal.state, "valid", `the durable journal of the order ${order} must be valid: ${journal.reason}`);
    writeDisplayLedger({ stageRoot, runId: RUN_ID, order, operationId, journal });
    // Synthetic acceptance inputs, not observations of a Provider send.
    // Their counts match the seeded receipt; no synthesis/network was used.
    appendLedgerEvent({
      stageRoot,
      event: "runtimeSynthesize",
      candidateRunId: RUN_ID,
      count: 1,
      detail: { stage: "synthesis_invoked" },
      schemaVersion: LEDGER_SCHEMA_V2
    });
    appendLedgerEvent({
      stageRoot,
      event: "providerCall",
      candidateRunId: RUN_ID,
      count: 1,
      detail: { stage: "provider_attempted" },
      schemaVersion: LEDGER_SCHEMA_V2
    });

    const databaseTasks = JSON.parse(execFileSync("sqlite3", ["-json", environment.NAVIA_DB_PATH,
      "SELECT task_id FROM media_tasks ORDER BY task_id"], { encoding: "utf8" }));
    assert.deepEqual(databaseTasks.map((row) => row.task_id), [seeded.taskId], "the DB must contain only its own source task");
    isolated.databaseTaskIds = databaseTasks.map((row) => row.task_id);
    isolated.databaseMode = fs.statSync(environment.NAVIA_DB_PATH).mode & 0o777;
    // Preserve only owned synthetic provider metadata for the publisher's
    // prepared interpreter binding, never the source DB/cache/session.
    const publicationProviderDb = path.join(root, "publication-provider.sqlite3");
    if (order === "1") {
      fs.copyFileSync(environment.NAVIA_VISION_PROVIDER_DB_PATH, publicationProviderDb);
      fs.chmodSync(publicationProviderDb, 0o600);
    }
    isolated.binding = workspace.binding;
    try { await closeOwnedRuntime(runtime, sourceRoot); }
    catch (error) {
      isolated.cleanupFailure = error;
      throw error;
    }
    isolated.closed = true;
    isolated.rootsDeleted = !fs.existsSync(sourceRoot);

    // 7. Publish a synthetic machine row only AFTER actual child/root cleanup.
    const writtenSource = writeCompleteSourceEvidence({
      evidenceRoot,
      runId: RUN_ID,
      order,
      bvid,
      taskId: workspace.binding.taskId,
      taskNamespace: newTaskNamespace(),
      taskRevision: workspace.binding.taskRevision,
      sourceIdentity: workspace.binding.sourceIdentity,
      dependencyGeneration: workspace.binding.dependencyGeneration,
      contractInputs,
      startedAtUtc: "2026-01-01T00:00:00.000Z",
      finishedAtUtc: "2026-01-01T00:01:00.000Z",
      operationId,
      displayGenerationId: generationId,
      derivativeBytes,
      receipt: seeded.receipt
    });
    const hashPath = (value) => createHash("sha256").update(value).digest("hex");
    writtenSource.machineReceipt.runtimeDatabaseRef = hashPath(environment.NAVIA_DB_PATH);
    writtenSource.machineReceipt.semanticGenerationId = workspace.binding.semanticGenerationId;
    writtenSource.machineReceipt.reviewDisplayAccountingKnown = true;
    fs.writeFileSync(path.join(writtenSource.directory, "b5-source-receipt.json"),
      `${JSON.stringify(writtenSource.machineReceipt, null, 2)}\n`, { mode: 0o600 });
    const isolationFile = path.join(writtenSource.directory, "isolation.json");
    const isolation = JSON.parse(fs.readFileSync(isolationFile, "utf8"));
    Object.assign(isolation, {
      runtimePid: runtime.pid, runtimeDirRef: hashPath(sourceRoot), runtimePort: port,
      databaseRef: hashPath(environment.NAVIA_DB_PATH), databaseMode: isolated.databaseMode
    });
    fs.writeFileSync(isolationFile, `${JSON.stringify(isolation, null, 2)}\n`, { mode: 0o600 });

    // 8. The REAL blind projection: the v2 producer over the RE-READ bundle.
    const blindRead = readBlindBundle({
      directory: path.join(privateRoot, `display-${order}-${bvid}`),
      preparedPythonPath: RUNTIME_PYTHON, contractRoot: CONTRACT_ROOT
    });
    assert.equal(blindRead.ok, true, `the blind bundle of the order ${order} must be readable: ${blindRead.detail}`);
    const projection = buildBlindProjectionV2(blindRead.blind);
    const privacy = projectionPrivacyDefectsV2(projection);
    assert.equal(privacy.ok, true, `the blind projection of the order ${order} must be private: ${JSON.stringify(privacy.defects)}`);

    captures.push({ order, bvid, capture, captureInput, bundleDirectory: path.join(privateRoot, `display-${order}-${bvid}`) });
    sources.push({
      order,
      bvid,
      taskId: workspace.binding.taskId,
      taskRevision: workspace.binding.taskRevision,
      sourceIdentity: workspace.binding.sourceIdentity,
      derivativeBytes,
      claims: JSON.parse(derivativeBytes.toString("utf8")).claims.map((claim) => claim.claimId)
    });
  }
  environment = {
    ...isolatedSources[0].environment,
    NAVIA_VISION_PROVIDER_DB_PATH: path.join(root, "publication-provider.sqlite3"),
    NAVIA_WP_B_VISION_PROVIDER_DB: path.join(root, "publication-provider.sqlite3")
  };
  // The PRODUCTION aggregate over the six real rows.
  const attempted = readAttemptedSources({
    evidenceRoot,
    sources: FROZEN_SIX.map((source) => ({ order: String(source.order), bvid: source.bvid }))
  });
  const rows = collectSourceRows({ evidenceRoot, entries: attempted });
  assert.equal(rows.length, 6);
  for (const row of rows) {
    assert.equal(row.attempted, true, `the order ${row.order} must be attempted`);
    assert.equal(row.disposition, "complete", `the order ${row.order} must be complete`);
    assert.ok(row.artifact, `the order ${row.order} must carry the durable artifact`);
    assert.equal(row.artifact.filename, "derivative-v2.1.json");
    assert.equal(row.mirror.published, true);
  }

  // 10. The v2 authority: the SAME owner the publisher uses.
  const machineRowsByOrder = new Map(rows.map((row) => [String(row.order), row]));
  const displayBundles = {};
  for (const source of FROZEN_SIX) {
    displayBundles[String(source.order)] = readDisplayBundle({
      directory: path.join(privateRoot, `display-${source.order}-${source.bvid}`),
      preparedPythonPath: RUNTIME_PYTHON, contractRoot: CONTRACT_ROOT
    });
    assert.equal(displayBundles[String(source.order)].ok, true, "the bundle must be re-readable");
  }
  const authority = buildAuthorityV2FromDisplaySources({
    runId: RUN_ID,
    registrySha256: "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454",
    protocol: protocol.protocol,
    machineGatePositive: true,
    captureStatus: "captured",
    sources: FROZEN_SIX.map((source) => ({
      order: String(source.order),
      bvid: source.bvid,
      bundle: displayBundles[String(source.order)],
      machineRow: machineRowsByOrder.get(String(source.order))
    }))
  });

  // 11. The SYNTHETIC evaluator: six review rows and the two sentinel
  //     reviews, bound to the authority.
  const reviewRows = FROZEN_SIX.map((source) => {
    const order = String(source.order);
    const authoritySource = authority.sources.find((entry) => entry.order === order);
    const facts = sources.find((entry) => entry.order === order);
    return {
      order,
      bvid: source.bvid,
      taskId: authoritySource.taskId,
      taskRevision: authoritySource.taskRevision,
      sourceIdentity: authoritySource.sourceIdentity,
      bundleSha256: authoritySource.captureReceipt.digests.bundleSha256,
      reviewBindingSha256: authoritySource.captureReceipt.digests.reviewBindingSha256,
      reviewSessionId: "b6ae-c-six-first",
      rubricSha256: protocol.protocol.rubricSha256,
      promptSha256: protocol.protocol.promptSha256,
      axes: {
        factualAccuracy: 5,
        wholeVideoCoverage: 4,
        contentValueFit: 4,
        chapterBoundaryQuality: 4
      },
      criticalErrors: [],
      thesisVerdict: "supported",
      materialClaimVerdicts: facts.claims.map((claimId) => ({ claimId, verdict: "supported" })),
      disposition: "complete"
    };
  });
  const sentinelSource = authority.sources.find((entry) => entry.order === "3");
  const sentinelClaimIds = sources.find((entry) => entry.order === "3").claims;
  const sentinelReviews = [
    {
      order: "3",
      reviewSessionId: "b6ae-c-six-first",
      position: 3,
      rubricSha256: protocol.protocol.rubricSha256,
      promptSha256: protocol.protocol.promptSha256,
      axes: {
        factualAccuracy: 5,
        wholeVideoCoverage: 4,
        contentValueFit: 4,
        chapterBoundaryQuality: 4
      },
      criticalErrors: [],
      thesisVerdict: "supported",
      materialClaimVerdicts: sentinelClaimIds.map((claimId) => ({ claimId, verdict: "supported" })),
      reviewBindingSha256: sentinelSource.captureReceipt.digests.reviewBindingSha256
    },
    {
      order: "3",
      reviewSessionId: "b6ae-c-six-second",
      position: 5,
      rubricSha256: protocol.protocol.rubricSha256,
      promptSha256: protocol.protocol.promptSha256,
      axes: {
        factualAccuracy: 4,
        wholeVideoCoverage: 4,
        contentValueFit: 4,
        chapterBoundaryQuality: 5
      },
      criticalErrors: [],
      thesisVerdict: "supported",
      materialClaimVerdicts: sentinelClaimIds.map((claimId) => ({ claimId, verdict: "supported" })),
      reviewBindingSha256: sentinelSource.captureReceipt.digests.reviewBindingSha256
    }
  ];

  // 12. The v2 aggregate: the production judgment of the v2 family.
  const reviewOrder = FROZEN_SIX.map((source) => String(source.order));
  const precommit = buildValidatedReviewPrecommitV2({
    runId: RUN_ID, registryOrder: reviewOrder, reviewOrder,
    firstSessionId: "b6ae-c-six-first", secondSessionId: "b6ae-c-six-second",
    secondPassSentinelPosition: 5, contractRoot: ACCEPTANCE_ROOT,
  });
  assert.equal(precommit.ok, true, `the v2 precommit must be valid: ${precommit.codes.join(",")}`);
  const verdict = evaluateB6AggregateV2({
    precommit: precommit.precommit,
    rows: reviewRows,
    sentinel: { reviews: sentinelReviews },
    authority,
    expected: {
      rubricSha256: protocol.protocol.rubricSha256,
      promptSha256: protocol.protocol.promptSha256,
      runId: RUN_ID,
      registrySha256: "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454"
    }
  });
  assert.equal(verdict.ok, true, `the v2 aggregate must be positive: ${JSON.stringify(verdict.failures)}`);

  // 13. The lock, the precommit and the review rows of the candidate.
  const lock = syntheticLock();
  lock.runId = RUN_ID;
  lock.displayMode = "v2";
  lock.executionClosure.contractInputs = contractInputs;
  lock.executionClosure.fileCount = contractInputs.length;
  fs.writeFileSync(
    path.join(evidenceRoot, "00-candidate-lock.json"),
    `${JSON.stringify(lock, null, 2)}\n`,
    { mode: 0o600 }
  );
  fs.writeFileSync(
    path.join(evidenceRoot, "00-review-precommit.json"),
    `${JSON.stringify(precommit.precommit, null, 2)}\n`,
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
      bvids: reviewOrder,
      candidateAuthorityV2: authority,
      verdict: { positive: true, counts: {}, threshold: {}, failures: [] }
    }, null, 2)}\n`,
    { mode: 0o600 }
  );
  const reviewRowsFile = path.join(root, "review-rows.json");
  fs.writeFileSync(reviewRowsFile, `${JSON.stringify(reviewRows, null, 2)}\n`, { mode: 0o600 });
  const sentinelFile = path.join(root, "sentinel-reviews.json");
  fs.writeFileSync(sentinelFile, `${JSON.stringify(sentinelReviews, null, 2)}\n`, { mode: 0o600 });

  // 14. The SEALED prepared dependency object.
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

  return {
    root,
    environment,
    privateRoot,
    evidenceRoot,
    outputRoot,
    stageRoot,
    logger,
    port: isolatedSources[0].port,
    runtime: isolatedSources[0].runtime,
    isolatedSources,
    protocol,
    contractInputs,
    captures,
    sources,
    rows,
    machineRowsByOrder,
    displayBundles,
    authority,
    reviewRows,
    sentinelReviews,
    preparedDependencyFile,
    lock,
    precommit,
    reviewRowsFile,
    sentinelFile
  };
}
