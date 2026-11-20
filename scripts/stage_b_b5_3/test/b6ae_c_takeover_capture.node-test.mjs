import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { completeDisplayCaptureFixture as fixture, preparedGateway, buildPng } from "./_fixtures/complete_display_capture_fixture.mjs";
import { crc32 } from "../lib/png_reader.mjs";
import { isStrictPng } from "../lib/review_bundle.mjs";
import { validateV21Artifact } from "../lib/v21_artifact.mjs";
import { SECRET_PATTERNS } from "../lib/contracts.mjs";
import { V2_SCHEMA_IDS, validateFrozenDocument } from "../lib/schema_validator.mjs";
import { captureDisplayGeneration, displayTimingClosed, readDisplayBundle,
  readDisplayReviewBundle, readBlindBundle } from "../lib/display_capture.mjs";
import { buildBlindProjectionV2, projectionPrivacyDefectsV2, PROVIDER_IDENTITY_FIELDS }
  from "../lib/blind_projection_v2.mjs";
import { canonicalBytes, runDisplayGeneration, buildPublicDisplayProjection, validatePublicDisplayProjection } from "../lib/display_v2.mjs";

const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
const encode = (value) => Buffer.from(localJson(value), "utf8");
function localJson(value) {
  if (Array.isArray(value)) return `[${value.map(localJson).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${localJson(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
const localH = (label, value) => hash(Buffer.concat([Buffer.from(`navia/gc-b6ae/acceptance/${label}\0`), encode(value)]));
function root(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "b6ae-takeover-capture-"));
  fs.chmodSync(directory, 0o700);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function rehashOuter(directory) {
  const files = fs.readFileSync(path.join(directory, "PRIVATE_MANIFEST.sha256"), "utf8").trimEnd().split("\n")
    .map((line) => line.slice(66));
  fs.writeFileSync(path.join(directory, "PRIVATE_MANIFEST.sha256"), files.map((file) => `${hash(fs.readFileSync(path.join(directory, file)))}  ${file}\n`).join(""));
}

// Rebind authored fixture text/citations before its positive admission. No product oracle is replaced.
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
    d.binding.evidenceCatalogSha256, hash(encode(result)), "structured");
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
    section.contentSha256 = hash(encode(section));
  }
  input.manifest.chapters.forEach((chapter, index) => { chapter.evidenceIds = d.chapters[index].evidenceIds; });
  input.derivativeBytes = encode(d);
  input.manifest.binding.derivativeSha256 = hash(input.derivativeBytes);
  input.source.derivativeSha256 = input.manifest.binding.derivativeSha256;
  input.operation.manifestSha256 = hash(encode(input.manifest));
  return input;
}

function rehashDag(directory, { rebuildSeek = false, rebuildPayloads = false } = {}) {
  const read = (file) => JSON.parse(fs.readFileSync(path.join(directory, file)));
  const write = (file, value) => fs.writeFileSync(path.join(directory, file), encode(value));
  const product = read("display-manifest.json");
  const productDigest = hash(fs.readFileSync(path.join(directory, "display-manifest.json")));
  if (rebuildSeek) {
    const operation = read("display-operation.json");
    operation.manifestSha256 = productDigest;
    write("display-operation.json", operation);
    const seek = read("seek-map.json");
    seek.displayManifestSha256 = productDigest;
    seek.chapters = product.chapters;
    seek.targetChecks = product.chapters.map((chapter) => ({ chapterId: chapter.chapterId, frameId: chapter.frameId,
      targetSha256: hash(Buffer.concat([Buffer.from("navia-display-seek-target/v1\n"), encode({ binding: product.binding,
        displayGenerationId: seek.displayGenerationId, manifestSha256: productDigest, chapterId: chapter.chapterId,
        frameId: chapter.frameId, seekTarget: chapter.seekTarget })])), targetBound: true,
      commandAccepted: false, observedTimeAvailable: false, observedTime: null }));
    write("seek-map.json", seek);
  }
  const manifest = read("capture-manifest.json");
  if (rebuildPayloads) {
    const derived = new Set(["PRIVATE_MANIFEST.sha256", "capture-manifest.json", "review-binding.json", "capture-receipt.json"]);
    const files = fs.readdirSync(directory).flatMap((entry) => ["display", "thumbnails"].includes(entry)
      ? fs.readdirSync(path.join(directory, entry)).map((name) => `${entry}/${name}`) : [entry]);
    manifest.files = files.filter((file) => !derived.has(file)).sort().map((file) => ({ path: file }));
  }
  for (const entry of manifest.files) {
    const bytes = fs.readFileSync(path.join(directory, entry.path));
    entry.sha256 = hash(bytes); entry.byteLength = bytes.length;
  }
  write("capture-manifest.json", manifest);
  const binding = read("review-binding.json");
  binding.captureManifestSha256 = localH("capture-manifest/v2", manifest);
  binding.displayManifestSha256 = hash(fs.readFileSync(path.join(directory, "display-manifest.json")));
  write("review-binding.json", binding);
  const receipt = read("capture-receipt.json");
  Object.assign(receipt.digests, { artifactSha256: fs.existsSync(path.join(directory, "artifact.json"))
    ? hash(fs.readFileSync(path.join(directory, "artifact.json"))) : receipt.digests.artifactSha256,
    captureManifestSha256: binding.captureManifestSha256, displayManifestSha256: binding.displayManifestSha256,
    seekMapSha256: localH("seek-map/v2", read("seek-map.json")), reviewBindingSha256: localH("review-binding/v2", binding),
    bundleSha256: localH("review-bundle/v2", { captureManifestSha256: binding.captureManifestSha256, reviewBindingSha256: localH("review-binding/v2", binding) }) });
  write("capture-receipt.json", receipt);
  if (rebuildPayloads) {
    const files = [...manifest.files.map((entry) => entry.path), "capture-manifest.json", "review-binding.json", "capture-receipt.json"].sort();
    fs.writeFileSync(path.join(directory, "PRIVATE_MANIFEST.sha256"), files.map((file) => `${hash(fs.readFileSync(path.join(directory, file)))}  ${file}\n`).join(""));
  } else rehashOuter(directory);
}

test("owned complete capture is reconstructed and validated from disk", async (t) => {
  const output = await captureDisplayGeneration({ ...fixture(), privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  const reread = await readDisplayReviewBundle({ directory: output.bundle.directory, ...preparedGateway() });
  assert.equal(reread.ok, true, JSON.stringify(reread));
  assert.deepEqual(reread.receipt, output.receipt);
  assert.ok(reread.bundle.bundleDocumentBytes.equals(output.bundle.bundleDocumentBytes));
});

test("runtime evidence metadata projects once into the exact on-disk bundle record", async (t) => {
  const input = fixture();
  input.evidence = input.evidence.map((record) => ({ ...record,
    relativeArtifactRef: "derived/owned.json", excerpt: record.text.slice(0, 280) }));
  const output = await captureDisplayGeneration({ ...input, privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  const reread = await readDisplayReviewBundle({ directory: output.bundle.directory, ...preparedGateway() });
  assert.equal(reread.ok, true, JSON.stringify(reread));
  const records = fs.readFileSync(path.join(output.bundle.directory, "evidence.jsonl"), "utf8")
    .trimEnd().split("\n").map((line) => JSON.parse(line));
  const expectedKeys = ["contentSha256", "evidenceId", "kind", "taskId", "text",
    "thumbnailAvailable", "timestampEndMs", "timestampStartMs"].sort();
  for (const record of records) assert.deepEqual(Object.keys(record).sort(), expectedKeys);
  assert.ok(reread.bundle.bundleDocumentBytes.equals(output.bundle.bundleDocumentBytes));
});

test("unknown evidence metadata cannot be silently projected away", async (t) => {
  const input = fixture();
  input.evidence[0].unknownPayload = "unapproved";
  const directory = root(t);
  const output = await captureDisplayGeneration({ ...input, privateRootDirectory: directory, ...preparedGateway() });
  assert.equal(output.ok, false);
  assert.deepEqual(fs.readdirSync(directory), []);
});

for (const mutation of ["PNG", "seek", "receipt", "projection", "claims", "chapters", "receiptHash", "PTS"]) {
  test(`capture closure refuses rehashed ${mutation} corruption`, async (t) => {
    const output = await captureDisplayGeneration({ ...fixture(), privateRootDirectory: root(t), ...preparedGateway() });
    assert.equal(output.ok, true, JSON.stringify(output));
    const directory = output.bundle.directory;
    const mutate = (file, change) => {
      const target = path.join(directory, file), value = JSON.parse(fs.readFileSync(target));
      change(value);
      fs.writeFileSync(target, canonicalBytes(value));
    };
    if (mutation === "PNG") {
      const target = path.join(directory, "display", `${output.bundle.bundleDocument.displayPngs[0].frameId}.png`);
      const bytes = fs.readFileSync(target); bytes[bytes.length - 5] ^= 1; fs.writeFileSync(target, bytes);
    } else if (mutation === "seek") mutate("seek-map.json", (v) => { v.targetChecks[0].targetSha256 = "0".repeat(64); });
    else if (mutation === "receipt") mutate("capture-receipt.json", (v) => { v.counts.evidence++; });
    else if (mutation === "projection") mutate("semantic-projection.json", (v) => { v.timeline.moments[0].title += " corrupt"; });
    else if (mutation === "claims") mutate("semantic-projection.json", (v) => { v.grounded.claims[0].text += " corrupt"; });
    else if (mutation === "chapters") mutate("display-manifest.json", (v) => { v.chapters[0].evidenceIds.reverse(); v.chapters[0].startMs++; });
    else if (mutation === "receiptHash") mutate("review-binding.json", (v) => { v.binding.providerReceiptSha256 = "0".repeat(64); });
    else mutate("display-manifest.json", (v) => { v.frames[0].decodedPts = "1"; });
    rehashDag(directory);
    assert.equal(readDisplayBundle({ directory, ...preparedGateway() }).ok, false);
    assert.equal((await readDisplayReviewBundle({ directory, ...preparedGateway() })).ok, false);
  });
}

for (const mutation of ["claim", "chapter", "receipt", "PTS"]) {
  test(`initial capture refuses ${mutation} substitution without writing success`, async (t) => {
    const input = fixture();
    if (mutation === "claim") input.semanticProjection.grounded.claims[0].text += " corrupt";
    if (mutation === "chapter") input.manifest.chapters[0].startMs++;
    if (mutation === "receipt") input.manifest.binding.providerReceiptSha256 = "0".repeat(64);
    if (mutation === "PTS") input.manifest.frames[0].decodedPts = "1";
    const output = await captureDisplayGeneration({ ...input, privateRootDirectory: root(t), ...preparedGateway() });
    assert.equal(output.ok, false);
  });
}

test("exact PTS oracle rejects unreduced, end-boundary and rounded targets", () => {
  const input = fixture();
  assert.equal(displayTimingClosed(input.manifest), true);
  for (const change of [
    (m) => { m.frames[0].timeBase = { numerator: "2", denominator: "2000" }; },
    (m) => { m.frames[0].decodedPts = "8000"; },
    (m) => { m.frames[0].decodedPts = "4001"; },
    (m) => { m.timelineMapping.origin = { numerator: "1", denominator: "1000" }; }
  ]) {
    const manifest = structuredClone(input.manifest); change(manifest);
    assert.equal(displayTimingClosed(manifest), false);
  }
});

for (const stale of [false, true]) test(`final authenticated head fence ${stale ? "refuses retirement" : "accepts current generation"}`, async () => {
  const input = fixture(), calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, method: init.method ?? "GET" });
    if (url.endsWith("/workspace")) return Response.json({ ok: true, data: { workspace: {
      semanticState: "current", binding: input.manifest.binding, display: { state: stale ? "unavailable" : "committed",
        generationId: input.operation.displayGenerationId, operationId: input.operation.operationId, manifestSha256: input.operation.manifestSha256 } } } });
    if (url.includes("/frames/")) return new Response(input.frames.find((f) => url.endsWith(f.frameId)).bytes);
    if (url.includes("/display-generations/")) return Response.json({ ok: true, data: { manifest: input.manifest } });
    return Response.json({ ok: true, data: { operation: input.operation } });
  };
  const result = await runDisplayGeneration({ runtimePort: 1, headers: {}, taskId: input.source.taskId,
    binding: input.manifest.binding, idempotencyKey: "fixture", fetchImpl });
  assert.equal(result.ok, !stale);
  assert.equal(calls.filter((c) => c.method === "POST").length, 1);
  assert.ok(calls.at(-1).url.endsWith("/workspace"));
});

test("unknown attempted accounting remains null, never fabricated zero", () => {
  const rows = Array.from({ length: 6 }, (_, index) => ({ order: String(index + 1), bvid: `BVfixture${index}`,
    attempted: true, disposition: "failed", displayState: "failed", cleanupState: "complete", displayActions: null }));
  const projected = buildPublicDisplayProjection({ runId: "gc-b6b-20260101T000000Z", registrySha256: "1".repeat(64), sources: rows });
  assert.equal(projected.sources[0].displayActions, null);
  assert.equal(validatePublicDisplayProjection(projected).ok, true);
  projected.sources[0].displayState = "captured";
  assert.equal(validatePublicDisplayProjection(projected).ok, false);
});

function editDocument(directory, file, change) {
  const target = path.join(directory, file), value = JSON.parse(fs.readFileSync(target));
  change(value);
  fs.writeFileSync(target, encode(value));
}

function corruptIdatWithValidCrc(bytes) {
  const broken = Buffer.from(bytes);
  for (let offset = 8; offset < broken.length;) {
    const length = broken.readUInt32BE(offset);
    if (broken.toString("ascii", offset + 4, offset + 8) === "IDAT") {
      broken.fill(0, offset + 8, offset + 8 + length);
      broken.writeUInt32BE(crc32(broken.subarray(offset + 4, offset + 8 + length)), offset + 8 + length);
      assert.equal(isStrictPng(broken), true, "mutation preserves the legacy structure/CRC oracle");
      return broken;
    }
    offset += length + 12;
  }
  assert.fail("owned PNG must contain IDAT");
}

async function captured(t) {
  const output = await captureDisplayGeneration({ ...fixture(), privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  return output;
}

async function assertReaderRefusal(directory) {
  const synchronous = readDisplayBundle({ directory, ...preparedGateway() });
  assert.equal(synchronous.ok, false, "the synchronous binary/semantic oracle must refuse before any schema child");
  assert.equal(synchronous.code, "B6_DISPLAY_BUNDLE_INVALID");
  assert.equal(synchronous.receipt, null);
  assert.equal(synchronous.counts, null);
  assert.equal(synchronous.digests, null);
  assert.equal(synchronous.closure, null);
  assert.equal(synchronous.bundle, null);
  assert.equal((await readDisplayReviewBundle({ directory, ...preparedGateway() })).ok, false);
}

test("all nine derived predicates refuse underlying corruption after complete DAG repair", async (t) => {
  const baseline = await captured(t), copies = root(t);
  const mutations = {
    identityClosed(directory) {
      editDocument(directory, "display-operation.json", (v) => { v.binding.sourceMediaSha256 = "0".repeat(64); });
    },
    catalogClosed(directory) {
      const target = path.join(directory, "evidence.jsonl");
      const records = fs.readFileSync(target, "utf8").trimEnd().split("\n").map(JSON.parse);
      records[0].text += " corrupt";
      fs.writeFileSync(target, records.map((record) => `${localJson(record)}\n`).join(""));
    },
    thumbnailsClosed(directory) {
      const target = path.join(directory, "thumbnails", fs.readdirSync(path.join(directory, "thumbnails"))[0]);
      fs.writeFileSync(target, corruptIdatWithValidCrc(fs.readFileSync(target)));
    },
    seekClosed(directory) {
      editDocument(directory, "display-manifest.json", (v) => { v.chapters[0].startMs++; });
    },
    semanticBytesClosed(directory) {
      fs.appendFileSync(path.join(directory, "artifact.json"), "\n");
    },
    displayManifestClosed(directory) {
      editDocument(directory, "display-manifest.json", (v) => { v.frames[0].sourceEvidenceId = `mtr_${"f".repeat(32)}`; });
    },
    displayPixelsClosed(directory) {
      const manifest = JSON.parse(fs.readFileSync(path.join(directory, "display-manifest.json")));
      const bytes = buildPng(16, 12, 99), frame = manifest.frames[0];
      fs.writeFileSync(path.join(directory, "display", `${frame.frameId}.png`), bytes);
      editDocument(directory, "display-manifest.json", (v) => { v.frames[0].pngSha256 = hash(bytes); v.frames[0].byteLength = bytes.length; });
    },
    generationClosed(directory) {
      editDocument(directory, "display-operation.json", (v) => { v.displayGenerationId = "22222222-3333-4444-8555-666666666666"; });
    },
    cleanupClosed(directory) {
      editDocument(directory, "display-operation.json", (v) => { v.counters.elapsedMs = 120001; });
    }
  };
  for (const [predicate, mutate] of Object.entries(mutations)) await t.test(predicate, async () => {
    const directory = path.join(copies, predicate);
    fs.cpSync(baseline.bundle.directory, directory, { recursive: true });
    mutate(directory);
    rehashDag(directory, { rebuildSeek: true });
    await assertReaderRefusal(directory);
  });
});

test("exact inventory rejects links, extra/missing payloads and noncanonical lines", async (t) => {
  const baseline = await captured(t), copies = root(t);
  for (const mutation of ["symlink", "hardlink", "unknown", "missing-artifact", "missing-projection", "missing-evidence", "duplicate", "order", "LF"]) {
    await t.test(mutation, async () => {
      const directory = path.join(copies, mutation);
      fs.cpSync(baseline.bundle.directory, directory, { recursive: true });
      if (mutation === "symlink" || mutation === "hardlink") {
        const target = path.join(directory, "artifact.json"), external = path.join(copies, `${mutation}-owned.json`);
        fs.copyFileSync(target, external); fs.unlinkSync(target);
        if (mutation === "symlink") fs.symlinkSync(external, target);
        else fs.linkSync(external, target);
        rehashDag(directory);
      } else if (mutation === "unknown" || mutation.startsWith("missing-")) {
        if (mutation === "unknown") fs.writeFileSync(path.join(directory, "raw-attachment.json"), "{}");
        else fs.unlinkSync(path.join(directory, { "missing-artifact": "artifact.json", "missing-projection": "semantic-projection.json", "missing-evidence": "evidence.jsonl" }[mutation]));
        rehashDag(directory, { rebuildPayloads: true });
      } else {
        const inventory = path.join(directory, "PRIVATE_MANIFEST.sha256"), lines = fs.readFileSync(inventory, "utf8").trimEnd().split("\n");
        if (mutation === "duplicate") lines.splice(1, 0, lines[0]);
        if (mutation === "order") [lines[0], lines[1]] = [lines[1], lines[0]];
        fs.writeFileSync(inventory, lines.join("\n") + (mutation === "LF" ? "" : "\n"));
      }
      await assertReaderRefusal(directory);
    });
  }
});

test("nonnull source evidence closes pixels/time without requiring chapter citation", async (t) => {
  const input = fixture({ referenceFirstFrame: true });
  assert.ok(!input.manifest.chapters[0].evidenceIds.includes(input.manifest.frames[0].sourceEvidenceId));
  const output = await captureDisplayGeneration({ ...input, privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  assert.equal(readDisplayBundle({ directory: output.bundle.directory, ...preparedGateway() }).ok, true);
});

for (const reference of ["unknown", "wrong-kind", "wrong-time-pixels"]) test(`sourceEvidenceId refuses ${reference} after DAG repair`, async (t) => {
  const output = await captured(t), directory = output.bundle.directory;
  editDocument(directory, "display-manifest.json", (v) => {
    v.frames[0].sourceEvidenceId = reference === "unknown" ? `mtr_${"f".repeat(32)}` : fixture().evidence[reference === "wrong-kind" ? 0 : 1].evidenceId;
  });
  rehashDag(directory, { rebuildSeek: true });
  await assertReaderRefusal(directory);
});

test("semantic thumbnails decode approved ancillary PNGs and reject corrupt compressed pixels", async (t) => {
  const valid = fixture(), thumbnail = valid.thumbnails[0];
  const body = Buffer.concat([Buffer.from("pHYs"), Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, 0])]);
  const length = Buffer.alloc(4), crc = Buffer.alloc(4); length.writeUInt32BE(9); crc.writeUInt32BE(crc32(body));
  thumbnail.bytes = Buffer.concat([thumbnail.bytes.subarray(0, 33), length, body, crc, thumbnail.bytes.subarray(33)]);
  assert.equal(isStrictPng(thumbnail.bytes), true);
  const output = await captureDisplayGeneration({ ...valid, privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  const invalid = fixture();
  invalid.thumbnails[0].bytes = corruptIdatWithValidCrc(invalid.thumbnails[0].bytes);
  const refused = await captureDisplayGeneration({ ...invalid, privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(refused.ok, false);
  assert.equal(refused.code, "B6_DISPLAY_CAPTURE_PIXEL_INVALID");
});

test("initial capture derives all nine predicates from facts instead of caller flags", async (t) => {
  const mutations = {
    identityClosed(input) { input.source.taskId = `media_task_${"f".repeat(32)}`; },
    catalogClosed(input) { input.evidence[0].text += " corrupt"; },
    thumbnailsClosed(input) { input.thumbnails[0].bytes = corruptIdatWithValidCrc(input.thumbnails[0].bytes); },
    seekClosed(input) { input.manifest.frames[0].requestedTarget = { numerator: "5", denominator: "1" }; },
    semanticBytesClosed(input) { input.derivativeBytes = Buffer.concat([input.derivativeBytes, Buffer.from("\n")]); },
    displayManifestClosed(input) { input.manifest.frames[0].sourceEvidenceId = input.evidence[0].evidenceId; },
    displayPixelsClosed(input) { input.manifest.frames[0].pixelSha256 = "0".repeat(64); },
    generationClosed(input) { input.operation.displayGenerationId = "22222222-3333-4444-8555-666666666666"; },
    cleanupClosed(input) { input.operation.counters.elapsedMs = 120001; }
  };
  for (const [predicate, mutate] of Object.entries(mutations)) await t.test(predicate, async () => {
    const input = fixture(); mutate(input);
    // Keep the transport/manifest commitment current so the mutated fact,
    // rather than an accidentally stale manifest hash, decides closure.
    input.operation.manifestSha256 = hash(encode(input.manifest));
    const outcome = await captureDisplayGeneration({ ...input, privateRootDirectory: root(t), ...preparedGateway() });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.receipt, null);
    assert.equal(outcome.bundle, null);
  });
});

test("A04 removing an uncited catalog record cannot close a fully rehashed bundle", async (t) => {
  const input = fixture({ referenceFirstFrame: true });
  const uncited = input.evidence[1].evidenceId;
  const artifact = JSON.parse(input.derivativeBytes);
  const citations = [artifact.brief, ...artifact.claims, ...artifact.chapters, ...artifact.regions]
    .flatMap((item) => item.evidenceIds);
  assert.equal(citations.includes(uncited), false);
  input.manifest.frames[0].sourceEvidenceId = null;
  input.operation.manifestSha256 = hash(encode(input.manifest));
  const output = await captureDisplayGeneration({ ...input, privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  const directory = output.bundle.directory;
  const before = fs.readFileSync(path.join(directory, "artifact.json"));
  const target = path.join(directory, "evidence.jsonl");
  const records = fs.readFileSync(target, "utf8").trimEnd().split("\n").map(JSON.parse);
  fs.writeFileSync(target, records.filter((record) => record.evidenceId !== uncited)
    .map((record) => `${localJson(record)}\n`).join(""));
  editDocument(directory, "semantic-projection.json", (value) => {
    value.evidenceCatalog = value.evidenceCatalog.filter((record) => record.evidenceId !== uncited);
  });
  fs.unlinkSync(path.join(directory, "thumbnails", `${uncited}.png`));
  editDocument(directory, "capture-receipt.json", (value) => { value.counts.evidence--; value.counts.thumbnails--; });
  rehashDag(directory, { rebuildPayloads: true });
  assert.deepEqual(fs.readFileSync(path.join(directory, "artifact.json")), before);
  await assertReaderRefusal(directory);
});

test("T25 blind public leaves and nested objects reject authored secrets, paths and Provider fields without rewriting", async (t) => {
  const output = await captured(t);
  const reread = readBlindBundle({ directory: output.bundle.directory, ...preparedGateway() });
  assert.equal(reread.ok, true);
  const projection = buildBlindProjectionV2(reread.blind);
  assert.equal(projectionPrivacyDefectsV2(projection).ok, true);
  const leaves = [], objects = [];
  const walk = (value, path = []) => {
    if (value && typeof value === "object") {
      if (!Array.isArray(value)) objects.push(path);
      for (const [key, child] of Object.entries(value)) walk(child, [...path, key]);
    } else leaves.push(path);
  };
  walk(projection);
  for (const path of leaves) for (const [sentinel, code] of [
    ["sk-ownedfixture0000000000000000", "B6_BLIND_SECRET_LEAK"],
    ["/home/owned-fixture/private-source.wav", "B6_BLIND_ABSOLUTE_PATH"]
  ]) {
    const changed = structuredClone(projection);
    const parent = path.slice(0, -1).reduce((value, key) => value[key], changed);
    parent[path.at(-1)] = sentinel;
    const before = JSON.stringify(changed);
    const verdict = projectionPrivacyDefectsV2(changed);
    assert.equal(verdict.ok, false, path.join("."));
    assert.ok(verdict.defects.some((entry) => entry.code === code), `${code}: ${path.join(".")}`);
    assert.equal(JSON.stringify(changed), before);
  }
  for (const path of objects) for (const key of PROVIDER_IDENTITY_FIELDS) {
    const changed = structuredClone(projection);
    const object = path.reduce((value, key) => value[key], changed);
    object[key] = "owned-offline-provider";
    const verdict = projectionPrivacyDefectsV2(changed);
    assert.equal(verdict.ok, false, `${path.join(".")}.${key}`);
    assert.ok(verdict.defects.some((entry) => entry.code === "B6_BLIND_PROVIDER_LEAK"));
  }
});

test("T25 capture refuses private original artifact text without redacting or rewriting its bytes", async (t) => {
  // A complete authored PCM WAV containing one silent sample, not a signature-only fake.
  const wav = Buffer.alloc(46);
  wav.write("RIFF", 0); wav.writeUInt32LE(38, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(16000, 24); wav.writeUInt32LE(32000, 28);
  wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
  wav.write("data", 36); wav.writeUInt32LE(2, 40);
  for (const [kind, sentinel] of Object.entries({
    secret: "sk-ownedfixture0000000000000000", path: "/home/owned-fixture/private-source.wav",
    provider: "minimax-ownedfixture00000000", rawMedia: `data:audio/wav;base64,${wav.toString("base64")}`
  })) await t.test(kind, async () => {
    const input = authoredSemanticChange(fixture(), (d) => {
      d.brief.text = kind === "rawMedia" ? sentinel : `${d.brief.text} ${sentinel}`;
    });
    assert.equal(validateV21Artifact(JSON.parse(input.derivativeBytes)).ok, true,
      "the authored negative must not rely on an invalid original derivative shape");
    const original = Buffer.from(input.derivativeBytes), directory = root(t);
    const output = await captureDisplayGeneration({ ...input, privateRootDirectory: directory, ...preparedGateway() });
    assert.equal(output.ok, false, `${kind}: capture must refuse, never redact to obtain a success`);
    assert.equal(output.code, "B6_BUNDLE_MANIFEST_DRIFT");
    assert.equal(output.bundle, null);
    assert.equal(output.receipt, null);
    assert.deepEqual(input.derivativeBytes, original);
    const artifact = path.join(directory, `display-${input.source.order}-${input.source.bvid}`, "artifact.json");
    if (fs.existsSync(artifact)) assert.deepEqual(fs.readFileSync(artifact), original);
    assert.equal(fs.existsSync(path.join(directory, "blind", `display-${input.source.order}-${input.source.bvid}.json`)), false);
  });
});

test("A14 actual private receipt identities in free text refuse at capture and every bundle reader", async (t) => {
  const baseline = await captured(t), copies = root(t);
  for (const key of ["providerId", "modelId", "endpointClass"]) await t.test(key, async () => {
    const input = authoredSemanticChange(fixture(), (d) => {
      d.brief.text = `The private identity is ${d.receipt[key]}. This is an authored leak.`;
    });
    const identity = JSON.parse(input.derivativeBytes).receipt[key];
    assert.equal(SECRET_PATTERNS.some((pattern) => pattern.test(identity)), false,
      "this must exercise receipt-bound identity detection, not the secret regex");
    assert.equal(validateV21Artifact(JSON.parse(input.derivativeBytes)).ok, true);
    const original = Buffer.from(input.derivativeBytes), captureRoot = root(t);
    const refused = await captureDisplayGeneration({ ...input, privateRootDirectory: captureRoot, ...preparedGateway() });
    assert.equal(refused.ok, false);
    assert.equal(refused.code, "B6_BUNDLE_MANIFEST_DRIFT");
    assert.equal(refused.bundle, null);
    assert.deepEqual(input.derivativeBytes, original);
    assert.deepEqual(fs.readdirSync(captureRoot), [], "the staged leak must not publish a blind input");

    const directory = path.join(copies, key);
    fs.cpSync(baseline.bundle.directory, directory, { recursive: true });
    fs.writeFileSync(path.join(directory, "artifact.json"), input.derivativeBytes);
    fs.writeFileSync(path.join(directory, "semantic-projection.json"), encode(input.semanticProjection));
    fs.writeFileSync(path.join(directory, "display-manifest.json"), encode(input.manifest));
    fs.writeFileSync(path.join(directory, "display-operation.json"), encode(input.operation));
    editDocument(directory, "review-binding.json", (value) => { value.binding = input.manifest.binding; });
    rehashDag(directory, { rebuildSeek: true });
    const read = (file) => JSON.parse(fs.readFileSync(path.join(directory, file)));
    const document = { ...baseline.bundle.bundleDocument, artifactBase64: input.derivativeBytes.toString("base64"),
      semanticProjection: input.semanticProjection, displayManifest: read("display-manifest.json"),
      seekMap: read("seek-map.json"), captureManifest: read("capture-manifest.json"),
      reviewBinding: read("review-binding.json"), captureReceipt: read("capture-receipt.json") };
    const shape = await validateFrozenDocument({ bytes: encode(document), schemaId: V2_SCHEMA_IDS.reviewBundle, ...preparedGateway() });
    assert.equal(shape.ok, true, JSON.stringify(shape));
    for (const result of [
      readDisplayBundle({ directory, ...preparedGateway(), receiptIdentities: [] }),
      await readDisplayReviewBundle({ directory, ...preparedGateway() }),
      readBlindBundle({ directory, ...preparedGateway() })
    ]) {
      assert.equal(result.ok, false);
      assert.equal(result.code, "B6_BLIND_PROVIDER_LEAK");
      assert.equal(JSON.stringify(result).includes(identity), false, "diagnostics must not echo private identities");
    }
    assert.deepEqual(fs.readFileSync(path.join(directory, "artifact.json")), original);
  });
});

test("A14 an ordinary vendor word is not a universal blacklist and checked blind bytes match the admitted snapshot", async (t) => {
  const input = authoredSemanticChange(fixture(), (d) => { d.brief.text += " MiniMax is a word in this example."; });
  const original = Buffer.from(input.derivativeBytes), captureRoot = root(t);
  const output = await captureDisplayGeneration({ ...input, privateRootDirectory: captureRoot, ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  const reread = readBlindBundle({ directory: output.bundle.directory, ...preparedGateway() });
  assert.equal(reread.ok, true);
  const expected = buildBlindProjectionV2(reread.blind);
  const written = JSON.parse(fs.readFileSync(output.bundle.blindProjectionPath));
  assert.deepEqual(written, expected);
  assert.equal(written.content.brief.text, JSON.parse(original).brief.text);
  for (const key of ["providerId", "modelId", "endpointClass"]) {
    assert.equal(JSON.stringify(written).includes(JSON.parse(original).receipt[key]), false);
  }
  assert.deepEqual(fs.readFileSync(path.join(output.bundle.directory, "artifact.json")), original);
});

test("A14 a similarly named nested PNG field is not an approved transport exclusion", () => {
  const input = fixture(), identity = JSON.parse(input.derivativeBytes).receipt.providerId;
  const projection = { review: { reviewBindingSha256: "a".repeat(64), protocol: input.protocol },
    evidence: [], content: { nested: { pngBase64: `This text discloses ${identity}.` } } };
  const verdict = projectionPrivacyDefectsV2(projection, { receiptIdentities: [identity] });
  assert.equal(verdict.ok, false);
  assert.ok(verdict.defects.some((entry) => entry.code === "B6_BLIND_PROVIDER_LEAK"));
  assert.equal(JSON.stringify(verdict).includes(identity), false);
});

test("A15 an actual source-media hash in an allowed receipt digest slot fails reread after outer-seal-only repair", async (t) => {
  const output = await captured(t), directory = output.bundle.directory;
  const artifact = fs.readFileSync(path.join(directory, "artifact.json"));
  const sourceHash = output.bundle.bundleDocument.displayManifest.binding.sourceMediaSha256;
  const receiptPath = path.join(directory, "capture-receipt.json"), receipt = JSON.parse(fs.readFileSync(receiptPath));
  assert.notEqual(receipt.digests.artifactSha256, sourceHash);
  receipt.digests.artifactSha256 = sourceHash;
  fs.writeFileSync(receiptPath, encode(receipt));
  rehashOuter(directory);
  const shape = await validateFrozenDocument({ bytes: fs.readFileSync(receiptPath),
    schemaId: V2_SCHEMA_IDS.captureReceipt, ...preparedGateway() });
  assert.equal(shape.ok, true, JSON.stringify(shape));
  await assertReaderRefusal(directory);
  assert.deepEqual(fs.readFileSync(path.join(directory, "artifact.json")), artifact);
  assert.equal(JSON.parse(fs.readFileSync(receiptPath)).digests.artifactSha256, sourceHash);
});

test("MANIFEST-01 two chapters cannot share one frame after complete DAG repair", async (t) => {
  const output = await captured(t), directory = output.bundle.directory;
  const original = fs.readFileSync(path.join(directory, "artifact.json"));
  editDocument(directory, "display-manifest.json", (manifest) => {
    assert.equal(manifest.chapters.length, 2);
    assert.equal(new Set(manifest.frames.map((frame) => frame.frameId)).size, 2);
    manifest.chapters[1].frameId = manifest.chapters[0].frameId;
  });
  rehashDag(directory, { rebuildSeek: true });
  const manifestBytes = fs.readFileSync(path.join(directory, "display-manifest.json"));
  const manifest = JSON.parse(manifestBytes);
  assert.equal(manifest.chapters[0].frameId, manifest.chapters[1].frameId);
  const shape = await validateFrozenDocument({ bytes: manifestBytes,
    schemaId: "https://navia.local/contracts/gc-b6ae/product/manifest/v1", ...preparedGateway() });
  assert.equal(shape.ok, true, JSON.stringify(shape));
  await assertReaderRefusal(directory);
  assert.deepEqual(fs.readFileSync(path.join(directory, "artifact.json")), original);
});

test("A04 chapter citation order alone is immutable after all manifest hashes are repaired", async (t) => {
  const input = authoredSemanticChange(fixture(), (d) => {
    d.chapters[1].evidenceIds.push(d.chapters[0].evidenceIds[0]);
  });
  const output = await captureDisplayGeneration({ ...input, privateRootDirectory: root(t), ...preparedGateway() });
  assert.equal(output.ok, true, JSON.stringify(output));
  const directory = output.bundle.directory;
  assert.equal((await readDisplayReviewBundle({ directory, ...preparedGateway() })).ok, true);
  const artifactBytes = fs.readFileSync(path.join(directory, "artifact.json"));
  const projectionBytes = fs.readFileSync(path.join(directory, "semantic-projection.json"));
  const original = JSON.parse(artifactBytes).chapters.find((chapter) => new Set(chapter.evidenceIds).size >= 2);
  assert.ok(original, "the positive fixture must have two distinct original chapter citations");
  editDocument(directory, "display-manifest.json", (value) => {
    const chapter = value.chapters.find((item) => item.chapterId === original.chapterId);
    chapter.evidenceIds.reverse();
    assert.notDeepEqual(chapter.evidenceIds, original.evidenceIds);
    assert.equal(chapter.startMs, original.startMs);
    assert.equal(chapter.endMs, original.endMs);
  });
  rehashDag(directory, { rebuildSeek: true });
  assert.deepEqual(fs.readFileSync(path.join(directory, "artifact.json")), artifactBytes);
  assert.deepEqual(fs.readFileSync(path.join(directory, "semantic-projection.json")), projectionBytes);
  await assertReaderRefusal(directory);
});

for (const citationKind of ["unknown evidence", "actual display UUID"])
for (const owner of ["brief", "claim", "chapter", "region"]) test(`synchronous reader resolves ${owner} citations after full rehash (${citationKind})`, async (t) => {
  const output = await captured(t), directory = output.bundle.directory;
  const artifact = JSON.parse(fs.readFileSync(path.join(directory, "artifact.json")));
  const container = { brief: artifact.brief, claim: artifact.claims[0], chapter: artifact.chapters[0], region: artifact.regions[0] }[owner];
  const citation = citationKind === "actual display UUID"
    ? output.bundle.bundleDocument.reviewBinding.displayGenerationId : `mtr_${"f".repeat(32)}`;
  assert.equal(output.bundle.bundleDocument.evidence.some((record) => record.evidenceId === citation), false);
  container.evidenceIds = [citation];
  const bytes = encode(artifact);
  fs.writeFileSync(path.join(directory, "artifact.json"), bytes);
  editDocument(directory, "display-manifest.json", (v) => {
    v.binding.derivativeSha256 = hash(bytes);
    if (owner === "chapter") v.chapters[0].evidenceIds = container.evidenceIds;
  });
  const binding = JSON.parse(fs.readFileSync(path.join(directory, "display-manifest.json"))).binding;
  editDocument(directory, "display-operation.json", (v) => { v.binding = binding; });
  editDocument(directory, "review-binding.json", (v) => { v.binding = binding; });
  editDocument(directory, "semantic-projection.json", (v) => {
    v.grounded = { brief: artifact.brief, claims: artifact.claims, regions: artifact.regions };
    if (owner === "chapter") v.outline.chapters[0].evidenceIds = container.evidenceIds;
  });
  rehashDag(directory, { rebuildSeek: true });
  await assertReaderRefusal(directory);
});

for (const drift of ["authorityEpoch", "semanticGeneration", "displayGeneration", "revokedRoute"]) {
  test(`post-frame authenticated fence refuses ${drift}`, async () => {
    const input = fixture();
    let framesRead = 0;
    const fetchImpl = async (url) => {
      if (url.includes("/frames/")) {
        framesRead++;
        return new Response(input.frames.find((frame) => url.endsWith(frame.frameId)).bytes);
      }
      if (url.endsWith("/workspace")) {
        assert.equal(framesRead, input.frames.length);
        const binding = structuredClone(input.manifest.binding);
        if (drift === "authorityEpoch") binding.authorityEpoch++;
        if (drift === "semanticGeneration") binding.semanticGenerationId = "22222222-3333-4444-8555-666666666666";
        return Response.json({ ok: true, data: { workspace: { semanticState: "current", binding,
          display: { state: "committed", operationId: input.operation.operationId,
            generationId: drift === "displayGeneration" ? "22222222-3333-4444-8555-666666666666" : input.operation.displayGenerationId,
            manifestSha256: input.operation.manifestSha256 } } } });
      }
      if (url.includes("/display-generations/")) {
        if (drift === "revokedRoute" && framesRead === input.frames.length) return new Response(null, { status: 403 });
        return Response.json({ ok: true, data: { manifest: input.manifest } });
      }
      return Response.json({ ok: true, data: { operation: input.operation } });
    };
    const result = await runDisplayGeneration({ runtimePort: 1, taskId: input.source.taskId, headers: {},
      binding: input.manifest.binding, idempotencyKey: "fixture", fetchImpl });
    assert.equal(result.ok, false);
    assert.equal(framesRead, input.frames.length);
    assert.equal(result.operation.operationId, input.operation.operationId);
  });
}
