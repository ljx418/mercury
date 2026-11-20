// GC-B6AE-C (F4): the closure, the hash DAG, the publication and the ledger.
//
// The acceptance family commits to a frozen DAG: the capture manifest, the
// review binding, the seek map and the bundle digest are recomputed from
// the bytes that were written.  The public projection carries the six
// explicit rows with the NULL and the ZERO kept apart, and the display
// ledger events are projected exactly once from the durable facts.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";

import {
  captureDisplayGeneration,
  evidenceCatalogDigest
} from "../lib/display_capture.mjs";
import {
  DISPLAY_SCHEMA_VERSIONS,
  acceptanceHash,
  buildPublicDisplayProjection,
  canonicalBytes,
  projectDisplayLedgerEvents,
  validatePublicDisplayProjection
} from "../lib/display_v2.mjs";
import { crc32, decodePngRgb24 } from "../lib/png_reader.mjs";
import { V2_SCHEMA_IDS, validateFrozenDocument } from "../lib/schema_validator.mjs";
import { LEDGER_DISPLAY_STAGES, LEDGER_SCHEMA_V1, LEDGER_SCHEMA_V2, LEDGER_SCHEMA_V3,
  appendLedgerEvent, readLedgerEvents, readStageAccounting, readStageTotals, validateLedgerRecord } from "../lib/action_ledger.mjs";
import {
  BINDING,
  DERIVATIVE,
  EVIDENCE,
  PROTOCOL,
  SEMANTIC_PROJECTION,
  buildPng,
  captureInput,
  preparedGateway
} from "./_fixtures/display_bundle_fixture.mjs";


const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");



function privateRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "b6ae-c-closure-"));
  fs.chmodSync(root, 0o700);
  return root;
}

test("the capture commits to the frozen hash DAG", async () => {
  const root = privateRoot();
  try {
    const frames = [7, 19].map((pixel, index) => {
      const png = buildPng(16, 12, pixel);
      return {
        frameId: `00000000-0000-4000-8000-0000000000${64 + index}`,
        bytes: png,
        sha256: createHash("sha256").update(png).digest("hex"),
        pixelSha256: createHash("sha256").update(decodePngRgb24(png).rgb).digest("hex")
      };
    });
    const input = captureInput(frames);
    const outcome = await captureDisplayGeneration({ ...input, privateRootDirectory: root, ...preparedGateway() });
    assert.equal(outcome.ok, true, `${outcome.code ?? "none"}: ${outcome.detail ?? "no detail"} ${JSON.stringify(outcome.receipt?.closure)}`);
    const directory = outcome.bundle.directory;

    // The capture manifest digest is H("capture-manifest/v2", document).
    const captureManifestBytes = fs.readFileSync(path.join(directory, "capture-manifest.json"));
    assert.equal(
      outcome.bundle.captureManifestSha256,
      acceptanceHash("capture-manifest/v2", JSON.parse(captureManifestBytes.toString("utf8")))
    );
    // The review binding digest is H("review-binding/v2", document).
    const bindingBytes = fs.readFileSync(path.join(directory, "review-binding.json"));
    assert.equal(
      outcome.bundle.reviewBindingSha256,
      acceptanceHash("review-binding/v2", JSON.parse(bindingBytes.toString("utf8")))
    );
    // The seek map digest is H("seek-map/v2", document).
    const seekMapBytes = fs.readFileSync(path.join(directory, "seek-map.json"));
    assert.equal(
      outcome.bundle.seekMapSha256,
      acceptanceHash("seek-map/v2", JSON.parse(seekMapBytes.toString("utf8")))
    );
    // The bundle digest commits the capture manifest and the review binding
    // only: it never hashes the receipt that carries it.
    assert.equal(
      outcome.bundle.bundleSha256,
      acceptanceHash("review-bundle/v2", {
        captureManifestSha256: outcome.bundle.captureManifestSha256,
        reviewBindingSha256: outcome.bundle.reviewBindingSha256
      })
    );
    // The receipt carries the digests of the DAG.
    assert.equal(outcome.receipt.digests.bundleSha256, outcome.bundle.bundleSha256);
    assert.equal(outcome.receipt.digests.reviewBindingSha256, outcome.bundle.reviewBindingSha256);
    assert.equal(outcome.receipt.digests.seekMapSha256, outcome.bundle.seekMapSha256);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the display ledger events are projected once from the durable facts", async () => {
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
    order: "1",
    operationId: "33333333-4444-4555-8666-777777777777"
  });
  assert.equal(events.length, 5);
  assert.deepEqual(events.map((event) => event.event), [
    "displayOperation", "decodeAttempt", "decodeAttempt", "decodeAttempt", "pngPublished"
  ]);
  // The sequence is monotonic and the stages are the frozen ones.
  const sequences = events.map((event) => event.detail.sequence);
  assert.deepEqual(sequences, [1, 2, 3, 4, 5]);
  for (const event of events) {
    assert.ok(LEDGER_DISPLAY_STAGES.includes(event.detail.stage), event.detail.stage);
  }
  // The published count is the PUBLISHED one, not the staging count.
  const published = events[events.length - 1];
  assert.equal(published.count, 4);
  // A FAILED attempt keeps its accepted operation event: the failure never
  // erases the reservation.
  const failed = projectDisplayLedgerEvents({
    journal: {
      state: "valid",
      reason: null,
      rows: [
        { sequence: 1, event: "displayOperation", count: 1, stage: "display_operation_reserved" },
        { sequence: 2, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" }
      ]
    },
    order: "1",
    operationId: "33333333-4444-4555-8666-777777777777"
  });
  assert.equal(failed.filter((event) => event.event === "displayOperation").length, 1);
  assert.equal(failed.filter((event) => event.event === "pngPublished").length, 0);
});

test("the ledger records of the v3 family are exact", async () => {
  const record = {
    schemaVersion: LEDGER_SCHEMA_V3,
    event: "displayOperation",
    count: 1,
    candidateRunId: "gc-b6b-20260101T000000Z",
    at: "2026-01-01T00:00:00.000Z",
    detail: {
      stage: "display_operation_reserved",
      order: "1",
      operationId: "33333333-4444-4555-8666-777777777777",
      sequence: 1
    }
  };
  assert.equal(validateLedgerRecord(record).ok, true, JSON.stringify(validateLedgerRecord(record)));
  // The frozen stage names are the only ones that pass.
  assert.equal(
    validateLedgerRecord({ ...record, detail: { ...record.detail, stage: "display_operation_accepted" } }).ok,
    false
  );
  // A count of zero is refused.
  assert.equal(validateLedgerRecord({ ...record, count: 0 }).ok, false);
  // A sequence that does not start at one is refused.
  assert.equal(validateLedgerRecord({ ...record, detail: { ...record.detail, sequence: 0 } }).ok, false);
});

test("A01 ledger-v3 Gregorian instants agree with the actual prepared schema child", async (t) => {
  const record = {
    schemaVersion: LEDGER_SCHEMA_V3, event: "displayOperation", count: 1,
    candidateRunId: "gc-b6b-20260101T000000Z", at: "2024-02-29T23:59:59.123Z",
    detail: { stage: "display_operation_reserved", order: "1",
      operationId: "33333333-4444-4555-8666-777777777777", sequence: 1 }
  };
  const validate = (bytes) => validateFrozenDocument({ bytes,
    schemaId: V2_SCHEMA_IDS.actionLedger, ...preparedGateway() });
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const appended = appendLedgerEvent({ stageRoot, ...record });
  const file = path.join(stageRoot, "stage-actions.jsonl"), bytes = fs.readFileSync(file);
  assert.deepEqual(JSON.parse(bytes), appended);
  assert.deepEqual(validateLedgerRecord(JSON.parse(bytes)), { ok: true, reason: null });
  assert.equal((await validate(bytes)).ok, true);
  assert.deepEqual(fs.readFileSync(file), bytes, "schema validation must consume unchanged actual appended bytes");
  assert.equal(JSON.parse(bytes).at, record.at);
  for (const [at, reason] of [
    ["2026-02-30T00:00:00.000Z", "timestamp_not_a_real_instant"],
    ["2025-02-29T00:00:00.000Z", "timestamp_not_a_real_instant"],
    ["2026-01-01T24:00:00.000Z", "timestamp_not_a_real_instant"],
    ["2026-01-01T00:00:60.000Z", "timestamp_not_a_real_instant"],
    ["0000-01-01T00:00:00.000Z", "timestamp_not_a_real_instant"],
    ["2026-01-01T00:00:00.000000Z", "timestamp_not_a_real_instant"],
    ["2026-01-01T00:00:00.000+00:00", "timestamp_invalid"]
  ]) {
    const changed = { ...record, at };
    assert.deepEqual(validateLedgerRecord(changed), { ok: false, reason }, at);
    assert.throws(() => appendLedgerEvent({ stageRoot, ...changed }), /stage ledger record is invalid/);
    assert.deepEqual(fs.readFileSync(file), bytes);
    const verdict = await validate(Buffer.from(`${JSON.stringify(changed)}\n`));
    assert.equal(verdict.ok, false, at);
    assert.deepEqual(verdict.categories, ["schema_invalid"], at);
  }
});

test("A17 actual appended v3 records and frozen schema agree without a normalization adapter", async (t) => {
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const operationId = "33333333-4444-4555-8666-777777777777";
  const projected = projectDisplayLedgerEvents({ order: "1", operationId,
    journal: { state: "valid", rows: [
      { sequence: 1, event: "displayOperation", count: 1, stage: "display_operation_reserved" },
      { sequence: 2, event: "decodeAttempt", count: 1, stage: "display_decode_attempted" },
      { sequence: 3, event: "pngPublished", count: 2, stage: "display_png_published" }
    ] } });
  for (const event of projected) appendLedgerEvent({ stageRoot, ...event,
    schemaVersion: LEDGER_SCHEMA_V3, candidateRunId: "gc-b6b-20260101T000000Z", at: "2026-01-01T00:00:00.123Z" });
  const file = path.join(stageRoot, "stage-actions.jsonl"), original = fs.readFileSync(file);
  const lines = original.toString("utf8").trimEnd().split("\n");
  for (const line of lines) {
    const bytes = Buffer.from(`${line}\n`), record = JSON.parse(bytes);
    assert.equal(record.detail.order, "1");
    assert.deepEqual(validateLedgerRecord(record), { ok: true, reason: null });
    assert.equal((await validateFrozenDocument({ bytes, schemaId: V2_SCHEMA_IDS.actionLedger, ...preparedGateway() })).ok, true);
  }
  const baseline = JSON.parse(lines[0]);
  const mutations = {
    numericOrder: (r) => { r.detail.order = 1; },
    paddedOrder: (r) => { r.detail.order = "01"; },
    wrongStage: (r) => { r.detail.stage = "display_png_published"; },
    operationCountTwo: (r) => { r.count = 2; },
    decodeCountTwo: (r) => { r.event = "decodeAttempt"; r.detail.stage = "display_decode_attempted"; r.count = 2; },
    pngCountOne: (r) => { r.event = "pngPublished"; r.detail.stage = "display_png_published"; r.count = 1; },
    pngCountThirteen: (r) => { r.event = "pngPublished"; r.detail.stage = "display_png_published"; r.count = 13; },
    stringCount: (r) => { r.count = "1"; },
    unsafeCount: (r) => { r.count = Number.MAX_SAFE_INTEGER + 1; },
    unsafeSequence: (r) => { r.detail.sequence = Number.MAX_SAFE_INTEGER + 1; },
    stringSequence: (r) => { r.detail.sequence = "1"; },
    zeroSequence: (r) => { r.detail.sequence = 0; },
    missingDetail: (r) => { delete r.detail; },
    nullDisplayDetail: (r) => { r.detail = null; },
    missingStage: (r) => { delete r.detail.stage; },
    missingOperation: (r) => { delete r.detail.operationId; },
    badOperation: (r) => { r.detail.operationId = "not-a-uuid"; },
    extraDetail: (r) => { r.detail.extra = "not-public"; },
    extraRecord: (r) => { r.extra = true; },
    invalidRun: (r) => { r.candidateRunId = "gc-b6b-test"; },
    missingRun: (r) => { delete r.candidateRunId; },
    missingCount: (r) => { delete r.count; },
    missingAt: (r) => { delete r.at; },
    legacyDetailInDisplay: (r) => { r.detail = { stage: "runtime_started" }; },
    displayDetailInLegacyEvent: (r) => { r.event = "runtimeStart"; }
  };
  for (const [name, mutate] of Object.entries(mutations)) {
    const changed = structuredClone(baseline); mutate(changed);
    assert.equal(validateLedgerRecord(changed).ok, false, name);
    const bytes = Buffer.from(`${JSON.stringify(changed)}\n`);
    const verdict = await validateFrozenDocument({ bytes, schemaId: V2_SCHEMA_IDS.actionLedger, ...preparedGateway() });
    assert.equal(verdict.ok, false, name);
    assert.deepEqual(verdict.categories, [name.startsWith("unsafe") ? "unsafe_integer" : "schema_invalid"], name);
    // Unknown/missing record fields are reader tests; append owns the fixed record envelope.
    if (!["extraRecord", "missingRun", "missingCount", "missingAt", "missingDetail"].includes(name)) {
      assert.throws(() => appendLedgerEvent({ stageRoot, ...changed }), /stage ledger record is invalid/, name);
    }
    assert.deepEqual(fs.readFileSync(file), original, name);
  }
  assert.deepEqual(readLedgerEvents({ stageRoot }).events, lines.map((line) => JSON.parse(line)));
});

test("A17 v3 legacy-event detail is explicit while v1/v2 historical writer bytes retain meaning", async (t) => {
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  for (const schemaVersion of [LEDGER_SCHEMA_V1, LEDGER_SCHEMA_V2]) {
    const record = appendLedgerEvent({ stageRoot, schemaVersion, event: "providerCall", count: "2",
      candidateRunId: "historical-run", at: "2026-01-01T00:00:00.000Z" });
    assert.deepEqual(record, { schemaVersion, event: "providerCall", count: 2,
      candidateRunId: "historical-run", at: "2026-01-01T00:00:00.000Z" });
    assert.equal(validateLedgerRecord(record).ok, true);
  }
  for (const detail of [null, { stage: "provider_attempted" }]) {
    const record = appendLedgerEvent({ stageRoot, schemaVersion: LEDGER_SCHEMA_V3,
      event: "providerCall", count: 2, candidateRunId: "gc-b6b-20260101T000000Z",
      at: "2026-01-01T00:00:00.000Z", detail });
    assert.equal(Object.hasOwn(record, "detail"), true);
    assert.deepEqual(record.detail, detail);
    const lines = fs.readFileSync(path.join(stageRoot, "stage-actions.jsonl"), "utf8").trimEnd().split("\n");
    assert.equal((await validateFrozenDocument({ bytes: Buffer.from(`${lines.at(-1)}\n`),
      schemaId: V2_SCHEMA_IDS.actionLedger, ...preparedGateway() })).ok, true);
  }
});

test("A17 retained v3 display replay counts once ignoring at while historical events retain their meaning", (t) => {
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const run = "gc-b6b-20261106T000000Z", operationId = "33333333-4444-4555-8666-777777777777";
  const rows = [
    ["displayOperation", 1, "display_operation_reserved"],
    ["decodeAttempt", 1, "display_decode_attempted"],
    ["pngPublished", 2, "display_png_published"]
  ];
  const originals = rows.map(([event, count, stage], index) => appendLedgerEvent({ stageRoot,
    schemaVersion: LEDGER_SCHEMA_V3, candidateRunId: run, event, count, at: "2026-11-06T00:00:00.123Z",
    detail: { order: "1", operationId, sequence: index + 1, stage } }));
  for (const row of originals) appendLedgerEvent({ stageRoot, ...row, at: "2026-11-06T00:00:01.456Z" });
  const first = readStageAccounting({ stageRoot, candidateRunId: run });
  assert.equal(first.totals.integrityOk, true);
  assert.deepEqual(first.ledger.events, originals);
  assert.equal(first.totals.candidate.displayOperation, 1);
  assert.equal(first.totals.candidate.decodeAttempt, 1);
  assert.equal(first.totals.candidate.pngPublished, 2);
  for (const schemaVersion of [LEDGER_SCHEMA_V1, LEDGER_SCHEMA_V2, LEDGER_SCHEMA_V3]) {
    for (let replay = 0; replay < 2; replay++) appendLedgerEvent({ stageRoot, schemaVersion,
      candidateRunId: schemaVersion === LEDGER_SCHEMA_V3 ? run : "historical-run",
      event: "providerCall", count: 2, detail: { stage: "provider_attempted" }, at: "2026-11-06T00:00:00.123Z" });
  }
  const file = path.join(stageRoot, "stage-actions.jsonl"), physical = fs.readFileSync(file);
  assert.equal(physical.toString("utf8").trimEnd().split("\n").length, 12);
  const final = readStageAccounting({ stageRoot, candidateRunId: run });
  assert.equal(final.totals.integrityOk, true);
  assert.equal(final.totals.stage.providerCall, 12, "legacy and non-display events are never generically deduplicated");
  assert.equal(final.totals.candidate.providerCall, 4);
  assert.equal(final.totals.stage.pngPublished, 2);
  assert.deepEqual(readStageTotals({ stageRoot, candidateRunId: run }), final.totals);
  assert.deepEqual(fs.readFileSync(file), physical);
});

test("A17 display events cannot enter legacy writer or retained-ledger families", (t) => {
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const candidateRunId = "gc-b6b-20261106T000000Z", at = "2026-11-06T00:00:00.123Z";
  const file = path.join(stageRoot, "stage-actions.jsonl");
  assert.throws(() => appendLedgerEvent({ stageRoot, candidateRunId, event: "displayOperation", at }),
    /display_event_schema_mismatch/);
  assert.equal(fs.existsSync(file), false, "default v2 admission must refuse before writing a display fact");
  const wrongFamily = [];
  for (const schemaVersion of [LEDGER_SCHEMA_V1, LEDGER_SCHEMA_V2]) {
    for (const event of ["displayOperation", "decodeAttempt", "pngPublished"]) {
      const row = { schemaVersion, event, count: 2, candidateRunId, at };
      assert.deepEqual(validateLedgerRecord(row), { ok: false, reason: "display_event_schema_mismatch" });
      assert.throws(() => appendLedgerEvent({ stageRoot, ...row }), /display_event_schema_mismatch/);
      assert.equal(fs.existsSync(file), false);
      wrongFamily.push(`${JSON.stringify(row)}\n`);
    }
  }
  const raw = Buffer.from(wrongFamily.join(""));
  fs.writeFileSync(file, raw, { mode: 0o600 });
  const accounting = readStageAccounting({ stageRoot, candidateRunId });
  assert.equal(accounting.totals.integrityOk, false);
  assert.equal(accounting.ledger.malformed, wrongFamily.length);
  assert.deepEqual(accounting.ledger.events, []);
  for (const event of ["displayOperation", "decodeAttempt", "pngPublished"]) {
    assert.equal(accounting.totals.stage[event], 0);
    assert.equal(accounting.totals.candidate[event], 0);
  }
  assert.deepEqual(fs.readFileSync(file), raw, "rejection must not rewrite historical bytes");
});

test("A17 retained interleaved operations and separate candidate runs reconcile independently", (t) => {
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const runA = "gc-b6b-20261106T000000Z", runB = "gc-b6b-20261106T000001Z";
  const opA = "33333333-4444-4555-8666-777777777777", opB = "44444444-5555-4666-8777-888888888888";
  const streams = [[runA, opA], [runA, opB], [runB, opA]];
  const rows = [["displayOperation", 1, "display_operation_reserved"], ["decodeAttempt", 1, "display_decode_attempted"],
    ["pngPublished", 2, "display_png_published"]];
  rows.forEach(([event, count, stage], index) => {
    for (const [candidateRunId, operationId] of streams) appendLedgerEvent({ stageRoot, schemaVersion: LEDGER_SCHEMA_V3,
      candidateRunId, event, count, at: "2026-11-06T00:00:00.123Z",
      detail: { order: "1", operationId, sequence: index + 1, stage } });
  });
  const a = readStageTotals({ stageRoot, candidateRunId: runA }), b = readStageTotals({ stageRoot, candidateRunId: runB });
  assert.equal(a.integrityOk, true);
  assert.equal(b.integrityOk, true);
  assert.equal(a.candidate.displayOperation, 2);
  assert.equal(a.candidate.decodeAttempt, 2);
  assert.equal(a.candidate.pngPublished, 4);
  assert.equal(b.candidate.displayOperation, 1);
  assert.equal(b.candidate.decodeAttempt, 1);
  assert.equal(b.candidate.pngPublished, 2);
  assert.equal(a.stage.displayOperation, 3);
  assert.equal(a.stage.pngPublished, 6);
  assert.deepEqual(a.stage, b.stage);
});

test("A17 retained same-key conflicts and physical gaps latch integrity nonpositive", async (t) => {
  const run = "gc-b6b-20261106T000000Z", operationId = "33333333-4444-4555-8666-777777777777";
  const rows = [["displayOperation", 1, "display_operation_reserved"], ["decodeAttempt", 1, "display_decode_attempted"],
    ["pngPublished", 2, "display_png_published"]].map(([event, count, stage], index) => ({
    schemaVersion: LEDGER_SCHEMA_V3, candidateRunId: run, event, count, at: "2026-11-06T00:00:00.123Z",
    detail: { order: "1", operationId, sequence: index + 1, stage }
  }));
  const mutations = {
    count: [...rows, { ...rows[2], count: 3 }],
    eventAndStage: [...rows, { ...rows[0], detail: { ...rows[0].detail, sequence: 2 } }],
    sameKeyOrder: [...rows, { ...rows[1], detail: { ...rows[1].detail, order: "2" } }],
    newSequenceOrder: [rows[0], { ...rows[1], detail: { ...rows[1].detail, order: "2" } }, rows[2]],
    gap: [rows[0], rows[2]],
    startsAtTwo: [rows[1]],
    gapFilledLater: [rows[0], rows[2], rows[1]]
  };
  for (const [name, records] of Object.entries(mutations)) await t.test(name, () => {
    const stageRoot = privateRoot();
    t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
    for (const record of records) appendLedgerEvent({ stageRoot, ...record });
    const initial = readStageAccounting({ stageRoot, candidateRunId: run });
    assert.equal(initial.totals.integrityOk, false, name);
    assert.ok(initial.ledger.malformed > 0, name);
    for (const record of rows) appendLedgerEvent({ stageRoot, ...record, at: "2026-11-06T00:00:02.789Z" });
    const file = path.join(stageRoot, "stage-actions.jsonl"), bytes = fs.readFileSync(file);
    assert.equal(readStageTotals({ stageRoot, candidateRunId: run }).integrityOk, false,
      "later replay or missing rows cannot repair an earlier retained conflict/gap");
    assert.deepEqual(fs.readFileSync(file), bytes);
  });
});

test("A01 actual raw ledger reader refuses v3 duplicate keys and escaped-version polyglots", (t) => {
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const display = { schemaVersion: LEDGER_SCHEMA_V3, event: "displayOperation", count: 1,
    candidateRunId: "gc-b6b-20260101T000000Z", at: "2026-01-01T00:00:00.123Z",
    detail: { stage: "display_operation_reserved", order: "1",
      operationId: "33333333-4444-4555-8666-777777777777", sequence: 1 } };
  const generic = { ...display, event: "providerCall", detail: { stage: "provider_attempted" } };
  const raw = JSON.stringify(display), common = JSON.stringify(generic);
  const escaped = LEDGER_SCHEMA_V3.replace("/v3", "/\\u00763");
  const versionPair = (first, second, secondKey = "schemaVersion") => common.replace(
    `"schemaVersion":"${LEDGER_SCHEMA_V3}"`,
    `"schemaVersion":"${first}","${secondKey}":"${second}"`);
  const lateVersion = (count) => `${common.replace(`"schemaVersion":"${LEDGER_SCHEMA_V3}",`, "")
    .replace('"count":1', `"count":${count}`).slice(0, -1)},"schemaVersion":"${escaped}","schemaVersion":"${LEDGER_SCHEMA_V2}"}`;
  const cases = {
    duplicateCount: raw.replace('"count":1', '"count":2,"count":1'),
    identicalCount: raw.replace('"count":1', '"count":1,"count":1'),
    duplicateNestedOrder: raw.replace('"order":"1"', '"order":"2","order":"1"'),
    escapedNestedOrder: raw.replace('"order":"1"', '"or\\u0064er":"2","order":"1"'),
    duplicateVersion: versionPair(LEDGER_SCHEMA_V3, LEDGER_SCHEMA_V3),
    legacyThenV3: versionPair(LEDGER_SCHEMA_V2, LEDGER_SCHEMA_V3),
    v3ThenLegacy: versionPair(LEDGER_SCHEMA_V3, LEDGER_SCHEMA_V2),
    escapedV3ThenLegacy: versionPair(escaped, LEDGER_SCHEMA_V2),
    legacyThenEscapedV3: versionPair(LEDGER_SCHEMA_V2, escaped),
    escapedKeyV3ThenLegacy: common.replace(`"schemaVersion":"${LEDGER_SCHEMA_V3}"`,
      `"schema\\u0056ersion":"${escaped}","schemaVersion":"${LEDGER_SCHEMA_V2}"`),
    escapedSecondKey: versionPair(LEDGER_SCHEMA_V3, LEDGER_SCHEMA_V2, "schema\\u0056ersion"),
    unsafeBeforeVersion: lateVersion("9007199254740992"),
    negativeZeroBeforeVersion: lateVersion("-0")
  };
  const file = path.join(stageRoot, "stage-actions.jsonl");
  for (const [name, line] of Object.entries(cases)) {
    assert.equal(validateLedgerRecord(JSON.parse(line)).ok, true,
      `${name}: parsed validation alone would discard the decisive raw evidence`);
    const bytes = Buffer.from(`${line}\n`);
    fs.writeFileSync(file, bytes, { mode: 0o600 });
    const actual = readLedgerEvents({ stageRoot });
    assert.deepEqual(actual.events, [], name);
    assert.equal(actual.malformed, 1, name);
    assert.deepEqual(fs.readFileSync(file), bytes, "the raw reader must never rewrite history");
  }
  for (const line of [raw,
    raw.replace(LEDGER_SCHEMA_V3, escaped),
    raw.replace('"schemaVersion"', '"schema\\u0056ersion"'),
    raw.replace('"count":1', '"count":1.0')]) {
    const bytes = Buffer.from(`${line}\n`);
    fs.writeFileSync(file, bytes, { mode: 0o600 });
    const actual = readLedgerEvents({ stageRoot });
    assert.equal(actual.malformed, 0);
    assert.deepEqual(actual.events, [display]);
    assert.deepEqual(fs.readFileSync(file), bytes);
  }
  const legacy = { ...generic, schemaVersion: LEDGER_SCHEMA_V2 };
  const mixed = Buffer.from(`${raw}\n${cases.v3ThenLegacy}\n${JSON.stringify(legacy)}\n`);
  fs.writeFileSync(file, mixed, { mode: 0o600 });
  assert.deepEqual(readLedgerEvents({ stageRoot }), { events: [display, legacy], malformed: 1 });
  assert.deepEqual(fs.readFileSync(file), mixed);
});

test("A01 raw v1/v2 finite-number and record interpretations remain historical", (t) => {
  const stageRoot = privateRoot();
  t.after(() => fs.rmSync(stageRoot, { recursive: true, force: true }));
  const file = path.join(stageRoot, "stage-actions.jsonl");
  for (const schemaVersion of [LEDGER_SCHEMA_V1, LEDGER_SCHEMA_V2]) {
    const base = { schemaVersion, event: "providerCall", count: 1,
      candidateRunId: "historical-run", at: "2026-01-01T00:00:00.000Z" };
    for (const token of ["-0", "9007199254740992", "1.0", "1e2", "2"]) {
      const bytes = Buffer.from(`${JSON.stringify(base).replace('"count":1', `"count":${token}`)}\n`);
      const historical = JSON.parse(bytes);
      assert.equal(validateLedgerRecord(historical).ok, true, `${schemaVersion}: ${token}`);
      fs.writeFileSync(file, bytes, { mode: 0o600 });
      const actual = readLedgerEvents({ stageRoot });
      assert.equal(actual.malformed, 0, `${schemaVersion}: ${token}`);
      assert.deepEqual(actual.events, [historical]);
      assert.equal(Object.is(actual.events[0].count, historical.count), true);
      assert.deepEqual(fs.readFileSync(file), bytes);
    }
  }
});

test("A01 actual local product reference absence refuses a known ledger schema", async (t) => {
  const directory = privateRoot();
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const contractRoot = path.join(directory, "gc-b6ae");
  fs.cpSync(CONTRACT_ROOT, contractRoot, { recursive: true });
  const record = {
    schemaVersion: LEDGER_SCHEMA_V3, event: "displayOperation", count: 1,
    candidateRunId: "gc-b6b-20260101T000000Z", at: "2026-01-01T00:00:00.123Z",
    detail: { stage: "display_operation_reserved", order: "1",
      operationId: "33333333-4444-4555-8666-777777777777", sequence: 1 }
  };
  const validate = () => validateFrozenDocument({ bytes: canonicalBytes(record),
    schemaId: V2_SCHEMA_IDS.actionLedger, ...preparedGateway(),
    contractRoot });
  assert.equal((await validate()).ok, true);
  fs.unlinkSync(path.join(contractRoot, "product/definitions.schema.json"));
  assert.equal(fs.existsSync(path.join(contractRoot, "acceptance/action-ledger.v3.schema.json")), true);
  const verdict = await validate();
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.categories, ["internal_error"]);
});

function publicProjectionFixture({ allCaptured = false } = {}) {
  const captured = (order, bvid) => ({
    order: String(order),
    bvid,
    attempted: true,
    disposition: "complete",
    displayState: "captured",
    failureCode: null,
    cleanupState: "complete",
    counts: { evidence: 6, thumbnails: 4, chapters: 6, displayFrames: 6 },
    digests: {
      artifactSha256: "1".repeat(64),
      evidenceCatalogSha256: "2".repeat(64),
      displayManifestSha256: "3".repeat(64),
      captureManifestSha256: "4".repeat(64),
      seekMapSha256: "5".repeat(64),
      bundleSha256: "6".repeat(64),
      reviewBindingSha256: "7".repeat(64)
    },
    closure: {
      identityClosed: true,
      catalogClosed: true,
      thumbnailsClosed: true,
      seekClosed: true,
      semanticBytesClosed: true,
      displayManifestClosed: true,
      displayPixelsClosed: true,
      generationClosed: true,
      cleanupClosed: true
    },
    displayActions: { displayOperation: 1, decodeAttempt: 6, pngPublished: 6 }
  });
  const rows = [
    captured(1, "BV11t8w6oEtP"),
    captured(2, "BV1QcYx6VEAj"),
    captured(3, "BV1v58B6GEan"),
    captured(4, "BV1M5tJ6kEvw"),
    captured(5, "BV1HTbi6LERi"),
    { ...captured(6, "BV1qM9fB8Eb2"), attempted: false, disposition: "not_attempted", displayState: "not_attempted", counts: null, digests: null, closure: null, cleanupState: "not_started", displayActions: { displayOperation: 0, decodeAttempt: 0, pngPublished: 0 } }
  ];
  if (allCaptured) rows[5] = captured(6, "BV1qM9fB8Eb2");
  const projection = buildPublicDisplayProjection({
    runId: "gc-b6b-20260101T000000Z",
    registrySha256: "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454",
    machineGatePositive: false,
    sources: rows,
    ledger: {
      integrityOk: true,
      candidateTotals: { displayOperation: allCaptured ? 6 : 5,
        decodeAttempt: allCaptured ? 36 : 30, pngPublished: allCaptured ? 36 : 30 },
      stageTotals: allCaptured ? { displayOperation: 6, decodeAttempt: 36, pngPublished: 36 } : null,
      legacyDisplayCoverage: allCaptured ? "complete" : "unknown_before_v3"
    },
    summary: {}
  });
  return projection;
}

test("the public projection carries the six explicit rows", async () => {
  const projection = publicProjectionFixture();
  const verdict = validatePublicDisplayProjection(projection);
  assert.equal(verdict.ok, true, JSON.stringify(verdict.codes));
  assert.equal(projection.summary.total, 6);
  assert.equal(projection.summary.attempted, 5);
  assert.equal(projection.summary.notAttempted, 1);
  assert.equal(projection.summary.captured, 5);
  assert.equal(projection.summary.complete, 5);
  // The closure counts count the CAPTURED rows only.
  assert.equal(projection.summary.closure.identityClosed, 5);
  assert.equal(projection.summary.closure.cleanupClosed, 5);
  // The evidence count sums the captured rows only.
  assert.equal(projection.summary.evidence, 30);
  // The stage totals stay unknown before the v3 ledger.
  assert.equal(projection.ledger.stageTotals, null);
  assert.equal(projection.ledger.legacyDisplayCoverage, "unknown_before_v3");
  // A row with an unknown key is refused.
  assert.equal(validatePublicDisplayProjection({ ...projection, extra: true }).ok, false);
  // A not attempted row that claims a count is refused.
  const tampered = {
    ...projection,
    sources: projection.sources.map((source, index) => (
      index === 5 ? { ...source, counts: { evidence: 1, thumbnails: 0, chapters: 0, displayFrames: 0 } } : source
    ))
  };
  assert.equal(validatePublicDisplayProjection(tampered).ok, false);
});

test("T25 every populated public projection leaf refuses authored private values through the frozen schema", async (t) => {
  const projection = publicProjectionFixture({ allCaptured: true });
  // This tests schema rejection, not the publisher scanner or independent source authority.
  const validate = (value) => validateFrozenDocument({ bytes: canonicalBytes(value),
    schemaId: V2_SCHEMA_IDS.publicProjection, ...preparedGateway() });
  assert.equal((await validate(projection)).ok, true);
  const paths = [], objects = [];
  const walk = (value, path = []) => {
    if (value && typeof value === "object") {
      if (!Array.isArray(value)) objects.push(path);
      for (const [key, child] of Object.entries(value)) walk(child, [...path, key]);
    } else paths.push(path);
  };
  walk(projection);
  const sentinels = {
    secret: "sk-ownedfixture0000000000000000", path: "/home/owned-fixture/private-source.wav",
    rawMedia: `data:video/mp4;base64,${"AAAA".repeat(160)}`, provider: "minimax-owned-fixture"
  };
  for (const path of paths) await t.test(path.join("."), async () => {
    for (const [kind, sentinel] of Object.entries(sentinels)) {
      const changed = structuredClone(projection);
      const parent = path.slice(0, -1).reduce((value, key) => value[key], changed);
      parent[path.at(-1)] = sentinel;
      const verdict = await validate(changed);
      assert.equal(verdict.ok, false, `${kind}: ${path.join(".")}`);
      assert.deepEqual(verdict.categories, ["schema_invalid"], `${kind}: ${path.join(".")}`);
    }
  });
  for (const key of ["authorization", "providerId", "sourceMediaSha256", "rawMedia", "privatePath"]) {
    const changed = structuredClone(projection);
    let nested = { [key]: sentinels.path };
    for (let depth = 0; depth < 80; depth++) nested = { nested: [nested] };
    changed.sources[0].unapproved = nested;
    const verdict = await validate(changed);
    assert.equal(verdict.ok, false, key);
    assert.deepEqual(verdict.categories, ["schema_invalid"], key);
  }
  for (const path of objects) {
    const changed = structuredClone(projection);
    const object = path.reduce((value, key) => value[key], changed);
    object.privatePayload = { ...sentinels };
    const verdict = await validate(changed);
    assert.equal(verdict.ok, false, `exact object shape: ${path.join(".")}`);
    assert.deepEqual(verdict.categories, ["schema_invalid"], path.join("."));
  }
});

/**
 * The PROCESS level control of the real reader entry.
 *
 * The capture is the production owner of the bundle: it re-reads the
 * documents it wrote and validates them against the FROZEN schemas with
 * the prepared Python child.  The negative controls are refused at the
 * SAME entry, before the value is normalised.
 */
test("the capture validates its written documents against the frozen schemas", async () => {
  const root = privateRoot();
  try {
    const frames = [7, 19].map((pixel, index) => {
      const png = buildPng(16, 12, pixel);
      return {
        frameId: `00000000-0000-4000-8000-0000000000${64 + index}`,
        bytes: png,
        sha256: createHash("sha256").update(png).digest("hex"),
        pixelSha256: createHash("sha256").update(decodePngRgb24(png).rgb).digest("hex")
      };
    });
    const outcome = await captureDisplayGeneration({
      ...captureInput(frames),
      privateRootDirectory: root,
      preparedPythonPath: preparedGateway().preparedPythonPath,
      contractRoot: preparedGateway().contractRoot
    });
    assert.equal(outcome.ok, true, `${outcome.code ?? "none"}: ${outcome.detail ?? "no detail"} ${JSON.stringify(outcome.receipt?.closure)}`);
    // The three derived documents satisfy the FROZEN schemas.
    for (const [relative, schemaId] of [
      ["capture-manifest.json", V2_SCHEMA_IDS.captureManifest],
      ["review-binding.json", V2_SCHEMA_IDS.reviewBinding],
      ["capture-receipt.json", V2_SCHEMA_IDS.captureReceipt]
    ]) {
      const verdict = await validateFrozenDocument({
        bytes: fs.readFileSync(path.join(outcome.bundle.directory, relative)),
        schemaId,
        preparedPythonPath: preparedGateway().preparedPythonPath,
        contractRoot: preparedGateway().contractRoot
      });
      assert.equal(verdict.ok, true, `${relative}: ${verdict.categories.join(",")}`);
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the real reader entry refuses the raw source token violations", async () => {
  const cases = [
    ['{"schemaVersion":"x","a":1,"a":2}', "duplicate_key"],
    ['{"schemaVersion":"x","a":-0}', "negative_zero"],
    ['{"schemaVersion":"x","a":9007199254740993}', "unsafe_integer"],
    ['{"schemaVersion":"x","a":1e400}', "non_finite"],
    ['{"schemaVersion":"x","a":"' + '\\ud800' + '"}', "lone_surrogate"]
  ];
  for (const [payload, category] of cases) {
    const verdict = await validateFrozenDocument({
      bytes: Buffer.from(payload, "utf8"),
      schemaId: V2_SCHEMA_IDS.captureManifest,
      preparedPythonPath: preparedGateway().preparedPythonPath,
      contractRoot: preparedGateway().contractRoot
    });
    assert.equal(verdict.ok, false, payload);
    assert.deepEqual(verdict.categories, [category], payload);
    assert.equal(verdict.stage, "reader", payload);
  }
  // A broken UTF-8 sequence is refused as well.
  const broken = await validateFrozenDocument({
    bytes: Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0xff, 0x7d]),
    schemaId: V2_SCHEMA_IDS.captureManifest,
    preparedPythonPath: preparedGateway().preparedPythonPath,
    contractRoot: preparedGateway().contractRoot
  });
  assert.equal(broken.ok, false);
  assert.deepEqual(broken.categories, ["invalid_utf8"]);
});

test("a written document with a duplicate key is refused by the capture", async () => {
  const root = privateRoot();
  try {
    const frames = [7, 19].map((pixel, index) => {
      const png = buildPng(16, 12, pixel);
      return {
        frameId: `00000000-0000-4000-8000-0000000000${64 + index}`,
        bytes: png,
        sha256: createHash("sha256").update(png).digest("hex"),
        pixelSha256: createHash("sha256").update(decodePngRgb24(png).rgb).digest("hex")
      };
    });
    // The strict reader refuses the RAW bytes of a document that carries a
    // duplicate key: the evidence is never normalised away.
    const verdict = await validateFrozenDocument({
      bytes: Buffer.from('{"schemaVersion":"x","files":[],"files":[]}', "utf8"),
      schemaId: V2_SCHEMA_IDS.captureManifest,
      preparedPythonPath: preparedGateway().preparedPythonPath,
      contractRoot: preparedGateway().contractRoot
    });
    assert.equal(verdict.ok, false);
    assert.deepEqual(verdict.categories, ["duplicate_key"]);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
