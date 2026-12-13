import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { makeTempRoot } from "../lib/temp_roots.mjs";
import { createSourceObservationSanitizer, sanitizeProducerObservation } from "../lib/source_observation.mjs";

const v6 = "navia-media-source-producer-diagnostic/v6";
const catalogRelative = "services/local-runtime/navia_runtime/modules/media_companion/acquisition/timeline_refusal_predicates.json";
const catalogBytes = fs.readFileSync(new URL("../../../" + catalogRelative, import.meta.url));
const base = () => ({ descriptorState: "ready", lastObservationPhase: "complete", exceptionFamily: "none",
  causeClass: "none", enteredCount: 1, completedCount: 1,
  transport: { readState: "not_read", byteCount: null, payloadClass: "not_checked", wrapperFailure: null } });
const wrapped = () => ({ ...base(), lastObservationPhase: "transport_read", exceptionFamily: "value",
  causeClass: "untagged", completedCount: 0, transport: { readState: "read", byteCount: 400,
    payloadClass: "failure_envelope", wrapperFailure: { operation: "video_observation", exceptionFamily: "timeline",
      causeClass: "untagged", ownerCode: "DISPLAY_TIME_MAPPING_UNSUPPORTED", predicateCode: "t107",
      wrappedExceptionFamily: null, catalogSha256: "73f2c68c93dfbb0efbbcebe3baf54e5ea94202e753becf0bc4821f78c9006f95" } } });

test("shared sanitizer retains current observation and separates outer from inner refusal", () => {
  for (const value of [base(), wrapped()]) {
    const output = sanitizeProducerObservation(value, v6);
    assert.deepEqual(output, value);
    assert.notEqual(output, value);
    assert.notEqual(output.transport, value.transport);
  }
  assert.equal(sanitizeProducerObservation(wrapped(), v6).exceptionFamily, "value");
  assert.equal(sanitizeProducerObservation(wrapped(), v6).transport.wrapperFailure.predicateCode, "t107");
});

test("historical observation versions keep their original profiles", () => {
  const old = base(); delete old.transport;
  assert.deepEqual(sanitizeProducerObservation(old, "navia-media-source-producer-diagnostic/v4"), old);
  assert.equal(sanitizeProducerObservation(base(), "navia-media-source-producer-diagnostic/v4"), null);
  const prior = wrapped(); prior.transport.wrapperFailure = {
    operation: "merge_observation", exceptionFamily: "timeline", causeClass: "untagged" };
  assert.deepEqual(sanitizeProducerObservation(prior, "navia-media-source-producer-diagnostic/v5"), prior);
  assert.equal(sanitizeProducerObservation(prior, v6), null);
  assert.equal(sanitizeProducerObservation(base(), "navia-media-source-producer-diagnostic/v3"), null);
});

for (const [name, mutate] of [
  ["extra observation text", value => { value.text = "forbidden"; }],
  ["unknown phase", value => { value.lastObservationPhase = "private_path"; }],
  ["unknown exception", value => { value.exceptionFamily = "ArbitraryError"; }],
  ["negative count", value => { value.enteredCount = -1; }],
  ["completed exceeds entered", value => { value.completedCount = 2; }],
  ["extra transport", value => { value.transport.response = "forbidden"; }],
  ["oversize transport", value => { value.transport.byteCount = 16 * 1024 ** 2 + 1; }],
  ["wrong catalog digest", value => { value.transport.wrapperFailure.catalogSha256 = "0".repeat(64); }],
  ["unknown predicate", value => { value.transport.wrapperFailure.predicateCode = "t99999"; }],
  ["predicate owner mismatch", value => { value.transport.wrapperFailure.ownerCode = "DISPLAY_SOURCE_UNAVAILABLE"; }],
  ["extra capsule", value => { value.transport.wrapperFailure.message = "forbidden"; }],
  ["non-timeline owner", value => { value.transport.wrapperFailure.exceptionFamily = "os"; }],
]) test(`strict observation refuses ${name}`, () => {
  const value = wrapped(); mutate(value);
  assert.equal(sanitizeProducerObservation(value, v6), null);
});

test("each product root has an independent lazy catalog authority", () => {
  const root = makeTempRoot("navia-observation-catalog-");
  const a = path.join(root, "a"), b = path.join(root, "b"), c = path.join(root, "c");
  for (const directory of [a, b]) fs.mkdirSync(path.dirname(path.join(directory, catalogRelative)), { recursive: true });
  fs.writeFileSync(path.join(a, catalogRelative), catalogBytes);
  const drifted = JSON.parse(catalogBytes); drifted.predicates[0].function = "mutated";
  fs.writeFileSync(path.join(b, catalogRelative), JSON.stringify(drifted));
  try {
    const valid = createSourceObservationSanitizer(a), invalid = createSourceObservationSanitizer(b);
    assert.deepEqual(valid(wrapped(), v6), wrapped());
    assert.equal(invalid(wrapped(), v6), null);
    assert.equal(createSourceObservationSanitizer(c)(wrapped(), v6), null);
    // Preserve the original once-per-owner cache, without allowing another root to inherit it.
    fs.unlinkSync(path.join(a, catalogRelative));
    assert.deepEqual(valid(wrapped(), v6), wrapped());
    assert.equal(createSourceObservationSanitizer(a)(wrapped(), v6), null);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
