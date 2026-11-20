// The strict PNG reader of the GC-B6AE display acceptance.
//
// The acceptance side does not trust a PNG header: it decodes the image
// completely and recomputes the canonical RGB24 pixel hash.  A PNG whose
// header is valid but whose payload is not decodable is rejected.
//
// The reader is deliberately narrow, because the sealed product policy is
// narrow: an 8 bit truecolour image with IHDR, contiguous IDAT and IEND
// only.  A palette, an ancillary chunk, a trailing payload or a broken CRC
// is refused.

import zlib from "node:zlib";
import { createHash } from "node:crypto";

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** The decode bound of one image: neither axis may exceed it. */
const MAX_DIMENSION = 8192;

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value;
  }
  return table;
})();

export function crc32(buffer) {
  let crc = -1;
  for (const byte of buffer) {
    crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ -1) >>> 0;
}

export class PngReadError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function paethPredictor(left, above, upperLeft) {
  const estimate = left + above - upperLeft;
  const distanceLeft = Math.abs(estimate - left);
  const distanceAbove = Math.abs(estimate - above);
  const distanceUpperLeft = Math.abs(estimate - upperLeft);
  if (distanceLeft <= distanceAbove && distanceLeft <= distanceUpperLeft) return left;
  if (distanceAbove <= distanceUpperLeft) return above;
  return upperLeft;
}

/**
 * Decode a PNG completely.
 *
 * @returns {{width: number, height: number, rgb: Buffer}}
 */
export function decodePngRgb24(png) {
  if (!Buffer.isBuffer(png) || png.length < 8 + 12) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG is truncated");
  }
  if (!png.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG signature is wrong");
  }
  let offset = 8;
  let header = null;
  const idat = [];
  const chunkTypes = [];
  while (offset + 8 <= png.length) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString("ascii");
    const dataStart = offset + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > png.length) {
      throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "a PNG chunk is truncated");
    }
    const data = png.subarray(dataStart, dataEnd);
    const expected = png.readUInt32BE(dataEnd);
    if (crc32(png.subarray(offset + 4, dataEnd)) !== expected) {
      throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", `the CRC of the ${type} chunk is wrong`);
    }
    chunkTypes.push(type);
    if (type === "IHDR") {
      if (length !== 13) {
        throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the IHDR chunk is malformed");
      }
      if (header !== null) {
        throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG carries a second IHDR chunk");
      }
      header = {
        width: data.readUInt32BE(0),
        height: data.readUInt32BE(4),
        bitDepth: data.readUInt8(8),
        colorType: data.readUInt8(9),
        compression: data.readUInt8(10),
        filter: data.readUInt8(11),
        interlace: data.readUInt8(12)
      };
    } else if (type === "IDAT") {
      idat.push(data);
    } else if (type === "IEND") {
      if (length !== 0) {
        throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the IEND chunk carries a payload");
      }
      offset = dataEnd + 4;
      break;
    }
    offset = dataEnd + 4;
  }
  if (!header) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG has no header");
  }
  if (header.bitDepth !== 8 || header.colorType !== 2) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG is not an 8 bit truecolour image");
  }
  if (header.compression !== 0 || header.filter !== 0 || header.interlace !== 0) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG uses an unsupported encoding");
  }
  if (header.width <= 0 || header.height <= 0) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG has an empty dimension");
  }
  if (header.width > MAX_DIMENSION || header.height > MAX_DIMENSION) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG exceeds the decode bound");
  }
  const allowed = new Set(["IHDR", "IDAT", "IEND"]);
  for (const type of chunkTypes) {
    if (!allowed.has(type)) {
      throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", `the PNG carries an unexpected ${type} chunk`);
    }
  }
  if (chunkTypes[0] !== "IHDR" || chunkTypes.at(-1) !== "IEND" || !chunkTypes.includes("IDAT")) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG chunk order is wrong");
  }
  if (chunkTypes.filter((type) => type === "IHDR").length !== 1) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG repeats the IHDR chunk");
  }
  if (offset !== png.length) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG carries a trailing payload");
  }
  // The decompression is BOUNDED: a compression bomb is refused before it
  // can exhaust the memory of the reader.
  const expectedRaw = (header.width * 3 + 1) * header.height;
  let raw;
  try {
    raw = zlib.inflateSync(Buffer.concat(idat), { maxOutputLength: expectedRaw });
  } catch (error) {
    throw new PngReadError(
      "B6_BUNDLE_THUMBNAIL_INVALID",
      `the PNG payload does not decode within its bound: ${error.code ?? error.message}`
    );
  }
  const bytesPerPixel = 3;
  const stride = header.width * bytesPerPixel;
  if (raw.length !== (stride + 1) * header.height) {
    throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG payload does not match its size");
  }
  const out = Buffer.alloc(stride * header.height);
  let position = 0;
  for (let row = 0; row < header.height; row += 1) {
    const filterType = raw[position];
    position += 1;
    const rowStart = row * stride;
    const previousStart = rowStart - stride;
    for (let index = 0; index < stride; index += 1) {
      const value = raw[position + index];
      const left = index >= bytesPerPixel ? out[rowStart + index - bytesPerPixel] : 0;
      const above = row > 0 ? out[previousStart + index] : 0;
      const upperLeft = row > 0 && index >= bytesPerPixel ? out[previousStart + index - bytesPerPixel] : 0;
      let restored;
      if (filterType === 0) restored = value;
      else if (filterType === 1) restored = (value + left) & 0xff;
      else if (filterType === 2) restored = (value + above) & 0xff;
      else if (filterType === 3) restored = (value + ((left + above) >> 1)) & 0xff;
      else if (filterType === 4) restored = (value + paethPredictor(left, above, upperLeft)) & 0xff;
      else throw new PngReadError("B6_BUNDLE_THUMBNAIL_INVALID", "the PNG uses an unknown row filter");
      out[rowStart + index] = restored;
    }
    position += stride;
  }
  return { width: header.width, height: header.height, rgb: out };
}

/** The canonical RGB24 pixel hash of a PNG. */
export function pngPixelSha256(png) {
  const decoded = decodePngRgb24(png);
  return createHash("sha256").update(decoded.rgb).digest("hex");
}
