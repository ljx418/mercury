// The GC-B6AE private display capture and strict PNG reader.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHash } from "node:crypto";
import { captureDisplayGeneration, resolveDisplayCaptureRoot } from "../lib/display_capture.mjs";
import { decodePngRgb24, pngPixelSha256 } from "../lib/png_reader.mjs";
import { buildPng, buildManifest, captureInput, preparedGateway } from "./_fixtures/display_bundle_fixture.mjs";

function privateRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "b6ae-capture-"));
  fs.chmodSync(root, 0o700);
  return root;
}

test("the strict PNG reader decodes a real image", async () => {
  const png = buildPng(16, 12, 7);
  const decoded = decodePngRgb24(png);
  assert.equal(decoded.width, 16);
  assert.equal(decoded.height, 12);
  assert.equal(decoded.rgb.length, 16 * 12 * 3);
  assert.equal(pngPixelSha256(png), createHash("sha256").update(decoded.rgb).digest("hex"));
});

test("the strict PNG reader refuses a broken CRC", async () => {
  const png = buildPng(16, 12, 7);
  const broken = Buffer.from(png);
  broken[broken.length - 5] ^= 0xff;
  assert.throws(() => decodePngRgb24(broken), (error) => error.code === "B6_BUNDLE_THUMBNAIL_INVALID");
});

test("the strict PNG reader refuses a trailing payload", async () => {
  const png = buildPng(16, 12, 7);
  const trailing = Buffer.concat([png, Buffer.from([0, 1, 2])]);
  assert.throws(() => decodePngRgb24(trailing), (error) => error.code === "B6_BUNDLE_THUMBNAIL_INVALID");
});

test("the capture writes the COMPLETE v2 bundle and proves the pixels", async () => {
  const root = privateRoot();
  try {
    const frames = [7, 19].map((pixel, index) => {
      const png = buildPng(16, 12, pixel);
      return {
        frameId: `00000000-0000-4000-8000-0000000000${64 + index}`,
        bytes: png,
        sha256: createHash("sha256").update(png).digest("hex"),
        pixelSha256: pngPixelSha256(png)
      };
    });
    const frame = frames[0];
    const outcome = await captureDisplayGeneration({ ...captureInput(frames), privateRootDirectory: root, ...preparedGateway() });
    assert.equal(outcome.ok, true, JSON.stringify(outcome));
    assert.equal(outcome.receipt.counts.displayFrames, 2);
    assert.equal(outcome.receipt.counts.evidence, 2);
    assert.equal(outcome.receipt.closure.seekClosed, true);
    assert.equal(outcome.receipt.closure.displayPixelsClosed, true);
    assert.equal(outcome.receipt.closure.displayManifestClosed, true);
    assert.equal(outcome.receipt.closure.semanticBytesClosed, true);
    assert.equal(outcome.receipt.closure.catalogClosed, true);
    assert.equal(outcome.receipt.closure.identityClosed, true);
    assert.equal(outcome.receipt.closure.generationClosed, true);
    assert.equal(outcome.receipt.closure.cleanupClosed, true);
    // The frozen layout: the seven payloads, the display images, the three
    // derived documents and the outer inventory.
    for (const name of [
      "artifact.json",
      "source.json",
      "semantic-projection.json",
      "evidence.jsonl",
      "display-manifest.json",
      "display-operation.json",
      "seek-map.json",
      "capture-manifest.json",
      "review-binding.json",
      "capture-receipt.json",
      "PRIVATE_MANIFEST.sha256"
    ]) {
      assert.ok(fs.existsSync(path.join(outcome.bundle.directory, name)), name);
    }
    assert.ok(fs.existsSync(path.join(outcome.bundle.directory, "display", `${frame.frameId}.png`)));
    // The capture manifest describes exactly the payload files and never
    // lists itself or a derived document.
    const manifestDocument = JSON.parse(fs.readFileSync(path.join(outcome.bundle.directory, "capture-manifest.json"), "utf8"));
    const described = manifestDocument.files.map((entry) => entry.path);
    assert.ok(described.includes("artifact.json"));
    assert.ok(described.includes(`display/${frame.frameId}.png`));
    assert.ok(!described.includes("capture-manifest.json"));
    assert.ok(!described.includes("review-binding.json"));
    assert.ok(!described.includes("capture-receipt.json"));
    assert.ok(!described.includes("PRIVATE_MANIFEST.sha256"));
    // The inventory lists every payload file and every derived document.
    const inventory = fs.readFileSync(path.join(outcome.bundle.directory, "PRIVATE_MANIFEST.sha256"), "utf8");
    for (const name of ["artifact.json", "capture-manifest.json", "review-binding.json", "capture-receipt.json"]) {
      assert.ok(inventory.includes(`  ${name}\n`), name);
    }
    const written = fs.readFileSync(path.join(outcome.bundle.directory, "display-manifest.json"), "utf8");
    assert.equal(createHash("sha256").update(Buffer.from(written, "utf8")).digest("hex"), outcome.bundle.displayManifestSha256);
    // The frozen DAG: the bundle digest commits the capture manifest and the
    // review binding only.
    const bindingBytes = fs.readFileSync(path.join(outcome.bundle.directory, "review-binding.json"));
    assert.equal(
      outcome.bundle.reviewBindingSha256,
      createHash("sha256")
        .update(Buffer.concat([
          Buffer.from("navia/gc-b6ae/acceptance/review-binding/v2", "utf8"),
          Buffer.from([0]),
          bindingBytes
        ]))
        .digest("hex")
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the capture refuses a frame whose pixels do not match", async () => {
  const root = privateRoot();
  try {
    const png = buildPng(16, 12, 7);
    const second = buildPng(16, 12, 19);
    const frames = [
      {
        frameId: "00000000-0000-4000-8000-000000000064",
        bytes: png,
        sha256: createHash("sha256").update(png).digest("hex"),
        pixelSha256: "0".repeat(64)
      },
      {
        frameId: "00000000-0000-4000-8000-000000000065",
        bytes: second,
        sha256: createHash("sha256").update(second).digest("hex"),
        pixelSha256: pngPixelSha256(second)
      }
    ];
    const outcome = await captureDisplayGeneration({ ...captureInput(frames), privateRootDirectory: root, ...preparedGateway() });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.code, "B6_DISPLAY_CAPTURE_PIXEL_INVALID");
    assert.equal(fs.readdirSync(root).length, 0, "a refused capture leaves nothing behind");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the capture refuses a manifest with a chapter count outside the contract", async () => {
  const root = privateRoot();
  try {
    const png = buildPng(16, 12, 7);
    const second = buildPng(16, 12, 19);
    const frames = [
      { frameId: "00000000-0000-4000-8000-000000000064", bytes: png, sha256: createHash("sha256").update(png).digest("hex"), pixelSha256: pngPixelSha256(png) },
      { frameId: "00000000-0000-4000-8000-000000000065", bytes: second, sha256: createHash("sha256").update(second).digest("hex"), pixelSha256: pngPixelSha256(second) }
    ];
    const manifest = buildManifest(frames);
    manifest.chapters = [];
    manifest.frames = [];
    const outcome = await captureDisplayGeneration({
      ...captureInput(frames, { manifest, frames: [] }),
      privateRootDirectory: root,
      ...preparedGateway()
    });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.code, "B6_DISPLAY_CAPTURE_MANIFEST_INVALID");
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the capture root must be a private directory outside the repository", async () => {
  const refused = resolveDisplayCaptureRoot("/tmp/not-existing-b6ae-root");
  assert.equal(refused.ok, false);
  const relative = resolveDisplayCaptureRoot("relative/path");
  assert.equal(relative.ok, false);
});
