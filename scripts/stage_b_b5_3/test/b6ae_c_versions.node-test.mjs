// GC-B6AE-C (F4): the version dispatch and the v2 family producers.
//
// The v2 family is EXPLICIT: an unknown or a mixed version fails closed,
// the v1 aggregate is never invoked on a v2 authority, and the thresholds
// of the review are neither relaxed nor raised.

import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { FROZEN_SIX } from "../lib/registry.mjs";
import {
  DISPLAY_SCHEMA_VERSIONS,
  DisplayAcceptanceError,
  requireVersion,
  canonicalBytes,
  captureManifestSha256,
  seekMapSha256,
  seekTargetSha256,
  reviewBindingSha256,
  bundleSha256
} from "../lib/display_v2.mjs";
import {
  B6_AUTHORITY_V2_SCHEMA,
  authoritySourceV2,
  buildCandidateAuthorityV2,
  candidateAuthorityV2Defects
} from "../lib/b6_authority_v2.mjs";
import { evaluateB6AggregateV2 } from "../lib/b6_aggregate_v2.mjs";
import { candidateAuthorityDefects } from "../lib/b6_authority.mjs";
import { buildValidatedReviewPrecommitV2, v2ProtocolIdentity } from "../lib/review_protocol_v2.mjs";
import { completeDisplayCaptureFixture, preparedGateway } from "./_fixtures/complete_display_capture_fixture.mjs";
import { DISPLAY_PUBLIC_FAILURE_CODES, isPublicFailureCode } from "../lib/stable_failure_codes.mjs";
import {
  BLIND_PROJECTION_V2_SCHEMA,
  buildBlindProjectionV2,
  projectionPrivacyDefectsV2
} from "../lib/blind_projection_v2.mjs";

const ACCEPTANCE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)),
  "../../../docs/active/project/contracts/gc-b6ae/acceptance");
const sealed = v2ProtocolIdentity({ contractRoot: ACCEPTANCE_ROOT });
assert.equal(sealed.ok, true, sealed.code);
const RUBRIC_SHA = sealed.identity.rubric.sha256;

test("v2 negative terminals use owner codes without widening the v1 vocabulary", () => {
  for (const code of DISPLAY_PUBLIC_FAILURE_CODES) {
    assert.equal(isPublicFailureCode(code, { reviewFamily: "v2" }), true, code);
    assert.equal(isPublicFailureCode(code), false, code);
  }
  for (const code of ["DISPLAY_FAKE", "B6_DISPLAY_FAKE", "Error"]) {
    assert.equal(isPublicFailureCode(code, { reviewFamily: "v2" }), false, code);
  }
});
const PROMPT_SHA = sealed.identity.prompt.sha256;
const REGISTRY_SHA = "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454";
const RUN_ID = "gc-b6b-20260101T000000Z";
const scheduled = buildValidatedReviewPrecommitV2({
  runId: RUN_ID,
  registryOrder: FROZEN_SIX.map((source) => source.order),
  reviewOrder: ["1", "3", "2", "4", "5", "6"],
  firstSessionId: "versions-first-pass",
  secondSessionId: "versions-second-pass",
  secondPassSentinelPosition: 5,
  contractRoot: ACCEPTANCE_ROOT
});
assert.equal(scheduled.ok, true, JSON.stringify(scheduled.codes));
const PRECOMMIT = scheduled.precommit;
const PROTOCOL = { version: DISPLAY_SCHEMA_VERSIONS.protocol,
  rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA };
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

// Authored values and computed DAGs only; these unit fixtures do not assert
// real capture admission, independent hash-oracle proof or media provenance.
const FIXTURE_SOURCES = FROZEN_SIX.map((source, index) => {
  const input = completeDisplayCaptureFixture();
  const taskId = `media_task_${String(index).padStart(32, "0")}`;
  const sourceIdentity = `portal:bilibili:${source.bvid}:41828944992:p1`;
  const dependencyGeneration = `depgen_${hash(Buffer.from(`versions-dependency-${index}`))}`;
  const semanticGenerationId = `00000000-0000-4000-8000-00000000000${index}`;
  const displayGenerationId = `11111111-2222-4333-8444-55555555555${index}`;
  const derivative = JSON.parse(input.derivativeBytes);
  Object.assign(derivative.binding, { taskId, sourceIdentity, dependencyGeneration });
  const artifactBytes = canonicalBytes(derivative);
  const evidence = input.evidence.map((record) => ({ ...record, taskId }));
  const catalogBytes = canonicalBytes(evidence.map((record) => ({
    evidenceId: record.evidenceId, contentSha256: record.contentSha256,
    timestampStartMs: record.timestampStartMs, timestampEndMs: record.timestampEndMs
  })));
  const binding = { ...input.manifest.binding, taskId, sourceIdentity, dependencyGeneration,
    semanticGenerationId, derivativeSha256: hash(artifactBytes),
    evidenceCatalogSha256: hash(catalogBytes), providerReceiptSha256: hash(canonicalBytes(derivative.receipt)) };
  const manifest = { ...input.manifest, binding };
  const manifestDigest = hash(canonicalBytes(manifest));
  const operation = { ...input.operation, binding, displayGenerationId, manifestSha256: manifestDigest };
  const seekMap = {
    schemaVersion: DISPLAY_SCHEMA_VERSIONS.seekMap,
    displayGenerationId, displayManifestSha256: manifestDigest,
    chapters: manifest.chapters,
    targetChecks: manifest.chapters.map((chapter) => ({
      chapterId: chapter.chapterId, frameId: chapter.frameId,
      targetSha256: seekTargetSha256({ binding, displayGenerationId, manifestSha256: manifestDigest,
        chapterId: chapter.chapterId, frameId: chapter.frameId, seekTarget: chapter.seekTarget }, preparedGateway()),
      targetBound: true, commandAccepted: false, observedTimeAvailable: false, observedTime: null
    }))
  };
  const captureSource = { runId: RUN_ID, registrySha256: REGISTRY_SHA,
    order: source.order, bvid: source.bvid };
  const payloads = [
    ["artifact.json", artifactBytes],
    ["source.json", canonicalBytes(captureSource)],
    ["semantic-projection.json", canonicalBytes(input.semanticProjection)],
    ["evidence.jsonl", Buffer.concat(evidence.flatMap((record) => [canonicalBytes(record), Buffer.from("\n")]))],
    ["display-manifest.json", canonicalBytes(manifest)],
    ["display-operation.json", canonicalBytes(operation)],
    ["seek-map.json", canonicalBytes(seekMap)],
    ...input.frames.map((frame) => [`display/${frame.frameId}.png`, frame.bytes]),
    ...input.thumbnails.map((thumbnail) => [`thumbnails/${thumbnail.evidenceId}.png`, thumbnail.bytes])
  ];
  const captureManifest = { schemaVersion: DISPLAY_SCHEMA_VERSIONS.captureManifest,
    files: payloads.map(([name, bytes]) => ({ path: name, sha256: hash(bytes), byteLength: bytes.length }))
      .sort((left, right) => left.path < right.path ? -1 : left.path > right.path ? 1 : 0) };
  const captureDigest = captureManifestSha256(captureManifest);
  const reviewBinding = { schemaVersion: DISPLAY_SCHEMA_VERSIONS.reviewBinding,
    source: captureSource, binding, displayGenerationId, displayManifestSha256: manifestDigest,
    captureManifestSha256: captureDigest, protocol: PROTOCOL };
  const bindingDigest = reviewBindingSha256(reviewBinding);
  const receipt = {
    schemaVersion: DISPLAY_SCHEMA_VERSIONS.captureReceipt,
    status: "captured",
    counts: { evidence: evidence.length, thumbnails: input.thumbnails.length,
      chapters: manifest.chapters.length, displayFrames: manifest.frames.length },
    digests: {
      artifactSha256: binding.derivativeSha256,
      evidenceCatalogSha256: binding.evidenceCatalogSha256,
      displayManifestSha256: manifestDigest,
      captureManifestSha256: captureDigest,
      seekMapSha256: seekMapSha256(seekMap),
      bundleSha256: bundleSha256({ captureManifestSha256: captureDigest, reviewBindingSha256: bindingDigest }),
      reviewBindingSha256: bindingDigest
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
    }
  };
  return { authoritySource: { order: source.order, bvid: source.bvid, taskId, taskRevision: 1,
    sourceIdentity, dependencyGeneration, semanticGenerationId, displayGenerationId, captureReceipt: receipt },
  claimIds: derivative.claims.map((claim) => claim.claimId) };
});

function captureReceipt(index) {
  return structuredClone(FIXTURE_SOURCES[index].authoritySource.captureReceipt);
}

function authority() {
  return buildCandidateAuthorityV2({
    runId: RUN_ID,
    registrySha256: REGISTRY_SHA,
    // The authority of the v2 family exists ONLY for a positive machine
    // gate and a closed capture status.
    machineGatePositive: true,
    captureStatus: "captured",
    protocol: {
      version: DISPLAY_SCHEMA_VERSIONS.protocol,
      rubricSha256: RUBRIC_SHA,
      promptSha256: PROMPT_SHA
    },
    sources: FIXTURE_SOURCES.map((fixture) => structuredClone(fixture.authoritySource))
  });
}

function reviewRows() {
  return PRECOMMIT.reviewOrder.map((order) => {
    const index = FROZEN_SIX.findIndex((source) => source.order === order);
    const source = FIXTURE_SOURCES[index].authoritySource;
    const receipt = captureReceipt(index);
    return {
      order: source.order,
      bvid: source.bvid,
      taskId: source.taskId,
      taskRevision: source.taskRevision,
      sourceIdentity: source.sourceIdentity,
      bundleSha256: receipt.digests.bundleSha256,
      reviewBindingSha256: receipt.digests.reviewBindingSha256,
      reviewSessionId: PRECOMMIT.firstPass.sessionId,
      rubricSha256: RUBRIC_SHA,
      promptSha256: PROMPT_SHA,
      axes: {
        factualAccuracy: 5,
        wholeVideoCoverage: 4,
        contentValueFit: 4,
        chapterBoundaryQuality: 4
      },
      criticalErrors: [],
      thesisVerdict: "supported",
      materialClaimVerdicts: FIXTURE_SOURCES[index].claimIds.map((claimId) => ({ claimId, verdict: "supported" })),
      disposition: "complete"
    };
  });
}

function sentinelReviews() {
  const primary = reviewRows().find((row) => row.order === "3");
  const binding = primary.reviewBindingSha256;
  return {
    reviews: [
      {
        order: "3",
        reviewSessionId: PRECOMMIT.firstPass.sessionId,
        position: PRECOMMIT.sentinel.firstPassPosition,
        rubricSha256: RUBRIC_SHA,
        promptSha256: PROMPT_SHA,
        axes: { factualAccuracy: 5, wholeVideoCoverage: 4, contentValueFit: 4, chapterBoundaryQuality: 4 },
        criticalErrors: [],
        thesisVerdict: "supported",
        materialClaimVerdicts: structuredClone(primary.materialClaimVerdicts),
        reviewBindingSha256: binding
      },
      {
        order: "3",
        reviewSessionId: PRECOMMIT.secondPass.sessionId,
        position: PRECOMMIT.sentinel.secondPassPosition,
        rubricSha256: RUBRIC_SHA,
        promptSha256: PROMPT_SHA,
        axes: { factualAccuracy: 4, wholeVideoCoverage: 4, contentValueFit: 4, chapterBoundaryQuality: 5 },
        criticalErrors: [],
        thesisVerdict: "supported",
        materialClaimVerdicts: structuredClone(primary.materialClaimVerdicts),
        reviewBindingSha256: binding
      }
    ]
  };
}

test("the version dispatch refuses an unknown or a mixed family", () => {
  assert.throws(
    () => requireVersion({ schemaVersion: "v1" }, DISPLAY_SCHEMA_VERSIONS.reviewBundle),
    (error) => error instanceof DisplayAcceptanceError && error.code === "B6_BUNDLE_SCHEMA_INVALID"
  );
  assert.throws(
    () => requireVersion({ schemaVersion: DISPLAY_SCHEMA_VERSIONS.seekMap }, DISPLAY_SCHEMA_VERSIONS.reviewBundle),
    (error) => error.code === "B6_BUNDLE_SCHEMA_INVALID"
  );
  assert.throws(
    () => requireVersion(null, DISPLAY_SCHEMA_VERSIONS.reviewBundle),
    (error) => error.code === "B6_BUNDLE_SCHEMA_INVALID"
  );
  // The right document passes.
  assert.equal(
    requireVersion({ schemaVersion: DISPLAY_SCHEMA_VERSIONS.reviewBundle }, DISPLAY_SCHEMA_VERSIONS.reviewBundle)
      .schemaVersion,
    DISPLAY_SCHEMA_VERSIONS.reviewBundle
  );
});

test("the v2 authority is exact and its defects are refused", () => {
  const built = authority();
  assert.equal(built.schemaVersion, B6_AUTHORITY_V2_SCHEMA);
  assert.equal(built.machineGatePositive, true);
  assert.equal(built.captureStatus, "captured");
  assert.deepEqual(candidateAuthorityV2Defects(built, { registrySha256: REGISTRY_SHA, runId: RUN_ID }), []);
  // A tampered authority is refused.
  const tampered = { ...built, sources: built.sources.map((source, index) => (
    index === 0 ? { ...source, captureReceipt: { ...source.captureReceipt, status: "failed" } } : source
  )) };
  assert.ok(candidateAuthorityV2Defects(tampered, {}).length > 0);
  // A missing source is refused.
  assert.ok(candidateAuthorityV2Defects({ ...built, sources: built.sources.slice(0, 5) }, {}).length > 0);
  // A wrong registry is refused.
  assert.ok(candidateAuthorityV2Defects(built, { registrySha256: "0".repeat(64) }).length > 0);
});

test("the v1 validator is never used on a v2 authority", () => {
  const built = authority();
  // The v1 validator expects its OWN key set and rejects the v2 document.
  assert.ok(candidateAuthorityDefects(built, {}).length > 0);
  // The v2 validator accepts it.
  assert.deepEqual(candidateAuthorityV2Defects(built, {}), []);
  // The authority source of the v2 family carries the capture receipt.
  const source = authoritySourceV2(built, "3");
  assert.equal(source.order, "3");
  assert.equal(source.captureReceipt.status, "captured");
  assert.equal(authoritySourceV2(built, "9"), null);
});

test("the v2 aggregate is positive on a complete and consistent review", () => {
  const verdict = evaluateB6AggregateV2({
    rows: reviewRows(),
    sentinel: sentinelReviews(),
    authority: authority(),
    precommit: structuredClone(PRECOMMIT),
    expected: { rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA, runId: RUN_ID, registrySha256: REGISTRY_SHA }
  });
  assert.equal(verdict.ok, true, JSON.stringify(verdict.failures));
  assert.equal(verdict.verdict, "positive");
  assert.equal(verdict.counts.complete, 6);
});

test("the v2 aggregate keeps every frozen threshold", () => {
  const base = {
    rows: reviewRows(),
    sentinel: sentinelReviews(),
    authority: authority(),
    precommit: structuredClone(PRECOMMIT),
    expected: { rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA, runId: RUN_ID, registrySha256: REGISTRY_SHA }
  };
  // A weak axis is never averaged away.
  const weakAxis = reviewRows();
  weakAxis[0] = { ...weakAxis[0], axes: { ...weakAxis[0].axes, factualAccuracy: 3 } };
  const weak = evaluateB6AggregateV2({ ...base, rows: weakAxis });
  assert.equal(weak.ok, false);
  assert.ok(weak.failures.some((failure) => failure.code === "B6_AXIS_BELOW_MINIMUM"));
  // A critical error is a refusal.
  const critical = reviewRows();
  critical[1] = { ...critical[1], criticalErrors: ["materialFactContradiction"] };
  const withCritical = evaluateB6AggregateV2({ ...base, rows: critical });
  assert.equal(withCritical.ok, false);
  assert.ok(withCritical.failures.some((failure) => failure.code === "B6_CRITICAL_ERROR"));
  // A limited row never becomes complete.
  const limited = reviewRows();
  limited[2] = { ...limited[2], disposition: "limited" };
  const withLimited = evaluateB6AggregateV2({ ...base, rows: limited });
  assert.equal(withLimited.ok, false);
  assert.ok(withLimited.failures.some((failure) => failure.code === "B6_ROW_NOT_COMPLETE"));
  // A row that is not bound to its authority source is refused.
  const unbound = reviewRows();
  unbound[4] = { ...unbound[4], reviewBindingSha256: "f".repeat(64) };
  const withUnbound = evaluateB6AggregateV2({ ...base, rows: unbound });
  assert.equal(withUnbound.ok, false);
  assert.ok(withUnbound.failures.some((failure) => failure.code === "B6_ROW_BINDING_MISMATCH"));
  // A missing authority is a refusal.
  const withoutAuthority = evaluateB6AggregateV2({ ...base, authority: null });
  assert.equal(withoutAuthority.ok, false);
  assert.ok(withoutAuthority.failures.some((failure) => failure.code === "B6_AUTHORITY_MISSING"));
});

test("the v2 aggregate keeps the sentinel rules", () => {
  const base = {
    rows: reviewRows(),
    authority: authority(),
    precommit: structuredClone(PRECOMMIT),
    expected: { rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA, runId: RUN_ID, registrySha256: REGISTRY_SHA }
  };
  // One session for both reviews.
  const sameSession = sentinelReviews();
  sameSession.reviews[1] = { ...sameSession.reviews[1], reviewSessionId: sameSession.reviews[0].reviewSessionId };
  const shared = evaluateB6AggregateV2({ ...base, sentinel: sameSession });
  assert.equal(shared.ok, false);
  assert.ok(shared.failures.some((failure) => failure.code === "B6_SENTINEL_SESSION"));
  // One position for both reviews.
  const samePosition = sentinelReviews();
  samePosition.reviews[1] = { ...samePosition.reviews[1], position: samePosition.reviews[0].position };
  const positioned = evaluateB6AggregateV2({ ...base, sentinel: samePosition });
  assert.equal(positioned.ok, false);
  assert.ok(positioned.failures.some((failure) => failure.code === "B6_SENTINEL_POSITION"));
  // A different claim set.
  const otherClaims = sentinelReviews();
  otherClaims.reviews[1] = {
    ...otherClaims.reviews[1],
    materialClaimVerdicts: [{ claimId: "claim_" + "2".repeat(16), verdict: "supported" }]
  };
  const claims = evaluateB6AggregateV2({ ...base, sentinel: otherClaims });
  assert.equal(claims.ok, false);
  assert.ok(claims.failures.some((failure) => failure.code === "B6_SENTINEL_CLAIM_SET_CHANGED"));
  // An axis drift of two.
  const drift = sentinelReviews();
  drift.reviews[1] = {
    ...drift.reviews[1],
    axes: { ...drift.reviews[1].axes, factualAccuracy: 2 }
  };
  const drifted = evaluateB6AggregateV2({ ...base, sentinel: drift });
  assert.equal(drifted.ok, false);
  assert.ok(drifted.failures.some((failure) => failure.code === "B6_SENTINEL_SCORE_DRIFT"));
  // A reversed thesis.
  const reversed = sentinelReviews();
  reversed.reviews[1] = { ...reversed.reviews[1], thesisVerdict: "unsupported" };
  const reversedVerdict = evaluateB6AggregateV2({ ...base, sentinel: reversed });
  assert.equal(reversedVerdict.ok, false);
  assert.ok(reversedVerdict.failures.some((failure) => failure.code === "B6_SENTINEL_REVERSED"));
  // Only ONE sentinel review.
  const single = { reviews: sentinelReviews().reviews.slice(0, 1) };
  const onlyOne = evaluateB6AggregateV2({ ...base, sentinel: single });
  assert.equal(onlyOne.ok, false);
  assert.ok(onlyOne.failures.some((failure) => failure.code === "B6_SENTINEL_MISSING"));
});

test("the blind projection carries the content and never the Provider identity", () => {
  const projection = buildBlindProjectionV2({
    source: {
      order: "1",
      bvid: "BV11t8w6oEtP",
      taskId: "media_task_" + "1".repeat(32),
      taskRevision: 1,
      sourceIdentity: "portal:bilibili:BV11t8w6oEtP:41828944992:p1"
    },
    reviewBindingSha256: "a".repeat(64),
    protocol: { version: DISPLAY_SCHEMA_VERSIONS.protocol, rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA },
    artifact: Buffer.from(JSON.stringify({
      brief: { text: "一段概括。" },
      claims: [],
      chapters: [],
      regions: [],
      quality: { status: "complete", failureCodes: [] },
      receipt: { providerId: "minimax" }
    }), "utf8"),
    evidence: [
      {
        evidenceId: "mtr_" + "1".repeat(32),
        kind: "transcript",
        timestampStartMs: 0,
        timestampEndMs: 100,
        contentSha256: "c".repeat(64),
        text: "一段文字。",
        thumbnailAvailable: false
      }
    ],
    thumbnails: [],
    displayPngs: [],
    seekMap: { schemaVersion: DISPLAY_SCHEMA_VERSIONS.seekMap }
  });
  assert.equal(projection.schemaVersion, BLIND_PROJECTION_V2_SCHEMA);
  // The evidence drops the task id only.
  assert.deepEqual(Object.keys(projection.evidence[0]).sort(), [
    "contentSha256", "evidenceId", "kind", "text", "thumbnailAvailable",
    "timestampEndMs", "timestampStartMs"
  ]);
  // The Provider identity of the ORIGINAL receipt never reaches the
  // projection.
  assert.ok(!JSON.stringify(projection).includes("minimax"));
  const verdict = projectionPrivacyDefectsV2(projection);
  assert.equal(verdict.ok, true, JSON.stringify(verdict.defects));
  // A Provider identity in the projection is a defect.
  const leaked = { ...projection, evidence: [{ ...projection.evidence[0], providerId: "minimax" }] };
  assert.equal(projectionPrivacyDefectsV2(leaked).ok, false);
  // An absolute path is a defect.
  const withPath = { ...projection, content: { ...projection.content, brief: { text: "/home/user/secret" } } };
  assert.equal(projectionPrivacyDefectsV2(withPath).ok, false);
});

test("T25 v2 Provider fields are rejected beyond the former recursive depth cutoff", () => {
  const base = { review: { reviewBindingSha256: "a".repeat(64),
    protocol: { rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA } }, evidence: [] };
  assert.equal(projectionPrivacyDefectsV2(base).ok, true);
  for (const depth of [12, 64, 65, 128]) {
    let nested = { providerId: "owned-offline-provider" };
    for (let index = 0; index < depth; index++) nested = { nested: [nested] };
    const projection = { ...base, content: nested };
    const before = JSON.stringify(projection);
    const verdict = projectionPrivacyDefectsV2(projection);
    assert.equal(verdict.ok, false, String(depth));
    assert.ok(verdict.defects.some((entry) => entry.code === "B6_BLIND_PROVIDER_LEAK"), String(depth));
    assert.equal(JSON.stringify(projection), before, "refusal must not rewrite content");
  }
});

test("T25 v2 unserializable graphs refuse instead of throwing or claiming a clean projection", () => {
  const base = () => ({ review: { reviewBindingSha256: "a".repeat(64),
    protocol: { rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA } }, evidence: [] });
  const cyclic = base(); cyclic.content = cyclic;
  const bigint = { ...base(), content: { value: 1n } };
  let nested = {};
  for (let index = 0; index < 20000; index++) nested = { nested };
  for (const projection of [cyclic, bigint, { ...base(), content: nested }]) {
    const verdict = projectionPrivacyDefectsV2(projection);
    assert.equal(verdict.ok, false);
    assert.ok(verdict.defects.some((entry) => entry.code === "B6_BLIND_SCHEMA_INVALID"));
  }
});

test("T25 ordinary base64, original artifact input and permitted PNG transport are not raw audio/video URIs", () => {
  const input = completeDisplayCaptureFixture();
  const artifact = Buffer.from(input.derivativeBytes);
  const projection = buildBlindProjectionV2({
    artifact, source: input.source, reviewBindingSha256: "a".repeat(64), protocol: input.protocol,
    evidence: input.evidence, thumbnails: input.thumbnails, displayPngs: input.frames,
    seekMap: { schemaVersion: DISPLAY_SCHEMA_VERSIONS.seekMap }
  });
  assert.equal(projectionPrivacyDefectsV2(projection).ok, true);
  assert.deepEqual(input.derivativeBytes, artifact);
  assert.equal(projection.content.brief.text, JSON.parse(artifact).brief.text);
  assert.equal(projection.displayPngs[0].pngBase64, input.frames[0].bytes.toString("base64"));
  for (const text of [Buffer.from("ordinary authored text").toString("base64"),
    artifact.toString("base64"), `data:image/png;base64,${input.frames[0].bytes.toString("base64")}`]) {
    const changed = structuredClone(projection);
    changed.content.brief.text = text;
    const before = JSON.stringify(changed), verdict = projectionPrivacyDefectsV2(changed);
    assert.equal(verdict.ok, true, JSON.stringify(verdict.defects));
    assert.equal(JSON.stringify(changed), before);
  }
});

test("T25 declared audio/video data payloads refuse through the existing raw-media owner code", () => {
  const projection = { review: { reviewBindingSha256: "a".repeat(64),
    protocol: { rubricSha256: RUBRIC_SHA, promptSha256: PROMPT_SHA } }, evidence: [] };
  for (const text of ["data:audio/wav;base64,UklGRg==", "data:video/mp4;base64,AAAAAA==",
    "prefix DATA:AuDiO/ogg;codecs=opus;base64,T2dnUw==", "data:audio/wav,%52%49%46%46"]) {
    const changed = { ...projection, content: { brief: { text } } };
    const before = JSON.stringify(changed), verdict = projectionPrivacyDefectsV2(changed);
    assert.equal(verdict.ok, false);
    assert.ok(verdict.defects.some((entry) => entry.code === "B6_BLIND_RAW_MEDIA"));
    assert.equal(JSON.stringify(changed), before);
  }
});
