// Focused regressions of the v63 image-transport privacy correction.
//
// Scope: the BLIND privacy owner (`lib/blind_projection_v2.mjs`) and the
// production snapshot reader that feeds it (`lib/display_capture.mjs`).
//
// The defect under test is the reproduced FALSE REFUSAL of a valid image
// transport: the Base64 of a legitimate, within-limit PNG can collide with a
// text secret pattern, and the whole-document text scans used to run over
// that raster as if it were authored text.  The refusal was then mapped to
// the same manifest code as a real drift.
//
// The correction does NOT exempt an image by field name.  A value is omitted
// from the text-pattern scans only when the production snapshot proves, for
// that EXACT container index and that EXACT value, that the string is a
// byte-verified, bounded, decoded, metadata-safe PNG.  The public scanner
// with no proof stays fully conservative.
//
// Local synthetic fixtures only: no browser, no Provider, no network, no
// Cookie, no real BVID, no installation, no user image.  Every private root
// is created by the test and removed by the test.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createHash } from "node:crypto";
import { test } from "node:test";

import {
  BLIND_IMAGE_CONTAINERS,
  BLIND_IMAGE_PROOF_KEYS,
  PROVIDER_IDENTITY_FIELDS,
  buildBlindImageProof,
  buildBlindProjectionV2,
  projectionPrivacyDefectsV2,
  resolveProvenImageSlots
} from "../lib/blind_projection_v2.mjs";
import { captureDisplayGeneration, readBlindBundle } from "../lib/display_capture.mjs";
import { BLIND_PROJECTION_FAILURE } from "../lib/blind_projection.mjs";
import { detectAbsolutePaths } from "../lib/privacy.mjs";
import { canonicalBytes } from "../lib/display_v2.mjs";
import { validateV21Artifact } from "../lib/v21_artifact.mjs";
import { crc32, decodePngRgb24, pngPixelSha256 } from "../lib/png_reader.mjs";
import { isStrictPng } from "../lib/review_bundle.mjs";
import { SECRET_PATTERNS } from "../lib/contracts.mjs";
import { completeDisplayCaptureFixture, preparedGateway } from "./_fixtures/complete_display_capture_fixture.mjs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");

const WIDTH = 96;
const HEIGHT = 96;

/**
 * A deterministic, locally generated RGB24 PNG of benign synthetic noise.
 *
 * The raster is a linear congruential sequence, so the same seed always
 * produces the same bytes on every machine.  Nothing here is a user image.
 */
function buildNoisePng(seed) {
  const raw = Buffer.alloc((WIDTH * 3 + 1) * HEIGHT);
  let state = (seed >>> 0) || 1;
  for (let row = 0; row < HEIGHT; row += 1) {
    const start = row * (WIDTH * 3 + 1);
    raw[start] = 0;
    for (let index = 1; index <= WIDTH * 3; index += 1) {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      raw[start + index] = (state >>> 24) & 0xff;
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
  ihdr.writeUInt32BE(WIDTH, 0);
  ihdr.writeUInt32BE(HEIGHT, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw, { level: 0 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

/** A PNG whose raster transport collides with the frozen `AIza` secret shape. */
const COLLIDING_SEED = 1200;
/** A PNG of the same shape whose transport does not collide. */
const PLAIN_SEED = 1201;

const COLLIDING_PNG = buildNoisePng(COLLIDING_SEED);
const PLAIN_PNG = buildNoisePng(PLAIN_SEED);

/** The same PNG carrying one extra `tEXt` metadata chunk. */
function withExtraMetadata(bytes) {
  const data = Buffer.from("Comment\x00owned-fixture-metadata", "latin1");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from("tEXt", "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  const end = bytes.length - 12;
  return Buffer.concat([bytes.subarray(0, end), Buffer.concat([length, body, crc]), bytes.subarray(end)]);
}

const METADATA_PNG = withExtraMetadata(COLLIDING_PNG);

const baseProjection = (displayPngs, thumbnails = []) => ({
  schemaVersion: "navia-blind-projection/v2",
  source: { order: "1", bvid: "BV1SYNTH0000", taskId: `media_task_${"1".repeat(32)}`, taskRevision: 1,
    sourceIdentity: "portal:bilibili:BV1SYNTH0000:41828944992:p1" },
  review: { reviewBindingSha256: "a".repeat(64),
    protocol: { version: "v", rubricSha256: "b".repeat(64), promptSha256: "c".repeat(64) } },
  evidence: [],
  thumbnails,
  displayPngs,
  seekMap: null,
  content: { brief: { text: "一段概括。" }, claims: [], chapters: [], regions: [],
    quality: { status: "complete", failureCodes: [] } }
});

const displayProjection = (pngs) => baseProjection(pngs.map((bytes, index) => ({
  frameId: `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`,
  pngBase64: bytes.toString("base64")
})));

const displayProofs = (pngs) => pngs.map((bytes, index) => buildBlindImageProof({
  container: "displayPngs", index, bytes, width: WIDTH, height: HEIGHT, pixelSha256: pngPixelSha256(bytes)
}));

/** One private root per case; the test removes it whatever the outcome is. */
async function withPrivateRoot(body) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "b6ae-c-blind-projection-"));
  fs.chmodSync(root, 0o700);
  try {
    return await body(root, preparedGateway());
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

/**
 * A faithful offline reproduction of the PRE-CORRECTION privacy owner.
 *
 * It is the exact image-transport algorithm that shipped before this package:
 * the identity and raw-media scans skip the `pngBase64` transport BY FIELD
 * NAME, and the secret / absolute-path scans run over the WHOLE serialized
 * projection with no image omission at all.  The review-binding, protocol and
 * evidence-key predicates are unchanged by this package and are not repeated
 * here.  It exists only so the old-fail can be EXECUTED on the exact
 * projection the production capture produces; the production capture itself is
 * never re-run against it.
 */
function legacyProjectionPrivacyDefectsV2(projection, { receiptIdentities = [] } = {}) {
  const defects = [];
  const fail = (code, detail) => defects.push({ code, detail });
  const identityPatterns = receiptIdentities.map((identity) => new RegExp(
    `(^|[^a-z0-9_-])${identity.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9_-])`, "i"
  ));
  const pending = [{ value: projection, path: "$" }];
  const visited = new WeakSet();
  while (pending.length) {
    const { value, path: at } = pending.pop();
    const pngTransport = /^\$\.(?:thumbnails|displayPngs)\[\d+\]\.pngBase64$/.test(at);
    if (typeof value === "string" && !pngTransport && identityPatterns.some((pattern) => pattern.test(value))) {
      fail("B6_BLIND_PROVIDER_LEAK", "the projection carries an identity from the private receipt");
    }
    if (typeof value === "string" && /data:(?:audio|video)\/[a-z0-9][a-z0-9.+-]*(?:;[^,\s]*)?,[^\s]+/i.test(value)) {
      fail(BLIND_PROJECTION_FAILURE.RAW_MEDIA, "the projection carries a raw audio/video data URI");
    }
    if (!value || typeof value !== "object" || visited.has(value)) continue;
    visited.add(value);
    if (Array.isArray(value)) {
      value.forEach((item, index) => pending.push({ value: item, path: `${at}[${index}]` }));
    } else {
      for (const [key, item] of Object.entries(value)) {
        if (PROVIDER_IDENTITY_FIELDS.includes(key)) fail("B6_BLIND_PROVIDER_LEAK", `the projection carries ${at}.${key}`);
        pending.push({ value: item, path: `${at}.${key}` });
      }
    }
  }
  const serialized = JSON.stringify(projection);
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(serialized)) {
      fail("B6_BLIND_SECRET_LEAK", `the projection carries a secret matching ${String(pattern)}`);
      break;
    }
  }
  const paths = detectAbsolutePaths(serialized);
  if (paths.length > 0) fail("B6_BLIND_ABSOLUTE_PATH", `the projection carries ${paths.length} absolute path(s)`);
  return { ok: defects.length === 0, defects };
}

/**
 * Author a semantic change BEFORE the derivative binding and the semantic
 * derivation, so the only refusal cause of the production capture is the
 * blind privacy owner and not an earlier closure or binding predicate.
 */
function authoredSemanticChange(input, change) {
  const d = JSON.parse(input.derivativeBytes), p = input.semanticProjection;
  change(d);
  const id = (prefix, size, ...parts) => `${prefix}_${hash(Buffer.from(parts.join("\x1f"))).slice(0, size)}`;
  p.grounded = { brief: d.brief, claims: d.claims, regions: d.regions };
  for (const chapter of p.outline.chapters) {
    const original = d.chapters.find((item) => item.chapterId === chapter.chapterId);
    Object.assign(chapter, { title: original.title, thesis: original.thesis,
      keyPoints: [original.thesis], evidenceIds: original.evidenceIds });
  }
  const result = { summary: d.brief.text, chapters: d.chapters.map((chapter) => ({
    ...chapter, keyPoints: [chapter.thesis], evidenceNote: "" })) };
  const outlineId = id("outline", 32, d.binding.taskId, d.binding.taskRevision, "grounded-v2",
    d.binding.evidenceCatalogSha256, hash(canonicalBytes(result)), "structured");
  p.task.outlineId = outlineId;
  p.outline.outlineId = outlineId;
  p.outline.summary = d.brief.text;
  p.timeline.outlineId = outlineId;
  p.timeline.projectionId = id("timeline", 32, outlineId);
  for (const moment of p.timeline.moments) {
    const chapter = d.chapters.find((item) => item.chapterId === moment.chapterId);
    const kind = moment.kind === "key_point" ? "point" : moment.kind;
    moment.momentId = id("moment", 16, outlineId, chapter.chapterId, kind,
      ...(kind === "point" ? [0] : []));
    if (kind !== "frame") moment.evidenceIds = [chapter.evidenceIds[0]];
  }
  p.timeline.moments.sort((a, b) => a.timestampMs - b.timestampMs || (a.momentId < b.momentId ? -1 : 1));
  const rootId = id("node", 16, outlineId, "root");
  p.mindmap.outlineId = outlineId;
  p.mindmap.projectionId = id("mindmap", 32, outlineId, d.binding.taskId);
  for (const node of p.mindmap.nodes) {
    if (node.kind === "root") { node.nodeId = rootId; continue; }
    const chapter = d.chapters.find((item) => item.chapterId === node.chapterId);
    const chapterNodeId = id("node", 16, outlineId, chapter.chapterId);
    node.nodeId = node.kind === "chapter" ? chapterNodeId : id("node", 16, outlineId, chapter.chapterId, "point", 0);
    node.parentNodeId = node.kind === "chapter" ? rootId : chapterNodeId;
    node.evidenceIds = node.kind === "chapter" ? chapter.evidenceIds : [chapter.evidenceIds[0]];
  }
  for (const section of [p.outline, p.timeline, p.mindmap]) {
    delete section.contentSha256;
    section.contentSha256 = hash(canonicalBytes(section));
  }
  input.manifest.chapters.forEach((chapter, index) => { chapter.evidenceIds = d.chapters[index].evidenceIds; });
  input.derivativeBytes = canonicalBytes(d);
  input.manifest.binding.derivativeSha256 = hash(input.derivativeBytes);
  input.source.derivativeSha256 = input.manifest.binding.derivativeSha256;
  input.operation.manifestSha256 = hash(canonicalBytes(input.manifest));
  return input;
}

/** The two display frames every production case of this file uses. */
const productionFrames = () => [COLLIDING_PNG, PLAIN_PNG].map((bytes, index) => ({
  frameId: `00000000-0000-4000-8000-00000000006${index}`,
  bytes,
  sha256: hash(bytes),
  pixelSha256: pngPixelSha256(bytes),
  widthPx: WIDTH,
  heightPx: HEIGHT
}));

test("the colliding fixture is a real, within-limit, decodable PNG", () => {
  assert.equal(isStrictPng(COLLIDING_PNG), true, "the fixture must be a legal PNG container");
  const decoded = decodePngRgb24(COLLIDING_PNG);
  assert.equal(decoded.width, WIDTH);
  assert.equal(decoded.height, HEIGHT);
  assert.equal(decoded.rgb.length, WIDTH * HEIGHT * 3);
  assert.equal(pngPixelSha256(COLLIDING_PNG), pngPixelSha256(COLLIDING_PNG));
  assert.ok(COLLIDING_PNG.length < 8388608, "the fixture must stay inside the frozen image bound");
  // The collision is in the RASTER TRANSPORT, not in any authored text.
  const transport = COLLIDING_PNG.toString("base64");
  const matched = SECRET_PATTERNS.filter((pattern) => pattern.test(transport));
  assert.ok(matched.length > 0, "the fixture transport must collide with a frozen secret shape");
  assert.equal(PLAIN_PNG.toString("base64").match(/AIza[0-9A-Za-z_\-]{16,}/), null,
    "the plain fixture must not collide");
});

test("the deterministic old-fail: the public scanner still refuses an unproved colliding transport", () => {
  const projection = displayProjection([COLLIDING_PNG]);
  const verdict = projectionPrivacyDefectsV2(projection);
  assert.equal(verdict.ok, false, "an unproved colliding transport must stay refused");
  assert.ok(verdict.defects.some((entry) => entry.code === "B6_BLIND_SECRET_LEAK"), JSON.stringify(verdict.defects));
  // The refusal never rewrites the projection.
  const before = JSON.stringify(projection);
  projectionPrivacyDefectsV2(projection);
  assert.equal(JSON.stringify(projection), before);
});

test("the proven transport of the same bytes is omitted from the text scans", () => {
  const projection = displayProjection([COLLIDING_PNG, PLAIN_PNG]);
  const imageProofs = displayProofs([COLLIDING_PNG, PLAIN_PNG]);
  const slots = resolveProvenImageSlots(projection, imageProofs);
  assert.deepEqual([...slots.keys()], ["displayPngs"]);
  assert.deepEqual([...slots.get("displayPngs")].sort(), [0, 1]);
  const verdict = projectionPrivacyDefectsV2(projection, { imageProofs });
  assert.equal(verdict.ok, true, JSON.stringify(verdict.defects));
});

test("the eligibility is bound to the exact container index and the exact bytes", () => {
  const projection = displayProjection([COLLIDING_PNG, PLAIN_PNG]);
  const proofs = displayProofs([COLLIDING_PNG, PLAIN_PNG]);

  // The index of the proof is the index of the value: a proof that names the
  // wrong slot proves nothing.
  const swapped = [{ ...proofs[0], index: 1 }, { ...proofs[1], index: 0 }];
  assert.equal(resolveProvenImageSlots(projection, swapped).size, 0);
  assert.equal(projectionPrivacyDefectsV2(projection, { imageProofs: swapped }).ok, false);

  // A digest that does not match the bytes proves nothing.
  const forged = [{ ...proofs[0], pngSha256: "0".repeat(64) }, proofs[1]];
  assert.equal(resolveProvenImageSlots(projection, forged).get("displayPngs").size, 1);
  assert.equal(projectionPrivacyDefectsV2(projection, { imageProofs: forged }).ok, false);

  // A declared byte length that does not match proves nothing.
  const lengthened = [{ ...proofs[0], byteLength: proofs[0].byteLength + 1 }, proofs[1]];
  assert.equal(projectionPrivacyDefectsV2(projection, { imageProofs: lengthened }).ok, false);

  // A declared dimension that the IHDR does not carry proves nothing.
  const resized = [{ ...proofs[0], width: WIDTH + 1 }, proofs[1]];
  assert.equal(projectionPrivacyDefectsV2(projection, { imageProofs: resized }).ok, false);

  // A proof with an unknown or missing key proves nothing.
  const extra = [{ ...proofs[0], owner: "owned" }, proofs[1]];
  assert.equal(resolveProvenImageSlots(projection, extra).get("displayPngs").size, 1);
  const missing = [Object.fromEntries(Object.entries(proofs[0]).filter(([key]) => key !== "pixelSha256")), proofs[1]];
  assert.equal(resolveProvenImageSlots(projection, missing).get("displayPngs").size, 1);

  // A container that is not one of the two frozen ones proves nothing.
  const foreign = [{ ...proofs[0], container: "content" }, proofs[1]];
  assert.equal(resolveProvenImageSlots(projection, foreign).get("displayPngs").size, 1);

  // A proof naming an index that holds another value proves nothing.
  const beyond = [{ ...proofs[0], index: 7 }];
  assert.equal(resolveProvenImageSlots(projection, beyond).size, 0);

  // A proof whose value exceeds the frozen character bound is never walked.
  const huge = [{ ...proofs[0], value: "A".repeat(Math.ceil(8388608 / 3) * 4 + 4) }];
  assert.equal(resolveProvenImageSlots(projection, huge).size, 0);
});

test("a copied or fake transport-shaped property cannot bypass the actual text checks", () => {
  const transport = COLLIDING_PNG.toString("base64");
  const imageProofs = displayProofs([COLLIDING_PNG]);

  // The proven value copied into an authored text field stays scanned.
  const inText = displayProjection([COLLIDING_PNG]);
  inText.content.brief.text = transport;
  const textVerdict = projectionPrivacyDefectsV2(inText, { imageProofs });
  assert.equal(textVerdict.ok, false, "a copied transport value must not become an exemption");
  assert.ok(textVerdict.defects.some((entry) => entry.code === "B6_BLIND_SECRET_LEAK"), JSON.stringify(textVerdict.defects));

  // A `pngBase64` key anywhere else is an ordinary string.
  const nested = displayProjection([COLLIDING_PNG]);
  nested.content.nested = { pngBase64: transport };
  const nestedVerdict = projectionPrivacyDefectsV2(nested, { imageProofs });
  assert.equal(nestedVerdict.ok, false, "a nested pngBase64 must not become an exemption");
  assert.ok(nestedVerdict.defects.some((entry) => entry.code === "B6_BLIND_SECRET_LEAK"));

  // A proof offered for a value that is not at that exact position proves nothing.
  const elsewhere = baseProjection([], []);
  elsewhere.content.nested = { pngBase64: transport };
  const elsewhereProofs = [{ ...imageProofs[0], container: "displayPngs", index: 0 }];
  assert.equal(resolveProvenImageSlots(elsewhere, elsewhereProofs).size, 0);
  assert.equal(projectionPrivacyDefectsV2(elsewhere, { imageProofs: elsewhereProofs }).ok, false);

  // An alias-shaped OWN key cannot reach a real proven slot.  The flattened
  // path `$.displayPngs[0].pngBase64` is produced by a key literally named
  // `displayPngs[0]`; the eligibility is structural, so it stays scanned.
  const alias = displayProjection([COLLIDING_PNG]);
  alias["displayPngs[0]"] = { pngBase64: transport };
  const aliasVerdict = projectionPrivacyDefectsV2(alias, { imageProofs });
  assert.equal(aliasVerdict.ok, false, "an alias-shaped own key must not reach a proven slot");
  assert.ok(aliasVerdict.defects.some((entry) => entry.code === "B6_BLIND_SECRET_LEAK"),
    JSON.stringify(aliasVerdict.defects));

  // An own `__proto__` key survives the scan copy and is still scanned.
  const proto = displayProjection([COLLIDING_PNG]);
  Object.defineProperty(proto, "__proto__", { value: { text: transport }, enumerable: true, writable: true, configurable: true });
  const protoVerdict = projectionPrivacyDefectsV2(proto, { imageProofs });
  assert.equal(protoVerdict.ok, false, "an own __proto__ key must not be dropped by the scan copy");
  assert.ok(protoVerdict.defects.some((entry) => entry.code === "B6_BLIND_SECRET_LEAK"),
    JSON.stringify(protoVerdict.defects));

  // Arbitrary Base64 that is not a PNG is never an exemption, even when it
  // carries the same collision.
  const hit = /AIza[0-9A-Za-z_\-]{16,}/.exec(transport);
  assert.ok(hit, "the transport must really collide");
  const arbitrary = transport.slice(0, hit.index + hit[0].length);
  const arbitraryProjection = displayProjection([Buffer.from(arbitrary, "base64")]);
  assert.equal(projectionPrivacyDefectsV2(arbitraryProjection, {
    imageProofs: [{ ...imageProofs[0], value: arbitrary, byteLength: Buffer.from(arbitrary, "base64").length }]
  }).ok, false, "a non-PNG Base64 prefix must never be proven");

  // A foreign PNG -- a real PNG that the snapshot never carried -- is not proven
  // by a proof that names other bytes.
  const foreignProjection = displayProjection([PLAIN_PNG]);
  assert.equal(projectionPrivacyDefectsV2(foreignProjection, { imageProofs }).ok, true,
    "a non-colliding foreign PNG needs no exemption");
  const foreignColliding = displayProjection([COLLIDING_PNG]);
  const wrongBytes = [{ ...imageProofs[0], pngSha256: hash(PLAIN_PNG) }];
  assert.equal(projectionPrivacyDefectsV2(foreignColliding, { imageProofs: wrongBytes }).ok, false);
});

test("a PNG carrying extra metadata is not a proven transport", () => {
  assert.equal(isStrictPng(METADATA_PNG), false, "the metadata fixture must not be a strict PNG");
  const projection = displayProjection([METADATA_PNG]);
  const proof = buildBlindImageProof({ container: "displayPngs", index: 0, bytes: METADATA_PNG,
    width: WIDTH, height: HEIGHT, pixelSha256: "d".repeat(64) });
  assert.equal(resolveProvenImageSlots(projection, [proof]).size, 0);
  assert.equal(projectionPrivacyDefectsV2(projection, { imageProofs: [proof] }).ok, false);
});

test("the frozen image bound is enforced without a stack overflow and without echoing a payload", () => {
  const cap = Math.ceil(8388608 / 3) * 4;
  const base = displayProofs([COLLIDING_PNG])[0];
  // The value really sits in the slot, so the refusal can only come from the
  // bound and not from the slot binding.
  const atCapValue = "A".repeat(cap);
  const atCapProjection = displayProjection([Buffer.alloc(1)]);
  atCapProjection.displayPngs[0].pngBase64 = atCapValue;
  const atCap = { ...base, value: atCapValue, byteLength: 8388608 };
  assert.equal(resolveProvenImageSlots(atCapProjection, [atCap]).size, 0,
    "a value exactly at the character cap must be refused without a stack overflow");
  // One group past the cap: refused before the decode.
  const pastCapValue = "A".repeat(cap + 4);
  const pastCapProjection = displayProjection([Buffer.alloc(1)]);
  pastCapProjection.displayPngs[0].pngBase64 = pastCapValue;
  assert.equal(resolveProvenImageSlots(pastCapProjection, [{ ...base, value: pastCapValue }]).size, 0);
  // A value that is not a multiple of four is refused before the decode.
  const raggedValue = base.value.slice(0, base.value.length - 1);
  const raggedProjection = displayProjection([COLLIDING_PNG]);
  raggedProjection.displayPngs[0].pngBase64 = raggedValue;
  assert.equal(resolveProvenImageSlots(raggedProjection, [{ ...base, value: raggedValue }]).size, 0);
  // The real proven value still resolves.
  assert.equal(resolveProvenImageSlots(displayProjection([COLLIDING_PNG]), [base]).get("displayPngs").size, 1);
});

test("the strict text refusals are unchanged", () => {
  const projection = displayProjection([PLAIN_PNG]);
  const imageProofs = displayProofs([PLAIN_PNG]);
  assert.equal(projectionPrivacyDefectsV2(projection, { imageProofs }).ok, true);
  for (const [key, value, code] of [
    ["content.brief.text", "sk-ownedfixture0000000000000000", "B6_BLIND_SECRET_LEAK"],
    ["content.brief.text", "/home/owned-fixture/private-source.wav", "B6_BLIND_ABSOLUTE_PATH"],
    ["content.brief.text", "data:audio/wav;base64,UklGRg==", "B6_BLIND_RAW_MEDIA"]
  ]) {
    const changed = structuredClone(projection);
    changed.content.brief.text = value;
    const verdict = projectionPrivacyDefectsV2(changed, { imageProofs });
    assert.equal(verdict.ok, false, key);
    assert.ok(verdict.defects.some((entry) => entry.code === code), `${code}: ${JSON.stringify(verdict.defects)}`);
  }
  const leaked = structuredClone(projection);
  leaked.content.providerId = "owned-offline-provider";
  const leakVerdict = projectionPrivacyDefectsV2(leaked, { imageProofs });
  assert.equal(leakVerdict.ok, false);
  assert.ok(leakVerdict.defects.some((entry) => entry.code === "B6_BLIND_PROVIDER_LEAK"));
  // The frozen key sets stay frozen.
  assert.deepEqual([...BLIND_IMAGE_CONTAINERS], ["thumbnails", "displayPngs"]);
  assert.deepEqual([...BLIND_IMAGE_PROOF_KEYS],
    ["container", "index", "value", "pngSha256", "byteLength", "width", "height", "pixelSha256"]);
});

test("the production capture accepts a valid colliding display frame, and the old owner refuses the same projection", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    const input = completeDisplayCaptureFixture({ frames: productionFrames() });
    const output = await captureDisplayGeneration({ ...input, privateRootDirectory, ...gateway });
    assert.equal(output.ok, true, `the valid capture was refused: ${output.code} ${output.detail}`);
    assert.equal(output.stagingCleanup.removed, true);
    // The blind projection of the accepted bundle really carries the
    // colliding raster, and the production reader still admits the bundle.
    const reread = readBlindBundle({ directory: output.bundle.directory, ...gateway });
    assert.equal(reread.ok, true, `${reread.code} ${reread.detail}`);
    const projection = buildBlindProjectionV2(reread.blind);
    assert.equal(projection.displayPngs[0].pngBase64, COLLIDING_PNG.toString("base64"));
    assert.ok(SECRET_PATTERNS.some((pattern) => pattern.test(projection.displayPngs[0].pngBase64)),
      "the accepted transport must really collide");
    // The EXECUTED old-fail on the EXACT projection the production capture
    // produced.  The pre-correction owner refuses this same byte string; the
    // production capture itself is not re-run against the old owner.
    const legacy = legacyProjectionPrivacyDefectsV2(projection);
    assert.equal(legacy.ok, false, "the pre-correction owner must refuse the accepted projection");
    assert.ok(legacy.defects.some((entry) => entry.code === "B6_BLIND_SECRET_LEAK"), JSON.stringify(legacy.defects));
    // The public scanner with no proof still refuses the same projection:
    // the production acceptance changed, the public screen did not.
    const publicVerdict = projectionPrivacyDefectsV2(projection);
    assert.equal(publicVerdict.ok, false);
    assert.ok(publicVerdict.defects.some((entry) => entry.code === "B6_BLIND_SECRET_LEAK"));
    assert.ok(fs.existsSync(output.bundle.blindProjectionPath), "the accepted capture must publish its blind projection");
  });
});

test("the production capture still refuses a real authored secret and a real path at the privacy owner", async () => {
  await withPrivateRoot(async (privateRootDirectory, gateway) => {
    for (const [kind, sentinel] of [
      ["secret", "sk-ownedfixture0000000000000000"],
      ["path", "/home/owned-fixture/private-source.wav"]
    ]) {
      const input = authoredSemanticChange(
        completeDisplayCaptureFixture({ frames: productionFrames() }),
        (d) => { d.brief.text = `${d.brief.text} ${sentinel}`; }
      );
      assert.equal(validateV21Artifact(JSON.parse(input.derivativeBytes)).ok, true,
        `${kind}: the authored negative must not rely on an invalid original derivative shape`);
      const original = Buffer.from(input.derivativeBytes);
      const output = await captureDisplayGeneration({ ...input, privateRootDirectory, ...gateway });
      assert.equal(output.ok, false, `${kind}: the authored leak must stay refused`);
      assert.equal(output.code, "B6_BUNDLE_MANIFEST_DRIFT", kind);
      assert.match(output.detail, /the blind projection contains a forbidden private fact/,
        `${kind}: the refusal must come from the blind privacy owner`);
      assert.equal(output.bundle, null);
      assert.equal(output.receipt, null);
      assert.deepEqual(input.derivativeBytes, original, `${kind}: the refusal must not rewrite the derivative`);
      assert.equal(fs.existsSync(path.join(privateRootDirectory, "blind")), false,
        `${kind}: a refused capture must not publish a blind input`);
      assert.equal(output.stagingCleanup.removed, true);
    }
  });
});
