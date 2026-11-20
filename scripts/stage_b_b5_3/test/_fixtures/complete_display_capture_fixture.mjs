// Authored, complete offline capture inputs. Importing this helper registers no tests.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { buildBundleFixture } from "./b6_bundle_fixture.mjs";
import { evidenceCatalogDigest } from "../../lib/display_capture.mjs";
import { DISPLAY_SCHEMA_VERSIONS, canonicalBytes } from "../../lib/display_v2.mjs";
import { crc32, pngPixelSha256 } from "../../lib/png_reader.mjs";
import { validateV21Artifact } from "../../lib/v21_artifact.mjs";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
/** The prepared interpreter and the sealed contract root of the frozen package. */
export function preparedGateway() {
  const candidates = [
    process.env.NAVIA_B5_TEST_RUNTIME_PYTHON,
    path.join(REPO_ROOT, "services/local-runtime/.venv/bin/python"),
    "/usr/bin/python3"
  ].filter(Boolean);
  const pythonPath = candidates.find((candidate) => fs.existsSync(candidate)) ?? null;
  return {
    preparedPythonPath: pythonPath,
    contractRoot: path.join(CONTRACT_ROOT)
  };
}

export const PROTOCOL = {
  version: DISPLAY_SCHEMA_VERSIONS.protocol,
  rubricSha256: "c".repeat(64),
  promptSha256: "d".repeat(64)
};

export function buildPng(width, height, pixel) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let row = 0; row < height; row += 1) {
    const start = row * (width * 3 + 1);
    raw[start] = 0;
    for (let column = 0; column < width; column += 1) {
      raw[start + 1 + column * 3] = (pixel + column) % 256;
      raw[start + 2 + column * 3] = (pixel + row) % 256;
      raw[start + 3 + column * 3] = pixel % 256;
    }
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

const id = (prefix, size, ...parts) => `${prefix}_${hash(Buffer.from(parts.join("\x1f"))).slice(0, size)}`;
const signed = (value) => ({ ...value, contentSha256: hash(canonicalBytes(value)) });

// Authored data only. No Runtime, browser, media decoder or external sender.
export function completeDisplayCaptureFixture({ frames: suppliedFrames, referenceFirstFrame = false } = {}) {
  const legacy = buildBundleFixture(), d = JSON.parse(legacy.artifact);
  const evidence = structuredClone(legacy.evidence.slice(0, 2));
  evidence[0].timestampEndMs = 8000;
  evidence[1].timestampStartMs = 8000;
  evidence[1].timestampEndMs = 24000;
  if (referenceFirstFrame) evidence.splice(1, 0, { evidenceId: `mtr_${"9".repeat(32)}`, taskId: d.binding.taskId,
    kind: "frame", timestampStartMs: 4000, timestampEndMs: 4001, text: "Owned uncited frame",
    contentSha256: hash(Buffer.from("Owned uncited frame")), thumbnailAvailable: true });
  d.binding.evidenceCatalogSha256 = evidenceCatalogDigest(evidence);
  d.chapters.forEach((chapter, index) => {
    chapter.chapterId = id("chapter", 16, d.binding.taskId, d.binding.taskRevision, "grounded", index, chapter.startMs);
  });
  assert.equal(validateV21Artifact(d).ok, true, "authored derivative satisfies the unchanged oracle");
  const derivativeBytes = canonicalBytes(d);
  const binding = { taskId: d.binding.taskId, taskRevision: d.binding.taskRevision,
    sourceIdentity: d.binding.sourceIdentity, sourceBindingId: "00000000-0000-4000-8000-0000000000aa",
    sourceMediaSha256: "1".repeat(64), dependencyGeneration: legacy.source.dependencyGeneration,
    semanticGenerationId: "00000000-0000-4000-8000-0000000000bb", authorityEpoch: 1,
    evidenceCatalogSha256: evidenceCatalogDigest(evidence), derivativeSha256: hash(derivativeBytes),
    providerReceiptSha256: hash(canonicalBytes(d.receipt)) };
  const frames = suppliedFrames ?? [7, 19].map((pixel, index) => {
    const bytes = buildPng(16, 12, pixel);
    return { frameId: `00000000-0000-4000-8000-00000000006${index}`, bytes,
      sha256: hash(bytes), pixelSha256: pngPixelSha256(bytes) };
  });
  const manifest = {
    schemaVersion: "navia-display-manifest/v1", binding, policyId: "chapter-display-local-v1",
    decoderIdentitySha256: "a".repeat(64),
    timelineMapping: { kind: "affine-v1", streamIndex: 0, origin: { numerator: "0", denominator: "1" },
      sectionOffset: { numerator: "0", denominator: "1" }, sourceDuration: { numerator: "24", denominator: "1" },
      mappingReceiptSha256: "b".repeat(64) },
    chapters: d.chapters.map((chapter, index) => ({ chapterId: chapter.chapterId, order: chapter.order,
      startMs: chapter.startMs, endMs: chapter.endMs, evidenceIds: chapter.evidenceIds,
      frameId: frames[index].frameId, seekTarget: { numerator: String(index === 0 ? 4 : 16), denominator: "1" } })),
    frames: frames.map((frame, index) => ({
      frameId: frame.frameId, sourceEvidenceId: null,
      requestedTarget: { numerator: String(index === 0 ? 4 : 16), denominator: "1" },
      streamIndex: 0, decodedPts: String(index === 0 ? 4000 : 16000), decodeOrdinal: index,
      timeBase: { numerator: "1", denominator: "1000" },
      timelineTime: { numerator: String(index === 0 ? 4 : 16), denominator: "1" },
      pngSha256: frame.sha256, pixelSha256: frame.pixelSha256, byteLength: frame.bytes.length,
      widthPx: frame.widthPx ?? 16, heightPx: frame.heightPx ?? 12, pixelTransformId: "navia-rgb24-fit1280-png-v1"
    }))
  };
  if (referenceFirstFrame) manifest.frames[0].sourceEvidenceId = evidence[1].evidenceId;
  const result = { summary: d.brief.text, chapters: d.chapters.map((chapter) => ({ ...chapter, keyPoints: [chapter.thesis], evidenceNote: "" })) };
  const outlineId = id("outline", 32, binding.taskId, binding.taskRevision, "grounded-v2",
    binding.evidenceCatalogSha256, hash(canonicalBytes(result)), "structured");
  const chapters = d.chapters.map((chapter) => {
    const frames = chapter.evidenceIds.map((evidenceId) => evidence.find((e) => e.evidenceId === evidenceId)).filter((e) => e.kind === "frame");
    const midpoint = chapter.startMs + Math.floor((chapter.endMs - chapter.startMs) / 2);
    frames.sort((a, b) => Math.abs(a.timestampStartMs - midpoint) - Math.abs(b.timestampStartMs - midpoint));
    return { ...chapter, parentChapterId: null, depth: 1, keyPoints: [chapter.thesis], evidenceNote: "",
      representativeFrameEvidenceId: frames[0]?.evidenceId ?? null, relationToPrevious: chapter.relationToPrevious ?? "continuation" };
  });
  const outline = signed({ outlineId, taskId: binding.taskId, taskRevision: binding.taskRevision,
    title: "Owned synthetic fixture", summary: d.brief.text, chapters });
  const moments = [], rootId = id("node", 16, outlineId, "root");
  const nodes = [{ nodeId: rootId, parentNodeId: null, depth: 0, kind: "root", label: outline.title,
    chapterId: null, timestampMs: null, evidenceIds: [] }];
  for (const chapter of chapters) {
    const cid = chapter.chapterId, first = chapter.evidenceIds[0];
    moments.push({ momentId: id("moment", 16, outlineId, cid, "chapter"), chapterId: cid,
      timestampMs: chapter.startMs, kind: "chapter", title: chapter.title, evidenceIds: [first], frameEvidenceId: null });
    moments.push({ momentId: id("moment", 16, outlineId, cid, "point", 0), chapterId: cid,
      timestampMs: (chapter.startMs + chapter.endMs) / 2, kind: "key_point", title: [...chapter.thesis].slice(0, 120).join(""),
      evidenceIds: [first], frameEvidenceId: null });
    if (chapter.representativeFrameEvidenceId) {
      const frame = evidence.find((e) => e.evidenceId === chapter.representativeFrameEvidenceId);
      moments.push({ momentId: id("moment", 16, outlineId, cid, "frame"), chapterId: cid,
        timestampMs: frame.timestampStartMs, kind: "frame", title: `${chapter.title}\u4ee3\u8868\u753b\u9762`,
        evidenceIds: [frame.evidenceId], frameEvidenceId: frame.evidenceId });
    }
    const nid = id("node", 16, outlineId, cid);
    nodes.push({ nodeId: nid, parentNodeId: rootId, depth: 1, kind: "chapter", label: chapter.title,
      chapterId: cid, timestampMs: chapter.startMs, evidenceIds: chapter.evidenceIds });
    nodes.push({ nodeId: id("node", 16, outlineId, cid, "point", 0), parentNodeId: nid, depth: 2,
      kind: "key_point", label: chapter.thesis, chapterId: cid, timestampMs: chapter.startMs, evidenceIds: [first] });
  }
  moments.sort((a, b) => a.timestampMs - b.timestampMs || (a.momentId < b.momentId ? -1 : 1));
  const semanticProjection = { schemaVersion: "navia-semantic-projection/v1",
    task: { taskId: binding.taskId, taskRevision: binding.taskRevision, sourceIdentity: binding.sourceIdentity, mediaDurationMs: 24000, outlineId },
    authorization: { groundedTextCloudStatus: "granted", providerId: d.receipt.providerId, modelId: d.receipt.modelId,
      outboundDerivedTextSha256: d.receipt.outboundDerivedTextSha256, rawMediaUploadCount: 0 },
    quality: { mode: "grounded_model", humanQualityReviewRequired: true, warning: null, style: null, styleRisk: null,
      status: d.quality.status, failureCodes: d.quality.failureCodes }, grounded: { brief: d.brief, claims: d.claims, regions: d.regions },
    evidenceCatalog: evidence.map(({ text, ...record }) => ({ ...record, excerpt: [...text].slice(0, 280).join(""),
      relativeArtifactRef: `evidence/${binding.taskId}/${record.evidenceId}.json` })), outline,
    timeline: signed({ projectionId: id("timeline", 32, outlineId), outlineId, chapterIds: chapters.map((c) => c.chapterId), moments }),
    mindmap: signed({ projectionId: id("mindmap", 32, outlineId, binding.taskId), outlineId, nodes }) };
  const operation = { schemaVersion: "navia-display-operation/v1", operationId: "33333333-4444-4555-8666-777777777777",
    requestSha256: "8".repeat(64), binding, policyId: manifest.policyId, state: "committed", failureCode: null,
    displayGenerationId: "11111111-2222-4333-8444-555555555555", manifestSha256: hash(canonicalBytes(manifest)), cleanupState: "complete",
    counters: { sourceBorrowAttempts: 1, decodeAttempts: 2, decodedFrames: 2, inputBytesRead: 10, pngCount: 2,
      pngBytes: frames.reduce((n, f) => n + f.bytes.length, 0), elapsedMs: 1, providerCalls: 0, ocrCalls: 0, vlmCalls: 0, downloads: 0, uploads: 0 } };
  return { source: { ...legacy.source, ...binding, runId: "gc-b6b-20260101T000000Z", displayGenerationId: operation.displayGenerationId },
    manifest, operation, frames, derivativeBytes, semanticProjection, evidence,
    thumbnails: evidence.filter((e) => e.thumbnailAvailable).map((e) => ({ evidenceId: e.evidenceId,
      bytes: referenceFirstFrame && e.evidenceId === evidence[1].evidenceId ? frames[0].bytes : buildPng(16, 12, 3) })), protocol: PROTOCOL };
}


