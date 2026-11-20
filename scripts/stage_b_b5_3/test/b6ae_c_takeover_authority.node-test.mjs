// Synthetic in-memory authority/schedule checks only, not media proof or I1.
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildCandidateAuthorityV2,
  buildAuthorityV2FromDisplaySources,
  candidateAuthorityV2Defects,
  captureReceiptV2Defects
} from "../lib/b6_authority_v2.mjs";
import { evaluateB6AggregateV2 } from "../lib/b6_aggregate_v2.mjs";
import {
  buildValidatedReviewPrecommitV2,
  reviewPrecommitScheduleDefectsV2,
  reviewPrecommitDefectsV2
} from "../lib/review_protocol_v2.mjs";
import { DISPLAY_CLOSURE_KEYS, DISPLAY_DIGEST_KEYS, DISPLAY_SCHEMA_VERSIONS } from "../lib/display_v2.mjs";
import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from "../lib/registry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const CONTRACT_ROOT = path.join(ROOT, "docs/active/project/contracts/gc-b6ae/acceptance");
const RUN = "gc-b6b-20261105T000000Z";
const firstSessionId = "owned-offline-first";
const secondSessionId = "owned-offline-second";
const built = buildValidatedReviewPrecommitV2({
  runId: RUN, registryOrder: FROZEN_SIX.map((source) => source.order),
  reviewOrder: ["2", "3", "1", "6", "5", "4"],
  firstSessionId, secondSessionId, secondPassSentinelPosition: 5,
  contractRoot: CONTRACT_ROOT
});
assert.equal(built.ok, true, JSON.stringify(built.codes));
const PRECOMMIT = built.precommit;
const protocol = {
  version: DISPLAY_SCHEMA_VERSIONS.protocol,
  rubricSha256: PRECOMMIT.protocol.rubric.sha256,
  promptSha256: PRECOMMIT.protocol.prompt.sha256
};

function fixture() {
  const sources = FROZEN_SIX.map((source, index) => ({
    order: source.order, bvid: source.bvid,
    taskId: `media_task_${String(index + 1).padStart(32, "0")}`,
    taskRevision: 1, sourceIdentity: `portal:bilibili:${source.bvid}:41828944992:p1`,
    dependencyGeneration: `depgen_${"c".repeat(64)}`,
    semanticGenerationId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
    displayGenerationId: `11111111-2222-4333-8444-${String(index + 1).padStart(12, "0")}`,
    captureReceipt: {
      schemaVersion: DISPLAY_SCHEMA_VERSIONS.captureReceipt,
      status: "captured",
      counts: { evidence: 4, thumbnails: 1, chapters: 2, displayFrames: 2 },
      digests: Object.fromEntries(DISPLAY_DIGEST_KEYS.map((key, i) => [key, String(i + 1).repeat(64)])),
      closure: Object.fromEntries(DISPLAY_CLOSURE_KEYS.map((key) => [key, true]))
    }
  }));
  const authority = buildCandidateAuthorityV2({
    runId: RUN, registrySha256: ACTIVE_REGISTRY_SHA256, protocol,
    machineGatePositive: true, captureStatus: "captured", sources
  });
  const rows = PRECOMMIT.reviewOrder.map((order) => {
    const source = sources.find((entry) => entry.order === order);
    return {
      order, bvid: source.bvid, taskId: source.taskId, taskRevision: 1,
      sourceIdentity: source.sourceIdentity,
      bundleSha256: source.captureReceipt.digests.bundleSha256,
      reviewBindingSha256: source.captureReceipt.digests.reviewBindingSha256,
      reviewSessionId: firstSessionId, rubricSha256: protocol.rubricSha256,
      promptSha256: protocol.promptSha256,
      axes: { factualAccuracy: 5, wholeVideoCoverage: 4, contentValueFit: 4, chapterBoundaryQuality: 4 },
      criticalErrors: [], thesisVerdict: "supported",
      materialClaimVerdicts: [1, 2].map((id) => ({
        claimId: `claim_${String(id).repeat(16)}`, verdict: "supported"
      })), disposition: "complete"
    };
  });
  const primary = rows.find((row) => row.order === "3");
  const reviews = [firstSessionId, secondSessionId].map((session, index) => ({
    order: "3", reviewSessionId: session,
    position: index === 0 ? PRECOMMIT.sentinel.firstPassPosition : PRECOMMIT.sentinel.secondPassPosition,
    rubricSha256: protocol.rubricSha256, promptSha256: protocol.promptSha256,
    axes: { ...primary.axes }, criticalErrors: [], thesisVerdict: primary.thesisVerdict,
    materialClaimVerdicts: structuredClone(primary.materialClaimVerdicts),
    reviewBindingSha256: primary.reviewBindingSha256
  }));
  return { rows, sentinel: { reviews }, authority, precommit: structuredClone(PRECOMMIT),
    expected: { runId: RUN, registrySha256: ACTIVE_REGISTRY_SHA256,
      rubricSha256: protocol.rubricSha256, promptSha256: protocol.promptSha256 } };
}

function assertAuthorityRejected(input) {
  assert.ok(candidateAuthorityV2Defects(input.authority).length > 0);
  const result = evaluateB6AggregateV2(input);
  assert.equal(result.ok, false);
  assert.ok(result.failures.some((entry) => entry.code === "B6_AUTHORITY_INVALID"));
  assert.throws(() => buildCandidateAuthorityV2(input.authority),
    (error) => error.code === "B6_AUTHORITY_INVALID");
}

test("strict six-source authority and scheduled v2 aggregate accept the in-memory positive control", () => {
  const input = fixture();
  assert.deepEqual(candidateAuthorityV2Defects(input.authority), []);
  assert.deepEqual(reviewPrecommitScheduleDefectsV2(input.precommit), []);
  const result = evaluateB6AggregateV2(input);
  assert.equal(result.ok, true, JSON.stringify(result.failures));
  assert.equal(result.counts.complete, 6);
  assert.equal(result.axisMinimum, 4);
});

test("Kepler reproduction: six captured receipts with false semantic and generation closure cannot aggregate positive", () => {
  const input = fixture();
  for (const source of input.authority.sources) {
    source.captureReceipt.closure.semanticBytesClosed = false;
    source.captureReceipt.closure.generationClosed = false;
  }
  assertAuthorityRejected(input);
});

for (const key of DISPLAY_CLOSURE_KEYS) {
  test(`captured status cannot override false ${key} in any authority receipt`, () => {
    const input = fixture();
    input.authority.sources[5].captureReceipt.closure[key] = false;
    assertAuthorityRejected(input);
  });
}

for (const [label, mutate] of [
  ["missing closure", (receipt) => { delete receipt.closure; }],
  ["truthy closure", (receipt) => { receipt.closure.semanticBytesClosed = 1; }],
  ["extra closure key", (receipt) => { receipt.closure.extra = true; }],
  ["unknown receipt key", (receipt) => { receipt.extra = true; }],
  ["v1 receipt", (receipt) => { receipt.schemaVersion = "v3-5.10-b6-capture-receipt/v1"; }],
  ["missing digest", (receipt) => { delete receipt.digests.seekMapSha256; }],
  ["nonhex digest", (receipt) => { receipt.digests.reviewBindingSha256 = "r".repeat(64); }],
  ["newline digest", (receipt) => { receipt.digests.bundleSha256 += "\n"; }],
  ["carriage-return digest", (receipt) => { receipt.digests.bundleSha256 += "\r"; }],
  ["extra digest", (receipt) => { receipt.digests.extra = "1".repeat(64); }],
  ["coerced count", (receipt) => { receipt.counts.chapters = "2"; }],
  ["unsafe count", (receipt) => { receipt.counts.evidence = Number.MAX_SAFE_INTEGER + 1; }],
  ["negative zero", (receipt) => { receipt.counts.thumbnails = -0; }],
  ["chapter frame mismatch", (receipt) => { receipt.counts.displayFrames = 3; }],
  ["too many semantic thumbnails", (receipt) => { receipt.counts.thumbnails = 9; }],
  ["too many chapters", (receipt) => { receipt.counts.chapters = receipt.counts.displayFrames = 13; }]
]) {
  test(`authority rejects ${label} without repairing the receipt`, () => {
    const input = fixture();
    mutate(input.authority.sources[0].captureReceipt);
    assert.ok(captureReceiptV2Defects(input.authority.sources[0].captureReceipt).length);
    assertAuthorityRejected(input);
  });
}

for (const [label, mutate] of [
  ["forged aggregate total", (a) => { a.closureCounts.evidence += 1; }],
  ["extra total key", (a) => { a.closureCounts.extra = 0; }],
  ["extra protocol key", (a) => { a.protocol.extra = true; }],
  ["substituted BVID", (a) => { a.sources[0].bvid = FROZEN_SIX[1].bvid; }],
  ["numeric registry order", (a) => { a.sources[0].order = 1; }],
  ["substituted source part identity", (a) => { a.sources[0].sourceIdentity = "portal:bilibili:OTHER:1:p1"; }],
  ["unfrozen registry", (a) => { a.registrySha256 = "1".repeat(64); }]
]) {
  test(`authority rejects ${label}`, () => {
    const input = fixture(); mutate(input.authority); assertAuthorityRejected(input);
  });
}

for (const [label, mutate] of [
  ["missing precommit", (x) => { delete x.precommit; }],
  ["foreign precommit run", (x) => { x.precommit.runId = "gc-b6b-20261104T000000Z"; }],
  ["v1 precommit", (x) => { x.precommit.schemaVersion = "v3-5.10-b6-review-precommit/v2"; }],
  ["coerced precommit position", (x) => { x.precommit.firstPass.sentinelPosition = "2"; }],
  ["coerced byte count", (x) => { x.precommit.protocol.rubric.byteCount = "10"; }],
  ["foreign primary session", (x) => { x.rows[0].reviewSessionId = "not-the-first-session"; }],
  ["unscheduled row position", (x) => { [x.rows[0], x.rows[2]] = [x.rows[2], x.rows[0]]; }],
  ["uncommitted sentinel sessions", (x) => { x.sentinel.reviews[0].reviewSessionId = "a"; x.sentinel.reviews[1].reviewSessionId = "b"; }],
  ["distinct but uncommitted sentinel positions", (x) => { x.sentinel.reviews[0].position = 1; x.sentinel.reviews[1].position = 4; }],
  ["first sentinel judgment replaced", (x) => { x.sentinel.reviews[0].axes.factualAccuracy = 4; }],
  ["both sentinels omit a primary material claim", (x) => { x.sentinel.reviews.forEach((r) => r.materialClaimVerdicts.pop()); }],
  ["weak axis", (x) => { x.rows[0].axes.factualAccuracy = 3; }],
  ["critical error", (x) => { x.rows[0].criticalErrors = ["materialFactContradiction"]; }],
  ["limited row", (x) => { x.rows[0].disposition = "limited"; }],
  ["sentinel drift of two", (x) => { x.sentinel.reviews[1].axes.factualAccuracy = 3; }]
]) {
  test(`v2 aggregate refuses ${label}`, () => {
    const input = fixture(); mutate(input);
    assert.equal(evaluateB6AggregateV2(input).ok, false);
  });
}

test("v2 protocol validator rejects unknown keys and numeric schedule aliases against sealed bytes", () => {
  const precommit = structuredClone(PRECOMMIT);
  precommit.sentinel.registryOrder = 3;
  precommit.firstPass.extra = true;
  assert.equal(reviewPrecommitDefectsV2(precommit, { contractRoot: CONTRACT_ROOT }).ok, false);
});

test("authority composition refuses an unread bundle instead of manufacturing capture authority", () => {
  assert.throws(() => buildAuthorityV2FromDisplaySources({
    runId: RUN, registrySha256: ACTIVE_REGISTRY_SHA256, protocol,
    machineGatePositive: true, captureStatus: "captured",
    sources: [{ ...FROZEN_SIX[0], bundle: { ok: false }, machineRow: { receipt: {} } }]
  }), (error) => error.code === "B6_AUTHORITY_INVALID");
});

test("authority composition refuses an unawaited review-bundle Promise", () => {
  assert.throws(() => buildAuthorityV2FromDisplaySources({
    runId: RUN, registrySha256: ACTIVE_REGISTRY_SHA256, protocol,
    machineGatePositive: true, captureStatus: "captured",
    sources: [{ ...FROZEN_SIX[0], bundle: Promise.resolve({ ok: true }), machineRow: { receipt: {} } }]
  }), (error) => error.code === "B6_AUTHORITY_INVALID");
});
