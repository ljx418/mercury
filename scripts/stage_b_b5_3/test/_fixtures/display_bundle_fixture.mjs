// Backward-compatible fixture exports backed by one complete authored capture.
import zlib from "node:zlib";
import { crc32 } from "../../lib/png_reader.mjs";
import { completeDisplayCaptureFixture } from "./complete_display_capture_fixture.mjs";
export { buildPng, preparedGateway, PROTOCOL } from "./complete_display_capture_fixture.mjs";

const baseline = completeDisplayCaptureFixture();
export const BINDING = baseline.manifest.binding;
export const EVIDENCE = baseline.evidence;
export const SEMANTIC_PROJECTION = baseline.semanticProjection;
export const DERIVATIVE = JSON.parse(baseline.derivativeBytes);

// Retained names for existing consumers; these are complete authored values,
// not the frozen package's schema-shape examples.
export function authoredDerivative() {
  return JSON.parse(completeDisplayCaptureFixture().derivativeBytes);
}

export function frozenSemanticProjection() {
  return completeDisplayCaptureFixture().semanticProjection;
}

export function captureInput(frames, overrides = {}) {
  return { ...completeDisplayCaptureFixture({ frames }), ...overrides };
}

export function buildManifest(frames, binding) {
  const manifest = completeDisplayCaptureFixture({ frames }).manifest;
  if (binding !== undefined) manifest.binding = binding;
  return manifest;
}

/**
 * A REAL, LARGE and DECODABLE PNG.
 *
 * The pixels are pseudo random, so the encoded image is INCOMPRESSIBLE and
 * the PNG really carries megabytes: a gradient would compress to a few
 * kilobytes and would never exercise the transport limits.  The image is a
 * legal RGB PNG with the legal ancillary chunks of the frozen policy.
 */
export function buildNoisePng(width, height, seed = 1) {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let state = seed >>> 0;
  for (let row = 0; row < height; row += 1) {
    const start = row * (width * 3 + 1);
    raw[start] = 0;
    for (let column = 0; column < width * 3; column += 1) {
      // A xorshift keeps the pixels pseudo random and reproducible.
      state ^= (state << 13) >>> 0;
      state ^= state >>> 17;
      state ^= (state << 5) >>> 0;
      raw[start + 1 + column] = state & 0xff;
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
    chunk("IDAT", zlib.deflateSync(raw, { level: 1 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}
