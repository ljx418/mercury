// GC-B6AE-C (D0/T23): the REAL runner after the synthesis.
//
// The duty: drive the ACTUAL runner after the synthesis with ONLY the
// external Provider, the network and the real input replaced.  Prove ONE
// display POST, the bounded poll, the exact generation read, no GET side
// effect and no false source completion.
//
// The replaced boundaries:
//
//   * the PROVIDER: the FROZEN, supported Provider metadata stays in the
//     registry and the LAST HTTP send is pointed at a LOCAL stub.  No
//     Provider, no network and no real key are involved.
//   * the REAL INPUT: the task is seeded by the portal fixture owner, so
//     the acquisition never runs.
//   * the GRANT and the COOKIE: the synthetic grant of the offline
//     authorization owner and an author made synthetic Cookie file.  The
//     normal authorization gate is NOT removed: the runner verifies the
//     grant and reads the Cookie exactly as it always does.
//
// The runner, the Runtime, the display service, the capture and the
// publisher are the REAL ones.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { consumeAuthorization } from "../lib/authorization.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { closeOwnedRuntime } from "./_fixtures/six_source_composition.mjs";
import { CANDIDATE_DEPENDENCY_ENV, resolveCandidateDependencies, writeCandidateDependencyFile } from "../lib/candidate_dependencies.mjs";
import { readDisplayWorkspace } from "../lib/display_v2.mjs";
import { resolvePrivateFile } from "../lib/review_capture.mjs";
import { buildOperatorPythonEnvironment } from "./_fixtures/operator_python_environment.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const RUNTIME_ROOT = path.join(REPO_ROOT, "services/local-runtime");
const SEEDER = path.join(HERE, "_fixtures", "seed_display_task.py");
const RUNNER = path.join(HERE, "..", "run_one_bvid.mjs");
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

async function waitForRuntime(port, runtime, diagnostic, timeoutMs = 120_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (runtime.exitCode !== null || runtime.signalCode !== null) {
      throw new Error(`The owned Runtime exited before health: ${diagnostic()}`);
    }
    try {
      const response = await fetch(`http://127.0.0.1:${port}/v1/health`);
      if (response.ok) return;
    } catch { /* still starting */ }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`the runtime on port ${port} did not become healthy`);
}

function ownedEnvironment(root) {
  const dbPath = path.join(root, "navia.sqlite3");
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
    NAVIA_LOCAL_FILES_EXTENSION_ID: TEST_EXTENSION_ID
  };
}

/**
 * The RUNTIME wrapper: the real application with the TEST ONLY Provider
 * send boundary.
 *
 * The registry, the Provider metadata, the Origin policy and the consent
 * flow are the REAL ones.  Only the LAST HTTP send is replaced: the
 * Provider instance keeps the frozen, supported identity and model and
 * its base URL points at the LOCAL stub, with a synthetic key that is not
 * a credential of any Provider.
 */
const RUNTIME_WRAPPER = `
import os
import sys
import json
from pathlib import Path
import httpx
import time
from starlette.responses import JSONResponse

sys.path.insert(0, ${JSON.stringify(RUNTIME_ROOT)})

import navia_runtime.app as runtime_app
sys.path.insert(0, ${JSON.stringify(path.join(HERE, "_fixtures"))})
from authored_display_runtime import install_authored_input
install_authored_input(runtime_app)
from navia_runtime.modules.media_companion.comprehension.synthesis import (
    MiniMaxGroundedSynthesisProvider,
)
from navia_runtime.modules.media_companion.vision.provider_settings import (
    VisionProviderStore, MemorySecretStore,
)

artifact = json.loads(Path(os.environ["NAVIA_B6_ARTIFACT"]).read_text())
candidate = {
    "brief": {key: artifact["brief"][key] for key in ("text", "evidenceIds")},
    "claims": [{key: claim[key] for key in ("text", "evidenceIds")} for claim in artifact["claims"]],
    "chapters": [{key: chapter[key] for key in ("title", "thesis", "evidenceIds", "relationToPrevious")} for chapter in artifact["chapters"]],
    "unresolvedEvidenceConflict": False,
}
spec = next(item for item in VisionProviderStore.catalog() if item["id"] == "minimax-cn-openai-vision")
store = VisionProviderStore(os.environ["NAVIA_VISION_PROVIDER_DB_PATH"], MemorySecretStore())
store.upsert(spec["id"], {"apiKey": "synthetic-offline-credential-not-real-0000", "model": spec["defaultModel"]})
store.update_test_status(spec["id"], {"status": "ok"})
store.select(spec["id"])
runtime_app.vision_provider_store = store


def send(request):
    payload = json.loads(json.loads(request.content)["messages"][-1]["content"])
    if payload["task"] == "extract_grounded_chapter_candidates":
        content = {"summary": "Synthetic fixture summary", "sections": [
            {"title": "Synthetic section", "thesis": "Synthetic supported section",
             "keyPoints": ["Synthetic fixture fact"],
             "evidenceIds": [item["evidenceId"] for item in payload["evidence"]], "evidenceNote": ""}
        ]}
    else:
        index = payload["evidenceIndex"]
        transcripts = [item for item in index if item["kind"] == "transcript"]
        anchors = [transcripts[0], transcripts[len(transcripts) // 2], transcripts[-1]]
        content = {
            "brief": {"text": candidate["brief"]["text"], "evidenceIds": [item["evidenceId"] for item in anchors]},
            "claims": [
                {"text": candidate["claims"][0]["text"], "evidenceIds": [anchors[0]["evidenceId"]]},
                {"text": candidate["claims"][1]["text"], "evidenceIds": [anchors[-1]["evidenceId"]]},
            ],
            "chapters": [
                {"title": "Synthetic chapter " + str(i + 1),
                 "thesis": "A synthetic supported chapter statement.",
                 "evidenceIds": list(dict.fromkeys([item["evidenceId"]] + ([index[0]["evidenceId"]] if i == 0 else []) + ([index[-1]["evidenceId"]] if i == 2 else []))),
                 "relationToPrevious": "opening" if i == 0 else "continuation"}
                for i, item in enumerate(anchors)
            ],
            "unresolvedEvidenceConflict": False,
        }
    return httpx.Response(200, json={"choices": [{"message": {"role": "assistant", "content": json.dumps(content)}, "finish_reason": "stop"}]})


def provider_factory():
    adapter = runtime_app.create_grounded_media_synthesis_provider()
    adapter.client_factory = lambda: httpx.Client(transport=httpx.MockTransport(send), trust_env=False)
    return adapter


runtime_app.media_comprehension_service._synthesis_provider_factory = provider_factory

@runtime_app.app.middleware("http")
async def observe_owned_http(request, call_next):
    started = time.monotonic()
    if os.environ["NAVIA_B6_FAIL_DISPLAY_FRAME"] == "1" and "/frames/" in request.url.path and request.url.path.startswith("/v2/"):
        response = JSONResponse({"error": {"code": "DISPLAY_SOURCE_UNAVAILABLE"}}, status_code=503)
    else:
        response = await call_next(request)
    with Path(os.environ["NAVIA_B6_HTTP_TRACE"]).open("a") as output:
        output.write(json.dumps({"method": request.method, "path": request.url.path,
                                 "status": response.status_code, "started": started,
                                 "finished": time.monotonic()}) + "\\n")
    return response

print("STUB READY", flush=True)

import uvicorn

uvicorn.run(
    runtime_app.app,
    host="127.0.0.1",
    port=int(os.environ["NAVIA_B6_RUNTIME_PORT"]),
    log_level="warning",
)
`;

for (const { failFrameRead, failFinalAudit } of [
  { failFrameRead: false, failFinalAudit: false },
  { failFrameRead: true, failFinalAudit: false },
  { failFrameRead: false, failFinalAudit: true },
]) {
test(`the real runner drives the display stage after synthesis (frame read failure=${failFrameRead}, final audit failure=${failFinalAudit})`, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-b6ae-c-t23-"));
  const environment = ownedEnvironment(root);
  const evidenceRoot = path.join(root, "evidence");
  fs.mkdirSync(evidenceRoot, { mode: 0o700 });
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  const privateRoot = path.join(root, "private");
  fs.mkdirSync(privateRoot, { mode: 0o700 });

  // 1. The portal fixture seeds the REAL task of the frozen source.  The
  //    acquisition never runs, so the runner finds the task READY and the
  //    real input boundary is replaced.
  const seeded = spawnSync(
    path.join(RUNTIME_ROOT, ".venv/bin/python"),
    [
      SEEDER,
      `--bvid=${BVID}`,
      `--task-seed=c7${"b".repeat(30)}`,
      "--provider-id=minimax-cn-openai-vision",
      "--endpoint-class=minimax_chat_completions",
      "--model-id=minimax-cn-vision-offline-double"
    ],
    {
      cwd: REPO_ROOT,
      encoding: "utf8",
      env: buildOperatorPythonEnvironment({
        childEnvironment: { ...process.env, ...environment },
        runtimeImportRoot: RUNTIME_ROOT
      })
    }
  );
  assert.equal(seeded.status, 0, `the seeder must succeed: ${seeded.stderr}`);
  const facts = JSON.parse(String(seeded.stdout).trim().split("\n").pop());

  // 2. The LOCAL Provider stub: it answers the completion with the SAME
  //    contract valid V2.1 derivative the fixture published.
  const artifactPath = resolvePrivateFile(
    path.join(environment.NAVIA_MEDIA_TASK_ROOT, "product-evidence"),
    facts.derivativeRelativePath
  );
  assert.ok(artifactPath, "the published immutable derivative must resolve inside the owned evidence root");

  // 3. The REAL Runtime with the stub send boundary.
  const runtimePort = await freePort();
  const wrapper = path.join(root, "runtime_wrapper.py");
  fs.writeFileSync(wrapper, RUNTIME_WRAPPER, { mode: 0o600 });
  const runtime = spawn(
    path.join(RUNTIME_ROOT, ".venv/bin/python"),
    [wrapper],
    {
      cwd: RUNTIME_ROOT,
      env: buildOperatorPythonEnvironment({
        // The FINAL authored child environment.
        childEnvironment: {
          ...process.env,
          ...environment,
          PYTHONPATH: ".",
          NAVIA_B6_ARTIFACT: artifactPath,
          NAVIA_B6_AUTHORED_INPUT_FILE: path.join(environment.NAVIA_MEDIA_TASK_ROOT, "authored-input-facts.json"),
          NAVIA_B6_RUNTIME_PORT: String(runtimePort),
          NAVIA_B6_FAIL_DISPLAY_FRAME: failFrameRead ? "1" : "0",
          NAVIA_B6_HTTP_TRACE: path.join(root, "http-trace.jsonl"),
          NAVIA_CHAT_PROVIDER: "minimax_chat_completions"
        },
        runtimeImportRoot: RUNTIME_ROOT
      }),
      stdio: ["ignore", "pipe", "pipe"]
    }
  );
  let runtimeOut = "";
  runtime.stdout.on("data", (chunk) => { runtimeOut += String(chunk); });
  runtime.stderr.on("data", (chunk) => { runtimeOut += String(chunk); });
  t.after(() => closeOwnedRuntime(runtime, root));
  await waitForRuntime(runtimePort, runtime, () => runtimeOut);
  const dependencyFile = path.join(root, "prepared-dependencies.json");
  writeCandidateDependencyFile(dependencyFile, resolveCandidateDependencies({
    repositoryRoot: REPO_ROOT,
    ownedRoot: root,
    environment: {
      ...process.env, ...environment,
      [CANDIDATE_DEPENDENCY_ENV.RUNTIME_PYTHON]: path.join(RUNTIME_ROOT, ".venv/bin/python")
    }
  }));

  // 4. The synthetic grant of the OFFLINE authorization owner and the
  //    author made synthetic Cookie file.  The normal authorization gate
  //    is NOT removed: the runner verifies the grant and reads the Cookie.
  const consumed = consumeAuthorization({
    stageRoot,
    authorizationId: "b6ae-c-offline-t23",
    runId: RUN_ID,
    registrySha256: ACTIVE_REGISTRY_SHA256,
    identities: FROZEN_SIX.map((entry) => ({ order: entry.order, bvid: entry.bvid }))
  });
  assert.equal(consumed.ok, true, JSON.stringify(consumed));
  const grant = consumed.grants.find((entry) => entry.order === "1");
  assert.ok(grant, "the offline authorization must issue the grant of the order 1");
  const cookieFile = path.join(root, "synthetic-cookie.txt");
  fs.writeFileSync(
    cookieFile,
    "# Netscape HTTP Cookie File\n"
    + ".bilibili.com\tTRUE\t/\tFALSE\t0\tSESSDATA\tsynthetic-local-value\n",
    { mode: 0o600 }
  );

  // 5. The REAL runner, with the offline browser and the owned Runtime.
  const auditFault = path.join(root, "owned-audit-fault.mjs");
  if (failFinalAudit) fs.writeFileSync(auditFault, `
import fs from "node:fs";
const original = fs.renameSync;
let fired = false;
fs.renameSync = function(source, target, ...rest) {
  if (!fired && String(target).endsWith("/b5-source-receipt.json")) {
    fired = true;
    throw new Error("owned injected final audit rename failure");
  }
  return original.call(this, source, target, ...rest);
};
`, { mode: 0o600 });
  const completed = spawnSync(
    process.execPath,
    [
      ...(failFinalAudit ? ["--import", auditFault] : []),
      RUNNER,
      "--order=1",
      `--bvid=${BVID}`,
      `--run-id=${RUN_ID}`,
      `--evidence-root=${evidenceRoot}`,
      `--grant-id=${grant.grantId}`,
      `--authorization-digest=${consumed.digest}`,
      "--display-mode=v2"
    ],
    {
      cwd: REPO_ROOT,
      encoding: "utf8",
      env: buildOperatorPythonEnvironment({
        // The FINAL authored child environment.  The runner's own Python
        // children inherit the verified guard root from it.
        childEnvironment: {
          ...process.env,
          ...environment,
          NAVIA_B5_STAGE_ROOT: stageRoot,
          NAVIA_BROWSER_EXECUTABLE: process.execPath,
          NAVIA_B6_CANDIDATE_DEPENDENCIES: dependencyFile,
          NAVIA_B5_TEST_NO_BROWSER: "1",
          NAVIA_B5_TEST_EXTENSION_ID: TEST_EXTENSION_ID,
          NAVIA_CHAT_PROVIDER: "minimax_chat_completions",
          NAVIA_B5_TEST_RUNTIME_URL: `http://127.0.0.1:${runtimePort}`,
          NAVIA_B5_TEST_DB_PATH: environment.NAVIA_DB_PATH,
          NAVIA_B5_TEST_MEDIA_TASK_ROOT: environment.NAVIA_MEDIA_TASK_ROOT,
          NAVIA_B6_PRIVATE_ROOT: privateRoot,
          NAVIA_BILIBILI_COOKIE_FILE: cookieFile
        },
        runtimeImportRoot: RUNTIME_ROOT
      }),
      timeout: 600_000
    }
  );
  const receiptPath = path.join(evidenceRoot, `bvid-1-${BVID}`, "b5-source-receipt.json");
  const receipt = fs.existsSync(receiptPath)
    ? JSON.parse(fs.readFileSync(receiptPath, "utf8"))
    : null;
  assert.ok(receipt, `the runner must write its durable receipt: ${completed.stdout}\n${completed.stderr}`);
  if (failFrameRead || failFinalAudit) assert.notEqual(receipt.disposition, "complete");
  else assert.equal(receipt.disposition, "complete",
    `the runner must complete the source: ${JSON.stringify(receipt.failureCode ?? null)}\n${completed.stdout}\n${completed.stderr}\n${runtimeOut.slice(-2000)}`);

  // 6. The DURABLE facts of the run.
  const ledgerPath = path.join(stageRoot, "stage-actions.jsonl");
  const events = fs.existsSync(ledgerPath)
    ? fs.readFileSync(ledgerPath, "utf8").split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line))
    : [];
  // ONE display POST: the display operation was reserved exactly once.
  const displayOperations = events.filter((event) => event.event === "displayOperation");
  assert.equal(displayOperations.length, 1, "the runner must send exactly ONE display POST");
  assert.ok(events.some((event) => event.event === "runtimeStart"));
  assert.equal(events.some((event) => event.event === "sourceCompletion"), !failFrameRead && !failFinalAudit);
  const trace = fs.readFileSync(path.join(root, "http-trace.jsonl"), "utf8").trim().split("\n").map(JSON.parse);
  const displayPosts = trace.filter((entry) => entry.method === "POST" && entry.path.endsWith("/display-representations"));
  assert.equal(displayPosts.length, 1, "count actual HTTP POSTs, not only an idempotent reservation");
  const displayReads = trace.filter((entry) => entry.method === "GET" && entry.path.startsWith("/v2/"));
  assert.ok(displayReads.length > 0);
  assert.ok(displayReads.at(-1).finished - displayPosts[0].started < 125);
  assert.equal(receipt.cleanup?.cleanupFailure ?? null, null);
  assert.equal(receipt.reviewDisplayAccountingKnown, true);
  assert.match(receipt.semanticGenerationId, /^[a-f0-9-]{36}$/);
  if (failFrameRead) {
    assert.ok(trace.some((entry) => entry.path.includes("/frames/") && entry.status === 503));
    assert.ok(!fs.existsSync(path.join(privateRoot, `display-1-${BVID}`)));
    return;
  }
  assert.equal(receipt.reviewDisplay.status, "captured");
  assert.equal(receipt.reviewDisplay.captureReceipt.status, "captured");
  assert.ok(Object.values(receipt.reviewDisplay.closure).every((closed) => closed === true));
  assert.equal(Object.hasOwn(receipt.reviewDisplay, "bundleDirectory"), false);
  if (failFinalAudit) {
    assert.equal(completed.status, 1);
    assert.equal(receipt.failureCode, "B6_RUNNER_UNEXPECTED_FAILURE");
  }
  // The journal of the display operation is DURABLE and it is read from
  // the REAL journal: the ledger events and the journal rows agree.
  const journalDirectory = path.join(
    environment.NAVIA_MEDIA_TASK_ROOT,
    "product-evidence",
    "display-journal",
    facts.taskId
  );
  const journalFiles = fs.existsSync(journalDirectory) ? fs.readdirSync(journalDirectory) : [];
  assert.equal(journalFiles.length, 1, "the display operation must have ONE durable journal");
  const journalRows = fs.readFileSync(path.join(journalDirectory, journalFiles[0]), "utf8")
    .split("\n").filter((line) => line.trim()).map((line) => JSON.parse(line));
  assert.equal(journalRows[0].event, "displayOperation");
  assert.ok(journalRows.some((row) => row.event === "pngPublished"), "the journal must carry the publication");
  // The display bundle of the source was written.
  const bundleDirectory = path.join(privateRoot, `display-1-${BVID}`);
  assert.ok(fs.existsSync(bundleDirectory), `the display bundle must exist: ${bundleDirectory}`);
  const frameReads = displayReads.filter((entry) => entry.path.includes("/frames/"));
  assert.ok(frameReads.length > 0);
  const generationIds = new Set(frameReads.map((entry) => entry.path.split("/display-generations/")[1].split("/")[0]));
  assert.equal(generationIds.size, 1, "every frame GET must bind the single committed generation");
  const beforeGet = fs.readFileSync(path.join(journalDirectory, journalFiles[0]));
  const session = await fetch(`http://127.0.0.1:${runtimePort}/v1/companion/sessions`, {
    method: "POST", headers: { origin: `chrome-extension://${TEST_EXTENSION_ID}` }
  });
  const token = (await session.json()).data.token;
  const headers = { origin: `chrome-extension://${TEST_EXTENSION_ID}`, authorization: `Bearer ${token}` };
  const workspace = await readDisplayWorkspace({ runtimePort, headers, taskId: facts.taskId });
  assert.equal(workspace.binding.taskId, facts.taskId);
  const rereadFrame = await fetch(`http://127.0.0.1:${runtimePort}${frameReads[0].path}`, { headers });
  assert.equal(rereadFrame.status, 200);
  assert.ok((await rereadFrame.arrayBuffer()).byteLength > 0);
  assert.deepEqual(fs.readFileSync(path.join(journalDirectory, journalFiles[0])), beforeGet,
    "workspace and exact-generation frame GETs must never reserve or decode");
});
}
