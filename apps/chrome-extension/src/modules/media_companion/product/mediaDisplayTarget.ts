/**
 * GC-B6AE: the exact rational time and the seek target digest.
 *
 * The Rational is converted to a double only at the final player boundary.
 * The conversion is checked against the chapter window, so a rounded value
 * can never leave the chapter it belongs to.
 *
 * The target digest follows the single product rule:
 *
 *   SHA256(UTF8('navia-display-seek-target/v1\n') || canonical({binding,
 *   displayGenerationId, manifestSha256, chapterId, frameId, seekTarget}))
 *
 * The canonical form is the frozen one: sorted keys, no whitespace, UTF-8.
 */

export type MediaDisplayRational = { numerator: string; denominator: string };

export type MediaDisplayBinding = {
  taskId: string;
  taskRevision: number;
  sourceIdentity: string;
  sourceBindingId: string;
  sourceMediaSha256: string;
  dependencyGeneration: string;
  semanticGenerationId: string;
  evidenceCatalogSha256: string;
  derivativeSha256: string;
  providerReceiptSha256: string;
  authorityEpoch: number;
};

export type MediaDisplayChapter = {
  chapterId: string;
  order: number;
  startMs: number;
  endMs: number;
  evidenceIds: string[];
  frameId: string;
  seekTarget: MediaDisplayRational;
};

export type MediaDisplayFrame = {
  frameId: string;
  sourceEvidenceId: string | null;
  requestedTarget: MediaDisplayRational;
  streamIndex: number;
  decodedPts: string;
  decodeOrdinal: number;
  timeBase: MediaDisplayRational;
  timelineTime: MediaDisplayRational;
  pngSha256: string;
  pixelSha256: string;
  byteLength: number;
  widthPx: number;
  heightPx: number;
  pixelTransformId: string;
};

export type MediaDisplayManifest = {
  schemaVersion: "navia-display-manifest/v1";
  binding: MediaDisplayBinding;
  policyId: "chapter-display-local-v1";
  decoderIdentitySha256: string;
  timelineMapping: {
    kind: "affine-v1";
    streamIndex: number;
    origin: MediaDisplayRational;
    sectionOffset: MediaDisplayRational;
    sourceDuration: MediaDisplayRational;
    mappingReceiptSha256: string;
  };
  chapters: MediaDisplayChapter[];
  frames: MediaDisplayFrame[];
};

export const DISPLAY_TARGET_DOMAIN = "navia-display-seek-target/v1\n";

/** Parse a canonical decimal integer string into a BigInt. */
export function parseCanonicalInteger(value: string): bigint {
  if (!/^(?:0|-?[1-9][0-9]*)$/.test(value)) {
    throw new Error("V3_MEDIA_DISPLAY_TARGET_INVALID");
  }
  return BigInt(value);
}

/** The exact rational value of a contract rational, as a BigInt numerator over a BigInt denominator. */
export function rationalParts(value: MediaDisplayRational): { numerator: bigint; denominator: bigint } {
  const numerator = parseCanonicalInteger(value.numerator);
  const denominator = parseCanonicalInteger(value.denominator);
  if (denominator <= 0n) throw new Error("V3_MEDIA_DISPLAY_TARGET_INVALID");
  return { numerator, denominator };
}

/**
 * Convert a rational to seconds.
 *
 * The conversion is exact rational arithmetic; the returned double is only
 * the final player boundary value.  `roundedMs` is the millisecond value the
 * player would land on.
 */
export function rationalToSeconds(value: MediaDisplayRational): { seconds: number; roundedMs: number } {
  const { numerator, denominator } = rationalParts(value);
  const seconds = Number(numerator) / Number(denominator);
  if (!Number.isFinite(seconds)) throw new Error("V3_MEDIA_DISPLAY_TARGET_INVALID");
  const scaled = (numerator * 1000n) / denominator;
  return { seconds, roundedMs: Number(scaled) };
}

/**
 * Check that the converted target still belongs to its chapter window.
 *
 * The window is half open: `startMs <= target < endMs`.
 */
export function targetInsideChapter(
  target: MediaDisplayRational,
  chapter: { startMs: number; endMs: number }
): boolean {
  const { numerator, denominator } = rationalParts(target);
  const start = BigInt(chapter.startMs) * denominator;
  const middle = 1000n * numerator;
  const end = BigInt(chapter.endMs) * denominator;
  return start <= middle && middle < end;
}

/**
 * Check the window with the value that is ACTUALLY SENT to the player.
 *
 * The exact rational may still belong to the window while the double that
 * the player receives rounds out of it.  Both checks are required: the
 * exact rational proves the intent, the sent double proves the effect.
 */
export function targetInsideChapterAsSent(
  target: MediaDisplayRational,
  chapter: { startMs: number; endMs: number }
): boolean {
  if (!targetInsideChapter(target, chapter)) return false;
  const { numerator, denominator } = rationalParts(target);
  const seconds = Number(numerator) / Number(denominator);
  if (!Number.isFinite(seconds)) return false;
  // Compare the actual IEEE-754 value exactly. Rounding milliseconds (or the
  // chapter boundary to seconds) can move an otherwise legal sub-ms target.
  const bytes = new DataView(new ArrayBuffer(8));
  bytes.setFloat64(0, seconds);
  const bits = bytes.getBigUint64(0);
  const exponent = Number((bits >> 52n) & 0x7ffn);
  const significand = (bits & ((1n << 52n) - 1n)) + (exponent === 0 ? 0n : 1n << 52n);
  const shift = (exponent === 0 ? -1022 : exponent - 1023) - 52;
  const sentNumerator = (bits >> 63n ? -1n : 1n) * significand
    * (shift >= 0 ? 1n << BigInt(shift) : 1n);
  const sentDenominator = shift < 0 ? 1n << BigInt(-shift) : 1n;
  return BigInt(chapter.startMs) * sentDenominator <= 1000n * sentNumerator
    && 1000n * sentNumerator < BigInt(chapter.endMs) * sentDenominator;
}

/** The canonical JSON encoding used by the target digest. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${canonicalJson(item)}`).join(",")}}`;
}

/** The exact preimage of the seek target digest. */
export function displaySeekTargetPreimage(input: {
  binding: MediaDisplayBinding;
  displayGenerationId: string;
  manifestSha256: string;
  chapterId: string;
  frameId: string;
  seekTarget: MediaDisplayRational;
}): string {
  const payload = {
    binding: input.binding,
    displayGenerationId: input.displayGenerationId,
    manifestSha256: input.manifestSha256,
    chapterId: input.chapterId,
    frameId: input.frameId,
    seekTarget: input.seekTarget,
  };
  return `${DISPLAY_TARGET_DOMAIN}${canonicalJson(payload)}`;
}

/** The seek target digest of one chapter frame. */
export async function displaySeekTargetSha256(input: {
  binding: MediaDisplayBinding;
  displayGenerationId: string;
  manifestSha256: string;
  chapterId: string;
  frameId: string;
  seekTarget: MediaDisplayRational;
}): Promise<string> {
  const preimage = displaySeekTargetPreimage(input);
  const bytes = new TextEncoder().encode(preimage);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The identity of ONE display seek.
 *
 * It is the exact preimage of the frozen target digest: the binding, the
 * generation, the manifest digest, the chapter, the frame and the target.
 */
export type MediaDisplaySeekIdentity = {
  binding: MediaDisplayBinding;
  displayGenerationId: string;
  manifestSha256: string;
  chapterId: string;
  frameId: string;
};
