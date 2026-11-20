// The prepared Python schema validation transport of the GC-B6AE acceptance
// harness.
//
// A new bundle is NEVER validated by a hand written JSON Schema subset.  It
// is validated by a short lived, controlled child that runs the complete
// Draft 2020-12 validator against the sealed contract package.
//
// The transport is bounded in every direction:
//
//   input   <= 256 MiB (including the base64 expansion)
//   output  <= 64 KiB
//   wall    <= 20 s
//   memory  <= 2 GiB (hard, inside the child)
//
// The parent measures the payload BEFORE it writes it, so an over sized
// bundle is refused instead of being truncated.  The child only ever returns
// a pass boolean and an allowlisted list of problem categories: never
// content, never a path, never an exception text.

import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { canonicalByteLength } from "./strict_json.mjs";
import { canonicalBytes } from "./display_v2.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** The frozen transport limits of the schema validation child. */
export const SCHEMA_TRANSPORT = Object.freeze({
  inputBytes: 268435456,
  outputBytes: 65536,
  milliseconds: 20000,
  workerMemoryBytes: 2147483648,
  metadataBytes: 16777216,
  artifactBytes: 16777216,
  semanticPngCount: 8,
  semanticPngBytesEach: 8388608,
  displayPngCount: 12,
  displayPngBytesEach: 8388608
});

/** The allowlisted problem categories of the child. */
export const SCHEMA_PROBLEM_CATEGORIES = Object.freeze([
  "not_json",
  "duplicate_key",
  "non_finite",
  "unknown_schema",
  "schema_invalid",
  "payload_too_large",
  "internal_error",
  "invalid_utf8",
  "lone_surrogate",
  "negative_zero",
  "unsafe_integer",
  "invalid_base64"
]);

export const SCHEMA_VALIDATOR_SOURCE = path.join(HERE, "python", "schema_validate.py");

/**
 * The FROZEN schema identifiers of the v2 acceptance family.
 *
 * The identifiers are the `$id` of the sealed schemas: a document is
 * validated against the frozen package and never against a hand written
 * shape.
 */
export const V2_SCHEMA_IDS = Object.freeze({
  reviewBundle: "https://navia.local/contracts/gc-b6ae/acceptance/review-bundle/v2",
  seekMap: "https://navia.local/contracts/gc-b6ae/acceptance/seek-map/v2",
  captureManifest: "https://navia.local/contracts/gc-b6ae/acceptance/capture-manifest/v2",
  reviewBinding: "https://navia.local/contracts/gc-b6ae/acceptance/review-binding/v2",
  captureReceipt: "https://navia.local/contracts/gc-b6ae/acceptance/capture-receipt/v2",
  blindProjection: "https://navia.local/contracts/gc-b6ae/acceptance/blind-projection/v2",
  authority: "https://navia.local/contracts/gc-b6ae/acceptance/authority/v2",
  publicProjection: "https://navia.local/contracts/gc-b6ae/acceptance/public-display-projection/v2",
  actionLedger: "https://navia.local/contracts/gc-b6ae/acceptance/action-ledger/v3"
});

export class SchemaValidationError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/**
 * The worst case encoded size of a bundle.
 *
 * Every piece is measured: the metadata, the base64 expansion of the
 * original derivative and of every image.  The upper bound is the sum of
 * those parts, never an estimate.
 */
export function encodedBundleUpperBound({ metadataBytes = 0, artifactBytes = 0, semanticPngBytes = [], displayPngBytes = [] } = {}) {
  const base64Length = (size) => 4 * Math.ceil(size / 3);
  let total = Number(metadataBytes) + base64Length(Number(artifactBytes));
  for (const size of semanticPngBytes) total += base64Length(Number(size));
  for (const size of displayPngBytes) total += base64Length(Number(size));
  return total;
}

/**
 * Measure the parts of a bundle BEFORE it is serialized.
 *
 * The metadata, the artifact and every image are measured one by one and
 * the totals are checked against the frozen limits.  An over sized bundle
 * is refused before anything is allocated and before it is written.
 */
export function measureBundleParts({
  metadataBytes = 0,
  artifactBytes = 0,
  semanticPngBytes = [],
  displayPngBytes = []
} = {}, transport = SCHEMA_TRANSPORT) {
  const problems = [];
  const metadata = Number(metadataBytes);
  const artifact = Number(artifactBytes);
  if (metadata > transport.metadataBytes) problems.push("metadata_too_large");
  if (artifact > transport.artifactBytes) problems.push("artifact_too_large");
  if ((semanticPngBytes ?? []).length > transport.semanticPngCount) problems.push("semantic_png_count_too_large");
  if ((displayPngBytes ?? []).length > transport.displayPngCount) problems.push("display_png_count_too_large");
  for (const size of semanticPngBytes ?? []) {
    if (Number(size) > transport.semanticPngBytesEach) problems.push("semantic_png_too_large");
  }
  for (const size of displayPngBytes ?? []) {
    if (Number(size) > transport.displayPngBytesEach) problems.push("display_png_too_large");
  }
  const upperBound = encodedBundleUpperBound({ metadataBytes: metadata, artifactBytes: artifact, semanticPngBytes, displayPngBytes });
  if (upperBound > transport.inputBytes) problems.push("encoded_bundle_too_large");
  return { ok: problems.length === 0, problems, upperBound };
}

/**
 * Validate the RAW BYTES of a document against the frozen schema.
 *
 * The order is the frozen one: the RAW source tokens are read by the
 * strict reader FIRST, so a duplicate key, a negative zero, an unsafe
 * integer, an invalid UTF-8 sequence and a lone surrogate are refused
 * before the value is normalised.  The CANONICAL bytes of the parsed
 * document are then validated by the prepared Python child against the
 * sealed contract package.
 *
 * The prepared interpreter and the sealed contract root are EXPLICIT: the
 * PATH is never searched, no dependency is installed and no schema is
 * retrieved over the network.
 */
export async function validateFrozenDocument({
  bytes,
  schemaId,
  preparedPythonPath,
  contractRoot,
  transport = SCHEMA_TRANSPORT,
  strictReader = null
} = {}) {
  if (!Buffer.isBuffer(bytes)) {
    throw new SchemaValidationError("B6_SCHEMA_INPUT_INVALID", "the document bytes are absent");
  }
  if (!preparedPythonPath || !contractRoot) {
    throw new SchemaValidationError(
      "B6_SCHEMA_VALIDATOR_MISSING",
      "the prepared interpreter and the sealed contract root are required"
    );
  }
  // The strict reader is the raw token gate.  It is injected so that the
  // owner of the reader stays the one module.
  const reader = strictReader ?? (await import("./strict_json.mjs"));
  let instance;
  try {
    instance = reader.parseStrictJson(bytes);
  } catch (error) {
    return {
      ok: false,
      categories: [error?.code ?? "not_json"].filter((category) => SCHEMA_PROBLEM_CATEGORIES.includes(category)),
      stage: "reader"
    };
  }
  const verdict = await validateWithPreparedPython({
    pythonPath: preparedPythonPath,
    contractRoot,
    schemaId,
    instance,
    transport
  });
  return { ...verdict, stage: "schema", instance };
}

/**
 * Validate one instance with the prepared Python child.
 *
 * The result is a plain verdict: `{ ok, categories }`.  Nothing else about
 * the instance is returned to the caller.
 *
 * The transport owns EVERY failure: a broken stdin, an unbounded stderr, a
 * timeout and an over sized output all settle exactly once, and a killed
 * child is always reaped before the verdict is produced.
 */
export async function validateWithPreparedPython({
  pythonPath,
  contractRoot,
  schemaId,
  instance,
  rawPayload = null,
  measurement = null,
  spawnImpl = spawn,
  transport = SCHEMA_TRANSPORT,
  timeoutMilliseconds = transport.milliseconds
} = {}) {
  if (!pythonPath) throw new SchemaValidationError("B6_SCHEMA_VALIDATOR_MISSING", "the prepared interpreter is missing");
  if (!contractRoot) throw new SchemaValidationError("B6_SCHEMA_CONTRACT_ROOT_MISSING", "the sealed contract root is missing");
  if (typeof schemaId !== "string" || !schemaId) {
    throw new SchemaValidationError("B6_SCHEMA_UNKNOWN", "the schema id is missing");
  }
  // The parts are measured BEFORE the payload is built: an over sized
  // bundle never reaches the serializer.
  if (measurement) {
    const measured = measureBundleParts(measurement, transport);
    if (!measured.ok) {
      throw new SchemaValidationError("B6_SCHEMA_INPUT_TOO_LARGE", `the bundle exceeds a transport limit: ${measured.problems.join(",")}`);
    }
  }
  // The transport bytes are MEASURED before they are written.  The canonical
  // length is computed from the parts, so the payload is never allocated
  // before its size is known.
  //
  // The measurement is EXACT: the payload that is written is the CANONICAL
  // envelope and the measured length is the length of that very envelope.
  // The old fixed overhead was an ESTIMATE of the envelope, and an estimate
  // is not a measurement.
  const payloadBytes = typeof rawPayload === "string"
    ? Buffer.byteLength(rawPayload, "utf8")
    : canonicalByteLength({ schemaId, instance });
  if (payloadBytes > transport.inputBytes) {
    throw new SchemaValidationError("B6_SCHEMA_INPUT_TOO_LARGE", "the instance exceeds the schema transport limit");
  }
  const payload = typeof rawPayload === "string" ? rawPayload : canonicalBytes({ schemaId, instance });
  const startedAt = Date.now();
  const child = spawnImpl(pythonPath, [SCHEMA_VALIDATOR_SOURCE], {
    env: {
      PATH: "/usr/bin:/bin",
      LC_ALL: "C.UTF-8",
      PYTHONDONTWRITEBYTECODE: "1",
      no_proxy: "*",
      NAVIA_DISPLAY_CONTRACT_ROOT: contractRoot
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  const stdout = [];
  let stderrBytes = 0;
  const stderrLimit = 8192;
  let outputBytes = 0;
  let overOutput = false;
  let settled = false;
  let stdinFailed = null;
  let overStderr = false;

  child.stdout.on("data", (chunk) => {
    outputBytes += chunk.length;
    if (outputBytes > transport.outputBytes) {
      overOutput = true;
      child.kill("SIGKILL");
      return;
    }
    stdout.push(chunk);
  });
  // The stderr of the child is BOUNDED: an over sized stderr is a
  // REFUSAL, never a silently discarded excess.
  child.stderr.on("data", (chunk) => {
    stderrBytes += chunk.length;
    if (stderrBytes > stderrLimit && !overStderr) {
      overStderr = true;
      child.kill("SIGKILL");
    }
  });
  // The stdin of the child has an OWNER: a broken pipe is a stable
  // failure, never a hang.
  child.stdin.on("error", (error) => {
    stdinFailed = error;
  });
  // The payload is written and the stream is closed: the child reads until
  // the end of its input.
  child.stdin.end(payload, "utf8");

  const result = await new Promise((resolve) => {
    let timer = null;
    let timeoutFired = false;
    const settle = (value) => {
      if (settled) return;
      settled = true;
      if (timer !== null) clearTimeout(timer);
      resolve(value);
    };
    timer = setTimeout(() => {
      timeoutFired = true;
      child.kill("SIGKILL");
      // The child is REAPED before the verdict: the transport never
      // continues while a killed child is still alive.
      const reapTimer = setTimeout(() => settle({ timedOut: true, code: null, stdout: "" }), 5000);
      child.once("close", (code) => {
        clearTimeout(reapTimer);
        settle({ timedOut: true, code, stdout: Buffer.concat(stdout).toString("utf8") });
      });
    }, timeoutMilliseconds);
    child.on("error", () => {
      settle({ timedOut: timeoutFired, code: null, stdout: Buffer.concat(stdout).toString("utf8") });
    });
    child.on("close", (code) => {
      settle({ timedOut: timeoutFired, code, stdout: Buffer.concat(stdout).toString("utf8") });
    });
  });

  if (result.timedOut) {
    throw new SchemaValidationError("B6_SCHEMA_VALIDATOR_TIMEOUT", "the schema validation child timed out");
  }
  if (stdinFailed) {
    throw new SchemaValidationError("B6_SCHEMA_VALIDATOR_INPUT_FAILED", "the schema validation child refused its input");
  }
  if (overOutput) {
    throw new SchemaValidationError("B6_SCHEMA_OUTPUT_TOO_LARGE", "the schema validation child exceeded its output limit");
  }
  if (overStderr) {
    throw new SchemaValidationError("B6_SCHEMA_VALIDATOR_STDERR_TOO_LARGE", "the schema validation child exceeded its stderr limit");
  }
  if (result.code !== 0) {
    // A NONZERO exit is never a success, whatever the child printed.
    throw new SchemaValidationError("B6_SCHEMA_VALIDATOR_FAILED", "the schema validation child did not exit cleanly");
  }
  let verdict = null;
  try {
    verdict = JSON.parse(result.stdout);
  } catch {
    verdict = null;
  }
  if (!verdict || typeof verdict.ok !== "boolean" || !Array.isArray(verdict.categories)) {
    throw new SchemaValidationError("B6_SCHEMA_VALIDATOR_INVALID", "the schema validation child returned no verdict");
  }
  const unknown = verdict.categories.filter((category) => !SCHEMA_PROBLEM_CATEGORIES.includes(category));
  if (unknown.length > 0) {
    // An UNKNOWN category is never filtered into a success.
    throw new SchemaValidationError("B6_SCHEMA_VALIDATOR_UNKNOWN_CATEGORY", "the schema validation child reported an unknown category");
  }
  const categories = [...verdict.categories];
  // The TRANSPORT FACTS of the child: its exit code, the bytes that were
  // written and read and the elapsed time.  They are the proof that the
  // bounded child really ran and really answered.
  return {
    ok: verdict.ok === true && categories.length === 0,
    categories,
    exitCode: result.code,
    inputBytes: payloadBytes,
    outputBytes,
    stderrBytes,
    elapsedMilliseconds: Date.now() - startedAt
  };
}
