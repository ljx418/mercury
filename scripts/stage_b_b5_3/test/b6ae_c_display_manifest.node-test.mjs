// Focused regressions of the v63 display-manifest corrective.
//
// Scope: the display bundle writer of the GC-B6AE acceptance harness and the
// two frozen validation passes of `readDisplayReviewBundle`.
//
// The defect under test is the COLLAPSE of the concrete predicate.  Every
// negative outcome of the writer used to be reported as the single stable
// code `B6_BUNDLE_MANIFEST_DRIFT`, and the two admission refusals plus the
// synchronous reader catch discarded the predicate that produced it, so a
// collapsed refusal could never be attributed.  The refusals themselves are
// unchanged: only the concrete predicate now travels with them, and it
// travels in the CLOSED vocabulary of the validation transport.
//
// Local synthetic fixtures only: no browser, no Provider, no network, no
// Cookie, no real BVID, no installation.  Every private root is created by
// the test and removed by the test.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { test } from "node:test";

import {
  captureDisplayGeneration,
  evidenceCatalogDigest,
  readDisplayBundle,
  readDisplayReviewBundle,
} from "../lib/display_capture.mjs";
import { DISPLAY_SCHEMA_VERSIONS, canonicalBytes } from "../lib/display_v2.mjs";
import { pngPixelSha256 } from "../lib/png_reader.mjs";
import { validateV21Artifact } from "../lib/v21_artifact.mjs";
import { ACTIVE_REGISTRY_SHA256 } from "../lib/registry.mjs";
import { normalizeEvidenceText } from "../lib/review_bundle.mjs";
import { PROTOCOL, buildPng, preparedGateway } from "./_fixtures/complete_display_capture_fixture.mjs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const id = (prefix, size, ...parts) => `${prefix}_${hash(Buffer.from(parts.join("\x1f"))).slice(0, size)}`;
const signed = (value) => ({ ...value, contentSha256: hash(canonicalBytes(value)) });

/** A synthetic BVID that satisfies the frozen `Bvid` pattern of the contract. */
const VALID_SYNTHETIC_BVID = "BV1SYNTH0000";
/**
 * A synthetic BVID that the WRITER admits (`/^BV[A-Za-z0-9]+$/`) while the
 * frozen `Source.bvid` pattern (`^BV[0-9A-Za-z]{10}$`) refuses it.
 */
const LOOSE_ONLY_BVID = "BV1SYNTH000";

function reduce(numerator, denominator) {
  let a = numerator < 0 ? -numerator : numerator;
  let b = denominator;
  while (b) [a, b] = [b, a % b];
  return { numerator: String(numerator / a), denominator: String(denominator / a) };
}

/**
 * One complete, authored display-capture input with N chapters and N frames.
 *
 * Everything is derived from the same evidence catalog, so the nine closure
 * predicates of the writer are satisfied by construction.
 */
function displayManifestFixture({
  chapters: chapterCount = 6,
  windowMs = 100000,
  frameWidth = 1280,
  frameHeight = 720,
  evidencePerChapter = 2,
  bvid = VALID_SYNTHETIC_BVID,
} = {}) {
  const durationMs = chapterCount * windowMs;
  const taskId = `media_task_${"5".padStart(32, "0")}`;
  const taskRevision = 7;
  const sourceIdentity = `portal:bilibili:${bvid}:41828944992:p1`;

  const evidence = [];
  for (let index = 0; index < chapterCount * evidencePerChapter; index += 1) {
    const chapterIndex = Math.floor(index / evidencePerChapter);
    const slot = index % evidencePerChapter;
    const text = `第 ${index + 1} 段离线合成派生文本，覆盖章节 ${chapterIndex + 1} 的可核验事实。`;
    evidence.push({
      evidenceId: `mtr_${hash(Buffer.from(`evidence:${index}`)).slice(0, 32)}`,
      taskId,
      kind: slot === 0 ? "frame" : (slot === 1 ? "transcript" : "ocr_block"),
      timestampStartMs: chapterIndex * windowMs + slot * 1000,
      timestampEndMs: chapterIndex * windowMs + slot * 1000 + 900,
      contentSha256: hash(Buffer.from(normalizeEvidenceText(text), "utf8")),
      text,
      thumbnailAvailable: slot === 0,
    });
  }
  const catalogSha256 = evidenceCatalogDigest(evidence);

  const chapterIds = [];
  for (let index = 0; index < chapterCount; index += 1) {
    chapterIds.push(id("chapter", 16, taskId, taskRevision, "grounded", index, index * windowMs));
  }
  const claimIds = ["claim_".padEnd(21, "0") + "1", "claim_".padEnd(21, "0") + "2"];
  const d = {
    schemaVersion: "v3-media-grounded-comprehension/v2.1",
    binding: {
      taskId, taskRevision, sourceIdentity, evidenceCatalogSha256: catalogSha256,
      mediaDurationMs: durationMs, spanStartMs: 0, spanEndMs: durationMs,
    },
    brief: {
      text: "这段离线合成概括覆盖视频开头中段与结尾的全部核心表达与限制条件。",
      evidenceIds: [evidence[0].evidenceId], regions: ["opening"], origin: "provider", sourceClaimIds: [],
    },
    claims: [
      { claimId: claimIds[0], text: "第一条可核验的核心表达，概括视频的一个要点与它的直接证据。",
        evidenceIds: [evidence[0].evidenceId], regions: ["opening"] },
      { claimId: claimIds[1], text: "第二条可核验的核心表达，概括视频的另一个要点与它的直接证据。",
        evidenceIds: [evidence[1].evidenceId], regions: ["middle"] },
    ],
    chapters: chapterIds.map((chapterId, index) => ({
      chapterId, order: index,
      title: `离线合成第 ${index + 1} 章`,
      thesis: `这一章说明离线合成第 ${index + 1} 章的背景与它要处理的问题。`,
      startMs: index * windowMs, endMs: (index + 1) * windowMs,
      evidenceIds: evidence.filter((_, position) => Math.floor(position / evidencePerChapter) === index)
        .map((record) => record.evidenceId),
      relationToPrevious: index === 0 ? "opening" : "continuation",
    })),
    regions: [
      { name: "opening", startMs: 0, endMs: Math.floor(durationMs / 3), availability: "substantive", evidenceIds: [evidence[0].evidenceId] },
      { name: "middle", startMs: Math.floor(durationMs / 3), endMs: Math.floor((2 * durationMs) / 3), availability: "substantive", evidenceIds: [evidence[1].evidenceId] },
      { name: "ending", startMs: Math.floor((2 * durationMs) / 3), endMs: durationMs, availability: "substantive", evidenceIds: [evidence[1].evidenceId] },
    ],
    quality: {
      status: "complete", failureCodes: [], sourceCoverageRatio: 1,
      maxChapterStartConcentration: 0.5, maxChapterSpanRatio: 0.5, humanReviewRequired: true,
    },
    receipt: {
      providerId: "minimax-cn-openai-vision", modelId: "MiniMax-M3",
      outboundDerivedTextSha256: "1".repeat(64), requestCount: 3,
      rawVideoUploadCount: 0, rawAudioUploadCount: 0, frameByteUploadCount: 0,
      cookieUploadCount: 0, apiKeyDisclosureCount: 0, localPathUploadCount: 0,
      endpointClass: "minimax_chat_completions", structureMode: "strict_tool",
      attemptId: `attempt-${"a".repeat(16)}`, latencyMs: 12,
      requestSha256: "2".repeat(64), responseSha256: "3".repeat(64), finishReason: "stop",
    },
  };
  const validated = validateV21Artifact(d);
  if (!validated.ok) {
    throw new Error(`the authored derivative does not satisfy the frozen oracle: ${JSON.stringify(validated.errors)}`);
  }
  const derivativeBytes = canonicalBytes(d);

  const binding = {
    taskId, taskRevision, sourceIdentity,
    sourceBindingId: "00000000-0000-4000-8000-0000000000aa",
    sourceMediaSha256: "1".repeat(64),
    dependencyGeneration: `depgen_${"e".repeat(64)}`,
    semanticGenerationId: "00000000-0000-4000-8000-0000000000bb",
    authorityEpoch: 1,
    evidenceCatalogSha256: catalogSha256,
    derivativeSha256: hash(derivativeBytes),
    providerReceiptSha256: hash(canonicalBytes(d.receipt)),
  };
  const frames = d.chapters.map((chapter, index) => {
    const bytes = buildPng(frameWidth, frameHeight, (index * 37) % 256);
    const requested = reduce(chapter.startMs + chapter.endMs, 2000);
    const pts = (Number(requested.numerator) * 1000) / Number(requested.denominator);
    return {
      frameId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
      bytes,
      sha256: hash(bytes),
      pixelSha256: pngPixelSha256(bytes),
      requestedTarget: requested,
      timelineTime: requested,
      decodedPts: String(pts),
      widthPx: frameWidth,
      heightPx: frameHeight,
    };
  });
  const manifest = {
    schemaVersion: "navia-display-manifest/v1",
    binding,
    policyId: "chapter-display-local-v1",
    decoderIdentitySha256: "a".repeat(64),
    timelineMapping: {
      kind: "affine-v1", streamIndex: 0,
      origin: { numerator: "0", denominator: "1" },
      sectionOffset: { numerator: "0", denominator: "1" },
      sourceDuration: reduce(durationMs, 1000),
      mappingReceiptSha256: "b".repeat(64),
    },
    chapters: d.chapters.map((chapter, index) => ({
      chapterId: chapter.chapterId, order: chapter.order,
      startMs: chapter.startMs, endMs: chapter.endMs,
      evidenceIds: [...chapter.evidenceIds],
      frameId: frames[index].frameId,
      seekTarget: { ...frames[index].timelineTime },
    })),
    frames: frames.map((frame, index) => ({
      frameId: frame.frameId, sourceEvidenceId: null,
      requestedTarget: { ...frame.requestedTarget },
      streamIndex: 0, decodedPts: frame.decodedPts, decodeOrdinal: index,
      timeBase: { numerator: "1", denominator: "1000" },
      timelineTime: { ...frame.timelineTime },
      pngSha256: frame.sha256, pixelSha256: frame.pixelSha256,
      byteLength: frame.bytes.length, widthPx: frame.widthPx, heightPx: frame.heightPx,
      pixelTransformId: "navia-rgb24-fit1280-png-v1",
    })),
  };

  const result = {
    summary: d.brief.text,
    chapters: d.chapters.map((chapter) => ({ ...chapter, keyPoints: [chapter.thesis], evidenceNote: "" })),
  };
  const outlineId = id("outline", 32, taskId, taskRevision, "grounded-v2", catalogSha256,
    hash(canonicalBytes(result)), "structured");
  const byId = new Map(evidence.map((record) => [record.evidenceId, record]));
  const outlineChapters = d.chapters.map((chapter, index) => {
    const chapterFrames = chapter.evidenceIds.map((value) => byId.get(value)).filter((record) => record.kind === "frame");
    const midpoint = chapter.startMs + Math.floor((chapter.endMs - chapter.startMs) / 2);
    chapterFrames.sort((a, b) => Math.abs(a.timestampStartMs - midpoint) - Math.abs(b.timestampStartMs - midpoint));
    return {
      chapterId: chapter.chapterId, parentChapterId: null, depth: 1, order: index,
      startMs: chapter.startMs, endMs: chapter.endMs, title: chapter.title, thesis: chapter.thesis,
      keyPoints: [chapter.thesis], evidenceIds: chapter.evidenceIds,
      representativeFrameEvidenceId: chapterFrames[0]?.evidenceId ?? null,
      evidenceNote: "", relationToPrevious: chapter.relationToPrevious ?? "continuation",
    };
  });
  const outline = signed({
    outlineId, taskId, taskRevision, title: "离线合成大纲",
    summary: d.brief.text, chapters: outlineChapters,
  });
  const moments = [];
  const rootId = id("node", 16, outlineId, "root");
  const nodes = [{ nodeId: rootId, parentNodeId: null, depth: 0, kind: "root", label: outline.title,
    chapterId: null, timestampMs: null, evidenceIds: [] }];
  for (const chapter of outlineChapters) {
    const cid = chapter.chapterId;
    const first = chapter.evidenceIds[0];
    moments.push({ momentId: id("moment", 16, outlineId, cid, "chapter"), chapterId: cid,
      timestampMs: chapter.startMs, kind: "chapter", title: chapter.title, evidenceIds: [first], frameEvidenceId: null });
    const half = (chapter.endMs - chapter.startMs) / 2;
    const rounded = half % 1 === 0.5 ? 2 * Math.round(half / 2) : Math.round(half);
    moments.push({ momentId: id("moment", 16, outlineId, cid, "point", 0), chapterId: cid,
      timestampMs: chapter.startMs + rounded, kind: "key_point",
      title: [...chapter.thesis].slice(0, 120).join(""), evidenceIds: [first], frameEvidenceId: null });
    if (chapter.representativeFrameEvidenceId) {
      const frame = evidence.find((item) => item.evidenceId === chapter.representativeFrameEvidenceId);
      moments.push({ momentId: id("moment", 16, outlineId, cid, "frame"), chapterId: cid,
        timestampMs: frame.timestampStartMs, kind: "frame", title: `${chapter.title}代表画面`,
        evidenceIds: [frame.evidenceId], frameEvidenceId: frame.evidenceId });
    }
    const nid = id("node", 16, outlineId, cid);
    nodes.push({ nodeId: nid, parentNodeId: rootId, depth: 1, kind: "chapter", label: chapter.title,
      chapterId: cid, timestampMs: chapter.startMs, evidenceIds: chapter.evidenceIds });
    nodes.push({ nodeId: id("node", 16, outlineId, cid, "point", 0), parentNodeId: nid, depth: 2,
      kind: "key_point", label: [...chapter.thesis].slice(0, 120).join(""), chapterId: cid,
      timestampMs: chapter.startMs, evidenceIds: [chapter.evidenceIds[0]] });
  }
  moments.sort((a, b) => a.timestampMs - b.timestampMs || (a.momentId < b.momentId ? -1 : 1));
  const timeline = signed({ projectionId: id("timeline", 32, outlineId), outlineId,
    chapterIds: outlineChapters.map((chapter) => chapter.chapterId), moments });
  const mindmap = signed({ projectionId: id("mindmap", 32, outlineId, taskId), outlineId, nodes });
  const semanticProjection = {
    schemaVersion: "navia-semantic-projection/v1",
    task: { taskId, taskRevision, sourceIdentity, mediaDurationMs: durationMs, outlineId },
    authorization: { groundedTextCloudStatus: "granted", providerId: d.receipt.providerId,
      modelId: d.receipt.modelId, outboundDerivedTextSha256: d.receipt.outboundDerivedTextSha256,
      rawMediaUploadCount: 0 },
    quality: { mode: "grounded_model", humanQualityReviewRequired: true, warning: null, style: null,
      styleRisk: null, status: d.quality.status, failureCodes: d.quality.failureCodes },
    grounded: { brief: d.brief, claims: d.claims, regions: d.regions },
    evidenceCatalog: evidence.map(({ text, ...record }) => ({ ...record,
      excerpt: [...text].slice(0, 280).join(""),
      relativeArtifactRef: `evidence/${taskId}/${record.evidenceId}.json` })),
    outline, timeline, mindmap,
  };

  const operation = {
    schemaVersion: "navia-display-operation/v1",
    operationId: "33333333-4444-4555-8666-777777777777",
    requestSha256: "8".repeat(64), binding, policyId: manifest.policyId,
    state: "committed", failureCode: null,
    displayGenerationId: "11111111-2222-4333-8444-555555555555",
    manifestSha256: hash(canonicalBytes(manifest)), cleanupState: "complete",
    counters: {
      sourceBorrowAttempts: 1, decodeAttempts: chapterCount, decodedFrames: chapterCount,
      inputBytesRead: 10, pngCount: chapterCount,
      pngBytes: frames.reduce((total, frame) => total + frame.bytes.length, 0),
      elapsedMs: 1, providerCalls: 0, ocrCalls: 0, vlmCalls: 0, downloads: 0, uploads: 0,
    },
  };

  return {
    source: {
      runId: "gc-b6b-20260101T000000Z", registrySha256: ACTIVE_REGISTRY_SHA256,
      order: "5", bvid, taskId, taskRevision, sourceIdentity,
      dependencyGeneration: binding.dependencyGeneration,
      sourceBindingId: binding.sourceBindingId,
      displayGenerationId: operation.displayGenerationId,
    },
    manifest, operation,
    frames: frames.map((frame) => ({ frameId: frame.frameId, bytes: frame.bytes })),
    derivativeBytes, semanticProjection, evidence,
    thumbnails: evidence.filter((record) => record.thumbnailAvailable)
      .map((record) => ({ evidenceId: record.evidenceId, bytes: buildPng(320, 180, 5) })),
    protocol: PROTOCOL,
  };
}

/** One private root per case; the test removes it whatever the outcome is. */
async function withPrivateRoot(body) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "b6ae-c-display-manifest-"));
  fs.chmodSync(root, 0o700);
  try {
    return await body(root, preparedGateway());
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test("a six-frame capture closes and installs a complete bundle", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    const output = await captureDisplayGeneration({
      ...displayManifestFixture({ chapters: 6 }),
      privateRootDirectory,
      ...gateway,
    });
    assert.equal(output.ok, true, `the valid capture was refused: ${output.code} ${output.detail}`);
    assert.equal(output.code, null);
    assert.equal(output.stagingCleanup.removed, true);
    const directory = output.bundle.directory;
    for (const relative of ["artifact.json", "display-manifest.json", "display-operation.json",
      "evidence.jsonl", "seek-map.json", "semantic-projection.json", "source.json",
      "capture-manifest.json", "capture-receipt.json", "review-binding.json", "PRIVATE_MANIFEST.sha256"]) {
      assert.ok(fs.existsSync(path.join(directory, relative)), `the bundle lacks ${relative}`);
    }
    assert.equal(fs.readdirSync(path.join(directory, "display")).length, 6);
    // The installed bundle is admitted again by the production reader.
    const admitted = await readDisplayReviewBundle({ directory, ...gateway });
    assert.equal(admitted.ok, true, `the installed bundle was refused: ${admitted.code} ${admitted.detail}`);
  });
});

test("a refusal of the second validator keeps its concrete predicate", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    // The closure of the writer is COMPLETE for this input: only the frozen
    // review-bundle document refuses it, and before the corrective the
    // writer replaced that refusal by the generic sentence.
    const output = await captureDisplayGeneration({
      ...displayManifestFixture({ chapters: 6, bvid: LOOSE_ONLY_BVID }),
      privateRootDirectory,
      ...gateway,
    });
    assert.equal(output.ok, false);
    assert.equal(output.code, "B6_BUNDLE_MANIFEST_DRIFT");
    assert.equal(output.admissionCode, "B6_BUNDLE_SCHEMA_INVALID");
    assert.match(output.detail, /the complete on-disk bundle did not close: B6_BUNDLE_SCHEMA_INVALID/);
    assert.match(output.detail, /stage=schema categories=schema_invalid unlisted=absent/);
    // The owned staging was removed by the single cleanup owner.
    assert.equal(output.stagingCleanup.removed, true);
    assert.equal(fs.readdirSync(privateRootDirectory).length, 0);
  });
});

test("the retained predicate never carries arbitrary validator data", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    const forbidden = "SECRET-VALIDATOR-TRACE";
    const output = await captureDisplayGeneration({
      ...displayManifestFixture({ chapters: 6 }),
      privateRootDirectory,
      ...gateway,
      validateImpl: async () => ({
        ok: false,
        stage: forbidden,
        categories: ["schema_invalid", forbidden],
        instance: { secret: forbidden },
        childTerminal: null,
      }),
    });
    assert.equal(output.ok, false);
    assert.equal(output.code, "B6_BUNDLE_MANIFEST_DRIFT");
    // The refusal is attributed, and only through the closed vocabulary.
    assert.match(output.detail, /stage=unknown_stage categories=schema_invalid unlisted=present/);
    assert.ok(!output.detail.includes(forbidden), "an unlisted validator value reached the capture detail");
  });
});

test("real drift is still refused by the closure of the writer", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    // Nine advertised thumbnails exceed the frozen bound of eight: the
    // reject path of a real drift is unchanged.
    const output = await captureDisplayGeneration({
      ...displayManifestFixture({ chapters: 9 }),
      privateRootDirectory,
      ...gateway,
    });
    assert.equal(output.ok, false);
    assert.equal(output.code, "B6_BUNDLE_MANIFEST_DRIFT");
    assert.equal(output.detail, "the capture closure is incomplete: thumbnailsClosed");
    assert.equal(output.stagingCleanup.removed, true);
  });
});

test("the synchronous reader keeps the predicate it threw", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    const output = await captureDisplayGeneration({
      ...displayManifestFixture({ chapters: 6 }),
      privateRootDirectory,
      ...gateway,
    });
    assert.equal(output.ok, true);
    const directory = output.bundle.directory;
    // An unexpected directory makes the snapshot reader THROW; the wrapper
    // used to replace the thrown predicate by a generic sentence.
    fs.mkdirSync(path.join(directory, "stray"), { mode: 0o700 });
    const refused = readDisplayBundle({ directory, ...gateway });
    assert.equal(refused.ok, false);
    assert.equal(refused.code, "B6_DISPLAY_BUNDLE_INVALID");
    assert.equal(refused.detail, "the immutable bundle failed validation: unexpected bundle directory");
  });
});

test("a native error never reaches the refusal detail", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    const output = await captureDisplayGeneration({
      ...displayManifestFixture({ chapters: 6 }),
      privateRootDirectory,
      ...gateway,
    });
    assert.equal(output.ok, true);
    const directory = output.bundle.directory;
    // A native refusal carries the ABSOLUTE private pathname in its message.
    // The predicate of the reader is closed, so only the fixed fallback may
    // reach the detail.
    const frame = fs.readdirSync(path.join(directory, "display"))[0];
    const target = path.join(directory, "display", frame);
    fs.chmodSync(target, 0o000);
    let nativeMessage = null;
    try {
      fs.openSync(target, fs.constants.O_RDONLY);
    } catch (error) {
      nativeMessage = String(error?.message ?? "");
    }
    assert.ok(nativeMessage && nativeMessage.includes(directory),
      "the sentinel did not produce a path bearing native error");
    const refused = readDisplayBundle({ directory, ...gateway });
    fs.chmodSync(target, 0o600);
    assert.equal(refused.ok, false);
    assert.equal(refused.code, "B6_DISPLAY_BUNDLE_INVALID");
    assert.equal(refused.detail, "the immutable bundle failed validation: unlisted_predicate");
    assert.ok(!refused.detail.includes(directory), "an absolute private pathname reached the refusal detail");
  });
});
