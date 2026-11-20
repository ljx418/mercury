// The GC-B6AE display acceptance family.
//
// These tests drive the PRODUCTION harness modules: the prepared Python
// schema validation child runs for real against the sealed contract package,
// and the runner flow is exercised through a controlled transport double.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  DISPLAY_SCHEMA_VERSIONS,
  DisplayAcceptanceError,
  PRODUCT_MANIFEST_VERSION,
  buildCaptureReceipt,
  buildPublicDisplayProjection,
  canonicalJson,
  projectDisplayLedgerEvents,
  readSemanticDerivative,
  requireVersion,
  reviewBindingSha256,
  validatePublicDisplayProjection,
  runDisplayGeneration,
  seekTargetSha256
} from "../lib/display_v2.mjs";
import {
  SCHEMA_TRANSPORT,
  SchemaValidationError,
  encodedBundleUpperBound,
  validateWithPreparedPython
} from "../lib/schema_validator.mjs";
import { validateLedgerRecord, LEDGER_SCHEMA_V3 } from "../lib/action_ledger.mjs";
import { completeDisplayCaptureFixture } from "./_fixtures/complete_display_capture_fixture.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..", "..");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");

function resolvePreparedPython() {
  const candidates = [
    process.env.NAVIA_B5_TEST_RUNTIME_PYTHON,
    path.join(REPO_ROOT, "services/local-runtime/.venv/bin/python"),
    "/usr/bin/python3"
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

const BINDING = {
  taskId: "media_task_" + "a".repeat(32),
  taskRevision: 1,
  sourceIdentity: "portal:bilibili:BV11fixture:41828944992:p1",
  sourceBindingId: "00000000-0000-4000-8000-0000000000aa",
  sourceMediaSha256: "1".repeat(64),
  dependencyGeneration: "depgen_" + "c".repeat(64),
  semanticGenerationId: "00000000-0000-4000-8000-0000000000bb",
  evidenceCatalogSha256: "6".repeat(64),
  derivativeSha256: "2".repeat(64),
  providerReceiptSha256: "3".repeat(64),
  authorityEpoch: 1
};

test("the prepared Python validator agrees with the frozen contract", async () => {
  const pythonPath = resolvePreparedPython();
  assert.ok(pythonPath, "the prepared interpreter is required for the schema validation proof");
  const suite = JSON.parse(fs.readFileSync(path.join(CONTRACT_ROOT, "product/cases.json"), "utf8"));
  const positive = suite.cases.find((item) => item.valid && item.schema.endsWith("/manifest/v1"));
  const negative = suite.cases.find((item) => !item.valid && item.schema.endsWith("/manifest/v1"));
  assert.ok(positive && negative, "the frozen manifest cases are required");

  const accepted = await validateWithPreparedPython({
    pythonPath,
    contractRoot: CONTRACT_ROOT,
    schemaId: positive.schema,
    instance: positive.instance
  });
  assert.equal(accepted.ok, true, JSON.stringify(accepted.categories));
  assert.deepEqual(accepted.categories, []);

  const refused = await validateWithPreparedPython({
    pythonPath,
    contractRoot: CONTRACT_ROOT,
    schemaId: negative.schema,
    instance: negative.instance
  });
  assert.equal(refused.ok, false);
  assert.deepEqual(refused.categories, ["schema_invalid"]);
});

test("the prepared Python validator refuses an unknown schema", async () => {
  const pythonPath = resolvePreparedPython();
  const verdict = await validateWithPreparedPython({
    pythonPath,
    contractRoot: CONTRACT_ROOT,
    schemaId: "https://navia.local/contracts/gc-b6ae/product/unknown/v1",
    instance: {}
  });
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.categories, ["unknown_schema"]);
});

test("the prepared Python validator refuses a duplicate JSON key", async () => {
  const pythonPath = resolvePreparedPython();
  const verdict = await validateWithPreparedPython({
    pythonPath,
    contractRoot: CONTRACT_ROOT,
    schemaId: DISPLAY_SCHEMA_VERSIONS.reviewBundle,
    rawPayload: '{"schemaId":"x","instance":{"a":1,"a":2}}'
  });
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.categories, ["duplicate_key"]);
});

test("the prepared Python validator refuses a non finite number", async () => {
  const pythonPath = resolvePreparedPython();
  const verdict = await validateWithPreparedPython({
    pythonPath,
    contractRoot: CONTRACT_ROOT,
    schemaId: DISPLAY_SCHEMA_VERSIONS.reviewBundle,
    rawPayload: '{"schemaId":"x","instance":{"a":NaN}}'
  });
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.categories, ["non_finite"]);
});

test("the transport refuses an oversized instance before it is written", async () => {
  await assert.rejects(
    () => validateWithPreparedPython({
      pythonPath: resolvePreparedPython(),
      contractRoot: CONTRACT_ROOT,
      schemaId: DISPLAY_SCHEMA_VERSIONS.reviewBundle,
      instance: { payload: "x".repeat(1024) },
      transport: { ...SCHEMA_TRANSPORT, inputBytes: 16 }
    }),
    (error) => error instanceof SchemaValidationError && error.code === "B6_SCHEMA_INPUT_TOO_LARGE"
  );
});

test("the encoded bundle upper bound is measured, never estimated", () => {
  const bound = encodedBundleUpperBound({
    metadataBytes: 1024,
    artifactBytes: 1024,
    semanticPngBytes: [1024],
    displayPngBytes: [1024, 1024]
  });
  // One artifact plus three PNGs, each expanded by base64.
  assert.equal(bound, 1024 + 4 * Math.ceil(1024 / 3) * 4);
  assert.ok(bound < SCHEMA_TRANSPORT.inputBytes);
});

test("an unknown or mixed version fails closed", () => {
  assert.throws(() => requireVersion({ schemaVersion: "v1" }, DISPLAY_SCHEMA_VERSIONS.reviewBundle), DisplayAcceptanceError);
  assert.throws(() => requireVersion(null, DISPLAY_SCHEMA_VERSIONS.reviewBundle), DisplayAcceptanceError);
  assert.equal(requireVersion({ schemaVersion: DISPLAY_SCHEMA_VERSIONS.reviewBundle }, DISPLAY_SCHEMA_VERSIONS.reviewBundle).schemaVersion, DISPLAY_SCHEMA_VERSIONS.reviewBundle);
});

function committedDisplayTransport(input, { tamperFirstFrame = false } = {}) {
  const calls = [], { manifest, operation, frames } = input;
  assert.equal(manifest.chapters.length, 2);
  const reserved = { ...operation, state: "reserved", displayGenerationId: null, manifestSha256: null,
    cleanupState: "pending", counters: Object.fromEntries(Object.keys(operation.counters).map((key) => [key, 0])) };
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url, method: init.method ?? "GET" });
    if (url.endsWith("/display-representations")) {
      assert.equal(init.method, "POST");
      assert.deepEqual(JSON.parse(init.body).expected, manifest.binding);
      return Response.json({ ok: true, data: { operation: reserved } }, { status: 202 });
    }
    if (url.endsWith(`/display-operations/${operation.operationId}`)) {
      return Response.json({ ok: true, data: { operation } });
    }
    if (url.includes(`/display-generations/${operation.displayGenerationId}/frames/`)) {
      const frame = frames.find((item) => url.endsWith(`/frames/${item.frameId}`));
      assert.ok(frame, "the request must name a real committed fixture frame");
      return new Response(tamperFirstFrame && frame === frames[0] ? frames[1].bytes : frame.bytes);
    }
    if (url.endsWith(`/display-generations/${operation.displayGenerationId}`)) {
      return Response.json({ ok: true, data: { manifest } });
    }
    if (url.endsWith("/workspace")) return Response.json({ ok: true, data: { workspace: {
      semanticState: "current", binding: manifest.binding, display: { state: "committed",
        generationId: operation.displayGenerationId, operationId: operation.operationId,
        manifestSha256: operation.manifestSha256 }
    } } });
    assert.fail("the runner requested an unexpected fixture route");
  };
  return { calls, fetchImpl };
}

test("the runner posts once and reads the committed generation", async () => {
  const input = completeDisplayCaptureFixture(), { calls, fetchImpl } = committedDisplayTransport(input);
  const outcome = await runDisplayGeneration({
    runtimePort: 17861,
    headers: { authorization: "Bearer token" },
    taskId: input.manifest.binding.taskId,
    binding: input.manifest.binding,
    idempotencyKey: "44444444-5555-4666-8777-888888888888",
    fetchImpl,
    sleep: async () => {}
  });
  assert.equal(outcome.ok, true, JSON.stringify(outcome));
  assert.equal(calls.filter((call) => call.method === "POST").length, 1);
  assert.deepEqual(outcome.operation, input.operation);
  assert.deepEqual(outcome.manifest, input.manifest);
  assert.equal(outcome.frames.length, 2);
  assert.deepEqual(outcome.frames.map((frame) => frame.sha256), input.manifest.frames.map((frame) => frame.pngSha256));
  assert.deepEqual(outcome.frames.map((frame) => frame.bytes), input.frames.map((frame) => frame.bytes));
  assert.equal(outcome.workspace.display.manifestSha256, input.operation.manifestSha256);
  assert.equal(calls.filter((call) => call.url.includes("/frames/")).length, 2);
  assert.equal(calls.at(-1).url.endsWith("/workspace"), true);
});

test("the runner refuses a frame whose bytes do not match the manifest", async () => {
  const input = completeDisplayCaptureFixture();
  assert.notEqual(input.manifest.frames[0].pngSha256, input.manifest.frames[1].pngSha256);
  const { calls, fetchImpl } = committedDisplayTransport(input, { tamperFirstFrame: true });
  const outcome = await runDisplayGeneration({
    runtimePort: 17861,
    headers: {},
    taskId: input.manifest.binding.taskId,
    binding: input.manifest.binding,
    idempotencyKey: "44444444-5555-4666-8777-888888888888",
    fetchImpl,
    sleep: async () => {}
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.stage, "frames");
  assert.equal(outcome.failureCode, "B6_DISPLAY_FRAME_DRIFTED");
  assert.deepEqual(outcome.operation, input.operation);
  assert.equal(calls.filter((call) => call.method === "POST").length, 1);
  assert.equal(calls.filter((call) => call.url.includes("/frames/")).length, 1);
});

test("the ledger projection is derived from the durable journal", () => {
  const events = projectDisplayLedgerEvents({
    journal: {
      state: "valid",
      reason: null,
      rows: [
        { sequence: 1, event: "displayOperation", count: 1, stage: "display_operation_reserved" },
        { sequence: 2, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
        { sequence: 3, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
        { sequence: 4, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
        { sequence: 5, event: "pngPublished", count: 4, stage: "display_png_published" }
      ]
    },
    order: "2",
    operationId: "11111111-2222-4333-8444-555555555555"
  });
  assert.deepEqual(events.map((event) => event.event), ["displayOperation", "decodeAttempt", "decodeAttempt", "decodeAttempt", "pngPublished"]);
  assert.equal(events.at(-1).count, 4);
  // The sequence belongs to the journal.
  assert.deepEqual(events.map((event) => event.detail.sequence), [1, 2, 3, 4, 5]);
  for (const event of events) {
    const verdict = validateLedgerRecord({
      schemaVersion: LEDGER_SCHEMA_V3,
      event: event.event,
      count: event.count,
      candidateRunId: "gc-b6b-20261104T000000Z",
      at: "2026-11-04T00:00:00.000Z",
      detail: event.detail
    });
    assert.equal(verdict.ok, true, `${event.event}: ${verdict.reason}`);
  }
});

test("a failed operation publishes no PNG event", () => {
  const events = projectDisplayLedgerEvents({
    journal: {
      state: "valid",
      reason: null,
      rows: [
        { sequence: 1, event: "displayOperation", count: 1, stage: "display_operation_reserved" },
        { sequence: 2, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
        { sequence: 3, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" }
      ]
    },
    order: "1",
    operationId: "11111111-2222-4333-8444-555555555555"
  });
  assert.equal(events.filter((event) => event.event === "pngPublished").length, 0);
  assert.equal(events.filter((event) => event.event === "decodeAttempt").length, 2);
  // The accepted operation is still accounted: a failure never erases the
  // reservation.
  assert.equal(events.filter((event) => event.event === "displayOperation").length, 1);
});

test("a gap in the durable journal is a refusal", () => {
  assert.throws(
    () => projectDisplayLedgerEvents({
      journal: {
        state: "valid",
        reason: null,
        rows: [
          { sequence: 1, event: "displayOperation", count: 1, stage: "display_operation_reserved" },
          { sequence: 3, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" }
        ]
      },
      order: "1",
      operationId: "11111111-2222-4333-8444-555555555555"
    }),
    (error) => error.code === "B6_LEDGER_SEQUENCE_GAP"
  );
});

test("A17 journal projection rejects untrusted types and event bindings without coercion", () => {
  const baseline = {
    order: "1", operationId: "11111111-2222-4333-8444-555555555555",
    journal: { state: "valid", rows: [
      { sequence: 1, event: "displayOperation", count: 1, stage: "display_operation_reserved" },
      { sequence: 2, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
      { sequence: 3, event: "pngPublished", count: 2, stage: "display_png_published" }
    ] }
  };
  const before = JSON.stringify(baseline), control = projectDisplayLedgerEvents(baseline);
  assert.deepEqual(projectDisplayLedgerEvents(baseline), control, "an exact reread projects exactly the same events");
  assert.equal(JSON.stringify(baseline), before);
  for (const [name, mutate, code] of [
    ["numeric order", (v) => { v.order = 1; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["padded order", (v) => { v.order = "01"; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["newline order", (v) => { v.order = "1\n"; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["missing operation", (v) => { delete v.operationId; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["invalid operation", (v) => { v.operationId = "owned-not-uuid"; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["missing rows", (v) => { delete v.journal.rows; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["empty rows", (v) => { v.journal.rows = []; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["object rows", (v) => { v.journal.rows = {}; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["numeric string count", (v) => { v.journal.rows[0].count = "1"; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["boolean count", (v) => { v.journal.rows[0].count = true; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["missing count", (v) => { delete v.journal.rows[0].count; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["unsafe count", (v) => { v.journal.rows[0].count = Number.MAX_SAFE_INTEGER + 1; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["operation count two", (v) => { v.journal.rows[0].count = 2; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["decode count two", (v) => { v.journal.rows[1].count = 2; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["PNG count one", (v) => { v.journal.rows[2].count = 1; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["PNG count thirteen", (v) => { v.journal.rows[2].count = 13; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["wrong stage", (v) => { v.journal.rows[0].stage = "display_png_published"; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["missing stage", (v) => { delete v.journal.rows[0].stage; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["missing event", (v) => { delete v.journal.rows[0].event; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["unknown event", (v) => { v.journal.rows[0].event = "providerCall"; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["string sequence", (v) => { v.journal.rows[0].sequence = "1"; }, "B6_LEDGER_SEQUENCE_GAP"],
    ["boolean sequence", (v) => { v.journal.rows[0].sequence = true; }, "B6_LEDGER_SEQUENCE_GAP"],
    ["unsafe sequence", (v) => { v.journal.rows[0].sequence = Number.MAX_SAFE_INTEGER + 1; }, "B6_LEDGER_SEQUENCE_GAP"],
    ["missing sequence", (v) => { delete v.journal.rows[0].sequence; }, "B6_LEDGER_SEQUENCE_GAP"],
    ["conflicting replay", (v) => { v.journal.rows[1].sequence = 1; }, "B6_LEDGER_SEQUENCE_GAP"],
    ["foreign private operation", (v) => { v.journal.rows[0].operationId = "22222222-3333-4444-8555-666666666666"; }, "B6_LEDGER_JOURNAL_INVALID"],
    ["unknown row field", (v) => { v.journal.rows[0].extra = true; }, "B6_LEDGER_JOURNAL_INVALID"]
  ]) {
    const changed = structuredClone(baseline); mutate(changed);
    const original = structuredClone(changed);
    assert.throws(() => projectDisplayLedgerEvents(changed), (error) => error.code === code, name);
    assert.deepEqual(changed, original, name);
  }
  const privateRows = structuredClone(baseline);
  for (const row of privateRows.journal.rows) {
    row.operationId = privateRows.operationId;
    row.at = "2026-11-06T00:00:00.123456Z";
  }
  assert.deepEqual(projectDisplayLedgerEvents(privateRows), control,
    "private Runtime timestamps are metadata, not normalized into the public millisecond timestamp");
});

test("the capture receipt requires all nine closure predicates", () => {
  const closure = Object.fromEntries([
    "identityClosed", "catalogClosed", "thumbnailsClosed", "seekClosed",
    "semanticBytesClosed", "displayManifestClosed", "displayPixelsClosed",
    "generationClosed", "cleanupClosed"
  ].map((key) => [key, true]));
  const captured = buildCaptureReceipt({ counts: { evidence: 2, thumbnails: 1, chapters: 3, displayFrames: 3 }, digests: { artifactSha256: "a" }, closure });
  assert.equal(captured.status, "captured");
  assert.equal(captured.schemaVersion, DISPLAY_SCHEMA_VERSIONS.captureReceipt);
  assert.equal(Object.keys(captured.closure).length, 9);
  assert.deepEqual(Object.keys(captured.counts).sort(), ["chapters", "displayFrames", "evidence", "thumbnails"].sort());
  assert.equal(Object.keys(captured.digests).length, 7);

  const incomplete = buildCaptureReceipt({ closure: { ...closure, cleanupClosed: false } });
  assert.equal(incomplete.status, "failed");
  assert.equal(incomplete.closure.cleanupClosed, false);
});

test("the public display projection carries no path and no raw artifact", () => {
  const projection = buildPublicDisplayProjection({
    runId: "gc-b6b-test",
    registrySha256: "a".repeat(64),
    machineGatePositive: false,
    sources: [{ order: 1, bvid: "BV1", displayState: "committed", displayFrames: 3, displayManifestSha256: "m".repeat(64), closureCount: 9 }],
    ledger: { candidateTotals: { displayOperation: 1, decodeAttempt: 3, pngPublished: 3 }, stageTotals: null, legacyDisplayCoverage: "unknown_before_v3" },
    summary: { displayOperationCount: 1, decodeAttemptCount: 3, pngPublishedCount: 3, displayClosedSources: 1 }
  });
  assert.equal(projection.schemaVersion, DISPLAY_SCHEMA_VERSIONS.publicProjection);
  const serialized = canonicalJson(projection);
  // A schema identifier may contain a slash; a PATH may not.
  assert.equal(/(^|[^a-z])\/[a-z0-9_.-]+\//i.test(serialized.replace(/"v3-5\.10-[^"]+"/g, "")), false, "the public projection must not carry a path");
  assert.equal(serialized.includes("media_task_"), false);
  assert.equal(serialized.includes("/mnt/"), false);
  assert.equal(projection.ledger.stageTotals, null);
  assert.equal(projection.ledger.legacyDisplayCoverage, "unknown_before_v3");
});

test("the seek target digest matches the shared parity vector", () => {
  const digest = seekTargetSha256({
    binding: BINDING,
    displayGenerationId: "11111111-2222-4333-8444-555555555555",
    manifestSha256: "4".repeat(64),
    chapterId: "chapter_" + "0".repeat(16),
    frameId: "00000000-0000-4000-8000-000000000064",
    seekTarget: { numerator: "3", denominator: "2" }
  }, { preparedPythonPath: resolvePreparedPython(), contractRoot: CONTRACT_ROOT });
  assert.equal(digest, "bf0f8b6f4ab18a0342897eb90e6a79a4a445b46a3214158d61785413d0b4ed48");
});

test("the review binding uses its own domain", () => {
  const digest = reviewBindingSha256({
    source: { bvid: "BV1" },
    taskId: BINDING.taskId,
    taskRevision: 1,
    sourceIdentity: BINDING.sourceIdentity,
    derivativeSha256: BINDING.derivativeSha256,
    providerReceiptSha256: BINDING.providerReceiptSha256,
    evidenceCatalogSha256: BINDING.evidenceCatalogSha256,
    displayGenerationId: "g",
    displayManifestSha256: "m",
    captureManifestSha256: "c",
    protocolSha256: "p"
  });
  assert.match(digest, /^[a-f0-9]{64}$/);
});

test("the semantic derivative is read through the product route", async () => {
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(url);
    return new Response(Buffer.from("{}"), { status: 200 });
  };
  const result = await readSemanticDerivative({
    runtimePort: 17861,
    headers: {},
    taskId: BINDING.taskId,
    generationId: BINDING.semanticGenerationId,
    fetchImpl
  });
  assert.equal(calls.length, 1);
  assert.ok(calls[0].includes(`/v2/media/tasks/${BINDING.taskId}/semantic-generations/${BINDING.semanticGenerationId}/derivative`));
  assert.match(result.sha256, /^[a-f0-9]{64}$/);
});


test("the v1 public evidence publisher refuses the v2 display document", async () => {
  const { buildPublicEvidence, validatePublicEvidence, PUBLIC_DISPLAY_PROJECTION_FILENAME } = await import("../lib/public_evidence.mjs");
  const projection = buildPublicDisplayProjection({
    runId: "gc-b6b-test",
    registrySha256: "a".repeat(64),
    machineGatePositive: false,
    sources: [],
    ledger: {},
    summary: {}
  });
  const built = buildPublicEvidence({
    runId: "gc-b6b-test",
    registrySha256: "a".repeat(64),
    displayProjection: projection
  });
  assert.ok(built.payloads.some((payload) => payload.name === PUBLIC_DISPLAY_PROJECTION_FILENAME));
  const verdict = validatePublicEvidence(built.payloads, { runId: "gc-b6b-test" });
  assert.equal(verdict.ok, false, "the v1 publisher must not accept the v2 document");
  assert.ok(verdict.codes.includes("PUBLIC_EVIDENCE_SCHEMA_INVALID"));
});

test("the public display projection has its own validator", () => {
  const notAttempted = (order, bvid) => ({
    order: String(order),
    bvid,
    attempted: false,
    disposition: "not_attempted",
    displayState: "not_attempted",
    failureCode: null,
    cleanupState: "not_started",
    counts: null,
    digests: null,
    closure: null,
    displayActions: { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 }
  });
  const projection = buildPublicDisplayProjection({
    runId: "gc-b6b-20260101T000000Z",
    registrySha256: "a".repeat(64),
    machineGatePositive: false,
    sources: [
      notAttempted(1, "BV11t8w6oEtP"),
      notAttempted(2, "BV1QcYx6VEAj"),
      notAttempted(3, "BV1v58B6GEan"),
      notAttempted(4, "BV1M5tJ6kEvw"),
      notAttempted(5, "BV1HTbi6LERi"),
      notAttempted(6, "BV1qM9fB8Eb2")
    ],
    ledger: {
      integrityOk: true,
      candidateTotals: { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 },
      stageTotals: null,
      legacyDisplayCoverage: "unknown_before_v3"
    },
    summary: {}
  });
  const verdict = validatePublicDisplayProjection(projection);
  assert.equal(verdict.ok, true, JSON.stringify(verdict.codes));
  assert.equal(projection.summary.total, 6);
  assert.equal(projection.summary.notAttempted, 6);
  assert.equal(projection.summary.captured, 0);
  // A NULL is not a ZERO: the not attempted rows carry no counts.
  assert.equal(projection.sources[0].counts, null);
  assert.equal(projection.sources[0].digests, null);
  assert.equal(projection.sources[0].closure, null);
  // The stage totals stay unknown before the v3 ledger.
  assert.equal(projection.ledger.stageTotals, null);
  assert.equal(projection.ledger.legacyDisplayCoverage, "unknown_before_v3");
  const mutated = { ...projection, extra: true };
  assert.equal(validatePublicDisplayProjection(mutated).ok, false);
});
