// GC-B6Q-R — the durable Provider attempt journal as an EXACT task authority.
//
// GC-B6Q-R closes the three Codex Majors of GC-B6Q:
//
//   1. the journal did not bind its records to the task or to a monotonic
//      sequence;
//   2. a present-but-corrupt journal was collapsed into the same value as
//      an absent one and could be overridden by the Runtime diagnostic;
//   3. the global cap and the pre-send durability were fail-open.
//
// Every case drives the PRODUCTION owners. The HTTP boundary is the only
// doubled boundary and it is doubled with an in-process server. There is NO
// Chrome, NO Cookie, NO media Runtime, NO Provider, NO download, NO real
// BVID, NO review, NO sentinel and NO authorization.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  JOURNAL_REASON,
  JOURNAL_STATE,
  PROVIDER_ACCOUNTING_FAILURE,
  PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS,
  PROVIDER_ATTEMPT_JOURNAL_SCHEMA,
  createProviderAttemptAccounting,
  readDurableProviderState,
  reconcileProviderAttempts,
} from "../lib/provider_accounting.mjs";
import { isPublicFailureCode } from "../lib/stable_failure_codes.mjs";
import { consumeAuthorization } from "../lib/authorization.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";
import { makeTempRoot } from "../lib/temp_roots.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, "../../..");
const runnerPath = path.join(repoRoot, "scripts/stage_b_b5_3/run_one_bvid.mjs");
const VECTORS_PATH = path.join(
  repoRoot,
  "scripts/stage_b_b5_3/test/_fixtures/provider_attempt_journal_vectors.json",
);

const BVID = FROZEN_SIX[0].bvid;
const TASK_ID = `media_task_${"6".repeat(32)}`;
const SOURCE_IDENTITY = `portal:bilibili:${BVID}:41828944992:p1`;

function vectors() {
  return JSON.parse(fs.readFileSync(VECTORS_PATH, "utf8"));
}

/** Write the journal at the REAL task-scoped path of the owner. */
function writeJournal(privateRoot, taskId, lines) {
  const directory = path.join(privateRoot, "diagnostics", taskId);
  fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
  const rendered = lines.map((line) => (
    typeof line === "string" ? line : JSON.stringify(line)
  ));
  const target = path.join(directory, "provider-attempt-journal.jsonl");
  fs.writeFileSync(target, rendered.map((line) => `${line}\n`).join(""));
  return target;
}

// ---------------------------------------------------------------------------
// R1 — the parity over the SHARED vectors
// ---------------------------------------------------------------------------

test("R1: the Node reader matches EVERY shared parity vector", () => {
  const data = vectors();
  const taskId = data.taskId;
  for (const vector of data.vectors) {
    const privateRoot = makeTempRoot("navia-b6qr-parity-");
    if (vector.kind === "unreadable-parent") {
      // The PARENT of the journal is not a directory: the read can not
      // succeed and it must NEVER read as absent.
      const parent = path.join(privateRoot, "diagnostics", taskId);
      fs.mkdirSync(path.dirname(parent), { recursive: true, mode: 0o700 });
      fs.writeFileSync(parent, "not a directory\n");
    } else if (vector.lines !== null) {
      writeJournal(privateRoot, taskId, vector.lines);
    }
    const state = readDurableProviderState({ privateRoot, taskId });
    assert.equal(state.state, vector.expected.state, `${vector.id}: the state`);
    assert.equal(state.count, vector.expected.count, `${vector.id}: the count`);
    assert.equal(state.reason, vector.expected.reason, `${vector.id}: the reason`);
  }
});

test("R1: an absent journal and a valid EMPTY journal are DIFFERENT states", () => {
  const data = vectors();
  const privateRoot = makeTempRoot("navia-b6qr-absent-");
  const absent = readDurableProviderState({ privateRoot, taskId: data.taskId });
  assert.equal(absent.state, JOURNAL_STATE.ABSENT);
  assert.equal(absent.count, null);
  writeJournal(privateRoot, data.taskId, []);
  const empty = readDurableProviderState({ privateRoot, taskId: data.taskId });
  assert.equal(empty.state, JOURNAL_STATE.VALID);
  assert.equal(empty.count, 0, "a valid empty journal proves ZERO");
});

test("R1: a foreign task id is TERMINAL and never counted", () => {
  const data = vectors();
  const privateRoot = makeTempRoot("navia-b6qr-foreign-");
  writeJournal(privateRoot, data.taskId, [
    { schemaVersion: PROVIDER_ATTEMPT_JOURNAL_SCHEMA, taskId: data.foreignTaskId, sequence: 1 },
  ]);
  const state = readDurableProviderState({ privateRoot, taskId: data.taskId });
  assert.equal(state.state, JOURNAL_STATE.INVALID);
  assert.equal(state.reason, JOURNAL_REASON.TASK_MISMATCH);
  assert.equal(state.count, null);
});

test("R1: a duplicate, a regressed and a gapped sequence are TERMINAL", () => {
  const data = vectors();
  const base = { schemaVersion: PROVIDER_ATTEMPT_JOURNAL_SCHEMA, taskId: data.taskId };
  const cases = {
    duplicate: [{ ...base, sequence: 1 }, { ...base, sequence: 1 }],
    regressed: [{ ...base, sequence: 2 }, { ...base, sequence: 1 }],
    gapped: [{ ...base, sequence: 1 }, { ...base, sequence: 3 }],
    firstNotOne: [{ ...base, sequence: 2 }],
  };
  for (const [label, lines] of Object.entries(cases)) {
    const privateRoot = makeTempRoot("navia-b6qr-seq-");
    writeJournal(privateRoot, data.taskId, lines);
    const state = readDurableProviderState({ privateRoot, taskId: data.taskId });
    assert.equal(state.state, JOURNAL_STATE.INVALID, label);
    assert.equal(state.reason, JOURNAL_REASON.SEQUENCE_INVALID, label);
  }
});

test("R1: a malformed, a truncated and an extra blank record are TERMINAL", () => {
  const data = vectors();
  for (const [label, lines] of Object.entries({
    malformed: ["{not json}"],
    truncated: ['{"schemaVersion": "v3-media-provider-attempt-journal/v1", "taskId"'],
    blank: ["   "],
  })) {
    const privateRoot = makeTempRoot("navia-b6qr-corrupt-");
    writeJournal(privateRoot, data.taskId, lines);
    const state = readDurableProviderState({ privateRoot, taskId: data.taskId });
    assert.equal(state.state, JOURNAL_STATE.INVALID, label);
    assert.equal(state.reason, JOURNAL_REASON.RECORD_INVALID, label);
  }
});

test("R1: a ninth record exceeds the frozen cap and yields NO count", () => {
  const data = vectors();
  const privateRoot = makeTempRoot("navia-b6qr-nine-");
  const lines = [];
  for (let sequence = 1; sequence <= PROVIDER_ATTEMPT_JOURNAL_MAX_RECORDS + 1; sequence += 1) {
    lines.push({ schemaVersion: PROVIDER_ATTEMPT_JOURNAL_SCHEMA, taskId: data.taskId, sequence });
  }
  writeJournal(privateRoot, data.taskId, lines);
  const state = readDurableProviderState({ privateRoot, taskId: data.taskId });
  assert.equal(state.state, JOURNAL_STATE.INVALID);
  assert.equal(state.reason, JOURNAL_REASON.CAP_EXCEEDED);
  assert.equal(state.count, null);
});

// ---------------------------------------------------------------------------
// R3 — the reconciliation semantics
// ---------------------------------------------------------------------------

test("R3: the reconciliation applies the five frozen semantics", () => {
  const valid = { state: JOURNAL_STATE.VALID, count: 3, reason: null };
  const invalid = { state: JOURNAL_STATE.INVALID, count: null, reason: JOURNAL_REASON.RECORD_INVALID };
  const absent = { state: JOURNAL_STATE.ABSENT, count: null, reason: null };

  // valid durable + equal reported -> the accepted exact count.
  const equal = reconcileProviderAttempts({ durable: valid, reported: 3 });
  assert.equal(equal.count, 3);
  assert.equal(equal.code, null);
  // valid durable + no response -> the accepted exact count.
  const lost = reconcileProviderAttempts({ durable: valid, reported: null });
  assert.equal(lost.count, 3);
  assert.equal(lost.code, null);
  // valid durable + unequal reported -> the stable mismatch failure.
  const unequal = reconcileProviderAttempts({ durable: valid, reported: 1 });
  assert.equal(unequal.count, null);
  assert.equal(unequal.code, PROVIDER_ACCOUNTING_FAILURE.MISMATCH);
  // invalid durable -> the stable journal-integrity failure, REGARDLESS of
  // the reported value.
  const corrupt = reconcileProviderAttempts({ durable: invalid, reported: 3 });
  assert.equal(corrupt.count, null);
  assert.equal(corrupt.code, PROVIDER_ACCOUNTING_FAILURE.JOURNAL_INVALID);
  // absent durable -> UNKNOWN: the reported value is NEVER a replacement.
  const missing = reconcileProviderAttempts({ durable: absent, reported: 1 });
  assert.equal(missing.count, null);
  assert.equal(missing.code, null);
  assert.equal(isPublicFailureCode(PROVIDER_ACCOUNTING_FAILURE.JOURNAL_INVALID), true);
  assert.equal(isPublicFailureCode(PROVIDER_ACCOUNTING_FAILURE.MISMATCH), true);
});

test("R3: the accounting happens EXACTLY ONCE", () => {
  const accounting = createProviderAttemptAccounting();
  const first = accounting.reconcile({
    durable: { state: JOURNAL_STATE.VALID, count: 2, reason: null },
    reported: 2,
  });
  assert.equal(first.count, 2);
  assert.equal(first.alreadyRecorded, false);
  const second = accounting.reconcile({
    durable: { state: JOURNAL_STATE.VALID, count: 2, reason: null },
    reported: 2,
  });
  assert.equal(second.alreadyRecorded, true);
  assert.equal(second.count, null, "a second reconciliation never records a second count");
});

// ---------------------------------------------------------------------------
// The RUNNER: the lost response and the agreeing response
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
 * The Runtime double.
 *
 * `loseResponse` destroys the socket without an answer: the runner's fetch
 * fails and the durable journal keeps the count of the attempt that was
 * really sent.
 */
function startRuntimeDouble({ journalPath = null, attempts = 1, loseResponse = true }) {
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
      if (journalPath) {
        const directory = path.dirname(journalPath);
        fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
        const lines = [];
        for (let index = 0; index < attempts; index += 1) {
          lines.push(JSON.stringify({
            schemaVersion: PROVIDER_ATTEMPT_JOURNAL_SCHEMA,
            taskId: TASK_ID,
            sequence: index + 1,
          }));
        }
        fs.writeFileSync(journalPath, `${lines.join("\n")}\n`);
      }
      if (loseResponse) {
        request.socket.destroy();
        return;
      }
      send(502, {
        ok: false,
        data: null,
        error: { code: "V352_SYNTHESIS_RESPONSE_INVALID", message: "the candidate is invalid", recoverable: false },
      });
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

async function driveRunner({ attempts = 1, loseResponse = true, authorizationId = "b6qr-run" }) {
  const evidenceRoot = makeTempRoot("navia-b6qr-evidence-");
  const stageRoot = makeTempRoot("navia-b6qr-stage-");
  const mediaTaskRoot = makeTempRoot("navia-b6qr-media-");
  const dbPath = path.join(evidenceRoot, "runtime.sqlite3");
  fs.writeFileSync(dbPath, "");
  createRuntimeDatabase(dbPath);
  const cookieFile = path.join(evidenceRoot, "synthetic-cookies.txt");
  fs.writeFileSync(
    cookieFile,
    ".bilibili.com\tTRUE\t/\tTRUE\t0\tSESSDATA\tsynthetic-offline-value\n",
    { mode: 0o600 },
  );
  // Match the production Runtime's private evidence root exactly.
  const journalPath = path.join(
    mediaTaskRoot,
    "product-evidence",
    "diagnostics",
    TASK_ID,
    "provider-attempt-journal.jsonl",
  );
  const { server, url } = await startRuntimeDouble({ journalPath, attempts, loseResponse });

  const consumed = consumeAuthorization({
    stageRoot,
    authorizationId,
    runId: "b6qr-run",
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
      "--run-id=b6qr-run",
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

  const bvidDir = path.join(evidenceRoot, `bvid-1-${BVID}`);
  const receipt = fs.existsSync(path.join(bvidDir, "b5-source-receipt.json"))
    ? JSON.parse(fs.readFileSync(path.join(bvidDir, "b5-source-receipt.json"), "utf8"))
    : null;
  const ledgerFile = path.join(stageRoot, "stage-actions.jsonl");
  const ledger = fs.existsSync(ledgerFile)
    ? fs.readFileSync(ledgerFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line))
    : [];
  return { completed, receipt, ledger, mediaTaskRoot };
}

test("R3: a LOST Runtime response after a valid committed send yields the EXACT durable count", async () => {
  const { completed, receipt, ledger } = await driveRunner({ attempts: 3, loseResponse: true });
  assert.notEqual(completed.status, 0, "the runner must fail");
  assert.equal(receipt.provider.attempted.requestCount, 3, "the durable count is recovered exactly");
  const providerCalls = ledger
    .filter((entry) => entry.event === "providerCall")
    .reduce((total, entry) => total + entry.count, 0);
  assert.equal(providerCalls, 3, "the ledger carries the SAME accepted count");
  const events = ledger.filter((entry) => entry.event === "providerCall");
  assert.equal(events.length, 1, "the provider event is recorded EXACTLY once");
});

test("R3: an AGREEING response and journal yield ONE count and NO duplication", async () => {
  const { completed, receipt, ledger } = await driveRunner({ attempts: 1, loseResponse: false });
  assert.notEqual(completed.status, 0, "the runner must fail");
  // The Runtime REJECTED the synthesis and the durable journal agrees.
  assert.equal(receipt.provider.attempted.requestCount, 1);
  const events = ledger.filter((entry) => entry.event === "providerCall");
  assert.equal(events.length, 1, "the provider event is recorded EXACTLY once");
  assert.equal(events[0].count, 1);
});

test("R3: an ABSENT journal is UNKNOWN and the reported value is never a replacement", async () => {
  const { completed, receipt } = await driveRunner({ attempts: 0, loseResponse: false });
  assert.notEqual(completed.status, 0, "the runner must fail");
  // The double reported a rejection but the durable journal does not exist:
  // the count stays UNKNOWN and the candidate is refused by the aggregate.
  assert.equal(receipt.provider.attempted.requestCount, null);
});
