// A06/ENCODING byte vectors, not schema fixtures or product acceptance proofs.
// Goldens were generated once from literal UTF-8 preimages using node:crypto
// only, without importing any production canonicalizer or digest helper.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

import {
  acceptanceHash, canonicalBytes, seekMapSha256, captureManifestSha256,
  reviewBindingSha256, bundleSha256,
} from "../lib/display_v2.mjs";
import {
  encodeBundleFiles, evidenceCatalogSha256, normalizeEvidenceText,
  reviewBindingSha256 as originalReceiptSha256,
} from "../lib/review_bundle.mjs";
import { evidenceCatalogDigest, orderEvidence } from "../lib/display_capture.mjs";
import {
  canonicalBytes as originalCanonicalBytes, sha256Hex as originalByteHash,
} from "../lib/v21_artifact.mjs";
import { checkArtifactIntegrity, ARTIFACT_FAILURE } from "../lib/artifact_integrity.mjs";
import { loadCanonicalReviewProtocol } from "../lib/review_protocol.mjs";
import { loadReviewProtocolV2 } from "../lib/review_protocol_v2.mjs";

const ROOT = new URL("../../../", import.meta.url);
const ACCEPTANCE = new URL("docs/active/project/contracts/gc-b6ae/acceptance/", ROOT);
const independentHash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const independentPreimage = (label, bytes, separator = Buffer.from([0])) => Buffer.concat([
  Buffer.from(`navia/gc-b6ae/acceptance/${label}`, "utf8"), separator, bytes,
]);

// Literal hex specifies the exact UTF-8 bytes without source-file normalization.
// Each stress vector includes all U+0000..001F, quote, backslash, unescaped
// slash, U+00E9 and U+1F600; only ASCII keys occur and arrays stay ordered.
const VECTORS = [
  {
    label: "seek-map/v2", owner: seekMapSha256,
    hex: "7b2261223a7b2261223a312c227a223a327d2c226172726179223a5b332c312c325d2c22736368656d6156657273696f6e223a2276332d352e31302d62362d7365656b2d6d61702f7632222c2274657874223a2271756f74655c2220736c6173682f206261636b736c6173685c5c20636f6e74726f6c733a5c75303030305c75303030315c75303030325c75303030335c75303030345c75303030355c75303030365c75303030375c625c745c6e5c75303030625c665c725c75303030655c75303030665c75303031305c75303031315c75303031325c75303031335c75303031345c75303031355c75303031365c75303031375c75303031385c75303031395c75303031615c75303031625c75303031635c75303031645c75303031655c753030316620c3a9f09f9880222c227a223a6e756c6c7d",
    digest: "c0c516624ef16b3b985bf0c540a30c80ca27e905decff6f226b6e7c7b2ba0dd9",
  },
  {
    label: "capture-manifest/v2", owner: captureManifestSha256,
    hex: "7b2261223a7b2261223a312c227a223a327d2c226172726179223a5b332c312c325d2c22736368656d6156657273696f6e223a2276332d352e31302d62362d636170747572652d6d616e69666573742f7632222c2274657874223a2271756f74655c2220736c6173682f206261636b736c6173685c5c20636f6e74726f6c733a5c75303030305c75303030315c75303030325c75303030335c75303030345c75303030355c75303030365c75303030375c625c745c6e5c75303030625c665c725c75303030655c75303030665c75303031305c75303031315c75303031325c75303031335c75303031345c75303031355c75303031365c75303031375c75303031385c75303031395c75303031615c75303031625c75303031635c75303031645c75303031655c753030316620c3a9f09f9880222c227a223a6e756c6c7d",
    digest: "6fc0522ccbae4f86127ad24718c518ffb59cd4e6d532ba10d8fb0de4947e90c8",
  },
  {
    label: "review-binding/v2", owner: reviewBindingSha256,
    hex: "7b2261223a7b2261223a312c227a223a327d2c226172726179223a5b332c312c325d2c22736368656d6156657273696f6e223a2276332d352e31302d62362d7265766965772d62696e64696e672f7632222c2274657874223a2271756f74655c2220736c6173682f206261636b736c6173685c5c20636f6e74726f6c733a5c75303030305c75303030315c75303030325c75303030335c75303030345c75303030355c75303030365c75303030375c625c745c6e5c75303030625c665c725c75303030655c75303030665c75303031305c75303031315c75303031325c75303031335c75303031345c75303031355c75303031365c75303031375c75303031385c75303031395c75303031615c75303031625c75303031635c75303031645c75303031655c753030316620c3a9f09f9880222c227a223a6e756c6c7d",
    digest: "df56ebcf706e1606c9cd4002e68a0f4b2a57e0ee7a764a2a5a8de62175128a19",
  },
  {
    label: "review-bundle/v2", owner: bundleSha256,
    hex: "7b22636170747572654d616e6966657374536861323536223a2236666330353232636362616534663836313237616432343731386335313866666235396364346536643533326261313064386662306465343934376539306338222c2272657669657742696e64696e67536861323536223a2264663536656263663730366531363036633963643430303265363861306634623261353765306565376137363461326135613864653632313735313238613139227d",
    digest: "f581a110bd0f7f28fa3e2773cc248317a6d652f1ab685d3d09e65252a461ac86",
  },
];

for (const vector of VECTORS) {
  test(`A06 literal canonical bytes and SHA-256: ${vector.label}`, () => {
    const expected = Buffer.from(vector.hex, "hex");
    const parsed = JSON.parse(expected.toString("utf8"));
    const value = Object.fromEntries(Object.entries(parsed).reverse());
    if (value.a) value.a = { z: 2, a: 1 };
    assert.deepEqual(canonicalBytes(value), expected);
    assert.equal(independentHash(independentPreimage(vector.label, expected)), vector.digest);
    assert.equal(acceptanceHash(vector.label, value), vector.digest);
    assert.equal(vector.owner(value), vector.digest);
    for (const separator of [Buffer.alloc(0), Buffer.from("\\0"), Buffer.from("\n"), Buffer.from([0, 0])]) {
      assert.notEqual(independentHash(independentPreimage(vector.label, expected, separator)), vector.digest);
    }
    assert.notEqual(independentHash(independentPreimage(vector.label, Buffer.concat([expected, Buffer.from("\n")]))), vector.digest);
    assert.notEqual(acceptanceHash(vector.label.replace("/v2", "/v1"), value), vector.digest);
    const unsorted = Buffer.from(JSON.stringify(value), "utf8");
    assert.notDeepEqual(unsorted, expected);
    assert.notEqual(independentHash(independentPreimage(vector.label, unsorted)), vector.digest);
  });
}

for (const vector of VECTORS.slice(0, 3)) {
  test(`ENCODING arrays, control escapes and Unicode scalars: ${vector.label}`, () => {
    const expected = Buffer.from(vector.hex, "hex");
    const text = expected.toString("utf8");
    const value = JSON.parse(text);
    const controls = Array.from({ length: 32 }, (_, index) => String.fromCharCode(index)).join("");
    assert.equal(value.text, `quote" slash/ backslash\\ controls:${controls} \u00e9\u{1f600}`);
    assert.equal(expected.includes(Buffer.from([0])), false);
    assert.equal(expected.includes(Buffer.from("\u{1f600}", "utf8")), true);
    const alternative = text.replace("\\u000b", "\\u000B")
      .replace("\\b", "\\u0008").replace("/", "\\/")
      .replace("\u00e9\u{1f600}", "\\u00e9\\ud83d\\ude00");
    assert.notEqual(alternative, text);
    assert.deepEqual(canonicalBytes(JSON.parse(alternative)), expected);
    assert.notEqual(independentHash(independentPreimage(vector.label, Buffer.from(alternative))), vector.digest);
    assert.notEqual(vector.owner({ ...value, array: [1, 2, 3] }), vector.digest);
    assert.notEqual(vector.owner({ ...value, text: value.text.replace("\u00e9", "e\u0301") }), vector.digest);
  });
}

test("A06 bundle preimage has only the two predecessor digests, never receipt or inventory", () => {
  const golden = VECTORS[3];
  const input = JSON.parse(Buffer.from(golden.hex, "hex").toString("utf8"));
  assert.deepEqual(Object.keys(input), ["captureManifestSha256", "reviewBindingSha256"]);
  assert.equal(input.captureManifestSha256, VECTORS[1].digest);
  assert.equal(input.reviewBindingSha256, VECTORS[2].digest);
  assert.equal(bundleSha256({ ...input, captureReceipt: { status: "failed" }, outerInventory: "not a predecessor",
    bundleSha256: "0".repeat(64) }), golden.digest);
  for (const key of Object.keys(input)) {
    assert.notEqual(bundleSha256({ ...input, [key]: "0".repeat(64) }), golden.digest);
  }
  const wrongBytes = Buffer.from(`{"captureManifestSha256":"${input.captureManifestSha256}","captureReceipt":{},"reviewBindingSha256":"${input.reviewBindingSha256}"}`);
  assert.notEqual(independentHash(independentPreimage("review-bundle/v2", wrongBytes)), golden.digest);
});

test("ENCODING original D hashes and transports raw bytes, not reparsed JSON", () => {
  const raw = Buffer.from("207b0d0a20227175616c697479223a7b22726174696f223a302e373530307d2c202272656365697074223a7b2272657175657374436f756e74223a327d2c20227a223a31207d0a", "hex");
  const golden = "6d7274d2dc2785b425c4d61064a5e3a0ee8b51d2817cbb78d7d313bb7a1925ac";
  assert.equal(independentHash(raw), golden);
  assert.equal(originalByteHash(raw), golden);
  assert.deepEqual(encodeBundleFiles({ artifact: raw }).get("artifact.json"), raw);
  const normalized = originalCanonicalBytes(JSON.parse(raw.toString("utf8")));
  assert.notDeepEqual(normalized, raw);
  assert.notEqual(originalByteHash(normalized), golden);
  const declared = { derivativeSha256: golden, evidenceSha256: golden };
  const check = (bytes) => checkArtifactIntegrity({ artifact: { bytes }, receipt: declared,
    mirror: { derivativeSha256: golden } });
  const actual = check(raw);
  assert.equal(actual.artifactSha256, golden);
  assert.equal(actual.failures.some((f) => f.code === ARTIFACT_FAILURE.HASH_MISMATCH), false);
  // This intentional fragment is not a valid derivative or positive candidate.
  assert.equal(actual.failures.some((f) => f.code === ARTIFACT_FAILURE.INVALID), true);
  assert.equal(check(normalized).failures.some((f) => f.code === ARTIFACT_FAILURE.HASH_MISMATCH), true);
});

const CATALOG_BYTES = Buffer.from('[{"contentSha256":"aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa","evidenceId":"A","timestampEndMs":5,"timestampStartMs":0},{"contentSha256":"bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb","evidenceId":"Z","timestampEndMs":5,"timestampStartMs":0},{"contentSha256":"cccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccccc","evidenceId":"a","timestampEndMs":5,"timestampStartMs":0},{"contentSha256":"dddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd","evidenceId":"early-end","timestampEndMs":6,"timestampStartMs":0},{"contentSha256":"eeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee","evidenceId":"late-start","timestampEndMs":2,"timestampStartMs":1}]', "utf8");

test("ENCODING original catalog projects exact fields and sorts start, end, ASCII id", () => {
  const golden = "7c86b9d7ab9911b0b766bdcaccebb3f4e69edc947000690eefa5482ef6d2698f";
  const records = JSON.parse(CATALOG_BYTES.toString("utf8")).reverse().map((record) => ({
    ...record, kind: "frame", text: "not the frame content hash", thumbnailSha256: "f".repeat(64),
  }));
  assert.equal(independentHash(CATALOG_BYTES), golden);
  assert.deepEqual(orderEvidence(records).map((r) => r.evidenceId), ["A", "Z", "a", "early-end", "late-start"]);
  assert.equal(evidenceCatalogSha256(records), golden);
  assert.equal(evidenceCatalogDigest(records), golden);
  assert.equal(evidenceCatalogSha256([...records].reverse()), golden);
  assert.notEqual(evidenceCatalogSha256(records.map((r) => ({ ...r, contentSha256: r.thumbnailSha256 }))), golden);
});

test("ENCODING original text uses ECMAScript whitespace, never Python U+0085 trimming", () => {
  const expected = Buffer.from("c285616c70686120c2852062657461c285", "hex");
  const actual = normalizeEvidenceText("\ufeff \t\u0085alpha\u00a0\u2003\u0085\u2028beta\u0085 \r\n");
  assert.deepEqual(Buffer.from(actual, "utf8"), expected);
  assert.equal(independentHash(Buffer.from(actual)), "7a8135c408eb59e25553f9f823c816d9efc39ab317febfb5610cd784fbb0f533");
  const whitespace = [9, 10, 11, 12, 13, 32, 160, 5760, 8192, 8193, 8194, 8195,
    8196, 8197, 8198, 8199, 8200, 8201, 8202, 8232, 8233, 8239, 8287, 12288, 65279];
  for (const code of whitespace) {
    const ch = String.fromCodePoint(code);
    assert.equal(normalizeEvidenceText(`${ch}alpha${ch}${ch}beta${ch}`), "alpha beta", String(code));
  }
  assert.equal(normalizeEvidenceText("\u0085alpha\u0085"), "\u0085alpha\u0085");
  assert.equal(normalizeEvidenceText("\u001calpha\u001c"), "\u001calpha\u001c");
});

test("ENCODING original receipt finite integer domain matches independent literal JSON", () => {
  const expected = Buffer.from('{"apiKeyDisclosureCount":0,"cookieUploadCount":0,"frameByteUploadCount":0,"localPathUploadCount":0,"modelId":"model/v1","outboundDerivedTextSha256":"0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef","providerId":"fixture_provider","rawAudioUploadCount":0,"rawVideoUploadCount":0,"requestCount":64}', "utf8");
  const golden = "3097f9b3b7cc8b5d273f02c84a6f342d334c3c27f92363184498fa1ec96a4e5c";
  const receipt = Object.fromEntries(Object.entries(JSON.parse(expected.toString("utf8"))).reverse());
  assert.deepEqual(originalCanonicalBytes(receipt), expected);
  assert.equal(independentHash(expected), golden);
  assert.equal(originalReceiptSha256({ receipt }), golden);
  assert.equal(originalReceiptSha256(Buffer.from(JSON.stringify({ receipt }, null, 2))), golden);
  assert.notEqual(originalReceiptSha256({ receipt: { ...receipt, requestCount: "64" } }), golden);
  assert.notEqual(originalReceiptSha256({ receipt: { ...receipt, requestCount: 63 } }), golden);
});

test("ENCODING raw v1 and v2 rubric/prompt identities stay separately sealed", () => {
  const vectors = [
    ["scripts/stage_b_b5_3/protocol/review-rubric.v1.md", 3838, "60a32cd9a9334a702a6b588ae864194426c82c7130d43cd2f979748e1255f5de"],
    ["scripts/stage_b_b5_3/protocol/review-prompt.v1.md", 5353, "6c1f53f2aab1981937aa0f97f8c95a9102ed0ff763e30212bc65ae89826e87d2"],
    ["docs/active/project/contracts/gc-b6ae/acceptance/review-rubric.v2.md", 5842, "a3e29d96efd634f1b8df0898bc5cd32512784b53ae90c0d42527a3b96b640995"],
    ["docs/active/project/contracts/gc-b6ae/acceptance/review-prompt.v2.md", 7196, "2f521ce753246e12f437c5c337a8264c4d936a387338a7c37031d4307e736120"],
  ];
  for (const [relative, byteCount, digest] of vectors) {
    const raw = fs.readFileSync(new URL(relative, ROOT));
    assert.equal(raw.length, byteCount);
    assert.equal(independentHash(raw), digest);
    assert.notEqual(independentHash(Buffer.concat([raw, Buffer.from("\n")])), digest);
    assert.notEqual(independentHash(Buffer.from(raw.toString("utf8").trim(), "utf8")), digest);
  }
  const v1 = loadCanonicalReviewProtocol({ repoRoot: fileURLToPath(ROOT) });
  const v2 = loadReviewProtocolV2({ contractRoot: fileURLToPath(ACCEPTANCE) });
  assert.equal(v2.ok, true);
  assert.equal(v1.rubric.sha256, vectors[0][2]);
  assert.equal(v1.prompt.sha256, vectors[1][2]);
  assert.equal(v2.protocol.rubricSha256, vectors[2][2]);
  assert.equal(v2.protocol.promptSha256, vectors[3][2]);
  assert.equal(v2.protocol.rubricByteCount, vectors[2][1]);
  assert.equal(v2.protocol.promptByteCount, vectors[3][1]);
});
