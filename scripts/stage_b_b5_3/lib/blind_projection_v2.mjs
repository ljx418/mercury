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

import { DISPLAY_SCHEMA_VERSIONS } from "./display_v2.mjs";
import { detectAbsolutePaths } from "./privacy.mjs";
import { SECRET_PATTERNS } from "./contracts.mjs";
import { BLIND_PROJECTION_FAILURE } from "./blind_projection.mjs";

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
 */
// Without private receipt identities this is structural screening, not publication authority.
export function projectionPrivacyDefectsV2(projection, { receiptIdentities = [] } = {}) {
  const defects = [];
  const fail = (code, detail) => defects.push({ code, detail });
  const identityPatterns = receiptIdentities.map((identity) => new RegExp(
    `(^|[^a-z0-9_-])${identity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9_-])`, "i"
  ));

  const pending = [{ value: projection, path: "$" }];
  const visited = new WeakSet();
  while (pending.length) {
    const { value, path } = pending.pop();
    const pngTransport = /^\$\.(?:thumbnails|displayPngs)\[\d+\]\.pngBase64$/.test(path);
    if (typeof value === "string" && !pngTransport && identityPatterns.some((pattern) => pattern.test(value))) {
      fail("B6_BLIND_PROVIDER_LEAK", "the projection carries an identity from the private receipt");
    }
    if (typeof value === "string" && /data:(?:audio|video)\/[a-z0-9][a-z0-9.+-]*(?:;[^,\s]*)?,[^\s]+/i.test(value)) {
      fail(BLIND_PROJECTION_FAILURE.RAW_MEDIA, "the projection carries a raw audio/video data URI");
    }
    if (!value || typeof value !== "object" || visited.has(value)) continue;
    visited.add(value);
    if (Array.isArray(value)) {
      value.forEach((item, index) => pending.push({ value: item, path: `${path}[${index}]` }));
    } else {
      for (const [key, item] of Object.entries(value)) {
        if (PROVIDER_IDENTITY_FIELDS.includes(key)) {
          fail("B6_BLIND_PROVIDER_LEAK", `the projection carries ${path}.${key}`);
        }
        pending.push({ value: item, path: `${path}.${key}` });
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
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(serialized)) {
      fail("B6_BLIND_SECRET_LEAK", `the projection carries a secret matching ${String(pattern)}`);
      break;
    }
  }
  const paths = detectAbsolutePaths(serialized);
  if (paths.length > 0) {
    fail("B6_BLIND_ABSOLUTE_PATH", `the projection carries ${paths.length} absolute path(s)`);
  }
  return { ok: defects.length === 0, defects };
}
