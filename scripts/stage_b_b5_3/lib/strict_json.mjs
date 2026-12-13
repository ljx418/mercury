// The strict source reader of the GC-B6AE acceptance family.
//
// The acceptance contract requires the RAW source tokens to be checked
// BEFORE anything normalises them: a duplicate key at any depth, a NaN or
// an Infinity, a negative zero, an unsafe integer, an overflowing exponent,
// a lone surrogate, an invalid UTF-8 sequence and a non canonical base64
// are refused at the reader boundary.
//
// A parser that first decodes the document into plain objects has already
// lost the evidence: the duplicate key and the negative zero are gone by
// the time a canonical writer sees the value.  This module therefore
// scans the raw text itself.

import { TextDecoder } from "node:util";

/** The canonical base64 alphabet; the pad bits live in its INDICES. */
const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/**
 * The scanner modes.
 *
 * STRICT is the frozen reader: every raw token is checked. VERSION_ENVELOPE
 * is the ledger family reader: it keeps its own legacy interpretation.
 * PUBLIC_METADATA is the public view reader: it keeps the strict UTF-8, the
 * complete syntax, the trailing byte, the escaped key duplicate and the
 * surrogate pair rules, but a NUMERIC token whose exact value is not usable
 * becomes the internal marker instead of refusing the whole document.
 */
const SCANNER_MODE = Object.freeze({
  STRICT: "strict",
  VERSION_ENVELOPE: "version_envelope",
  PUBLIC_METADATA: "public_metadata",
});

/** The deepest container nesting the public view reader accepts. */
const MAX_PUBLIC_DEPTH = 64;

/**
 * The internal marker of a numeric token whose value is not usable.
 *
 * The marker is NOT null and NOT a number: a field that holds it can never
 * pass a numeric identity assertion, and a field that is not consumed simply
 * ignores it. The marker never leaves the reader.
 */
export const UNAVAILABLE_NUMBER = Object.freeze({ unavailableNumber: true });

/** True only for the internal unavailable-number marker. */
export function isUnavailableNumber(value) {
  return value === UNAVAILABLE_NUMBER;
}

/** True when the mantissa of a numeric token is exactly zero. */
function zeroMantissa(token) {
  return !/[1-9]/.test(token.replace(/^[+-]/, "").split(/[eE]/)[0]);
}

/** The most significant decimal digits a usable numeric token may carry. */
const MAX_SIGNIFICANT_DIGITS = 32;

/**
 * The significant digits and the decimal exponent of a numeric token.
 *
 * The coefficient stays a STRING: the value is never expanded, so a token
 * with a long coefficient or a long exponent costs a bounded amount of work.
 */
function decimalParts(token) {
  const negative = token.startsWith("-");
  const body = negative || token.startsWith("+") ? token.slice(1) : token;
  const [mantissa, exponent] = body.split(/[eE]/);
  const [whole, fraction = ""] = mantissa.split(".");
  const digits = (whole + fraction).replace(/^0+/, "");
  let scale = (exponent ? Number(exponent) : 0) - fraction.length;
  // The trailing zeros are found by index and removed with ONE slice.
  let end = digits.length;
  while (end > 0 && digits.charCodeAt(end - 1) === 48) end -= 1;
  const trimmed = digits.slice(0, end);
  scale += digits.length - end;
  if (trimmed === "") return { negative, digits: "0", scale: 0 };
  return { negative, digits: trimmed, scale };
}

/**
 * True when the token denotes EXACTLY the value of the double.
 *
 * The token is compared with the SHORTEST DECIMAL SPELLING of the double it
 * rounds to, not with the exact binary double value. A token that carries
 * MORE precision than that spelling (a selected CID written as
 * 123.00000000000000000001, a page index written as 1.00000000000000000001)
 * is not the value it names, so the public reader never uses it.
 */
function decimalEquivalent(token, value) {
  const left = decimalParts(token);
  if (left.digits.length > MAX_SIGNIFICANT_DIGITS) return false;
  const right = decimalParts(String(value));
  return left.negative === right.negative && left.digits === right.digits && left.scale === right.scale;
}

export class StrictJsonError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const WHITESPACE = new Set([" ", "\t", "\n", "\r"]);
const MAX_SAFE = Number.MAX_SAFE_INTEGER;

/** Decode UTF-8 strictly; an invalid sequence is refused, never replaced. */
export function decodeStrictUtf8(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (error) {
    throw new StrictJsonError("invalid_utf8", "the document is not valid UTF-8");
  }
}

class Scanner {
  constructor(text, mode = SCANNER_MODE.STRICT) {
    this.text = text;
    this.index = 0;
    this.mode = mode;
    this.versionEnvelope = mode === SCANNER_MODE.VERSION_ENVELOPE;
    this.publicMetadata = mode === SCANNER_MODE.PUBLIC_METADATA;
    this.depth = 0;
    this.rootIndex = text.search(/\S/);
    this.schemaVersions = [];
  }

  fail(code, message) {
    throw new StrictJsonError(code, `${message} at ${this.index}`);
  }

  skipWhitespace() {
    while (this.index < this.text.length && WHITESPACE.has(this.text[this.index])) {
      this.index += 1;
    }
  }

  peek() {
    return this.text[this.index];
  }

  expect(character) {
    if (this.text[this.index] !== character) {
      this.fail("invalid_json", `expected ${character}`);
    }
    this.index += 1;
  }

  enterContainer() {
    if (this.publicMetadata && this.depth >= MAX_PUBLIC_DEPTH) {
      this.fail("depth_exceeded", "the document is too deeply nested");
    }
    this.depth += 1;
  }

  leaveContainer() {
    this.depth -= 1;
  }

  parseValue() {
    this.skipWhitespace();
    const character = this.peek();
    if (character === "{") return this.parseObject();
    if (character === "[") return this.parseArray();
    if (character === '"') return this.parseString();
    if (character === "N") this.fail("non_finite", "NaN is refused");
    if (character === "I") this.fail("non_finite", "Infinity is refused");
    if (character === "t") return this.parseLiteral("true", true);
    if (character === "f") return this.parseLiteral("false", false);
    if (character === "n") return this.parseLiteral("null", null);
    if (character === "-" || (character >= "0" && character <= "9")) return this.parseNumber();
    this.fail("invalid_json", "unexpected token");
    return null;
  }

  parseLiteral(token, value) {
    if (this.text.slice(this.index, this.index + token.length) !== token) {
      this.fail("invalid_json", "unexpected literal");
    }
    this.index += token.length;
    return value;
  }

  parseObject() {
    this.enterContainer();
    const root = this.index === this.rootIndex;
    this.expect("{");
    const result = {};
    const seen = new Set();
    this.skipWhitespace();
    if (this.peek() === "}") {
      this.index += 1;
      this.leaveContainer();
      return result;
    }
    while (true) {
      this.skipWhitespace();
      if (this.peek() !== '"') this.fail("invalid_json", "an object key must be a string");
      const key = this.parseString();
      if (seen.has(key) && !this.versionEnvelope) this.fail("duplicate_key", `the key ${key} is duplicated`);
      seen.add(key);
      this.skipWhitespace();
      this.expect(":");
      const value = this.parseValue();
      if (this.versionEnvelope && root && key === "schemaVersion") this.schemaVersions.push(value);
      // The key is an OWN property: "__proto__" is a schema visible key and
      // it never alters the prototype of the parsed object.
      Object.defineProperty(result, key, {
        value,
        enumerable: true,
        writable: true,
        configurable: true
      });
      this.skipWhitespace();
      const character = this.peek();
      if (character === ",") {
        this.index += 1;
        continue;
      }
      if (character === "}") {
        this.index += 1;
        this.leaveContainer();
        return result;
      }
      this.fail("invalid_json", "expected , or }");
    }
  }

  parseArray() {
    this.enterContainer();
    this.expect("[");
    const result = [];
    this.skipWhitespace();
    if (this.peek() === "]") {
      this.index += 1;
      this.leaveContainer();
      return result;
    }
    while (true) {
      result.push(this.parseValue());
      this.skipWhitespace();
      const character = this.peek();
      if (character === ",") {
        this.index += 1;
        continue;
      }
      if (character === "]") {
        this.index += 1;
        this.leaveContainer();
        return result;
      }
      this.fail("invalid_json", "expected , or ]");
    }
  }

  parseString() {
    this.expect('"');
    let value = "";
    while (true) {
      if (this.index >= this.text.length) this.fail("invalid_json", "an unterminated string");
      const character = this.text[this.index];
      if (character === '"') {
        this.index += 1;
        return value;
      }
      if (character === "\\") {
        this.index += 1;
        const escape = this.text[this.index];
        this.index += 1;
        if (escape === '"') { value += '"'; continue; }
        if (escape === "\\") { value += "\\"; continue; }
        if (escape === "/") { value += "/"; continue; }
        if (escape === "b") { value += "\b"; continue; }
        if (escape === "f") { value += "\f"; continue; }
        if (escape === "n") { value += "\n"; continue; }
        if (escape === "r") { value += "\r"; continue; }
        if (escape === "t") { value += "\t"; continue; }
        if (escape === "u") {
          const code = this.readHex4();
          if (this.versionEnvelope) {
            value += String.fromCharCode(code);
            continue;
          }
          if (code >= 0xd800 && code <= 0xdbff) {
            // A high surrogate MUST be followed by its low surrogate.
            if (this.text[this.index] !== "\\" || this.text[this.index + 1] !== "u") {
              this.fail("lone_surrogate", "a high surrogate is not followed by a low surrogate");
            }
            this.index += 2;
            const low = this.readHex4();
            if (low < 0xdc00 || low > 0xdfff) {
              this.fail("lone_surrogate", "a high surrogate is not followed by a low surrogate");
            }
            value += String.fromCharCode(code, low);
            continue;
          }
          if (code >= 0xdc00 && code <= 0xdfff) {
            this.fail("lone_surrogate", "a low surrogate is alone");
          }
          value += String.fromCharCode(code);
          continue;
        }
        this.fail("invalid_json", "an unknown escape");
      }
      const code = character.charCodeAt(0);
      if (code < 0x20) this.fail("invalid_json", "a control character is not escaped");
      value += character;
      this.index += 1;
    }
  }

  readHex4() {
    const token = this.text.slice(this.index, this.index + 4);
    if (!/^[0-9a-fA-F]{4}$/.test(token)) this.fail("invalid_json", "an invalid unicode escape");
    this.index += 4;
    return parseInt(token, 16);
  }

  parseNumber() {
    const start = this.index;
    if (this.peek() === "-") this.index += 1;
    if (this.peek() === "0") {
      this.index += 1;
      if (/[0-9]/.test(this.peek() ?? "")) this.fail("invalid_json", "a number has a leading zero");
    } else if (/[1-9]/.test(this.peek() ?? "")) {
      while (/[0-9]/.test(this.peek() ?? "")) this.index += 1;
    } else {
      this.fail("invalid_json", "a number is expected");
    }
    let isInteger = true;
    if (this.peek() === ".") {
      isInteger = false;
      this.index += 1;
      if (!/[0-9]/.test(this.peek() ?? "")) this.fail("invalid_json", "a fraction has no digit");
      while (/[0-9]/.test(this.peek() ?? "")) this.index += 1;
    }
    if (this.peek() === "e" || this.peek() === "E") {
      isInteger = false;
      this.index += 1;
      if (this.peek() === "+" || this.peek() === "-") this.index += 1;
      if (!/[0-9]/.test(this.peek() ?? "")) this.fail("invalid_json", "an exponent has no digit");
      while (/[0-9]/.test(this.peek() ?? "")) this.index += 1;
    }
    const token = this.text.slice(start, this.index);
    const value = Number(token);
    if (this.versionEnvelope) return value;
    if (this.publicMetadata) {
      // The public view reader does not round: a numeric token whose exact
      // value cannot be used becomes the internal marker, never a wrong
      // number and never a null.
      if (!Number.isFinite(value) || Object.is(value, -0) || Math.abs(value) > MAX_SAFE
          || (value === 0 && !zeroMantissa(token))) return UNAVAILABLE_NUMBER;
      if (!decimalEquivalent(token, value)) return UNAVAILABLE_NUMBER;
      return value;
    }
    if (!Number.isFinite(value)) this.fail("non_finite", "the number is not finite");
    // EVERY negative zero form is refused: "-0", "-0.0", "-0e0" and their
    // equivalents all carry a sign that the canonical form forbids.
    if (Object.is(value, -0)) {
      this.fail("negative_zero", "a negative zero is refused");
    }
    if (Math.abs(value) > MAX_SAFE) {
      this.fail("unsafe_integer", "the number is outside the safe range");
    }
    return value;
  }
}

/**
 * Parse a document from its RAW bytes with the strict token rules.
 *
 * The returned value is the parsed document; the caller still has to
 * validate it against the schema.  The reader never repairs a value.
 */
/**
 * The canonical byte length of a value, WITHOUT materialising it.
 *
 * The transport measures the payload BEFORE it is serialized: the length is
 * the sum of the parts, so an over sized document is refused instead of
 * being allocated.
 */
export function canonicalByteLength(value) {
  if (value === null) return 4;
  if (typeof value === "string") return Buffer.byteLength(JSON.stringify(value), "utf8");
  if (typeof value === "boolean") return value ? 4 : 5;
  if (typeof value === "number") return Buffer.byteLength(String(value), "utf8");
  if (Array.isArray(value)) {
    let total = 2;
    value.forEach((item, index) => {
      if (index > 0) total += 1;
      total += canonicalByteLength(item);
    });
    return total;
  }
  const entries = Object.entries(value).filter(([, item]) => item !== undefined);
  let total = 2;
  entries.forEach(([key, item], index) => {
    if (index > 0) total += 1;
    total += Buffer.byteLength(JSON.stringify(key), "utf8") + 1 + canonicalByteLength(item);
  });
  return total;
}

export function parseStrictJson(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes), "utf8");
  const text = decodeStrictUtf8(buffer);
  const scanner = new Scanner(text);
  const value = scanner.parseValue();
  scanner.skipWhitespace();
  if (scanner.index !== text.length) {
    scanner.fail("invalid_json", "there is trailing content");
  }
  return value;
}

/**
 * Parse a document from its RAW bytes with the public metadata rules.
 *
 * The strict UTF-8, the complete syntax, the trailing byte, the escaped key
 * duplicate and the surrogate pair rules are UNCHANGED. The only difference
 * is a numeric token whose exact value is not usable: it becomes the
 * UNAVAILABLE_NUMBER marker instead of refusing the whole document, and the
 * nesting depth is bounded. A consumed identity field that holds the marker
 * is refused by the caller.
 */
export function parsePublicMetadataJson(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes), "utf8");
  const text = decodeStrictUtf8(buffer);
  const scanner = new Scanner(text, SCANNER_MODE.PUBLIC_METADATA);
  const value = scanner.parseValue();
  scanner.skipWhitespace();
  if (scanner.index !== text.length) {
    scanner.fail("invalid_json", "there is trailing content");
  }
  return value;
}

/**
 * Inspect every decoded top-level version before selecting a ledger family.
 * Legacy JSON values (including finite unsafe integers and -0) retain their
 * old interpretation. This envelope is not new-family validation: callers
 * must strictly reparse the ORIGINAL bytes when any version names that family.
 */
export function parseVersionEnvelope(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes), "utf8");
  const scanner = new Scanner(buffer.toString("utf8"), SCANNER_MODE.VERSION_ENVELOPE);
  const value = scanner.parseValue();
  scanner.skipWhitespace();
  if (scanner.index !== scanner.text.length) scanner.fail("invalid_json", "there is trailing content");
  return { value, schemaVersions: scanner.schemaVersions };
}

/**
 * Assert that a base64 value is CANONICAL.
 *
 * The alphabet, the padding and the unused pad bits are checked: a base64
 * string whose pad bits are not zero decodes to the same bytes with a
 * different spelling, and the frozen contract refuses that.
 */
export function assertCanonicalBase64(value, label = "the base64 value") {
  if (typeof value !== "string") {
    throw new StrictJsonError("invalid_base64", `${label} is not a string`);
  }
  if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new StrictJsonError("invalid_base64", `${label} is not canonical base64`);
  }
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  if (padding === 1) {
    // The unused pad bits live in the LOW bits of the last DATA character.
    const index = BASE64_ALPHABET.indexOf(value[value.length - 2]);
    if (index < 0 || (index & 0x03) !== 0) {
      throw new StrictJsonError("invalid_base64", `${label} has non zero pad bits`);
    }
  } else if (padding === 2) {
    const index = BASE64_ALPHABET.indexOf(value[value.length - 3]);
    if (index < 0 || (index & 0x0f) !== 0) {
      throw new StrictJsonError("invalid_base64", `${label} has non zero pad bits`);
    }
  }
  const decoded = Buffer.from(value, "base64");
  if (decoded.toString("base64") !== value) {
    throw new StrictJsonError("invalid_base64", `${label} is not the canonical spelling`);
  }
  return decoded;
}
