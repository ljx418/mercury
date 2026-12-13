// The BLIND evaluator projection of the v2 private review bundle.
//
// The v1 projection is unchanged.  This module is the v2 projection: it is
// built from the VALIDATED private bundle only, and it never carries the
// Provider identity, the Provider receipt, a raw binding, a source digest
// or a path.
//
// The content is the EXACT original derivative content: the brief, the
// claims, the chapters, the regions and the quality status with its
// failure codes.  The evidence drops the task id only.  The seek map and
// the images are the ones the capture proved.

import { createHash } from "node:crypto";

import { DISPLAY_SCHEMA_VERSIONS, DISPLAY_BODY_LIMITS } from "./display_v2.mjs";
import { detectAbsolutePaths } from "./privacy.mjs";
import { SECRET_PATTERNS } from "./contracts.mjs";
import { BLIND_PROJECTION_FAILURE } from "./blind_projection.mjs";
import { isStrictPng } from "./review_bundle.mjs";

/** The blind projection's schema version of the v2 family. */
export const BLIND_PROJECTION_V2_SCHEMA = DISPLAY_SCHEMA_VERSIONS.blindProjection;

/** The Provider identity fields that may NEVER appear in the projection. */
export const PROVIDER_IDENTITY_FIELDS = Object.freeze([
  "providerId",
  "modelId",
  "endpointClass",
  "structureMode",
  "attemptId",
  "latencyMs",
  "requestSha256",
  "responseSha256",
  "outboundDerivedTextSha256",
  "finishReason",
  "usage",
  "receipt",
  "authorization"
]);

/** The exact key set of one blind evidence record. */
export const BLIND_EVIDENCE_KEYS = Object.freeze([
  "evidenceId",
  "kind",
  "timestampStartMs",
  "timestampEndMs",
  "contentSha256",
  "text",
  "thumbnailAvailable"
]);

/**
 * The two image containers of the v2 projection.
 *
 * A transport value is eligible for the text-pattern omission ONLY through an
 * exact container + index + value binding.  There is no field-name exemption:
 * a `pngBase64` key anywhere else -- a nested object, a copied value, an
 * unrelated document -- is an ordinary string and is scanned like one.
 */
export const BLIND_IMAGE_CONTAINERS = Object.freeze(["thumbnails", "displayPngs"]);

/** The exact key set of one image-transport proof. */
export const BLIND_IMAGE_PROOF_KEYS = Object.freeze([
  "container",
  "index",
  "value",
  "pngSha256",
  "byteLength",
  "width",
  "height",
  "pixelSha256"
]);

/** The decode bound of one image axis: the frozen reader bound. */
const BLIND_IMAGE_MAX_DIMENSION = 8192;

/** The byte bound of one image transport value. */
const BLIND_IMAGE_MAX_BYTES = DISPLAY_BODY_LIMITS.frame;

/**
 * The character bound of one image transport value.
 *
 * The cap is applied BEFORE the decode, so a hostile proof can never make the
 * owner walk an unbounded string.
 */
const BLIND_IMAGE_MAX_BASE64_CHARS = Math.ceil(BLIND_IMAGE_MAX_BYTES / 3) * 4;

const SHA256_HEX = /^[0-9a-f]{64}$/;

/**
 * The neutral token that replaces a PROVEN image transport value in the
 * text-pattern scans.
 *
 * It carries no path separator, no secret prefix and no data URI, so the
 * substitution itself can never contribute a finding.
 */
const BLIND_IMAGE_SCAN_PLACEHOLDER = "navia-blind-proven-image-transport";

/**
 * Build the image-transport proof of ONE immutable snapshot byte buffer.
 *
 * The producer is the production snapshot owner: the bytes are the ones it
 * re-read from the bundle, and `pixelSha256` / `width` / `height` are the
 * result of the decode THAT owner already performed.  The privacy owner does
 * not run a second decoder; it re-proves the bytes.
 */
export function buildBlindImageProof({ container, index, bytes, width, height, pixelSha256 }) {
  return {
    container,
    index,
    value: bytes.toString("base64"),
    pngSha256: createHash("sha256").update(bytes).digest("hex"),
    byteLength: bytes.length,
    width,
    height,
    pixelSha256
  };
}

/**
 * The PROVEN image slots of a projection, as `container -> Set(index)`.
 *
 * The eligibility is STRUCTURAL: it names the two frozen top-level containers
 * and the exact array slot inside them.  It is never a flattened path string,
 * so an authored own key that merely looks like `displayPngs[0]` can never
 * alias a real slot.
 *
 * A proof is accepted only when every one of these holds:
 *
 *   * the proof has the exact frozen key set;
 *   * the container and the index are the exact ones the proof names, and the
 *     value AT that exact position is the exact proof value;
 *   * the value is canonical standard Base64 that round-trips to itself;
 *   * the decoded bytes are a STRICT PNG -- every CRC, the mandatory
 *     IHDR/IDAT/IEND structure, no trailing payload, and only the frozen
 *     numeric ancillary chunks, so a metadata container can never be proven;
 *   * the byte length is the declared one and stays inside the frozen bound;
 *   * the digest of the decoded bytes is the declared digest;
 *   * the IHDR of the bytes carries the declared decode dimensions.
 *
 * Every other value -- an arbitrary Base64 string, a foreign PNG, an image
 * carrying extra metadata, a non-image field -- stays an ordinary string.
 */
export function resolveProvenImageSlots(projection, imageProofs) {
  const proven = new Map();
  if (!Array.isArray(imageProofs) || imageProofs.length === 0) return proven;
  const expectedKeys = [...BLIND_IMAGE_PROOF_KEYS].sort();
  for (const proof of imageProofs) {
    if (!proof || typeof proof !== "object" || Array.isArray(proof)) continue;
    const keys = Object.keys(proof).sort();
    if (keys.length !== expectedKeys.length || keys.some((key, index) => key !== expectedKeys[index])) continue;
    if (!BLIND_IMAGE_CONTAINERS.includes(proof.container)) continue;
    if (!Number.isInteger(proof.index) || proof.index < 0) continue;
    if (typeof proof.value !== "string" || proof.value.length === 0) continue;
    // The character bound is applied BEFORE the decode.  A grouped alphabet
    // regex is deliberately NOT used here: it overflows the regular-expression
    // stack inside the frozen 8 MiB image cap.  The bounded decode plus the
    // exact round-trip below already establishes canonical standard Base64.
    if (proof.value.length > BLIND_IMAGE_MAX_BASE64_CHARS) continue;
    if (proof.value.length % 4 !== 0) continue;
    if (typeof proof.pngSha256 !== "string" || !SHA256_HEX.test(proof.pngSha256)) continue;
    if (typeof proof.pixelSha256 !== "string" || !SHA256_HEX.test(proof.pixelSha256)) continue;
    if (!Number.isInteger(proof.byteLength) || proof.byteLength <= 0 || proof.byteLength > BLIND_IMAGE_MAX_BYTES) continue;
    if (!Number.isInteger(proof.width) || !Number.isInteger(proof.height)
      || proof.width <= 0 || proof.height <= 0
      || proof.width > BLIND_IMAGE_MAX_DIMENSION || proof.height > BLIND_IMAGE_MAX_DIMENSION) continue;
    // Only the OWN top-level container of the projection is a container.
    if (!projection || typeof projection !== "object" || Array.isArray(projection)) continue;
    if (!Object.prototype.hasOwnProperty.call(projection, proof.container)) continue;
    const container = projection[proof.container];
    if (!Array.isArray(container)) continue;
    if (proof.index >= container.length) continue;
    const record = container[proof.index];
    if (!record || typeof record !== "object" || Array.isArray(record)) continue;
    // The binding is to the EXACT position, never to the key name alone.
    if (record.pngBase64 !== proof.value) continue;
    let bytes;
    try {
      bytes = Buffer.from(proof.value, "base64");
    } catch {
      continue;
    }
    if (bytes.length === 0 || bytes.length > BLIND_IMAGE_MAX_BYTES) continue;
    if (bytes.toString("base64") !== proof.value) continue;
    if (bytes.length !== proof.byteLength) continue;
    if (!isStrictPng(bytes)) continue;
    if (createHash("sha256").update(bytes).digest("hex") !== proof.pngSha256) continue;
    if (bytes.readUInt32BE(16) !== proof.width || bytes.readUInt32BE(20) !== proof.height) continue;
    if (!proven.has(proof.container)) proven.set(proof.container, new Set());
    proven.get(proof.container).add(proof.index);
  }
  return proven;
}

/**
 * A scan-only copy of the projection whose PROVEN image transport values are
 * replaced by the neutral token.
 *
 * The mask is STRUCTURAL: only the `pngBase64` own key of a proven slot of one
 * of the two frozen top-level containers is replaced.  Every other own key --
 * including an alias-shaped key such as `displayPngs[0]` and a `__proto__` own
 * key -- is preserved and scanned.  The projection itself is never rewritten.
 */
function scanProjectionOf(projection, provenSlots) {
  if (provenSlots.size === 0) return projection;
  const clone = (value, container, slot) => {
    if (typeof value === "string") return slot === "image" ? BLIND_IMAGE_SCAN_PLACEHOLDER : value;
    if (Array.isArray(value)) {
      const indices = container === null ? null : provenSlots.get(container);
      return value.map((item, index) => clone(item, null, indices?.has(index) === true ? "slot" : null));
    }
    if (value && typeof value === "object") {
      // A null-prototype copy keeps EVERY own key, including `__proto__`.
      const copy = Object.create(null);
      for (const key of Object.keys(value)) {
        copy[key] = clone(value[key], null, slot === "slot" && key === "pngBase64" ? "image" : null);
      }
      return copy;
    }
    return value;
  };
  const root = Object.create(null);
  for (const key of Object.keys(projection)) {
    root[key] = clone(projection[key], BLIND_IMAGE_CONTAINERS.includes(key) ? key : null, null);
  }
  return root;
}

/**
 * Build the v2 blind projection of a captured bundle.
 *
 * The bundle is the PARSED, VALIDATED content of the private capture: the
 * artifact bytes, the evidence, the thumbnails, the display PNGs, the seek
 * map, the review binding and the protocol.
 */
export function buildBlindProjectionV2(bundle) {
  const artifact = JSON.parse(bundle.artifact.toString("utf8"));
  return {
    schemaVersion: BLIND_PROJECTION_V2_SCHEMA,
    source: {
      order: String(bundle.source.order),
      bvid: String(bundle.source.bvid),
      taskId: String(bundle.source.taskId),
      taskRevision: Number(bundle.source.taskRevision),
      sourceIdentity: String(bundle.source.sourceIdentity)
    },
    review: {
      reviewBindingSha256: String(bundle.reviewBindingSha256),
      protocol: {
        version: String(bundle.protocol.version),
        rubricSha256: String(bundle.protocol.rubricSha256),
        promptSha256: String(bundle.protocol.promptSha256)
      }
    },
    evidence: (bundle.evidence ?? []).map((item) => ({
      evidenceId: item.evidenceId,
      kind: item.kind,
      timestampStartMs: item.timestampStartMs,
      timestampEndMs: item.timestampEndMs,
      contentSha256: item.contentSha256,
      text: item.text,
      thumbnailAvailable: Boolean(item.thumbnailAvailable)
    })),
    thumbnails: (bundle.thumbnails ?? []).map((item) => ({
      evidenceId: item.evidenceId,
      pngBase64: Buffer.from(item.bytes).toString("base64")
    })),
    displayPngs: (bundle.displayPngs ?? []).map((item) => ({
      frameId: item.frameId,
      pngBase64: Buffer.from(item.bytes).toString("base64")
    })),
    seekMap: bundle.seekMap ?? null,
    content: {
      brief: artifact.brief ?? null,
      claims: artifact.claims ?? [],
      chapters: artifact.chapters ?? [],
      regions: artifact.regions ?? [],
      quality: {
        status: artifact.quality?.status ?? null,
        failureCodes: artifact.quality?.failureCodes ?? []
      }
    }
  };
}

/**
 * The privacy defects of a v2 projection.
 *
 * The projection must not carry the Provider identity, the receipt text, a
 * secret, an absolute path or raw media.  The strings are validated
 * recursively without an arbitrary depth truncation.
 *
 * The image transport is NOT exempt by field name.  A value is omitted from
 * the text-pattern scans only when `imageProofs` proves, for that EXACT
 * container index and that EXACT value, that the string is a byte-verified,
 * bounded, decoded, metadata-safe PNG of the immutable production snapshot.
 * With no proof the scanner stays fully conservative: every string is scanned.
 */
// Without private receipt identities this is structural screening, not publication authority.
export function projectionPrivacyDefectsV2(projection, { receiptIdentities = [], imageProofs = [] } = {}) {
  const defects = [];
  const fail = (code, detail) => defects.push({ code, detail });
  const identityPatterns = receiptIdentities.map((identity) => new RegExp(
    `(^|[^a-z0-9_-])${identity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9_-])`, "i"
  ));
  const provenSlots = resolveProvenImageSlots(projection, imageProofs);

  // The walker carries the STRUCTURAL slot state, never a flattened path: a
  // string path could alias an authored own key that merely looks like
  // `displayPngs[0]`.  `container` is set only for the two own top-level
  // containers, `slot` marks a proven record and `image` its proven value.
  const pending = [{ value: projection, path: "$", container: null, slot: null }];
  const visited = new WeakSet();
  while (pending.length) {
    const { value, path, container, slot } = pending.pop();
    const provenImage = slot === "image";
    if (typeof value === "string" && !provenImage && identityPatterns.some((pattern) => pattern.test(value))) {
      fail("B6_BLIND_PROVIDER_LEAK", "the projection carries an identity from the private receipt");
    }
    if (typeof value === "string" && !provenImage
      && /data:(?:audio|video)\/[a-z0-9][a-z0-9.+-]*(?:;[^,\s]*)?,[^\s]+/i.test(value)) {
      fail(BLIND_PROJECTION_FAILURE.RAW_MEDIA, "the projection carries a raw audio/video data URI");
    }
    if (!value || typeof value !== "object" || visited.has(value)) continue;
    visited.add(value);
    if (Array.isArray(value)) {
      const indices = container === null ? null : provenSlots.get(container);
      value.forEach((item, index) => pending.push({ value: item, path: `${path}[${index}]`,
        container: null, slot: indices?.has(index) === true ? "slot" : null }));
    } else {
      for (const key of Object.keys(value)) {
        if (PROVIDER_IDENTITY_FIELDS.includes(key)) {
          fail("B6_BLIND_PROVIDER_LEAK", `the projection carries ${path}.${key}`);
        }
        pending.push({ value: value[key], path: `${path}.${key}`,
          container: path === "$" && BLIND_IMAGE_CONTAINERS.includes(key) ? key : null,
          slot: slot === "slot" && key === "pngBase64" ? "image" : null });
      }
    }
  }

  const binding = projection?.review?.reviewBindingSha256;
  if (typeof binding !== "string" || !/^[0-9a-f]{64}$/.test(binding)) {
    fail("B6_BLIND_RECEIPT_TEXT", "the projection has no irreversible review binding");
  }
  const protocol = projection?.review?.protocol;
  if (!protocol || typeof protocol?.rubricSha256 !== "string" || !/^[0-9a-f]{64}$/.test(protocol.rubricSha256)) {
    fail("B6_BLIND_RECEIPT_TEXT", "the projection carries no protocol");
  }

  for (const record of projection?.evidence ?? []) {
    const keys = Object.keys(record ?? {}).sort();
    const expected = [...BLIND_EVIDENCE_KEYS].sort();
    if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
      fail("B6_BLIND_SCHEMA_INVALID", "a blind evidence record has an unexpected key set");
    }
  }

  let serialized;
  try {
    serialized = JSON.stringify(projection);
  } catch {
    fail("B6_BLIND_SCHEMA_INVALID", "the projection cannot be serialized as JSON");
    return { ok: false, defects };
  }
  if (typeof serialized !== "string") {
    fail("B6_BLIND_SCHEMA_INVALID", "the projection is not a JSON document");
    return { ok: false, defects };
  }
  // The whole-document text scans run on a copy whose PROVEN image transport
  // values are replaced by a neutral token.  Everything else -- including a
  // proven value that also appears at an unproven position -- is scanned as is.
  const scanText = provenSlots.size > 0
    ? JSON.stringify(scanProjectionOf(projection, provenSlots))
    : serialized;
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(scanText)) {
      fail("B6_BLIND_SECRET_LEAK", `the projection carries a secret matching ${String(pattern)}`);
      break;
    }
  }
  const paths = detectAbsolutePaths(scanText);
  if (paths.length > 0) {
    fail("B6_BLIND_ABSOLUTE_PATH", `the projection carries ${paths.length} absolute path(s)`);
  }
  return { ok: defects.length === 0, defects };
}
