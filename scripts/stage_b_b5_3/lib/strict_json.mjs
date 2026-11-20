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
  constructor(text, versionEnvelope = false) {
    this.text = text;
    this.index = 0;
    this.versionEnvelope = versionEnvelope;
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
    const root = this.index === this.rootIndex;
    this.expect("{");
    const result = {};
    const seen = new Set();
    this.skipWhitespace();
    if (this.peek() === "}") {
      this.index += 1;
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
        return result;
      }
      this.fail("invalid_json", "expected , or }");
    }
  }

  parseArray() {
    this.expect("[");
    const result = [];
    this.skipWhitespace();
    if (this.peek() === "]") {
      this.index += 1;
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
 * Inspect every decoded top-level version before selecting a ledger family.
 * Legacy JSON values (including finite unsafe integers and -0) retain their
 * old interpretation. This envelope is not new-family validation: callers
 * must strictly reparse the ORIGINAL bytes when any version names that family.
 */
export function parseVersionEnvelope(bytes) {
  const buffer = Buffer.isBuffer(bytes) ? bytes : Buffer.from(String(bytes), "utf8");
  const scanner = new Scanner(buffer.toString("utf8"), true);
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
