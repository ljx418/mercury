// The GC-B6AE private DISPLAY capture: the COMPLETE v2 bundle.
//
// The v1 capture is unchanged.  This module captures the NEW display
// generation into its own private bundle with the frozen layout:
//
//   artifact.json             the exact authenticated derivative GET bytes
//   source.json               C(source)
//   semantic-projection.json  C(semanticProjection)
//   evidence.jsonl            C(record) + LF per evidence record, catalog order
//   display-manifest.json     C(displayManifest), byte identical to the product
//   display-operation.json    C(displayOperation)
//   seek-map.json             C(seekMap)
//   thumbnails/<evidenceId>.png
//   display/<frameId>.png
//
// and the three derived documents plus the outer inventory:
//
//   capture-manifest.json     C(captureManifest), it never lists itself
//   review-binding.json       C(reviewBinding)
//   capture-receipt.json      C(captureReceipt)
//   PRIVATE_MANIFEST.sha256   every payload file and every derived document
//
// The digests follow the frozen DAG exactly and in the frozen order.  The
// nine closure predicates are RECOMPUTED from the re-read bytes; none of
// them is ever asserted.

import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import zlib from "node:zlib";

import {
  DISPLAY_CLOSURE_KEYS,
  DISPLAY_BODY_LIMITS,
  DISPLAY_SCHEMA_VERSIONS,
  acceptanceHash,
  buildCaptureReceipt,
  bundleSha256,
  canonicalBytes,
  captureManifestSha256,
  requireVersion,
  reviewBindingSha256,
  seekMapSha256
} from "./display_v2.mjs";
import { productSeekTargetDigests } from "./product_seek.mjs";
import { decodePngRgb24 } from "./png_reader.mjs";
import { buildBlindProjectionV2, buildBlindImageProof, projectionPrivacyDefectsV2 } from "./blind_projection_v2.mjs";
import { isStrictPng, referencedEvidenceIds, normalizeEvidenceText } from "./review_bundle.mjs";
import { validateV21Artifact } from "./v21_artifact.mjs";

// These checked projections are private, ephemeral companions of admitted snapshots, never serialized authority.
const checkedBlindSnapshots = new WeakMap();

function blindInputFromSnapshot(document, artifact) {
  const binding = document.reviewBinding, source = binding.source, productBinding = binding.binding;
  return {
    artifact,
    source: { order: source.order, bvid: source.bvid, taskId: productBinding.taskId,
      taskRevision: productBinding.taskRevision, sourceIdentity: productBinding.sourceIdentity },
    reviewBindingSha256: document.captureReceipt.digests.reviewBindingSha256,
    protocol: { ...binding.protocol }, evidence: document.evidence,
    thumbnails: document.thumbnails.map((item) => ({ evidenceId: item.evidenceId,
      bytes: Buffer.from(item.pngBase64, "base64") })),
    displayPngs: document.displayPngs.map((item) => ({ frameId: item.frameId,
      bytes: Buffer.from(item.pngBase64, "base64") })),
    seekMap: document.seekMap
  };
}
import { parseStrictJson } from "./strict_json.mjs";
import { V2_SCHEMA_IDS, SCHEMA_PROBLEM_CATEGORIES, validateFrozenDocument } from "./schema_validator.mjs";

export const DISPLAY_CAPTURE_FAILURE = Object.freeze({
  ROOT: "B6_DISPLAY_CAPTURE_ROOT_INVALID",
  MANIFEST: "B6_DISPLAY_CAPTURE_MANIFEST_INVALID",
  FRAME: "B6_DISPLAY_CAPTURE_FRAME_INVALID",
  PIXEL: "B6_DISPLAY_CAPTURE_PIXEL_INVALID",
  WRITE: "B6_DISPLAY_CAPTURE_WRITE_FAILED",
  UNREADABLE: "B6_DISPLAY_CAPTURE_UNREADABLE",
  BUNDLE: "B6_BUNDLE_MANIFEST_DRIFT"
});

/** The seven FIXED payload files of the v2 bundle. */
export const DISPLAY_BUNDLE_PAYLOADS = Object.freeze([
  "artifact.json",
  "display-manifest.json",
  "display-operation.json",
  "evidence.jsonl",
  "seek-map.json",
  "semantic-projection.json",
  "source.json"
]);

/** The derived documents that the bundle carries next to the payloads. */
export const DISPLAY_BUNDLE_DERIVED = Object.freeze([
  "capture-manifest.json",
  "capture-receipt.json",
  "review-binding.json"
]);

const EVIDENCE_FIELDS = Object.freeze([
  "evidenceId", "taskId", "kind", "timestampStartMs", "timestampEndMs",
  "contentSha256", "text", "thumbnailAvailable"
]);

function bundleEvidenceRecord(record) {
  const allowed = new Set([...EVIDENCE_FIELDS, "relativeArtifactRef", "excerpt"]);
  if (!record || typeof record !== "object" || Array.isArray(record)
    || Object.keys(record).some((key) => !allowed.has(key))
    || EVIDENCE_FIELDS.some((key) => !Object.hasOwn(record, key))) {
    throw new Error("the capture evidence record has an unknown or missing field");
  }
  return Object.fromEntries(EVIDENCE_FIELDS.map((key) => [key, record[key]]));
}

/** The dimensions of a PNG, read from its header. */
function pngDimensions(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 24) return null;
  if (!bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return null;
  }
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

const requireExtension = createRequire(new URL("../../../apps/chrome-extension/package.json", import.meta.url));

/** Preserve legacy PNG chunks/color formats while bounding even Adam7 inflation. */
function decodeSemanticPng(bytes) {
  if (!isStrictPng(bytes) || bytes.length > DISPLAY_BODY_LIMITS.thumbnail) throw new Error("invalid semantic PNG");
  const { width, height } = pngDimensions(bytes);
  if (width > 8192 || height > 8192) throw new Error("semantic PNG exceeds decode bounds");
  const depth = bytes[24], color = bytes[25], interlace = bytes[28];
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color];
  const validDepths = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] }[color];
  if (!channels || !validDepths.includes(depth) || bytes[26] !== 0 || bytes[27] !== 0 || interlace > 1) throw new Error("invalid PNG encoding");
  const passes = interlace ? [[0, 0, 8, 8], [4, 0, 8, 8], [0, 4, 4, 8], [2, 0, 4, 4], [0, 2, 2, 4], [1, 0, 2, 2], [0, 1, 1, 2]] : [[0, 0, 1, 1]];
  let expected = 0;
  for (const [x, y, dx, dy] of passes) {
    const columns = Math.max(0, Math.ceil((width - x) / dx)), rows = Math.max(0, Math.ceil((height - y) / dy));
    if (columns && rows) expected += (Math.ceil(columns * channels * depth / 8) + 1) * rows;
  }
  const chunks = [];
  let endedIdat = false, seenIdat = false;
  for (let offset = 8; offset < bytes.length;) {
    const length = bytes.readUInt32BE(offset), type = bytes.toString("ascii", offset + 4, offset + 8);
    if (type === "IDAT") {
      if (endedIdat) throw new Error("noncontiguous semantic PNG data");
      seenIdat = true;
      chunks.push(bytes.subarray(offset + 8, offset + 8 + length));
    } else if (seenIdat) endedIdat = true;
    offset += length + 12;
  }
  const compressed = Buffer.concat(chunks);
  const inflated = zlib.inflateSync(compressed, { maxOutputLength: expected, info: true });
  if (inflated.buffer.length !== expected || inflated.engine.bytesWritten !== compressed.length) throw new Error("semantic PNG data length mismatch");
  const { PNG } = requireExtension("pngjs");
  const decoded = PNG.sync.read(bytes, { checkCRC: true });
  if (decoded.width !== width || decoded.height !== height || decoded.data.length !== width * height * 4) throw new Error("incomplete semantic PNG decode");
  return { width, height, rgba: decoded.data };
}

function lstatOrNull(target) {
  try {
    return fs.lstatSync(target);
  } catch {
    return null;
  }
}

function hasSymlinkComponent(target) {
  let cursor = path.resolve(target);
  while (true) {
    const stat = lstatOrNull(cursor);
    if (stat && stat.isSymbolicLink()) return true;
    const parent = path.dirname(cursor);
    if (parent === cursor) return false;
    cursor = parent;
  }
}

/**
 * The CONTAINED display capture root.
 *
 * It must be an absolute, existing, canonical directory outside the
 * repository and it may not be accessible by the group or by others.
 */
export function resolveDisplayCaptureRoot(privateRootDirectory, { repoRoot } = {}) {
  const refuse = (detail) => ({ ok: false, path: null, code: DISPLAY_CAPTURE_FAILURE.ROOT, detail });
  if (typeof privateRootDirectory !== "string" || !privateRootDirectory) {
    return refuse("the private root must be an explicit absolute path");
  }
  if (!path.isAbsolute(privateRootDirectory)) {
    return refuse("the private root is an absolute path");
  }
  if (hasSymlinkComponent(privateRootDirectory)) {
    return refuse("the private root has a symbolic-link component");
  }
  const stat = lstatOrNull(privateRootDirectory);
  if (!stat || !stat.isDirectory() || stat.isSymbolicLink()) {
    return refuse("the private root does not exist or is not a directory");
  }
  if (repoRoot) {
    let realRoot;
    let realRepo;
    try {
      realRoot = fs.realpathSync(path.resolve(privateRootDirectory));
      realRepo = fs.realpathSync(path.resolve(repoRoot));
    } catch {
      return refuse("the private root could not be canonicalized");
    }
    if (realRoot === realRepo || realRoot.startsWith(`${realRepo}${path.sep}`)) {
      return refuse("the private root is inside the repository");
    }
  }
  if ((stat.mode & 0o077) !== 0) {
    return refuse("the private root is accessible by the group or by others");
  }
  return { ok: true, path: path.resolve(privateRootDirectory), code: null, detail: null };
}

function writeExclusive(target, bytes, mode = 0o600) {
  const descriptor = fs.openSync(target, fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_WRONLY, mode);
  try {
    fs.writeSync(descriptor, bytes);
    fs.fsyncSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

function fsyncDirectory(target) {
  let descriptor = null;
  try {
    descriptor = fs.openSync(target, fs.constants.O_RDONLY);
    fs.fsyncSync(descriptor);
  } catch {
    // A directory that cannot be synced is not fatal for the capture; the
    // file contents are already durable.
  } finally {
    if (descriptor !== null) {
      try {
        fs.closeSync(descriptor);
      } catch {
        // ignore
      }
    }
  }
}

/** The canonical catalog order of the evidence records. */
export function orderEvidence(evidence) {
  return [...(evidence ?? [])].sort((left, right) => {
    const start = Number(left.timestampStartMs ?? 0) - Number(right.timestampStartMs ?? 0);
    if (start !== 0) return start;
    const end = Number(left.timestampEndMs ?? 0) - Number(right.timestampEndMs ?? 0);
    if (end !== 0) return end;
    return String(left.evidenceId) < String(right.evidenceId) ? -1 : 1;
  });
}

/** The catalog digest of the frozen encoding. */
export function evidenceCatalogDigest(evidence) {
  const projection = orderEvidence(evidence).map((record) => ({
    evidenceId: record.evidenceId,
    contentSha256: record.contentSha256,
    timestampStartMs: record.timestampStartMs,
    timestampEndMs: record.timestampEndMs
  }));
  return createHash("sha256").update(canonicalBytes(projection)).digest("hex");
}

/** The exact rational of a manifest time. */
function rationalEqual(left, right) {
  if (!left || !right) return false;
  return String(left.numerator) === String(right.numerator)
    && String(left.denominator) === String(right.denominator);
}

function sourceFrameReferenceClosed(frame, evidence, thumbnails, binding) {
  try {
    const record = evidence.find((record) => record.evidenceId === frame.sourceEvidenceId);
    const thumbnail = thumbnails.get(frame.sourceEvidenceId);
    if (!record || record.kind !== "frame" || record.taskId !== binding.taskId || !thumbnail
      || thumbnail.width !== frame.widthPx || thumbnail.height !== frame.heightPx) return false;
    const [n, d] = fraction(frame.timelineTime);
    if (1000n * n !== BigInt(record.timestampStartMs) * d) return false;
    const rgba = thumbnail.rgba, rgb = Buffer.alloc(thumbnail.width * thumbnail.height * 3);
    for (let pixel = 0; pixel < rgba.length / 4; pixel++) {
      if (rgba[pixel * 4 + 3] !== 255) return false;
      rgba.copy(rgb, pixel * 3, pixel * 4, pixel * 4 + 3);
    }
    return hash(rgb) === frame.pixelSha256;
  } catch { return false; }
}

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const same = (left, right) => canonicalBytes(left).equals(canonicalBytes(right));
const stableId = (prefix, length, ...parts) => `${prefix}_${hash(Buffer.from(parts.join("\x1f"), "utf8")).slice(0, length)}`;
const committedSection = (value) => ({ ...value, contentSha256: hash(canonicalBytes(value)) });
const pythonSlice = (value, end) => [...value].slice(0, end).join("");

function projectionSectionsClosed(p, d, evidence) {
  const taskId = d.binding.taskId, revision = d.binding.taskRevision;
  const byId = new Map(evidence.map((record) => [record.evidenceId, record]));
  const chapters = d.chapters.map((chapter, index) => {
    const frames = chapter.evidenceIds.map((id) => byId.get(id)).filter((record) => record.kind === "frame");
    const midpoint = chapter.startMs + Math.floor((chapter.endMs - chapter.startMs) / 2);
    frames.sort((a, b) => Math.abs(a.timestampStartMs - midpoint) - Math.abs(b.timestampStartMs - midpoint));
    return { chapterId: chapter.chapterId,
      parentChapterId: null, depth: 1, order: index, startMs: chapter.startMs, endMs: chapter.endMs,
      title: chapter.title, thesis: chapter.thesis, keyPoints: [chapter.thesis], evidenceIds: chapter.evidenceIds,
      representativeFrameEvidenceId: frames[0]?.evidenceId ?? null, evidenceNote: "",
      relationToPrevious: chapter.relationToPrevious ?? "continuation" };
  });
  const result = { summary: d.brief.text, chapters: d.chapters.map((chapter) => ({ ...chapter, keyPoints: [chapter.thesis], evidenceNote: "" })) };
  const outlineId = stableId("outline", 32, taskId, revision, "grounded-v2", d.binding.evidenceCatalogSha256,
    hash(canonicalBytes(result)), "structured");
  const title = p.outline.title;
  const outline = committedSection({ outlineId, taskId, taskRevision: revision, title, summary: d.brief.text, chapters });
  const moments = [], nodes = [];
  const rootId = stableId("node", 16, outlineId, "root");
  nodes.push({ nodeId: rootId, parentNodeId: null, depth: 0, kind: "root", label: title,
    chapterId: null, timestampMs: null, evidenceIds: [] });
  for (const chapter of chapters) {
    const id = chapter.chapterId, first = chapter.evidenceIds[0];
    moments.push({ momentId: stableId("moment", 16, outlineId, id, "chapter"), chapterId: id,
      timestampMs: chapter.startMs, kind: "chapter", title: chapter.title, evidenceIds: [first], frameEvidenceId: null });
    // Grounded V2.1 has exactly one derived key point: Python round is ties-to-even.
    const half = (chapter.endMs - chapter.startMs) / 2;
    const rounded = half % 1 === 0.5 ? 2 * Math.round(half / 2) : Math.round(half);
    moments.push({ momentId: stableId("moment", 16, outlineId, id, "point", 0), chapterId: id,
      timestampMs: chapter.startMs + rounded, kind: "key_point", title: pythonSlice(chapter.thesis, 120),
      evidenceIds: [first], frameEvidenceId: null });
    if (chapter.representativeFrameEvidenceId) {
      const frame = byId.get(chapter.representativeFrameEvidenceId);
      moments.push({ momentId: stableId("moment", 16, outlineId, id, "frame"), chapterId: id,
        timestampMs: frame.timestampStartMs, kind: "frame", title: `${chapter.title}\u4ee3\u8868\u753b\u9762`,
        evidenceIds: [frame.evidenceId], frameEvidenceId: frame.evidenceId });
    }
    const nodeId = stableId("node", 16, outlineId, id);
    nodes.push({ nodeId, parentNodeId: rootId, depth: 1, kind: "chapter", label: chapter.title,
      chapterId: id, timestampMs: chapter.startMs, evidenceIds: chapter.evidenceIds });
    nodes.push({ nodeId: stableId("node", 16, outlineId, id, "point", 0), parentNodeId: nodeId,
      depth: 2, kind: "key_point", label: chapter.thesis, chapterId: id,
      timestampMs: chapter.startMs, evidenceIds: [first] });
  }
  moments.sort((a, b) => a.timestampMs - b.timestampMs || (a.momentId < b.momentId ? -1 : 1));
  const timeline = committedSection({ projectionId: stableId("timeline", 32, outlineId), outlineId,
    chapterIds: chapters.map((chapter) => chapter.chapterId), moments });
  const mindmap = committedSection({ projectionId: stableId("mindmap", 32, outlineId, taskId), outlineId, nodes });
  return p.task.outlineId === outlineId && same(p.outline, outline) && same(p.timeline, timeline) && same(p.mindmap, mindmap);
}

function fraction(value) {
  if (!value || !/^-?(0|[1-9][0-9]*)$/.test(value.numerator)
    || !/^[1-9][0-9]*$/.test(value.denominator) || value.numerator === "-0") throw new Error("invalid rational");
  const n = BigInt(value.numerator), d = BigInt(value.denominator);
  let a = n < 0n ? -n : n, b = d;
  while (b) [a, b] = [b, a % b];
  if (a !== 1n) throw new Error("unreduced rational");
  return [n, d];
}

/** Exact frozen PTS mapping; no floating point or requested-time substitution. */
export function displayTimingClosed(manifest) {
  try {
    const mapping = manifest.timelineMapping;
    if (mapping.kind !== "affine-v1") return false;
    const [on, od] = fraction(mapping.origin), [sn, sd] = fraction(mapping.sectionOffset);
    const [duration, durationD] = fraction(mapping.sourceDuration);
    if (sn !== 0n || duration <= 0n) return false;
    return manifest.chapters.every((chapter, index) => {
      const frame = manifest.frames[index];
      if (!frame || frame.frameId !== chapter.frameId || frame.streamIndex !== mapping.streamIndex
        || !/^-?(0|[1-9][0-9]*)$/.test(frame.decodedPts) || frame.decodedPts === "-0") return false;
      const [tn, td] = fraction(frame.timelineTime), [bn, bd] = fraction(frame.timeBase);
      const [rn, rd] = fraction(frame.requestedTarget);
      fraction(chapter.seekTarget);
      const pts = BigInt(frame.decodedPts);
      return bn > 0n && tn >= 0n && rn >= 0n
        && tn * bd * od * sd === (pts * bn * od * sd - on * bd * sd + sn * bd * od) * td
        && rn * 2000n === BigInt(chapter.startMs + chapter.endMs) * rd
        && rationalEqual(chapter.seekTarget, frame.timelineTime)
        && BigInt(chapter.startMs) * td <= 1000n * tn
        && 1000n * tn < BigInt(chapter.endMs) * td
        && tn * durationD < duration * td;
    });
  } catch { return false; }
}

function semanticClosed({ artifactBytes, semanticProjection: p, manifest, orderedEvidence: evidence }) {
  try {
    const d = parseStrictJson(artifactBytes), b = manifest.binding;
    if (!validateV21Artifact(d).ok || hash(artifactBytes) !== b.derivativeSha256
      || hash(canonicalBytes(d.receipt)) !== b.providerReceiptSha256
      || !same(p.grounded, { brief: d.brief, claims: d.claims, regions: d.regions })
      || !same(p.quality.failureCodes, d.quality.failureCodes) || p.quality.status !== d.quality.status
      || !same(p.authorization, { groundedTextCloudStatus: "granted", providerId: d.receipt.providerId,
        modelId: d.receipt.modelId, outboundDerivedTextSha256: d.receipt.outboundDerivedTextSha256, rawMediaUploadCount: 0 })) return false;
    if (!same(p.quality, { mode: "grounded_model", humanQualityReviewRequired: true,
      warning: d.quality.status === "limited" ? "\u5f53\u524d\u7ed3\u679c\u8bc1\u636e\u8986\u76d6\u53d7\u9650\uff0c\u4e0d\u80fd\u6807\u8bb0\u4e3a\u5b8c\u6574\u89c6\u9891\u7406\u89e3\u3002" : null,
      style: null, styleRisk: null, status: d.quality.status, failureCodes: d.quality.failureCodes })) return false;
    for (const key of ["taskId", "taskRevision", "sourceIdentity", "evidenceCatalogSha256"]) {
      if (d.binding[key] !== b[key]) return false;
    }
    for (const key of ["taskId", "taskRevision", "sourceIdentity", "mediaDurationMs"]) {
      if (p.task[key] !== d.binding[key]) return false;
    }
    const byId = new Map(evidence.map((item) => [item.evidenceId, item]));
    if (byId.size !== evidence.length || referencedEvidenceIds(d).some((id) => !byId.has(id))) return false;
    const claimIds = new Set(d.claims.map((claim) => claim.claimId));
    if (claimIds.size !== d.claims.length || d.brief.sourceClaimIds.some((claimId) => !claimIds.has(claimId))
      || new Set(d.chapters.map((chapter) => chapter.chapterId)).size !== d.chapters.length) return false;
    if (!evidence.every((item) => item.taskId === b.taskId
      && hash(Buffer.from(normalizeEvidenceText(item.text), "utf8")) === item.contentSha256)) return false;
    if (p.evidenceCatalog.length !== evidence.length || !p.evidenceCatalog.every((item, index) => {
      const record = evidence[index];
      return ["evidenceId", "taskId", "kind", "timestampStartMs", "timestampEndMs", "contentSha256", "thumbnailAvailable"]
        .every((key) => item[key] === record[key]) && item.excerpt === [...record.text].slice(0, 280).join("");
    })) return false;
    if (manifest.chapters.length !== d.chapters.length || p.outline.chapters.length !== d.chapters.length) return false;
    const chapterKeys = ["chapterId", "order", "startMs", "endMs", "evidenceIds"];
    if (!d.chapters.every((chapter, index) => chapterKeys.every((key) => same(chapter[key], manifest.chapters[index][key]))
      && [...chapterKeys, "title", "thesis"].every((key) => same(chapter[key], p.outline.chapters[index][key]))
      && same(p.outline.chapters[index].keyPoints, [chapter.thesis]))) return false;
    if (p.outline.summary !== d.brief.text || p.outline.outlineId !== p.task.outlineId) return false;
    return projectionSectionsClosed(p, d, evidence);
  } catch { return false; }
}

function originalChaptersClosed(artifactBytes, chapters) {
  try {
    const original = parseStrictJson(artifactBytes).chapters;
    return original.length === chapters.length && original.every((chapter, index) => (
      ["chapterId", "order", "startMs", "endMs", "evidenceIds"].every((key) => same(chapter[key], chapters[index][key]))
    ));
  } catch { return false; }
}

/**
 * The CANCELLATION of an ACCEPTED display operation.
 *
 * The EXISTING DELETE route of the product is reused: no new public
 * endpoint is introduced.  The REQUEST and the ACKNOWLEDGEMENT are two
 * DIFFERENT facts: a request that was sent is never an acknowledgement,
 * and the identity of an operation that is not known stays unknown.
 *
 * The request owns its own bounded deadline: it is never cancelled by the
 * administrative stop that caused it.
 *
 * @returns {Promise<object>} the facts of the cancellation: whether the
 *   request was sent, whether the product acknowledged it, the status, the
 *   state of the operation and the identity that was used.
 */
export async function cancelDisplayOperation({
  runtimePort,
  headers = null,
  taskId = null,
  operationId = null,
  fetchImpl = fetch,
  timeoutMs = 10_000,
} = {}) {
  const identity = typeof operationId === "string" && operationId.length > 0 ? operationId : null;
  const unknown = {
    requested: false,
    acknowledged: false,
    status: null,
    operationState: null,
    operationId: identity,
    reason: "the display operation identity is unknown",
  };
  if (!identity || typeof taskId !== "string" || !taskId) {
    return unknown;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(
      `http://127.0.0.1:${runtimePort}/v2/media/tasks/${encodeURIComponent(taskId)}`
      + `/display-operations/${encodeURIComponent(identity)}`,
      { method: "DELETE", headers: headers ?? {}, signal: controller.signal },
    );
    const status = Number.isInteger(response?.status) ? response.status : null;
    let operationState = null;
    try {
      const payload = await response.json();
      operationState = payload?.data?.operation?.state ?? null;
    } catch {
      // The acknowledgement stays unknown: the answer carried no operation.
    }
    return {
      requested: true,
      // The ACKNOWLEDGEMENT is the PRODUCT's own answer.
      acknowledged: status !== null && status >= 200 && status < 300
        && operationState === "cancelled",
      status,
      operationState,
      operationId: identity,
      reason: null,
    };
  } catch {
    return {
      ...unknown,
      requested: true,
      reason: "the cancellation request did not answer",
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Capture one committed display generation into the COMPLETE v2 bundle.
 *
 * Every closure predicate is recomputed from the bytes that were written
 * and re-read; a missing part is never treated as a closed part.
 */
async function captureDisplayGenerationOwned({
  source,
  manifest,
  frames,
  derivativeBytes,
  semanticProjection,
  evidence,
  thumbnails,
  operation,
  protocol,
  privateRootDirectory,
  preparedPythonPath = null,
  contractRoot = null,
  runtimeSourceRoot = null,
  repoRoot,
  signal = null,
  validateImpl = null,
  interruptAt = null,
} = {}, owned = { staging: null, owned: false }) {
  const fail = (code, detail, extra = {}) => ({ ok: false, code, detail, bundle: null, receipt: null, ...extra });
  if (!manifest || manifest.schemaVersion !== "navia-display-manifest/v1") {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the display manifest is not the product manifest");
  }
  if (!operation || operation.state !== "committed") {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the display operation is not committed");
  }
  const chapters = Array.isArray(manifest.chapters) ? manifest.chapters : [];
  const manifestFrames = Array.isArray(manifest.frames) ? manifest.frames : [];
  if (chapters.length < 2 || chapters.length > 12) {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the display manifest has an invalid chapter count");
  }
  if (chapters.length !== manifestFrames.length) {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the display manifest chapters and frames do not match");
  }
  const chapterIds = new Set(chapters.map((chapter) => chapter.chapterId));
  if (chapterIds.size !== chapters.length) {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the display manifest repeats a chapter id");
  }
  const frameIds = new Set(manifestFrames.map((frame) => frame.frameId));
  if (frameIds.size !== manifestFrames.length) {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the display manifest repeats a frame id");
  }
  for (const chapter of chapters) {
    if (!frameIds.has(chapter.frameId)) {
      return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "a chapter does not reference a manifest frame");
    }
  }
  if (!Buffer.isBuffer(derivativeBytes)) {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the derivative bytes are absent");
  }
  if (!semanticProjection || typeof semanticProjection !== "object") {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the semantic projection is absent");
  }
  if (!Array.isArray(evidence) || evidence.length === 0) {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the evidence catalog is empty");
  }
  if (!protocol || typeof protocol !== "object") {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "the review protocol is absent");
  }
  if (!/^[1-6]$/.test(source?.order) || !/^BV[A-Za-z0-9]+$/.test(source?.bvid)
    || manifestFrames.some((frame) => !/^[a-f0-9-]{36}$/.test(frame.frameId))
    || (thumbnails ?? []).some((thumbnail) => !/^(?:mtr|mev)_[a-f0-9]{32}$/.test(thumbnail.evidenceId))) {
    return fail(DISPLAY_CAPTURE_FAILURE.MANIFEST, "a capture payload has an invalid identity");
  }

  // ---- the pixels are proved before anything is written -----------------
  const provided = new Map((frames ?? []).map((frame) => [frame.frameId, frame.bytes]));
  /** The PROVED pixel facts of every frame, recomputed from the bytes. */
  const provedFrames = new Map();
  for (const frame of manifestFrames) {
    const bytes = provided.get(frame.frameId);
    if (!bytes) {
      return fail(DISPLAY_CAPTURE_FAILURE.FRAME, "a manifest frame was not captured");
    }
    const digest = createHash("sha256").update(bytes).digest("hex");
    if (digest !== frame.pngSha256) {
      return fail(DISPLAY_CAPTURE_FAILURE.FRAME, "a captured frame does not match its digest");
    }
    if (bytes.length !== frame.byteLength) {
      return fail(DISPLAY_CAPTURE_FAILURE.FRAME, "a captured frame has an unexpected length");
    }
    let decoded;
    try {
      decoded = decodePngRgb24(bytes);
    } catch (error) {
      return fail(DISPLAY_CAPTURE_FAILURE.PIXEL, `a captured frame does not decode: ${error.code ?? "invalid"}`);
    }
    if (decoded.width !== frame.widthPx || decoded.height !== frame.heightPx) {
      return fail(DISPLAY_CAPTURE_FAILURE.PIXEL, "a captured frame has an unexpected size");
    }
    const pixelDigest = createHash("sha256").update(decoded.rgb).digest("hex");
    if (pixelDigest !== frame.pixelSha256) {
      return fail(DISPLAY_CAPTURE_FAILURE.PIXEL, "a captured frame does not match its pixel digest");
    }
    provedFrames.set(frame.frameId, {
      pngSha256: digest,
      pixelSha256: pixelDigest,
      width: decoded.width,
      height: decoded.height,
      byteLength: bytes.length
    });
  }

  // ---- the thumbnails are proved as well --------------------------------
  const thumbnailBytes = new Map();
  for (const thumbnail of thumbnails ?? []) {
    if (thumbnailBytes.has(thumbnail.evidenceId)) {
      return fail(DISPLAY_CAPTURE_FAILURE.PIXEL, "a thumbnail is duplicated");
    }
    // The ORIGINAL semantic PNG owner accepts the frozen approved ancillary
    // chunks (the fixed size pHYs and the approved BT.709 chunks).  The
    // display only policy never rejects a legacy semantic thumbnail.
    if (!isStrictPng(thumbnail.bytes)) {
      return fail(DISPLAY_CAPTURE_FAILURE.PIXEL, "a thumbnail is not an approved semantic PNG");
    }
    let dimensions;
    try { dimensions = decodeSemanticPng(thumbnail.bytes); }
    catch { return fail(DISPLAY_CAPTURE_FAILURE.PIXEL, "a semantic thumbnail does not decode within its bound"); }
    if (!dimensions || dimensions.width <= 0 || dimensions.height <= 0) {
      return fail(DISPLAY_CAPTURE_FAILURE.PIXEL, "a thumbnail has no usable dimensions");
    }
    thumbnailBytes.set(thumbnail.evidenceId, {
      bytes: thumbnail.bytes,
      width: dimensions.width,
      height: dimensions.height,
      rgba: dimensions.rgba
    });
  }

  const root = resolveDisplayCaptureRoot(privateRootDirectory, { repoRoot });
  if (!root.ok) {
    return fail(root.code, root.detail);
  }
  const sourceId = `${source?.order ?? "0"}-${source?.bvid ?? "unknown"}`;
  const bundleDirectory = path.join(root.path, `display-${sourceId}`);
  const staging = path.join(root.path, `.display-staging-${process.pid}-${Date.now()}`);
  try {
    fs.mkdirSync(staging, { mode: 0o700, recursive: false });
    // The EXACT owned staging of THIS capture.  It is published only after
    // the directory was created by this run, so a foreign directory with the
    // same name is never removed.
    owned.staging = staging;
    owned.owned = true;
    fs.mkdirSync(path.join(staging, "display"), { mode: 0o700, recursive: false });
    const thumbnailDirectory = path.join(staging, "thumbnails");
    if (thumbnailBytes.size > 0) {
      fs.mkdirSync(thumbnailDirectory, { mode: 0o700, recursive: false });
    }

    /** The written payload files: the path, the digest and the length. */
    const payloadFiles = [];
    const writePayload = (relative, bytes) => {
      writeExclusive(path.join(staging, relative), bytes);
      payloadFiles.push({
        path: relative,
        sha256: createHash("sha256").update(bytes).digest("hex"),
        byteLength: bytes.length
      });
    };

    // (1) The payload files, in the frozen layout.
    const artifactBytes = derivativeBytes;
    writePayload("artifact.json", artifactBytes);
    // The source is PROJECTED into the exact four frozen fields: the
    // bundle never carries an extended source object.
    writePayload("source.json", canonicalBytes({
      runId: String(source?.runId ?? ""),
      registrySha256: String(source?.registrySha256 ?? ""),
      order: String(source?.order ?? ""),
      bvid: String(source?.bvid ?? "")
    }));
    writePayload("semantic-projection.json", canonicalBytes(semanticProjection));
    const orderedEvidence = orderEvidence(evidence).map(bundleEvidenceRecord);
    const evidenceLines = orderedEvidence.map((record) => canonicalBytes(record));
    writePayload("evidence.jsonl", Buffer.from(`${evidenceLines.map((line) => line.toString("utf8")).join("\n")}\n`, "utf8"));
    const manifestBytes = canonicalBytes(manifest);
    writePayload("display-manifest.json", manifestBytes);
    writePayload("display-operation.json", canonicalBytes(operation));
    for (const frame of manifestFrames) {
      writePayload(`display/${frame.frameId}.png`, provided.get(frame.frameId));
    }
    for (const [evidenceId, thumbnail] of [...thumbnailBytes.entries()].sort(([left], [right]) => (left < right ? -1 : 1))) {
      writePayload(`thumbnails/${evidenceId}.png`, thumbnail.bytes);
    }

    // (2) The seek map and its digest.
    if (interruptAt === "after_payload_write") {
      // The TEST-ONLY interruption AFTER the payload was written and
      // WHILE the owned staging still exists: the exact owned removal is
      // the only action that can be refused afterwards.
      throw new Error("the simulated interruption at " + interruptAt);
    }
    const displayGenerationId = String(source?.displayGenerationId ?? operation.displayGenerationId ?? "");
    const displayManifestSha256 = createHash("sha256").update(manifestBytes).digest("hex");
    const targetDigests = productSeekTargetDigests(chapters.map((chapter) => ({
        binding: manifest.binding,
        displayGenerationId,
        manifestSha256: displayManifestSha256,
        chapterId: chapter.chapterId,
        frameId: chapter.frameId,
        seekTarget: chapter.seekTarget
    })), { preparedPythonPath, contractRoot, runtimeSourceRoot });
    const targetChecks = chapters.map((chapter, index) => {
      const frame = manifestFrames.find((candidate) => candidate.frameId === chapter.frameId);
      const targetSha256 = targetDigests[index];
      const windowStart = BigInt(chapter.startMs) * BigInt(chapter.seekTarget.denominator);
      const windowMiddle = 1000n * BigInt(chapter.seekTarget.numerator);
      const windowEnd = BigInt(chapter.endMs) * BigInt(chapter.seekTarget.denominator);
      return {
        chapterId: chapter.chapterId,
        frameId: chapter.frameId,
        targetSha256,
        targetBound: Boolean(
          frame
          && rationalEqual(frame.timelineTime, chapter.seekTarget)
          && windowStart <= windowMiddle
          && windowMiddle < windowEnd
        ),
        commandAccepted: false,
        observedTimeAvailable: false,
        observedTime: null
      };
    });
    const seekMap = {
      schemaVersion: DISPLAY_SCHEMA_VERSIONS.seekMap,
      displayGenerationId,
      displayManifestSha256,
      chapters: chapters.map((chapter) => ({
        chapterId: chapter.chapterId,
        order: chapter.order,
        startMs: chapter.startMs,
        endMs: chapter.endMs,
        evidenceIds: [...chapter.evidenceIds],
        frameId: chapter.frameId,
        seekTarget: { ...chapter.seekTarget }
      })),
      targetChecks
    };
    const seekMapDigest = seekMapSha256(seekMap);
    writePayload("seek-map.json", canonicalBytes(seekMap));

    // (3) The capture manifest: the payload files, sorted by ASCII path.
    //     It never lists itself, the binding, the receipt or the inventory.
    const captureManifest = {
      schemaVersion: DISPLAY_SCHEMA_VERSIONS.captureManifest,
      files: [...payloadFiles].sort((left, right) => (left.path < right.path ? -1 : 1))
    };
    const captureManifestBytes = canonicalBytes(captureManifest);
    const captureManifestDigest = captureManifestSha256(captureManifest);
    writeExclusive(path.join(staging, "capture-manifest.json"), captureManifestBytes);

    // (4) The review binding: the complete frozen document.
    const reviewBinding = {
      schemaVersion: DISPLAY_SCHEMA_VERSIONS.reviewBinding,
      source: {
        runId: String(source?.runId ?? ""),
        registrySha256: String(source?.registrySha256 ?? ""),
        order: String(source?.order ?? ""),
        bvid: String(source?.bvid ?? "")
      },
      binding: manifest.binding,
      displayGenerationId,
      displayManifestSha256,
      captureManifestSha256: captureManifestDigest,
      protocol: {
        version: String(protocol.version),
        rubricSha256: String(protocol.rubricSha256),
        promptSha256: String(protocol.promptSha256)
      }
    };
    const reviewBindingBytes = canonicalBytes(reviewBinding);
    const reviewBindingDigest = reviewBindingSha256(reviewBinding);
    writeExclusive(path.join(staging, "review-binding.json"), reviewBindingBytes);

    // (5) The bundle digest and the capture receipt.
    const bundleDigest = bundleSha256({
      captureManifestSha256: captureManifestDigest,
      reviewBindingSha256: reviewBindingDigest
    });
    const artifactSha256 = createHash("sha256").update(artifactBytes).digest("hex");
    const catalogSha256 = evidenceCatalogDigest(evidence);
    const receipt = buildCaptureReceipt({
      status: "captured",
      counts: {
        evidence: orderedEvidence.length,
        thumbnails: thumbnailBytes.size,
        chapters: chapters.length,
        displayFrames: manifestFrames.length
      },
      digests: {
        artifactSha256,
        evidenceCatalogSha256: catalogSha256,
        displayManifestSha256,
        captureManifestSha256: captureManifestDigest,
        seekMapSha256: seekMapDigest,
        bundleSha256: bundleDigest,
        reviewBindingSha256: reviewBindingDigest
      },
      closure: recomputeClosure({
        source,
        manifest,
        manifestFrames,
        provedFrames,
        chapters,
        operation,
        orderedEvidence,
        thumbnailBytes,
        artifactBytes,
        semanticProjection,
        targetChecks,
        displayGenerationId
      })
    });
    const receiptBytes = canonicalBytes(receipt);
    if (receipt.status !== "captured") {
      return fail(DISPLAY_CAPTURE_FAILURE.BUNDLE,
        `the capture closure is incomplete: ${Object.keys(receipt.closure).filter((key) => receipt.closure[key] !== true).join(",")}`);
    }
    writeExclusive(path.join(staging, "capture-receipt.json"), receiptBytes);

    // (6) The outer inventory: every payload file and every derived
    //     document, sorted by ASCII path.
    const inventoryFiles = [
      ...payloadFiles.map((file) => ({ path: file.path, sha256: file.sha256, byteLength: file.byteLength })),
      { path: "capture-manifest.json", sha256: createHash("sha256").update(captureManifestBytes).digest("hex"), byteLength: captureManifestBytes.length },
      { path: "review-binding.json", sha256: createHash("sha256").update(reviewBindingBytes).digest("hex"), byteLength: reviewBindingBytes.length },
      { path: "capture-receipt.json", sha256: createHash("sha256").update(receiptBytes).digest("hex"), byteLength: receiptBytes.length }
    ].sort((left, right) => (left.path < right.path ? -1 : 1));
    const inventory = inventoryFiles
      .map((file) => `${file.sha256}  ${file.path}\n`)
      .join("");
    writeExclusive(path.join(staging, "PRIVATE_MANIFEST.sha256"), Buffer.from(inventory, "utf8"));

    // ---- the read back: every written file is re-read and re-verified ----
    const written = [...inventoryFiles, { path: "PRIVATE_MANIFEST.sha256", sha256: createHash("sha256").update(Buffer.from(inventory, "utf8")).digest("hex"), byteLength: Buffer.byteLength(inventory, "utf8") }];
    for (const file of written) {
      const target = path.join(staging, file.path);
      const bytes = fs.readFileSync(target);
      if (bytes.length !== file.byteLength) {
        return fail(DISPLAY_CAPTURE_FAILURE.UNREADABLE, "a captured file has an unexpected length");
      }
      if (createHash("sha256").update(bytes).digest("hex") !== file.sha256) {
        return fail(DISPLAY_CAPTURE_FAILURE.UNREADABLE, "a captured file does not match its digest");
      }
    }
    // The written documents are read back with the STRICT reader: a
    // duplicate key, a negative zero, an unsafe integer or a broken UTF-8
    // sequence in the WRITTEN bytes is refused before the schema validation.
    for (const relative of DISPLAY_BUNDLE_DERIVED) {
      if (relative === "capture-receipt.json") continue;
      try {
        parseStrictJson(fs.readFileSync(path.join(staging, relative)));
      } catch (error) {
        return fail(
          DISPLAY_CAPTURE_FAILURE.BUNDLE,
          `the written ${relative} is not a strict document: ${error?.code ?? "invalid"}`
        );
      }
    }
    // The derived documents are validated against the FROZEN schemas by the
    // prepared Python child.  The gateway is MANDATORY: a missing binding is
    // a refusal, never a skipped validation.  The interpreter and the
    // contract root are EXPLICIT: the PATH is never searched and no
    // dependency is installed.
    if (!preparedPythonPath || !contractRoot) {
      return fail(
        DISPLAY_CAPTURE_FAILURE.BUNDLE,
        "the prepared interpreter and the sealed contract root are required"
      );
    }
    // The COMPLETE bundle is validated as ONE document: the artifact, the
    // source, the semantic projection, the evidence, the thumbnails, the
    // display manifest, the operation, the display images, the seek map, the
    // capture manifest, the review binding and the capture receipt.
    const bundleDocument = {
      schemaVersion: DISPLAY_SCHEMA_VERSIONS.reviewBundle,
      source: reviewBinding.source,
      artifactBase64: artifactBytes.toString("base64"),
      semanticProjection,
      evidence: orderedEvidence,
      thumbnails: [...thumbnailBytes.keys()].sort().map((evidenceId) => ({
        evidenceId,
        pngBase64: thumbnailBytes.get(evidenceId).bytes.toString("base64")
      })),
      displayManifest: manifest,
      // The operation is PROJECTED into the acceptance shape: the bundle
      // carries the state, the cleanup and the counters, never the whole
      // product document.
      displayOperation: {
        operationId: operation.operationId,
        state: operation.state,
        cleanupState: operation.cleanupState,
        failureCode: operation.failureCode ?? null,
        counters: operation.counters
      },
      displayPngs: manifestFrames.map((frame) => ({
        frameId: frame.frameId,
        pngBase64: provided.get(frame.frameId).toString("base64")
      })),
      seekMap,
      captureManifest,
      reviewBinding,
      captureReceipt: receipt
    };
    const bundleDocumentBytes = Buffer.from(canonicalBytes(bundleDocument), "utf8");
    // The CANCELLATION is checked before the VALIDATION work: a stopped
    // capture never spends the validation of the bundle.
    if (signal?.aborted) {
      return fail(DISPLAY_CAPTURE_FAILURE.WRITE, "the capture was stopped before the bundle validation");
    }
    // One complete on-disk admission validates all referenced acceptance
    // schemas plus the full product operation, without revalidating subsets.
    const staged = await readDisplayReviewBundle({
      directory: staging, preparedPythonPath, contractRoot, runtimeSourceRoot, signal,
      validateImpl,
    });
    if (!staged.ok) {
      // The CONCRETE admission verdict travels with the refusal: the
      // refusal code and its predicate are the only facts that can
      // attribute this collapse, so they are never replaced by a generic
      // sentence.  The cleanup custody of the wrapper is NOT changed: this
      // refusal carries no validator terminal.
      return fail(DISPLAY_CAPTURE_FAILURE.BUNDLE,
        `the complete on-disk bundle did not close: ${staged.code ?? "B6_BUNDLE_SCHEMA_INVALID"} ${staged.detail ?? "the admission refused the bundle"}`,
        { admissionCode: staged.code ?? null });
    }
    if (!staged.bundle.bundleDocumentBytes.equals(bundleDocumentBytes)) {
      return fail(DISPLAY_CAPTURE_FAILURE.BUNDLE,
        "the complete on-disk bundle did not close: the re-read bundle document is not the written bundle document");
    }
    // The capture manifest describes exactly the payload files.
    const described = new Set(captureManifest.files.map((file) => file.path));
    for (const file of payloadFiles) {
      if (!described.has(file.path)) {
        return fail(DISPLAY_CAPTURE_FAILURE.BUNDLE, "the capture manifest does not describe a payload file");
      }
    }
    for (const derived of DISPLAY_BUNDLE_DERIVED) {
      if (described.has(derived)) {
        return fail(DISPLAY_CAPTURE_FAILURE.BUNDLE, "the capture manifest lists a derived document");
      }
    }
    fsyncDirectory(path.join(staging, "display"));
    if (thumbnailBytes.size > 0) fsyncDirectory(thumbnailDirectory);
    fsyncDirectory(staging);

    // The CANCELLATION is checked IMMEDIATELY BEFORE the installation: a
    // bundle is never installed and never published after an
    // administrative stop.  The staged bytes are removed by the owner.
    if (signal?.aborted) {
      return fail(DISPLAY_CAPTURE_FAILURE.WRITE, "the capture was stopped before the bundle installation");
    }

    fs.mkdirSync(path.dirname(bundleDirectory), { mode: 0o700, recursive: true });
    // The OWNERSHIP of the destination: an EXISTING destination is never
    // replaced.  A bundle that is already there is a REFUSAL and never an
    // overwrite, and the failed custody can not later complete.
    if (lstatOrNull(bundleDirectory)) {
      return fail(DISPLAY_CAPTURE_FAILURE.WRITE, "the destination already exists: the bundle is never installed over another bundle");
    }
    fs.renameSync(staging, bundleDirectory);
    // The staging is INSTALLED: it is not owned staging any more and it is
    // never removed by the cleanup owner.
    owned.owned = false;
    fsyncDirectory(path.dirname(bundleDirectory));

    const bundle = {
      directory: bundleDirectory,
      files: written.map((file) => ({ ...file })),
      // The COMPLETE bundle document and its EXACT canonical bytes: the
      // P5 resource proof measures these bytes and re-validates them
      // against the frozen schema with the real prepared child.
      bundleDocument,
      bundleDocumentBytes,
      captureManifest,
      captureManifestSha256: captureManifestDigest,
      displayManifestSha256,
      seekMapSha256: seekMapDigest,
      reviewBindingSha256: reviewBindingDigest,
      bundleSha256: bundleDigest,
      reviewBinding,
      seekMap,
      targetChecks
    };
    // GC-B6AE-C (H01): the BLIND PRODUCER of the v2 family.
    //
    // The blind projection is the PRIVATE input of the independent
    // semantic review.  It is built from the RE-READ bundle, so it can
    // only carry bytes that survived the write, and it is validated for
    // the Provider identity, a secret and an absolute path BEFORE it is
    // written.  It lives OUTSIDE the bundle directory: the bundle keeps
    // its exact frozen file set.
    const blind = readBlindBundle({ directory: bundleDirectory, preparedPythonPath, contractRoot, runtimeSourceRoot });
    if (!blind.ok) {
      return fail(
        DISPLAY_CAPTURE_FAILURE.BUNDLE,
        `the captured bundle could not be re-read for the blind projection: ${blind.code} ${blind.detail ?? ""}`
      );
    }
    const checked = checkedBlindSnapshots.get(blind.blind);
    if (!checked) return fail(DISPLAY_CAPTURE_FAILURE.BUNDLE, "the blind projection has no admitted snapshot");
    const projection = checked.projection;
    const blindDirectory = path.join(path.dirname(bundleDirectory), "blind");
    fs.mkdirSync(blindDirectory, { recursive: true, mode: 0o700 });
    const blindPath = path.join(blindDirectory, `${path.basename(bundleDirectory)}.json`);
    fs.writeFileSync(blindPath, `${JSON.stringify(projection)}\n`, { mode: 0o600 });
    return {
      ok: receipt.status === "captured",
      code: receipt.status === "captured" ? null : "B6_BUNDLE_RECEIPT_INVALID",
      detail: receipt.status === "captured" ? null : "the closure is not complete",
      bundle: { ...bundle, blindProjectionPath: blindPath },
      receipt
    };
  } catch (error) {
    // The TERMINAL of the owned validation child travels with EVERY
    // refusal of the capture: the abort is not the only path that
    // carries it.
    return fail(DISPLAY_CAPTURE_FAILURE.WRITE, error?.message ?? "the capture failed", {
      childTerminal: error?.childTerminal ?? null,
    });
  }
}

/**
 * The COMPLETE capture of one committed display generation.
 *
 * The wrapper owns the SINGLE cleanup of the EXACT owned staging
 * directory: a removal failure is EXPLICIT and it is never swallowed.
 */
export async function captureDisplayGeneration(options = {}) {
  const owned = { staging: null, owned: false };
  const outcome = await captureDisplayGenerationOwned(options, owned);
  const cleanup = { removed: true, reason: null };
  // The UNKNOWN terminal of the owned validation child RETAINS the possibly
  // used staging: the resources may still be in use and they are never
  // removed while the custody of the validator is unknown.
  const childTerminal = outcome?.childTerminal ?? null;
  const validatorCustodyRetained = Boolean(childTerminal) && childTerminal.observed !== true;
  if (owned.owned && owned.staging) {
    if (validatorCustodyRetained) {
      cleanup.removed = false;
      cleanup.reason = "the owned validation child did not reach an observed terminal: the staging custody is retained";
    } else {
      try {
        // The TEST-ONLY refusal of the EXACT owned removal.  It is
        // deterministic and it never depends on the permission of a parent
        // directory, and it touches no other root.
        if (process.env.NAVIA_B5_TEST_CAPTURE_REMOVAL_REFUSAL === "1") {
          throw new Error("the synthetic refusal of the owned staging removal");
        }
        fs.rmSync(owned.staging, { recursive: true, force: true });
        owned.owned = false;
      } catch (error) {
        cleanup.removed = false;
        cleanup.reason = String(error?.message ?? error).slice(0, 200);
      }
    }
  }
  if (cleanup.removed) return { ...outcome, stagingCleanup: cleanup };
  // The cleanup failure is EXPLICIT: the initiating cause of the refusal is
  // retained and the cleanup fact is published beside it.
  return {
    ...outcome,
    ok: false,
    code: outcome.code ?? DISPLAY_CAPTURE_FAILURE.WRITE,
    detail: `${outcome.detail ?? "the capture failed"}; the owned staging could not be removed`,
    bundle: null,
    receipt: null,
    stagingCleanup: cleanup,
  };
}

/**
 * Recompute the nine closure predicates from the captured bytes.
 *
 * Every predicate is derived; a missing part is never a closed part.
 */
function recomputeClosure({
  source,
  manifest,
  manifestFrames,
  provedFrames,
  chapters,
  operation,
  orderedEvidence,
  thumbnailBytes,
  artifactBytes,
  semanticProjection,
  targetChecks,
  displayGenerationId
}) {
  const binding = manifest.binding ?? {};
  const closure = {};

  // identityClosed: the source, the run, the registry and the binding.
  closure.identityClosed = Boolean(
    source?.runId
    && source?.registrySha256
    && source?.order
    && source?.bvid
    && binding.taskId
    && binding.taskRevision
    && binding.sourceIdentity
    && binding.sourceMediaSha256
    && binding.dependencyGeneration
    && binding.semanticGenerationId
    && binding.authorityEpoch !== undefined
    // The source facts and the BINDING are the same facts.
    && binding.taskId === source?.taskId
    && String(binding.taskRevision) === String(source?.taskRevision)
    && binding.sourceIdentity === source?.sourceIdentity
    && binding.dependencyGeneration === source?.dependencyGeneration
    && binding.sourceBindingId === source?.sourceBindingId
    && same(operation.binding, binding)
    && String(source.order) !== ""
  );

  // catalogClosed: every evidence record closes and the catalog digest is
  // the one the original derivative committed.
  closure.catalogClosed = orderedEvidence.every((record) => (
    typeof record.evidenceId === "string"
    && record.evidenceId.length > 0
    && typeof record.contentSha256 === "string"
    && /^[a-f0-9]{64}$/.test(record.contentSha256)
    && Number.isInteger(record.timestampStartMs)
    && Number.isInteger(record.timestampEndMs)
    && record.timestampStartMs >= 0
    && record.timestampEndMs >= record.timestampStartMs
    && record.taskId === binding.taskId
    && hash(Buffer.from(normalizeEvidenceText(record.text), "utf8")) === record.contentSha256
  )) && evidenceCatalogDigest(orderedEvidence) === binding.evidenceCatalogSha256;

  // thumbnailsClosed: every advertised thumbnail is present, unique and
  // bounded; none is invented.
  const advertised = orderedEvidence.filter((record) => record.thumbnailAvailable === true);
  closure.thumbnailsClosed = advertised.every((record) => {
    const thumbnail = thumbnailBytes.get(record.evidenceId);
    return Boolean(record.kind === "frame" && thumbnail && thumbnail.width > 0 && thumbnail.height > 0);
  }) && thumbnailBytes.size === advertised.length && thumbnailBytes.size <= 8;

  // seekClosed: the chapters are unchanged, the frames are a bijection and
  // every target is the exact frame time inside its window.
  const framesByChapter = new Map(manifestFrames.map((frame) => [frame.frameId, frame]));
  closure.seekClosed = chapters.length === manifestFrames.length
    && chapters.length >= 2 && chapters.length <= 12
    && displayTimingClosed(manifest)
    && originalChaptersClosed(artifactBytes, chapters)
    && new Set(chapters.map((chapter) => chapter.frameId)).size === chapters.length
    && targetChecks.every((check) => check.targetBound)
    && chapters.every((chapter) => {
      const frame = framesByChapter.get(chapter.frameId);
      return Boolean(frame && rationalEqual(frame.timelineTime, chapter.seekTarget));
    });

  // semanticBytesClosed: the exact derivative bytes, the original receipt
  // and the quality are retained and the projection agrees with them.
  closure.semanticBytesClosed = semanticClosed({ artifactBytes, semanticProjection, manifest, orderedEvidence });

  // displayManifestClosed: the manifest, its binding, its mapping and the
  // frame hashes agree.
  closure.displayManifestClosed = Boolean(
    manifest.schemaVersion === "navia-display-manifest/v1"
    && manifest.policyId
    && manifest.timelineMapping
    && manifest.timelineMapping.kind === "affine-v1"
    && manifestFrames.every((frame) => (
      frame.pixelTransformId === "navia-rgb24-fit1280-png-v1"
      && /^[a-f0-9]{64}$/.test(frame.pngSha256)
      && /^[a-f0-9]{64}$/.test(frame.pixelSha256)
      && frame.byteLength >= 1
      && frame.widthPx >= 1
      && frame.widthPx <= 1280
      && frame.heightPx >= 1
      && frame.heightPx <= 1280
      && (frame.sourceEvidenceId === null || sourceFrameReferenceClosed(frame, orderedEvidence, thumbnailBytes, binding))
    ))
  );

  // displayPixelsClosed: the pixels of every frame are the ones the
  // manifest commits; the facts were recomputed from the decoded bytes.
  closure.displayPixelsClosed = manifestFrames.every((frame) => {
    const proved = provedFrames.get(frame.frameId);
    return Boolean(
      proved
      && proved.pngSha256 === frame.pngSha256
      && proved.pixelSha256 === frame.pixelSha256
      && proved.width === frame.widthPx
      && proved.height === frame.heightPx
      && proved.byteLength === frame.byteLength
    );
  });

  // generationClosed: the committed operation carries the generation and
  // nothing was revoked.
  closure.generationClosed = Boolean(
    operation.state === "committed"
    && operation.cleanupState === "complete"
    && operation.failureCode === null
    && operation.displayGenerationId === displayGenerationId
    && same(operation.binding, binding)
    && operation.manifestSha256 === createHash("sha256").update(canonicalBytes(manifest)).digest("hex")
  );

  // cleanupClosed: the cleanup is complete, there was no failure history
  // and no cloud, input or upload action was added.
  const counters = operation.counters ?? {};
  closure.cleanupClosed = Boolean(
    operation.cleanupState === "complete"
    && operation.failureCode === null
    && counters.providerCalls === 0
    && counters.ocrCalls === 0
    && counters.vlmCalls === 0
    && counters.downloads === 0
    && counters.uploads === 0
    && Number.isSafeInteger(counters.sourceBorrowAttempts) && counters.sourceBorrowAttempts >= 0 && counters.sourceBorrowAttempts <= 1
    && Number.isSafeInteger(counters.elapsedMs) && counters.elapsedMs >= 0 && counters.elapsedMs <= 120000
  );

  return Object.fromEntries(DISPLAY_CLOSURE_KEYS.map((key) => [key, closure[key] === true]));
}

/**
 * Read one written display bundle back.
 *
 * The bundle is re-read from its OWN bytes: the outer inventory proves the
 * exact file set and every digest, the documents are read with the strict
 * reader and the capture receipt carries the closed facts.  A missing, an
 * incomplete or a drifted bundle is an explicit INVALID fact, never an
 * empty proved zero.
 */
function readDisplayBundleSnapshot({ directory, preparedPythonPath, contractRoot, runtimeSourceRoot } = {}) {
  const refuse = (code, detail) => ({
    ok: false,
    code,
    detail,
    bundle: null,
    receipt: null,
    counts: null,
    digests: null,
    closure: null
  });
  if (!directory || !fs.existsSync(directory) || hasSymlinkComponent(directory)) {
    return refuse("B6_DISPLAY_BUNDLE_MISSING", "the display bundle is absent");
  }
  const inventoryPath = path.join(directory, "PRIVATE_MANIFEST.sha256");
  if (!fs.existsSync(inventoryPath)) {
    return refuse("B6_DISPLAY_BUNDLE_INVALID", "the display bundle has no outer inventory");
  }
  const snapshots = new Map();
  const readFile = (relative) => {
    if (!/^(?:[a-z-]+\.(?:json|jsonl)|PRIVATE_MANIFEST\.sha256|(?:display|thumbnails)\/[a-zA-Z0-9_-]+\.png)$/.test(relative)) {
      throw new DisplayBundlePredicateError("invalid bundle path");
    }
    const target = path.join(directory, relative);
    if (hasSymlinkComponent(target)) throw new DisplayBundlePredicateError("symbolic bundle path");
    const descriptor = fs.openSync(target, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    try {
      const stat = fs.fstatSync(descriptor);
      const limit = relative.endsWith(".png") ? DISPLAY_BODY_LIMITS.frame : DISPLAY_BODY_LIMITS.derivative;
      if (!stat.isFile() || stat.nlink !== 1 || stat.size > limit) throw new DisplayBundlePredicateError("invalid bundle file");
      const bytes = Buffer.alloc(stat.size);
      let offset = 0;
      while (offset < bytes.length) {
        const count = fs.readSync(descriptor, bytes, offset, bytes.length - offset, offset);
        if (!count) throw new DisplayBundlePredicateError("short bundle file");
        offset += count;
      }
      const after = fs.fstatSync(descriptor);
      if (stat.size !== after.size || stat.mtimeMs !== after.mtimeMs || stat.ctimeMs !== after.ctimeMs) throw new DisplayBundlePredicateError("bundle changed during read");
      snapshots.set(relative, { bytes, stat });
      return bytes;
    } finally { fs.closeSync(descriptor); }
  };
  let inventory = null;
  try {
    inventory = readFile("PRIVATE_MANIFEST.sha256").toString("utf8");
  } catch {
    return refuse("B6_DISPLAY_BUNDLE_INVALID", "the outer inventory is unreadable");
  }
  const expected = new Map();
  if (!inventory.endsWith("\n")) return refuse("B6_DISPLAY_BUNDLE_INVALID", "the inventory is not LF terminated");
  let previous = "";
  for (const line of inventory.slice(0, -1).split("\n")) {
    const match = /^([a-f0-9]{64})  (.+)$/.exec(line);
    if (!match || match[2] <= previous || match[2] === "PRIVATE_MANIFEST.sha256") {
      return refuse("B6_DISPLAY_BUNDLE_INVALID", "the outer inventory is malformed");
    }
    previous = match[2];
    expected.set(match[2], match[1]);
  }
  if (expected.size === 0) {
    return refuse("B6_DISPLAY_BUNDLE_INVALID", "the outer inventory is empty");
  }
  if (expected.size > 30) throw new DisplayBundlePredicateError("too many bundle files");
  // The EXACT file set: the inventory names every file of the bundle.
  const present = [];
  const walk = (base, prefix) => {
    for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
      const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (prefix || !["display", "thumbnails"].includes(entry.name)) throw new DisplayBundlePredicateError("unexpected bundle directory");
        walk(path.join(base, entry.name), relative);
        continue;
      }
      if (!entry.isFile()) throw new DisplayBundlePredicateError("nonregular bundle entry");
      present.push(relative);
    }
  };
  walk(directory, "");
  for (const relative of present) {
    if (relative === "PRIVATE_MANIFEST.sha256") continue;
    if (!expected.has(relative)) {
      return refuse("B6_DISPLAY_BUNDLE_INVALID", `the bundle carries an unlisted file ${relative}`);
    }
  }
  for (const relative of expected.keys()) {
    if (!present.includes(relative)) {
      return refuse("B6_DISPLAY_BUNDLE_INVALID", `the bundle is missing ${relative}`);
    }
  }
  for (const [relative, digest] of expected) {
    const bytes = readFile(relative);
    if (createHash("sha256").update(bytes).digest("hex") !== digest) {
      return refuse("B6_DISPLAY_BUNDLE_DRIFTED", `the bundle file ${relative} does not match its digest`);
    }
  }
  const metadataBytes = [...snapshots.entries()].filter(([relative]) => relative !== "artifact.json" && !relative.endsWith(".png"))
    .reduce((sum, [, snapshot]) => sum + snapshot.bytes.length, 0);
  if (metadataBytes > DISPLAY_BODY_LIMITS.derivative) throw new DisplayBundlePredicateError("bundle metadata exceeds its bound");
  const documents = {};
  for (const relative of [...DISPLAY_BUNDLE_DERIVED, ...DISPLAY_BUNDLE_PAYLOADS.filter((file) => file !== "evidence.jsonl")]) {
    if (!expected.has(relative)) {
      return refuse("B6_DISPLAY_BUNDLE_INVALID", `the bundle is missing ${relative}`);
    }
    try {
      const bytes = snapshots.get(relative).bytes;
      documents[relative] = parseStrictJson(bytes);
      if (relative !== "artifact.json" && !canonicalBytes(documents[relative]).equals(bytes)) throw new DisplayBundlePredicateError("noncanonical document");
    } catch (error) {
      return refuse("B6_DISPLAY_BUNDLE_INVALID", `the bundle file ${relative} is not a strict document: ${error?.code ?? "invalid"}`);
    }
  }
  const payloadPaths = [...expected.keys()].filter((file) => !DISPLAY_BUNDLE_DERIVED.includes(file));
  const captureManifest = { schemaVersion: DISPLAY_SCHEMA_VERSIONS.captureManifest,
    files: payloadPaths.map((file) => ({ path: file, sha256: hash(snapshots.get(file).bytes), byteLength: snapshots.get(file).bytes.length })) };
  if (!same(captureManifest, documents["capture-manifest.json"])) throw new DisplayBundlePredicateError("capture manifest drift");
  const manifest = documents["display-manifest.json"], operation = documents["display-operation.json"];
  const binding = documents["review-binding.json"], seekMap = documents["seek-map.json"];
  for (const [document, version] of [
    [manifest, "navia-display-manifest/v1"], [operation, "navia-display-operation/v1"],
    [binding, DISPLAY_SCHEMA_VERSIONS.reviewBinding], [seekMap, DISPLAY_SCHEMA_VERSIONS.seekMap],
    [documents["capture-manifest.json"], DISPLAY_SCHEMA_VERSIONS.captureManifest],
    [documents["capture-receipt.json"], DISPLAY_SCHEMA_VERSIONS.captureReceipt],
    [documents["semantic-projection.json"], "navia-semantic-projection/v1"]
  ]) requireVersion(document, version);
  if (!same(binding.source, documents["source.json"]) || !same(binding.binding, manifest.binding)
    || binding.displayGenerationId !== operation.displayGenerationId
    || binding.displayManifestSha256 !== hash(snapshots.get("display-manifest.json").bytes)
    || binding.captureManifestSha256 !== captureManifestSha256(captureManifest)) throw new DisplayBundlePredicateError("review binding drift");
  const evidenceBytes = snapshots.get("evidence.jsonl")?.bytes;
  if (!evidenceBytes || evidenceBytes.at(-1) !== 10) throw new DisplayBundlePredicateError("missing evidence lines");
  const evidence = [];
  let start = 0;
  for (let index = 0; index < evidenceBytes.length; index++) {
    if (evidenceBytes[index] !== 10) continue;
    const line = evidenceBytes.subarray(start, index), record = parseStrictJson(line);
    if (!canonicalBytes(record).equals(line)) throw new DisplayBundlePredicateError("noncanonical evidence");
    evidence.push(record);
    start = index + 1;
  }
  if (!same(evidence, orderEvidence(evidence))) throw new DisplayBundlePredicateError("catalog order drift");
  const frames = manifest.frames, chapters = manifest.chapters;
  const provedFrames = new Map(), thumbnailBytes = new Map(), frameBytes = new Map();
  const thumbnails = [], displayPngs = [];
  const wanted = new Set(DISPLAY_BUNDLE_PAYLOADS);
  for (const frame of frames) {
    const relative = `display/${frame.frameId}.png`, bytes = snapshots.get(relative)?.bytes;
    if (!bytes || provedFrames.has(frame.frameId)) throw new DisplayBundlePredicateError("missing or repeated display frame");
    wanted.add(relative);
    const decoded = decodePngRgb24(bytes);
    provedFrames.set(frame.frameId, { pngSha256: hash(bytes), pixelSha256: hash(decoded.rgb),
      width: decoded.width, height: decoded.height, byteLength: bytes.length });
    frameBytes.set(frame.frameId, bytes);
    displayPngs.push({ frameId: frame.frameId, pngBase64: bytes.toString("base64") });
  }
  for (const record of evidence.filter((record) => record.thumbnailAvailable === true)) {
    const relative = `thumbnails/${record.evidenceId}.png`, bytes = snapshots.get(relative)?.bytes;
    if (!bytes || !isStrictPng(bytes) || thumbnailBytes.has(record.evidenceId)) throw new DisplayBundlePredicateError("invalid semantic thumbnail");
    wanted.add(relative);
    thumbnailBytes.set(record.evidenceId, { bytes, ...decodeSemanticPng(bytes) });
    thumbnails.push({ evidenceId: record.evidenceId, pngBase64: bytes.toString("base64") });
  }
  if (payloadPaths.length !== wanted.size || payloadPaths.some((file) => !wanted.has(file))) throw new DisplayBundlePredicateError("payload set drift");
  const targetDigests = productSeekTargetDigests(chapters.map((chapter) => ({
    binding: manifest.binding, displayGenerationId: binding.displayGenerationId,
    manifestSha256: binding.displayManifestSha256, chapterId: chapter.chapterId,
    frameId: chapter.frameId, seekTarget: chapter.seekTarget,
  })), { preparedPythonPath, contractRoot, runtimeSourceRoot });
  const targetChecks = chapters.map((chapter, index) => ({ chapterId: chapter.chapterId, frameId: chapter.frameId,
    targetSha256: targetDigests[index],
    targetBound: displayTimingClosed(manifest), commandAccepted: false, observedTimeAvailable: false, observedTime: null }));
  const expectedSeekMap = { schemaVersion: DISPLAY_SCHEMA_VERSIONS.seekMap, displayGenerationId: binding.displayGenerationId,
    displayManifestSha256: binding.displayManifestSha256, chapters, targetChecks };
  if (!same(expectedSeekMap, seekMap)) throw new DisplayBundlePredicateError("seek map drift");
  const closure = recomputeClosure({ source: { ...binding.source, ...binding.binding }, manifest, manifestFrames: frames,
    provedFrames, chapters, operation, orderedEvidence: evidence, thumbnailBytes,
    artifactBytes: snapshots.get("artifact.json").bytes, semanticProjection: documents["semantic-projection.json"], targetChecks,
    displayGenerationId: binding.displayGenerationId });
  const receipt = buildCaptureReceipt({ counts: { evidence: evidence.length, thumbnails: thumbnails.length,
    chapters: documents["artifact.json"].chapters.length, displayFrames: displayPngs.length }, closure,
    digests: { artifactSha256: hash(snapshots.get("artifact.json").bytes), evidenceCatalogSha256: evidenceCatalogDigest(evidence),
      displayManifestSha256: hash(snapshots.get("display-manifest.json").bytes), captureManifestSha256: captureManifestSha256(captureManifest),
      seekMapSha256: seekMapSha256(seekMap), reviewBindingSha256: reviewBindingSha256(binding),
      bundleSha256: bundleSha256({ captureManifestSha256: captureManifestSha256(captureManifest), reviewBindingSha256: reviewBindingSha256(binding) }) } });
  if (receipt.status !== "captured" || !same(receipt, documents["capture-receipt.json"])) throw new DisplayBundlePredicateError("capture receipt drift or incomplete closure");
  const bundleDocument = { schemaVersion: DISPLAY_SCHEMA_VERSIONS.reviewBundle, source: binding.source,
    artifactBase64: snapshots.get("artifact.json").bytes.toString("base64"), semanticProjection: documents["semantic-projection.json"], evidence,
    thumbnails: thumbnails.sort((a, b) => a.evidenceId < b.evidenceId ? -1 : 1), displayManifest: manifest,
    displayOperation: { operationId: operation.operationId, state: operation.state, cleanupState: operation.cleanupState,
      failureCode: operation.failureCode, counters: operation.counters }, displayPngs, seekMap, captureManifest,
    reviewBinding: binding, captureReceipt: receipt };
  for (const [relative, snapshot] of snapshots) {
    const stat = fs.lstatSync(path.join(directory, relative));
    if (stat.isSymbolicLink() || stat.nlink !== 1 || stat.ino !== snapshot.stat.ino || stat.dev !== snapshot.stat.dev
      || stat.size !== snapshot.stat.size || stat.mtimeMs !== snapshot.stat.mtimeMs || stat.ctimeMs !== snapshot.stat.ctimeMs) throw new DisplayBundlePredicateError("bundle replaced during validation");
  }
  const blind = blindInputFromSnapshot(bundleDocument, snapshots.get("artifact.json").bytes);
  const projection = buildBlindProjectionV2(blind);
  const privateReceipt = documents["artifact.json"].receipt;
  const receiptIdentities = [privateReceipt.providerId, privateReceipt.modelId, privateReceipt.endpointClass]
    .filter((value) => typeof value === "string" && value.length > 0);
  // The image transport proofs of THIS immutable snapshot.
  //
  // Every entry is bound to the exact container, the exact index of the
  // projection and the exact snapshot bytes that the decode above already
  // proved.  A value that the snapshot did not decode contributes no proof
  // and is scanned as ordinary text.
  const imageProofs = [];
  bundleDocument.displayPngs.forEach((item, index) => {
    const proved = provedFrames.get(item.frameId), bytes = frameBytes.get(item.frameId);
    if (!proved || !bytes) return;
    imageProofs.push(buildBlindImageProof({ container: "displayPngs", index, bytes,
      width: proved.width, height: proved.height, pixelSha256: proved.pixelSha256 }));
  });
  bundleDocument.thumbnails.forEach((item, index) => {
    const proved = thumbnailBytes.get(item.evidenceId);
    if (!proved) return;
    imageProofs.push(buildBlindImageProof({ container: "thumbnails", index, bytes: proved.bytes,
      width: proved.width, height: proved.height, pixelSha256: hash(proved.rgba) }));
  });
  const privacy = projectionPrivacyDefectsV2(projection, { receiptIdentities, imageProofs });
  if (!privacy.ok) return refuse(privacy.defects.some((entry) => entry.code === "B6_BLIND_PROVIDER_LEAK")
    ? "B6_BLIND_PROVIDER_LEAK" : "B6_BUNDLE_MANIFEST_DRIFT", "the blind projection contains a forbidden private fact");
  const result = {
    ok: true,
    code: null,
    detail: null,
    bundle: {
      directory,
      bundleDocument,
      bundleDocumentBytes: canonicalBytes(bundleDocument),
      binding: manifest.binding,
      displayGenerationId: binding.displayGenerationId,
      files: [...expected.keys()].sort(),
      captureManifest: documents["capture-manifest.json"],
      reviewBinding: documents["review-binding.json"],
      seekMap: documents["seek-map.json"],
      displayOperation: documents["display-operation.json"],
      source: documents["source.json"],
      displayManifest: documents["display-manifest.json"]
    },
    receipt,
    counts: receipt.counts ?? null,
    digests: receipt.digests ?? null,
    closure: receipt.closure ?? null
  };
  checkedBlindSnapshots.set(result.bundle, { blind, projection });
  return result;
}

/**
 * A CLOSED predicate of the bundle snapshot reader.
 *
 * The snapshot reader refuses an immutable bundle with a stable internal
 * predicate.  The predicate is carried by this error type alone, so a
 * NATIVE error -- whose message may contain an absolute private pathname --
 * can never be mistaken for an owned predicate and can never be copied into
 * a capture detail.
 */
class DisplayBundlePredicateError extends Error {
  constructor(predicate) {
    super(predicate);
    this.name = "DisplayBundlePredicateError";
    this.predicate = predicate;
  }
}

/** The FIXED fallback of a predicate that is not an owned one. */
const UNLISTED_SNAPSHOT_PREDICATE = "unlisted_predicate";

/**
 * The CLOSED description of a frozen validation verdict.
 *
 * A refusal detail may only carry the CLOSED vocabulary of the validation
 * transport: the stage is one of the two known stages and every problem
 * category is one of the allowlisted categories of the transport.  A value
 * that is not in that vocabulary is never copied into the detail: an
 * arbitrary validator message, an instance path, a keyword and a stderr
 * excerpt can never reach a capture detail, so the refusal stays a bounded
 * fact and the diagnostic stays closed.
 */
function describeVerdict(verdict) {
  const stage = verdict?.stage === "reader" ? "reader" : (verdict?.stage === "schema" ? "schema" : "unknown_stage");
  const categories = Array.isArray(verdict?.categories) ? verdict.categories : [];
  const known = categories.filter((category) => SCHEMA_PROBLEM_CATEGORIES.includes(category));
  const unknown = categories.length - known.length;
  const unique = [...new Set(known)].sort();
  const listed = unique.length > 0 ? unique.join(",") : "no_listed_category";
  return `stage=${stage} categories=${listed} unlisted=${unknown > 0 ? "present" : "absent"}`;
}

/** Synchronous product-oracle reader; explicit prepared owner inputs are required. */
export function readDisplayBundle(options = {}) {
  try { return readDisplayBundleSnapshot(options); }
  catch (error) {
    // The CONCRETE predicate of the refusal is RETAINED, and it is retained
    // only when it is an OWNED predicate: a collapsed refusal can never be
    // attributed, and an arbitrary error text -- a native message may carry
    // an absolute private pathname -- can never reach a capture detail.
    const predicate = error instanceof DisplayBundlePredicateError && typeof error.predicate === "string"
      ? error.predicate
      : UNLISTED_SNAPSHOT_PREDICATE;
    return { ok: false, code: "B6_DISPLAY_BUNDLE_INVALID",
      detail: `the immutable bundle failed validation: ${predicate}`,
      bundle: null, receipt: null, counts: null, digests: null, closure: null };
  }
}

/** Complete production admission, shared by initial capture and later authority. */
export async function readDisplayReviewBundle({
  directory, preparedPythonPath, contractRoot, runtimeSourceRoot, signal = null,
  validateImpl = null,
} = {}) {
  if (!preparedPythonPath || !contractRoot) return { ok: false, code: "B6_BUNDLE_SCHEMA_INVALID",
    detail: "the prepared interpreter and sealed contract root are required", bundle: null, receipt: null,
    counts: null, digests: null, closure: null };
  const result = readDisplayBundle({ directory, preparedPythonPath, contractRoot, runtimeSourceRoot });
  if (!result.ok) return result;
  // The REFUSAL of the admission: every negative outcome of this owner has
  // the SAME shape, so a stopped validation is never a partial success.
  const refuse = (detail, extra = {}) => ({
    ok: false, code: "B6_BUNDLE_SCHEMA_INVALID", detail,
    bundle: null, receipt: null, counts: null, digests: null, closure: null,
    ...extra,
  });
  // The CANCELLABLE validation: a validator that was stopped by the
  // administrative stop is a NEGATIVE verdict and never an exception.
  const validate = async (options) => {
    try {
      // The OPTIONAL injected validator: the owner of the validation is
      // still this module and the default is the production validator.
      return typeof validateImpl === "function"
        ? await validateImpl(options)
        : await validateFrozenDocument(options);
    } catch (error) {
      if (signal?.aborted) {
        // The TERMINAL of the owned validation child travels with the
        // refusal: an UNKNOWN terminal stays an unknown fact.
        return { stopped: true, childTerminal: error?.childTerminal ?? null };
      }
      throw error;
    }
  };
  // The CANCELLATION is checked BEFORE the FIRST validator: no validation
  // child is started after an administrative stop.
  if (signal?.aborted) {
    return { ok: false, code: "B6_BUNDLE_SCHEMA_INVALID",
      detail: "the bundle validation was stopped before the first validator",
      bundle: null, receipt: null, counts: null, digests: null, closure: null };
  }
  const operationVerdict = await validate({ bytes: canonicalBytes(result.bundle.displayOperation),
    schemaId: "https://navia.local/contracts/gc-b6ae/product/operation/v1", preparedPythonPath, contractRoot,
    signal });
  if (operationVerdict?.stopped) {
    return refuse("the bundle validation was stopped during the first validator", {
      childTerminal: operationVerdict.childTerminal ?? null,
    });
  }
  if (!operationVerdict.ok) return { ok: false, code: "B6_BUNDLE_SCHEMA_INVALID",
    detail: `the durable operation failed frozen validation: ${describeVerdict(operationVerdict)}`,
    bundle: null, receipt: null, counts: null, digests: null, closure: null,
    // The TERMINAL of the owned validation child travels with an ORDINARY
    // refusal and not only with an abort.
    childTerminal: operationVerdict.childTerminal ?? null };
  // The stop is checked BEFORE the SECOND validator: a subsequent validator
  // is never launched after an administrative stop.
  if (signal?.aborted) {
    return { ok: false, code: "B6_BUNDLE_SCHEMA_INVALID",
      detail: "the bundle validation was stopped before the second validator",
      bundle: null, receipt: null, counts: null, digests: null, closure: null };
  }
  const verdict = await validate({ bytes: result.bundle.bundleDocumentBytes,
    schemaId: V2_SCHEMA_IDS.reviewBundle, preparedPythonPath, contractRoot, signal });
  if (verdict?.stopped) {
    return refuse("the bundle validation was stopped during the second validator", {
      childTerminal: verdict.childTerminal ?? null,
    });
  }
  if (!verdict.ok) return { ok: false, code: "B6_BUNDLE_SCHEMA_INVALID",
    detail: `the complete re-read bundle failed frozen validation: ${describeVerdict(verdict)}`,
    bundle: null, receipt: null, counts: null, digests: null, closure: null,
    // The TERMINAL of the owned validation child travels with an ORDINARY
    // refusal and not only with an abort.
    childTerminal: verdict.childTerminal ?? null };
  // Re-read after the awaited child: no pathname replacement may win that gap.
  const final = readDisplayBundle({ directory, preparedPythonPath, contractRoot, runtimeSourceRoot });
  if (!final.ok || !final.bundle.bundleDocumentBytes.equals(result.bundle.bundleDocumentBytes)) {
    return { ok: false, code: "B6_BUNDLE_MANIFEST_DRIFT", detail: "the bundle changed during schema validation",
      bundle: null, receipt: null, counts: null, digests: null, closure: null };
  }
  // A CANCELLED validation never publishes a positive admission.
  if (signal?.aborted) {
    return { ok: false, code: "B6_BUNDLE_SCHEMA_INVALID",
      detail: "the bundle validation was stopped before the admission",
      bundle: null, receipt: null, counts: null, digests: null, closure: null };
  }
  return final;
}

/**
 * Read the BLIND INPUT of one captured bundle.
 *
 * The reader re-reads the WRITTEN bundle: the outer inventory is proven
 * first and every payload byte is read from the file itself.  The result is
 * the exact input of the v2 blind projection: the artifact bytes, the
 * source identity, the evidence records, the thumbnails, the display images
 * and the seek map.
 *
 * A bundle that cannot be re-read is refused: the blind projection of an
 * unreadable bundle would be a projection of facts nobody can prove.
 */
export function readBlindBundle({ directory, preparedPythonPath, contractRoot, runtimeSourceRoot } = {}) {
  const refuse = (code, detail) => ({ ok: false, code, detail, blind: null });
  const bundle = readDisplayBundle({ directory, preparedPythonPath, contractRoot, runtimeSourceRoot });
  if (!bundle.ok) return refuse(bundle.code, bundle.detail);
  const checked = checkedBlindSnapshots.get(bundle.bundle);
  if (!checked) return refuse("B6_DISPLAY_BUNDLE_INVALID", "the blind input has no admitted snapshot");
  checkedBlindSnapshots.set(checked.blind, checked);
  return {
    ok: true,
    code: null,
    detail: null,
    blind: checked.blind
  };
}
