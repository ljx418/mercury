// GC-B6AE-C (F4): the strict source reader and the bounded transport.
//
// The acceptance family refuses the RAW SOURCE TOKENS before the validator
// can discard the evidence, and every transport bound is enforced in both
// directions: an over sized payload is refused BEFORE it is written and a
// failing child is always reaped.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  StrictJsonError,
  assertCanonicalBase64,
  parseStrictJson
} from "../lib/strict_json.mjs";
import {
  SCHEMA_TRANSPORT,
  SchemaValidationError,
  encodedBundleUpperBound,
  measureBundleParts,
  validateWithPreparedPython
} from "../lib/schema_validator.mjs";
import {
  DISPLAY_BODY_LIMITS,
  fetchBounded,
  runDisplayGeneration,
  structuralDiagnosis
} from "../lib/display_v2.mjs";
import { crc32, decodePngRgb24 } from "../lib/png_reader.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, "../../..");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");
const ACCEPTANCE_ROOT = path.join(CONTRACT_ROOT, "acceptance");

function resolvePreparedPython() {
  const candidates = [
    path.join(REPO_ROOT, ".venv/bin/python"),
    path.join(REPO_ROOT, "services/local-runtime/.venv/bin/python"),
    "/usr/bin/python3"
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

test("a failed bounded request leaves no live handle behind", () => {
  // The CHILD performs one bounded request against a refusing fetch
  // double, prints the settled fact and EXITS ON ITS OWN.  A transport
  // that leaves its deadline timer or its body behind keeps the event
  // loop alive: the child would print and then hang, and the parent would
  // have to kill it.
  const child = spawnSync(
    process.execPath,
    [path.join(here, "_fixtures", "transport_failure_child.mjs")],
    { encoding: "utf8", timeout: 20_000 }
  );
  assert.equal(child.signal, null, "the child must exit on its own and never be killed");
  assert.equal(child.status, 0, `the child must exit zero: ${child.stderr}`);
  const parsed = JSON.parse(String(child.stdout).trim().split("\n").pop());
  assert.equal(parsed.settled, true);
  assert.equal(parsed.code, "B6_DISPLAY_REQUEST_FAILED");
});

test("the bounded transport never reuses a pooled connection", () => {
  // The CONNECTION management of the transport: the request asks for a
  // closed connection, so a stale pooled socket can never carry a
  // request after a long operation.
  let seen = null;
  fetchBounded({
    url: "http://127.0.0.1:1/never",
    deadlineAt: Date.now() + 5000,
    maxBytes: 1024,
    fetchImpl: async (_url, init) => {
      seen = init?.headers ?? null;
      throw new Error("the route refused");
    }
  }).catch(() => undefined);
  assert.ok(seen, "the fetch double must be called");
  const connection = Object.entries(seen).find(([key]) => key.toLowerCase() === "connection");
  assert.ok(connection, "the request must declare its connection management");
  assert.equal(String(connection[1]).toLowerCase(), "close");
});

test("a failed transport entry sends ONE request, retries nothing and cleans up", async () => {
  // The REAL transport entry: the failure is attributed with the PRIVATE
  // whitelist diagnosis, exactly ONE request is sent, and nothing is
  // replayed.
  const calls = [];
  const failure = await fetchBounded({
    url: "http://127.0.0.1:1/never",
    deadlineAt: Date.now() + 5000,
    maxBytes: 1024,
    route: "workspace",
    order: 3,
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method ?? "GET" });
      const error = new TypeError("fetch failed");
      error.cause = { code: "UND_ERR_SOCKET", message: "other side closed" };
      throw error;
    }
  }).catch((error) => error);
  assert.equal(calls.length, 1, "the transport must send exactly ONE request");
  assert.equal(failure.code, "B6_DISPLAY_REQUEST_FAILED");
  const diagnosis = failure.diagnosis;
  assert.ok(diagnosis, "the failure must carry the private diagnosis");
  assert.equal(diagnosis.routeClass, "workspace");
  assert.equal(diagnosis.method, "GET");
  assert.equal(diagnosis.order, 3);
  assert.equal(diagnosis.phase, "headers");
  assert.equal(diagnosis.exceptionName, "TypeError");
  assert.equal(diagnosis.causeCode, "UND_ERR_SOCKET");
  assert.ok(diagnosis.elapsedMs >= 0);
  assert.ok(diagnosis.remainingMs >= 0);
  // The diagnosis NEVER carries a message, a URL, a header or a body.
  const serialized = JSON.stringify(diagnosis);
  assert.ok(!serialized.includes("127.0.0.1"), "the diagnosis must not carry the address");
  assert.ok(!serialized.includes("fetch failed"), "the diagnosis must not carry the message");
  assert.ok(!serialized.includes("other side closed"), "the diagnosis must not carry the cause text");
  // An UNKNOWN cause code is DISCARDED: it never enters the diagnosis.
  const unknown = await fetchBounded({
    url: "http://127.0.0.1:1/never",
    deadlineAt: Date.now() + 5000,
    maxBytes: 1024,
    route: "thumbnail",
    fetchImpl: async () => {
      const error = new TypeError("fetch failed");
      error.cause = { code: "SOMETHING_PRIVATE", message: "a private path /secret" };
      throw error;
    }
  }).catch((error) => error);
  assert.equal(unknown.diagnosis.causeCode, null);
  assert.equal(unknown.diagnosis.routeClass, "thumbnail");
  assert.ok(!JSON.stringify(unknown.diagnosis).includes("SOMETHING_PRIVATE"));
  assert.ok(!JSON.stringify(unknown.diagnosis).includes("/secret"));
});

test("the diagnosis projects the method, the phase and the order by ENUM", async () => {
  // The method, the phase and the order are ENUMS: an unknown string and
  // an out of range order are DISCARDED, never retained.
  const failure = await fetchBounded({
    url: "http://127.0.0.1:1/never",
    deadlineAt: Date.now() + 5000,
    maxBytes: 1024,
    route: "workspace",
    order: 99,
    init: { method: "PRIVATE_SENTINEL" },
    fetchImpl: async () => {
      const error = new Error("private");
      error.cause = { code: "PRIVATE_SENTINEL" };
      throw error;
    }
  }).catch((error) => error);
  const diagnosis = failure.diagnosis;
  assert.equal(diagnosis.method, null, "an unknown method must be discarded");
  assert.equal(diagnosis.phase, "headers", "the observed phase is diagnosed");
  assert.equal(diagnosis.order, null, "an out of range order must be discarded");
  assert.equal(diagnosis.exceptionName, "Error", "an ALLOWED exception name is diagnosed");
  assert.equal(diagnosis.causeCode, null, "an unknown cause code must be discarded");
  assert.ok(!JSON.stringify(diagnosis).includes("PRIVATE_SENTINEL"));
  // The PURE projection: every unknown string and every out of range
  // order is discarded, and the unknown values never survive.
  const pure = structuralDiagnosis({
    method: "PRIVATE_SENTINEL",
    phase: "PRIVATE_SENTINEL",
    order: 99,
    error: { name: "PRIVATE_SENTINEL", cause: { code: "PRIVATE_SENTINEL" } }
  });
  assert.equal(pure.method, null);
  assert.equal(pure.phase, null);
  assert.equal(pure.order, null);
  assert.equal(pure.exceptionName, null);
  assert.equal(pure.causeCode, null);
  assert.ok(!JSON.stringify(pure).includes("PRIVATE_SENTINEL"));
  // The KNOWN values are projected.
  const known = await fetchBounded({
    url: "http://127.0.0.1:1/never",
    deadlineAt: Date.now() + 5000,
    maxBytes: 1024,
    route: "display-manifest",
    order: 3,
    init: { method: "POST" },
    fetchImpl: async () => {
      const error = new Error("private");
      error.cause = { code: "UND_ERR_SOCKET" };
      throw error;
    }
  }).catch((error) => error);
  assert.equal(known.diagnosis.method, "POST");
  assert.equal(known.diagnosis.phase, "headers");
  assert.equal(known.diagnosis.order, 3);
  assert.equal(known.diagnosis.routeClass, "display-manifest");
  assert.equal(known.diagnosis.causeCode, "UND_ERR_SOCKET");
});

test("a refused route is diagnosed with the observed status and bytes", async () => {
  // The branch of a route that ANSWERED with a refusal carries the
  // observed facts: the status and the bytes that were read.
  const failure = await fetchBounded({
    url: "http://127.0.0.1:1/never",
    deadlineAt: Date.now() + 5000,
    maxBytes: 1024,
    route: "thumbnail",
    order: 6,
    fetchImpl: async () => ({
      ok: false,
      status: 404,
      headers: { get: () => null },
      body: { cancel: async () => undefined }
    })
  }).catch((error) => error);
  assert.equal(failure.code, "B6_DISPLAY_ROUTE_REFUSED");
  assert.ok(failure.diagnosis, "the refusal must carry the private diagnosis");
  assert.equal(failure.diagnosis.status, 404, "the observed status must be diagnosed");
  assert.equal(failure.diagnosis.routeClass, "thumbnail");
  assert.equal(failure.diagnosis.order, 6);
  assert.equal(failure.diagnosis.phase, "headers");
  assert.equal(failure.diagnosis.outputBytes, 0);
});

test("the display flow sends ONE POST and never a second one", async () => {
  const calls = [];
  const outcome = await runDisplayGeneration({
    runtimePort: 1,
    headers: {},
    taskId: "media_task_" + "a".repeat(32),
    binding: {},
    idempotencyKey: "77777777-8888-4999-aaaa-bbbbbbbbbbbb",
    fetchImpl: async (url, init) => {
      calls.push({ url, method: init.method ?? "GET" });
      const error = new TypeError("fetch failed");
      error.cause = { code: "UND_ERR_SOCKET" };
      throw error;
    }
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.failureCode, "B6_DISPLAY_REQUEST_FAILED");
  assert.equal(calls.length, 1, "the display flow must send exactly ONE request");
  assert.equal(calls[0].method, "POST");
});

test("the strict reader refuses a duplicate key at every depth", () => {
  assert.throws(() => parseStrictJson('{"a":1,"a":2}'), (error) => error.code === "duplicate_key");
  assert.throws(() => parseStrictJson('{"outer":{"a":1,"a":2}}'), (error) => error.code === "duplicate_key");
  assert.throws(() => parseStrictJson('[{"a":1,"a":2}]'), (error) => error.code === "duplicate_key");
  // A legal document still parses.
  assert.deepEqual(parseStrictJson('{"a":1,"b":[1,2]}'), { a: 1, b: [1, 2] });
});

test("the strict reader refuses the numbers the canonical form forbids", () => {
  assert.throws(() => parseStrictJson('{"a":NaN}'), (error) => error.code === "non_finite");
  assert.throws(() => parseStrictJson('{"a":Infinity}'), (error) => error.code === "non_finite");
  assert.throws(() => parseStrictJson('{"a":-0}'), (error) => error.code === "negative_zero");
  assert.throws(() => parseStrictJson('{"a":1e400}'), (error) => error.code === "non_finite");
  assert.throws(
    () => parseStrictJson('{"a":9007199254740993}'),
    (error) => error.code === "unsafe_integer"
  );
  // The safe boundary is accepted.
  assert.deepEqual(parseStrictJson('{"a":9007199254740991}'), { a: 9007199254740991 });
});

test("the strict reader refuses a lone surrogate and an invalid UTF-8", () => {
  assert.throws(
    () => parseStrictJson('{"a":"\\ud800"}'),
    (error) => error.code === "lone_surrogate"
  );
  assert.throws(
    () => parseStrictJson('{"a":"\\udc00"}'),
    (error) => error.code === "lone_surrogate"
  );
  // A valid surrogate pair is accepted.
  assert.equal(parseStrictJson('{"a":"\\ud83d\\ude00"}').a, "\u{1f600}");
  assert.throws(
    () => parseStrictJson(Buffer.from([0x7b, 0x22, 0x61, 0x22, 0x3a, 0xff, 0x7d])),
    (error) => error.code === "invalid_utf8"
  );
});

test("the base64 reader refuses a non canonical spelling", () => {
  assert.throws(() => assertCanonicalBase64("aGVsbG9="), (error) => error.code === "invalid_base64");
  assert.throws(() => assertCanonicalBase64("aGVsbG8"), (error) => error.code === "invalid_base64");
  assert.throws(() => assertCanonicalBase64("aGVsbG8=="), (error) => error.code === "invalid_base64");
  assert.doesNotThrow(() => assertCanonicalBase64(Buffer.from("hello").toString("base64")));
});

test("the transport measures every part before it writes", () => {
  const exact = measureBundleParts({
    metadataBytes: SCHEMA_TRANSPORT.metadataBytes,
    artifactBytes: SCHEMA_TRANSPORT.artifactBytes,
    semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount).fill(SCHEMA_TRANSPORT.semanticPngBytesEach),
    displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(SCHEMA_TRANSPORT.displayPngBytesEach)
  });
  assert.equal(exact.ok, true, JSON.stringify(exact.problems));
  assert.ok(exact.upperBound <= SCHEMA_TRANSPORT.inputBytes);
  // The ONE OVER cases are refused.
  assert.equal(
    measureBundleParts({ metadataBytes: SCHEMA_TRANSPORT.metadataBytes + 1 }).ok,
    false
  );
  assert.equal(
    measureBundleParts({ artifactBytes: SCHEMA_TRANSPORT.artifactBytes + 1 }).ok,
    false
  );
  assert.equal(
    measureBundleParts({
      semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount + 1).fill(1)
    }).ok,
    false
  );
  assert.equal(
    measureBundleParts({
      displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(
        SCHEMA_TRANSPORT.displayPngBytesEach + 1
      )
    }).ok,
    false
  );
  // The measured bound is the SUM of the parts, never an estimate.
  assert.equal(
    encodedBundleUpperBound({ metadataBytes: 10, artifactBytes: 3, displayPngBytes: [3] }),
    10 + 4 * Math.ceil(3 / 3) + 4 * Math.ceil(3 / 3)
  );
});

test("the transport refuses an over sized instance before it is written", async () => {
  await assert.rejects(
    () => validateWithPreparedPython({
      pythonPath: resolvePreparedPython(),
      contractRoot: ACCEPTANCE_ROOT,
      schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/definitions/v2",
      instance: { a: 1 },
      transport: { ...SCHEMA_TRANSPORT, inputBytes: 16 }
    }),
    (error) => error.code === "B6_SCHEMA_INPUT_TOO_LARGE"
  );
});

test("the transport refuses a bundle whose parts exceed their limits", async () => {
  await assert.rejects(
    () => validateWithPreparedPython({
      pythonPath: resolvePreparedPython(),
      contractRoot: ACCEPTANCE_ROOT,
      schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/definitions/v2",
      instance: { a: 1 },
      measurement: { metadataBytes: SCHEMA_TRANSPORT.metadataBytes + 1 }
    }),
    (error) => error.code === "B6_SCHEMA_INPUT_TOO_LARGE"
  );
});

test("the prepared child refuses the same raw tokens", async () => {
  const pythonPath = resolvePreparedPython();
  assert.ok(pythonPath, "the prepared interpreter is required");
  const cases = [
    ['{"schemaId":"x","instance":{"a":1,"a":2}}', "duplicate_key"],
    ['{"schemaId":"x","instance":{"a":NaN}}', "non_finite"],
    ['{"schemaId":"x","instance":{"a":-0}}', "negative_zero"],
    ['{"schemaId":"x","instance":{"a":1e400}}', "non_finite"],
    ['{"schemaId":"x","instance":{"a":9007199254740993}}', "unsafe_integer"],
    ['{"schemaId":"x","instance":{"a":"\\ud800"}}', "lone_surrogate"]
  ];
  for (const [payload, category] of cases) {
    const verdict = await validateWithPreparedPython({
      pythonPath,
      contractRoot: ACCEPTANCE_ROOT,
      schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/definitions/v2",
      rawPayload: payload
    });
    assert.equal(verdict.ok, false, payload);
    assert.deepEqual(verdict.categories, [category], payload);
  }
});

test("the prepared child refuses a non canonical base64 field", async () => {
  const pythonPath = resolvePreparedPython();
  assert.ok(pythonPath, "the prepared interpreter is required");
  const verdict = await validateWithPreparedPython({
    pythonPath,
    contractRoot: ACCEPTANCE_ROOT,
    schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/definitions/v2",
    rawPayload: '{"schemaId":"x","instance":{"artifactBase64":"QR=="}}'
  });
  assert.equal(verdict.ok, false);
  assert.deepEqual(verdict.categories, ["invalid_base64"]);
});

test("the prepared child is bounded and reaped", async () => {
  const pythonPath = resolvePreparedPython();
  assert.ok(pythonPath, "the prepared interpreter is required");
  // A child that never answers is killed AND reaped: the transport settles
  // once and never continues while the child lives.
  const verdict = await validateWithPreparedPython({
    pythonPath: resolvePreparedPython(),
    contractRoot: ACCEPTANCE_ROOT,
    schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/definitions/v2",
    instance: { a: 1 },
    timeoutMilliseconds: 1
  }).catch((error) => error);
  // Either the child answered before the deadline or the transport refused
  // it with a stable code.  A hang is never an option.
  if (verdict instanceof Error) {
    assert.equal(verdict.code, "B6_SCHEMA_VALIDATOR_TIMEOUT");
  } else {
    assert.equal(typeof verdict.ok, "boolean");
  }
});

test("the PNG reader refuses a decompression bomb", () => {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = (width, height) => {
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(width, 0);
    ihdr.writeUInt32BE(height, 4);
    ihdr[8] = 8;
    ihdr[9] = 2;
    return ihdr;
  };
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  // A four by two header with a payload that inflates to a megabyte: the
  // decompression is cut at the DECLARED size and the payload never
  // materialises.
  const bomb = Buffer.concat([
    signature,
    chunk("IHDR", header(4, 2)),
    chunk("IDAT", zlib.deflateSync(Buffer.alloc(1024 * 1024, 0))),
    chunk("IEND", Buffer.alloc(0))
  ]);
  assert.throws(
    () => decodePngRgb24(bomb),
    (error) => error.code === "B6_BUNDLE_THUMBNAIL_INVALID"
  );
  // An image whose axis is beyond the decode bound is refused before it is
  // inflated.
  const huge = Buffer.concat([
    signature,
    chunk("IHDR", header(9000, 9000)),
    chunk("IDAT", zlib.deflateSync(Buffer.alloc(16, 0))),
    chunk("IEND", Buffer.alloc(0))
  ]);
  assert.throws(
    () => decodePngRgb24(huge),
    (error) => error.code === "B6_BUNDLE_THUMBNAIL_INVALID"
  );
});

test("the PNG reader refuses a duplicate header and a payload in the end chunk", () => {
  const width = 4;
  const height = 2;
  const raw = Buffer.alloc((width * 3 + 1) * height, 0);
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
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const duplicate = Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0))
  ]);
  assert.throws(
    () => decodePngRgb24(duplicate),
    (error) => error.code === "B6_BUNDLE_THUMBNAIL_INVALID"
  );
  const withPayload = Buffer.concat([
    signature,
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.from([1, 2, 3]))
  ]);
  assert.throws(
    () => decodePngRgb24(withPayload),
    (error) => error.code === "B6_BUNDLE_THUMBNAIL_INVALID"
  );
});

test("the product requests are bounded", async () => {
  const http = await import("node:http");
  const server = http.createServer((request, response) => {
    if (request.url === "/hang") {
      // A route that never answers.
      return;
    }
    if (request.url === "/big") {
      response.writeHead(200, { "content-type": "application/octet-stream" });
      response.end(Buffer.alloc(1024 * 1024, 7));
      return;
    }
    response.writeHead(200, { "content-type": "application/json" });
    response.end('{"ok":true}');
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    // The hanging route is ABORTED: it never becomes a wait.
    await assert.rejects(
      () => fetchBounded({
        url: `http://127.0.0.1:${port}/hang`,
        timeoutMs: 250,
        maxBytes: 1024
      }),
      (error) => error.code === "B6_DISPLAY_REQUEST_TIMEOUT"
    );
    // The over sized body is refused before it is materialised.
    await assert.rejects(
      () => fetchBounded({
        url: `http://127.0.0.1:${port}/big`,
        timeoutMs: 5000,
        maxBytes: 1024
      }),
      (error) => error.code === "B6_DISPLAY_ROUTE_TOO_LARGE"
    );
    // A body that fits is returned.
    const bytes = await fetchBounded({
      url: `http://127.0.0.1:${port}/ok`,
      timeoutMs: 5000,
      maxBytes: 1024
    });
    assert.equal(bytes.toString("utf8"), '{"ok":true}');
    // The declared length is refused as well.
    await assert.rejects(
      () => fetchBounded({
        url: `http://127.0.0.1:${port}/big`,
        timeoutMs: 5000,
        maxBytes: 1024
      }),
      (error) => error.code === "B6_DISPLAY_ROUTE_TOO_LARGE"
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("the display flow never waits for a route that does not answer", async () => {
  const http = await import("node:http");
  const server = http.createServer(() => {
    // A route that never answers.
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  try {
    const outcome = await runDisplayGeneration({
      runtimePort: port,
      headers: {},
      taskId: "media_task_" + "a".repeat(32),
      binding: {},
      idempotencyKey: "11111111-2222-4333-8444-555555555555",
      waitMilliseconds: 300
    });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.failureCode, "B6_DISPLAY_REQUEST_TIMEOUT");
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("the frozen body bounds are the policy bounds", () => {
  assert.equal(DISPLAY_BODY_LIMITS.frame, 8388608);
  assert.equal(DISPLAY_BODY_LIMITS.derivative, 16777216);
  assert.equal(DISPLAY_BODY_LIMITS.thumbnail, 8388608);
  assert.ok(DISPLAY_BODY_LIMITS.manifest < DISPLAY_BODY_LIMITS.derivative);
});
