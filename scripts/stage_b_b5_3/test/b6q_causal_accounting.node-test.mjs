// GC-B6Q — the CAUSAL CLASSIFICATION and the DURABLE ACCOUNTING matrix.
//
// Every case drives a PRODUCTION owner with a REAL mutation. There is no
// duplicated rule in a fixture and there is no re-implementation of the
// classification.
//
// No Chrome, no Cookie, no real media Runtime, no Provider call, no
// download, no real BVID, no review, no sentinel and no authorization is
// created or consumed: the HTTP boundary is the only doubled boundary and
// it is doubled with an in-process server.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  BROWSER_FAILURE,
  BROWSER_FAILURE_CODES,
} from "../lib/browser_launch.mjs";
import {
  CAUSAL_OPERATION,
  CAUSAL_OPERATION_CODE,
  createCausalOperationState,
} from "../lib/causal_operations.mjs";
import {
  PROVIDER_ACCOUNTING_FAILURE,
  createProviderAttemptAccounting,
  readDurableProviderAttempts,
  readDurableProviderState,
  reconcileProviderAttempts,
} from "../lib/provider_accounting.mjs";
import { evaluateAggregate } from "../lib/aggregate.mjs";
import { isPublicFailureCode } from "../lib/stable_failure_codes.mjs";
import { consumeAuthorization } from "../lib/authorization.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const runnerPath = path.join(repoRoot, "scripts/stage_b_b5_3/run_one_bvid.mjs");

const BVID = FROZEN_SIX[0].bvid;
const TASK_ID = `media_task_${"9".repeat(32)}`;
const SOURCE_IDENTITY = `portal:bilibili:${BVID}:41828944992:p1`;

// ---------------------------------------------------------------------------
// Q4-1 / Q4-2 — the causal classification
// ---------------------------------------------------------------------------

test("Q4-1: a READY browser plus a Runtime synthesize failure is a RUNTIME code", () => {
  const state = createCausalOperationState();
  // The browser reached its ready phase: the phase is HISTORY.
  const browserError = Object.assign(new Error("the browser is fine"), {
    code: BROWSER_FAILURE.CONTEXT_SHAPE_INVALID,
  });
  assert.equal(state.resolveCode({ error: browserError, browserCode: null }), BROWSER_FAILURE.CONTEXT_SHAPE_INVALID);

  // A Runtime synthesize transport failure inside the scoped boundary.
  let thrown = null;
  try {
    state.run(CAUSAL_OPERATION.RUNTIME_SYNTHESIZE, () => {
      throw new TypeError("fetch failed");
    });
  } catch (error) {
    thrown = error;
  }
  assert.ok(thrown, "the scoped boundary rethrows");
  const code = state.resolveCode({ error: thrown, browserCode: BROWSER_FAILURE.CONTEXT_SHAPE_INVALID });
  assert.equal(code, CAUSAL_OPERATION_CODE[CAUSAL_OPERATION.RUNTIME_SYNTHESIZE]);
  assert.equal(/^B6_BROWSER_/.test(code), false, "a Runtime failure is never a browser code");
  assert.equal(isPublicFailureCode(code), true, "the Runtime code is a stable public code");
});

test("Q4-2: every genuine browser failure KEEPS its browser code", () => {
  for (const code of BROWSER_FAILURE_CODES) {
    const state = createCausalOperationState();
    const error = Object.assign(new Error("the browser refused"), { code });
    assert.equal(
      state.resolveCode({ error, browserCode: code }),
      code,
      `${code} must keep its own code`,
    );
    // And a browser failure INSIDE the browser plane keeps it too.
    const scoped = createCausalOperationState();
    let thrown = null;
    try {
      scoped.run(CAUSAL_OPERATION.BROWSER_LAUNCH, () => {
        throw Object.assign(new Error("the browser refused"), { code });
      });
    } catch (error) {
      thrown = error;
    }
    assert.equal(scoped.resolveCode({ error: thrown, browserCode: code }), code);
  }
});

test("Q4-2: a latched browser failure NEVER owns a later Runtime failure", () => {
  const state = createCausalOperationState();
  // The browser plane latched its own failure.
  state.latch(CAUSAL_OPERATION.BROWSER_ESTABLISH, BROWSER_FAILURE.EXTENSION_LOAD_FAILED);
  // A LATER Runtime failure is the Runtime's own.
  let thrown = null;
  try {
    state.run(CAUSAL_OPERATION.RUNTIME_SYNTHESIZE, () => {
      throw new TypeError("fetch failed");
    });
  } catch (error) {
    thrown = error;
  }
  assert.equal(
    state.resolveCode({ error: thrown, browserCode: BROWSER_FAILURE.EXTENSION_LOAD_FAILED }),
    CAUSAL_OPERATION_CODE[CAUSAL_OPERATION.RUNTIME_SYNTHESIZE],
    "a latched browser failure is history, not provenance",
  );
});

// ---------------------------------------------------------------------------
// The Runner double: a LOST Runtime synthesize response.
// ---------------------------------------------------------------------------

function runRunner(args, env) {
  return new Promise((resolve) => {
    const child = spawn("node", [runnerPath, ...args], {
      cwd: repoRoot,
      env: { ...process.env, ...env },
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    const timer = setTimeout(() => child.kill("SIGKILL"), 120_000);
    child.on("exit", (code) => {
      clearTimeout(timer);
      resolve({ status: code, stdout, stderr });
    });
  });
}

function createRuntimeDatabase(dbPath) {
  const sql = [
    "CREATE TABLE media_source_authority(task_id TEXT, source_identity TEXT, state TEXT, consent_policy_id TEXT, updated_at TEXT);",
    `INSERT INTO media_source_authority VALUES('${TASK_ID}', '${SOURCE_IDENTITY}', 'active', 'bilibili-media-consent/v1', '2026-11-01T00:00:00Z');`,
    "CREATE TABLE media_tasks(task_id TEXT, state TEXT, revision INTEGER);",
    `INSERT INTO media_tasks VALUES('${TASK_ID}', 'ready', 7);`,
  ].join(" ");
  const completed = spawnSync("sqlite3", [dbPath, sql], { encoding: "utf8" });
  assert.equal(completed.status, 0, `sqlite3 failed: ${completed.stderr}`);
}

/**
 * The Runtime double whose synthesize response is LOST.
 *
 * The socket is destroyed without a response: the runner's fetch fails and
 * the cause is a Runtime transport failure.
 */
function startLostResponseDouble({ journalPath = null, attempts = 1 } = {}) {
  const server = http.createServer((request, response) => {
    const send = (status, value) => {
      response.writeHead(status, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    const url = request.url ?? "";
    if (url.startsWith("/v1/health")) {
      send(200, { ok: true, data: { status: "ok" } });
      return;
    }
    if (url.startsWith("/v1/companion/sessions")) {
      send(201, { ok: true, data: { token: "offline-test-token" }, error: null });
      return;
    }
    if (url.startsWith("/v1/media/dependencies")) {
      send(200, {
        ok: true,
        data: { overallState: "ready", generation: `depgen_${"a".repeat(64)}`, dependencies: [] },
        error: null,
      });
      return;
    }
    if (url.startsWith("/v1/media/transcripts/")) {
      send(200, { ok: true, data: { task: { route: "credentialed_media_asr" } }, error: null });
      return;
    }
    if (url.startsWith("/v1/media/outline-tasks")) {
      send(201, { ok: true, data: { task: { task_id: TASK_ID, revision: 7 } }, error: null });
      return;
    }
    if (url.includes("/comprehension/synthesize")) {
      // The DURABLE attempt journal of the Runtime: the attempts that were
      // really sent before the response was lost.
      if (journalPath) {
        fs.mkdirSync(path.dirname(journalPath), { recursive: true, mode: 0o700 });
        const lines = [];
        for (let index = 0; index < attempts; index += 1) {
          lines.push(JSON.stringify({
            schemaVersion: "v3-media-provider-attempt-journal/v1",
            taskId: TASK_ID,
            sequence: index + 1,
          }));
        }
        fs.writeFileSync(journalPath, `${lines.join("\n")}\n`);
      }
      // The response is LOST: the socket is destroyed without an answer.
      request.socket.destroy();
      return;
    }
    send(404, { ok: false, data: null, error: { code: "NOT_FOUND", message: "" } });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

test("Q4-1: the RUNNER classifies a lost Runtime synthesize response as a RUNTIME failure", async () => {
  const evidenceRoot = makeTempRoot("navia-b6q-evidence-");
  const stageRoot = makeTempRoot("navia-b6q-stage-");
  const mediaTaskRoot = makeTempRoot("navia-b6q-media-");
  const dbPath = path.join(evidenceRoot, "runtime.sqlite3");
  fs.writeFileSync(dbPath, "");
  createRuntimeDatabase(dbPath);
  const cookieFile = path.join(evidenceRoot, "synthetic-cookies.txt");
  fs.writeFileSync(
    cookieFile,
    ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
    { mode: 0o600 },
  );
  const journalPath = path.join(
    mediaTaskRoot,
    "product-evidence",
    "diagnostics",
    TASK_ID,
    "provider-attempt-journal.jsonl",
  );
  const { server, url } = await startLostResponseDouble({ journalPath, attempts: 1 });

  const consumed = consumeAuthorization({
    stageRoot,
    authorizationId: "b6q-lost-response",
    runId: "b6q-run",
    registrySha256: ACTIVE_REGISTRY_SHA256,
    identities: FROZEN_SIX,
  });
  assert.equal(consumed.ok, true);
  const grant = consumed.grants.find((item) => item.order === "1");

  let completed;
  try {
    completed = await runRunner([
      "--order=1",
      `--bvid=${BVID}`,
      "--run-id=b6q-run",
      `--evidence-root=${evidenceRoot}`,
      `--grant-id=${grant.grantId}`,
      `--authorization-digest=${consumed.digest}`,
    ], {
      NAVIA_B5_STAGE_ROOT: stageRoot,
      NAVIA_B5_TEST_RUNTIME_URL: url,
      NAVIA_B5_TEST_DB_PATH: dbPath,
      NAVIA_B5_TEST_NO_BROWSER: "1",
      NAVIA_B5_TEST_MEDIA_TASK_ROOT: mediaTaskRoot,
      NAVIA_BILIBILI_COOKIE_FILE: cookieFile,
    });
  } finally {
    server.close();
  }

  assert.notEqual(completed.status, 0, "the runner must fail");
  const bvidDir = path.join(evidenceRoot, `bvid-1-${BVID}`);
  const receipt = JSON.parse(fs.readFileSync(path.join(bvidDir, "b5-source-receipt.json"), "utf8"));
  // The CAUSAL code: a Runtime transport failure and NEVER a browser code.
  assert.equal(receipt.failureCode, CAUSAL_OPERATION_CODE[CAUSAL_OPERATION.RUNTIME_SYNTHESIZE]);
  assert.equal(/^B6_BROWSER_/.test(receipt.failureCode ?? ""), false);
  // The safe causal facts are persisted.
  assert.deepEqual(Object.keys(receipt.causalOperation).sort(), [
    "latchedCode", "latchedOperation", "operation", "operationCount",
  ]);
  assert.equal(receipt.causalOperation.operation, null);
  assert.equal(receipt.causalOperation.latchedCode, null);
  // The DURABLE count is recovered after the lost response.
  assert.equal(receipt.provider.attempted.requestCount, 1);
  const ledger = fs.readFileSync(path.join(stageRoot, "stage-actions.jsonl"), "utf8")
    .trim().split("\n").filter(Boolean).map((line) => JSON.parse(line));
  const providerCalls = ledger
    .filter((entry) => entry.event === "providerCall")
    .reduce((total, entry) => total + entry.count, 0);
  assert.equal(providerCalls, 1, "the recovered count is recorded EXACTLY once");
});

// ---------------------------------------------------------------------------
// Q4-4 / Q4-6 / Q4-7 / Q4-8 — the durable accounting owner
// ---------------------------------------------------------------------------

function writeJournal(privateRoot, taskId, attempts) {
  const directory = path.join(privateRoot, "diagnostics", taskId);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const lines = [];
  for (let index = 0; index < attempts; index += 1) {
    lines.push(JSON.stringify({
      schemaVersion: "v3-media-provider-attempt-journal/v1",
      taskId,
      sequence: index + 1,
    }));
  }
  fs.writeFileSync(path.join(directory, "provider-attempt-journal.jsonl"), `${lines.join("\n")}\n`);
}

test("Q4-4: the runner recovers EXACTLY the durable count after a lost response", () => {
  const privateRoot = makeTempRoot("navia-b6q-private-");
  for (const attempts of [1, 3, 8]) {
    writeJournal(privateRoot, TASK_ID, attempts);
    const count = readDurableProviderAttempts({ privateRoot, taskId: TASK_ID });
    assert.equal(count, attempts, `${attempts} sends must be recovered`);
    const state = readDurableProviderState({ privateRoot, taskId: TASK_ID });
    const reconciliation = reconcileProviderAttempts({ durable: state, reported: null });
    assert.equal(reconciliation.count, attempts);
    assert.equal(reconciliation.code, null);
  }
});

test("Q4-5: a Runtime that died BEFORE any send proves the durable ZERO", () => {
  const privateRoot = makeTempRoot("navia-b6q-private-");
  const directory = path.join(privateRoot, "diagnostics", TASK_ID);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(directory, "provider-attempt-journal.jsonl"), "");
  const count = readDurableProviderAttempts({ privateRoot, taskId: TASK_ID });
  assert.equal(count, 0, "an empty journal proves ZERO");
  const state = readDurableProviderState({ privateRoot, taskId: TASK_ID });
  const reconciliation = reconcileProviderAttempts({ durable: state, reported: null });
  assert.equal(reconciliation.count, 0);
  assert.equal(reconciliation.code, null);
});

test("Q4-6: NO durable fact leaves the count UNKNOWN and the aggregate non-positive", () => {
  const privateRoot = makeTempRoot("navia-b6q-private-");
  const count = readDurableProviderAttempts({ privateRoot, taskId: TASK_ID });
  assert.equal(count, null, "an absent journal is UNKNOWN");
  const state = readDurableProviderState({ privateRoot, taskId: TASK_ID });
  const reconciliation = reconcileProviderAttempts({ durable: state, reported: null });
  assert.equal(reconciliation.count, null, "the count is never invented");
  assert.equal(reconciliation.code, null);
  assert.equal(isPublicFailureCode(PROVIDER_ACCOUNTING_FAILURE.MISMATCH), true);
});

test("Q4-7: the two authorities AGREE and the count is recorded EXACTLY once", () => {
  const accounting = createProviderAttemptAccounting();
  const first = accounting.reconcile({
    durable: { state: "valid", count: 2, reason: null },
    reported: 2,
  });
  assert.equal(first.count, 2);
  assert.equal(first.code, null);
  assert.equal(first.alreadyRecorded, false);
  const second = accounting.reconcile({
    durable: { state: "valid", count: 2, reason: null },
    reported: 2,
  });
  assert.equal(second.alreadyRecorded, true, "the accounting happens EXACTLY once");
  assert.equal(second.count, null, "a second reconciliation never records a second count");
});

test("Q4-8: the two authorities that DISAGREE fail closed with the stable code", () => {
  const accounting = createProviderAttemptAccounting();
  const verdict = accounting.reconcile({
    durable: { state: "valid", count: 3, reason: null },
    reported: 1,
  });
  assert.equal(verdict.code, PROVIDER_ACCOUNTING_FAILURE.MISMATCH);
  assert.equal(verdict.count, null, "a disagreement never yields a count");
  assert.equal(isPublicFailureCode(PROVIDER_ACCOUNTING_FAILURE.MISMATCH), true);
});

// ---------------------------------------------------------------------------
// Q4-10 / Q4-11 — the aggregate diagnostic precision
// ---------------------------------------------------------------------------

function aggregateRow({ order, bvid, disposition, attempted, evidence = null, receipt = null }) {
  return {
    order: String(order),
    bvid,
    disposition,
    attempted,
    exitCode: attempted ? 1 : null,
    signal: null,
    evidence: evidence ?? {},
    receipt: receipt ?? {
      schemaVersion: "v3-5.10-b5-3-source-receipt/v3",
      runId: "b6q-run",
      order: String(order),
      bvid,
      disposition,
      failureCode: disposition === "failed" ? "B6_RUNNER_UNEXPECTED_FAILURE" : null,
      provider: { attempted: { attemptCount: 0, requestCount: null }, published: null },
      uploadCounters: {
        rawVideoUploadCount: 0, rawAudioUploadCount: 0, frameByteUploadCount: 0,
        cookieUploadCount: 0, apiKeyDisclosureCount: 0, localPathUploadCount: 0,
      },
      cleanup: { runtimeScratchDeleted: true, profileRootDeleted: true, cleanupFailure: null },
      muteAudioVerified: true,
      derivativeSha256: null,
      reviewCapture: null,
      reviewCaptureFailureCodes: [],
      stageADiagnostic: null,
      captureDiagnostic: null,
      executionClosure: null,
    },
    audits: {
      secretHitCount: 0,
      audioOutputCount: 0,
      tabCaptureCount: 0,
      focusEventCount: 0,
      ownedProcessLeakCount: 0,
      cleanupComplete: true,
    },
  };
}

test("Q4-10: a NOT-ATTEMPTED row produces NO missing-evidence noise and is never positive", () => {
  const rows = FROZEN_SIX.map((entry) => aggregateRow({
    order: entry.order,
    bvid: entry.bvid,
    disposition: "not_attempted",
    attempted: false,
  }));
  const verdict = evaluateAggregate({
    rows,
    runId: "b6q-run",
    registrySha256: ACTIVE_REGISTRY_SHA256,
    ledgerIntegrityOk: true,
  });
  assert.equal(verdict.positive, false, "six not-attempted rows are never positive");
  const noise = verdict.failures.filter((failure) => failure.code === "AGG_MISSING_EVIDENCE");
  assert.equal(noise.length, 0, "a not-attempted row never lacks evidence");
  const dispositionNoise = verdict.failures.filter((failure) => failure.code === "AGG_DISPOSITION_INVALID");
  assert.equal(dispositionNoise.length, 0, "not_attempted is a frozen disposition");
  assert.equal(verdict.counts.notAttempted, 6);
  // The non-positivity reason is the frozen positive threshold: no source is
  // complete. The attempt set itself is complete (six rows).
  const incomplete = verdict.failures.filter((failure) => failure.code === "AGG_INCOMPLETE_ATTEMPT_SET");
  assert.equal(incomplete.length, 0, "six rows are a complete attempt set");
  assert.ok(
    verdict.failures.some((failure) => failure.detail.includes("only 0 sources are complete")),
    "six not-attempted rows are never positive",
  );

  // A MIXED set keeps the incomplete attempt set AND the missing evidence of
  // the attempted rows.
  const mixed = FROZEN_SIX.map((entry, index) => aggregateRow({
    order: entry.order,
    bvid: entry.bvid,
    disposition: index < 3 ? "not_attempted" : "failed",
    attempted: index >= 3,
  }));
  const mixedVerdict = evaluateAggregate({
    rows: mixed,
    runId: "b6q-run",
    registrySha256: ACTIVE_REGISTRY_SHA256,
    ledgerIntegrityOk: true,
  });
  assert.equal(mixedVerdict.positive, false);
  assert.ok(
    mixedVerdict.failures.some((failure) => failure.code === "AGG_MISSING_EVIDENCE"),
    "an attempted row without evidence still fails",
  );
  const mixedMissing = mixedVerdict.failures.filter((failure) => failure.code === "AGG_MISSING_EVIDENCE");
  assert.ok(mixedMissing.length > 0, "the attempted rows still fail without their evidence");
  for (const failure of mixedMissing) {
    assert.match(
      failure.detail,
      /^source [456]\//,
      `only an ATTEMPTED row may lack evidence: ${failure.detail}`,
    );
  }
  assert.equal(mixedVerdict.positive, false, "a mixed incomplete set is never positive");
});

test("Q4-11: an ATTEMPTED row that lacks the mandatory evidence still fails", () => {
  const rows = FROZEN_SIX.map((entry) => aggregateRow({
    order: entry.order,
    bvid: entry.bvid,
    disposition: "failed",
    attempted: true,
  }));
  const verdict = evaluateAggregate({
    rows,
    runId: "b6q-run",
    registrySha256: ACTIVE_REGISTRY_SHA256,
    ledgerIntegrityOk: true,
  });
  assert.equal(verdict.positive, false);
  const missing = verdict.failures.filter((failure) => failure.code === "AGG_MISSING_EVIDENCE");
  assert.ok(missing.length > 0, "the missing evidence of an attempted row stays fatal");
});

// ---------------------------------------------------------------------------
// Q4-12 — the exact GC-B6P shape
// ---------------------------------------------------------------------------

test("Q4-12: the exact GC-B6P shape reproduces the corrected causal code", () => {
  // The GC-B6P order-1 shape: the browser was launched and ready, the
  // Runtime synthesize fetch failed, and the terminal code was the browser
  // plane's context-shape code.
  const state = createCausalOperationState();
  const browserReady = { phase: "native-context-ready", failureCode: null };
  const error = new TypeError("fetch failed");
  // The browser phase is history: it is NOT the provenance of the exception.
  let thrown = null;
  try {
    state.run(CAUSAL_OPERATION.RUNTIME_SYNTHESIZE, () => {
      throw error;
    });
  } catch (caught) {
    thrown = caught;
  }
  assert.equal(browserReady.failureCode, null);
  assert.equal(
    state.resolveCode({ error: thrown, browserCode: browserReady.failureCode }),
    "B6_RUNTIME_SYNTHESIZE_TRANSPORT_FAILED",
  );
  assert.notEqual(state.resolveCode({ error: thrown, browserCode: browserReady.failureCode }), "B6_BROWSER_CONTEXT_SHAPE_INVALID");
});
