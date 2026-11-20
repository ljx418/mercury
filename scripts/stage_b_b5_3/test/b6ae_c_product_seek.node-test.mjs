// A11/P04: actual product owner, one bounded private batch, no local hash fallback.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ProductSeekError, productSeekTargetDigests, PRODUCT_SEEK_TRANSPORT,
  PRODUCT_SEEK_SOURCE } from "../lib/product_seek.mjs";
import { seekTargetSha256 } from "../lib/display_v2.mjs";
import { isPublicFailureCode } from "../lib/stable_failure_codes.mjs";
import { captureDisplayGeneration, readDisplayBundle, readDisplayReviewBundle } from "../lib/display_capture.mjs";
import { completeDisplayCaptureFixture, preparedGateway } from "./_fixtures/complete_display_capture_fixture.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const VERSION = "navia-product-seek-digests/private-v1";
const GOLDEN = "bf0f8b6f4ab18a0342897eb90e6a79a4a445b46a3214158d61785413d0b4ed48";
const target = {
  binding: {
    taskId: "media_task_" + "a".repeat(32), taskRevision: 1,
    sourceIdentity: "portal:bilibili:BV11fixture:41828944992:p1",
    sourceBindingId: "00000000-0000-4000-8000-0000000000aa", sourceMediaSha256: "1".repeat(64),
    dependencyGeneration: "depgen_" + "c".repeat(64),
    semanticGenerationId: "00000000-0000-4000-8000-0000000000bb",
    evidenceCatalogSha256: "6".repeat(64), derivativeSha256: "2".repeat(64),
    providerReceiptSha256: "3".repeat(64), authorityEpoch: 1,
  },
  displayGenerationId: "11111111-2222-4333-8444-555555555555",
  manifestSha256: "4".repeat(64), chapterId: "chapter_" + "0".repeat(16),
  frameId: "00000000-0000-4000-8000-000000000064", seekTarget: { numerator: "3", denominator: "2" },
};
const second = { ...target, chapterId: "chapter_" + "1".repeat(16) };
const response = (digests = [GOLDEN, GOLDEN]) => Buffer.from(JSON.stringify({ version: VERSION, digests }));
const childResult = (extra = {}) => ({ status: 0, signal: null, stdout: response(), stderr: Buffer.alloc(0), ...extra });
function rejects(action, code) {
  assert.throws(action, (error) => error instanceof ProductSeekError
    && error.code === "B6_CAPTURE_SEEK_UNCLOSED" && error.reason === code
    && isPublicFailureCode(error.code, { reviewFamily: "v2" }));
}
function root(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "b6ae-product-seek-"));
  fs.chmodSync(directory, 0o700);
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test("actual sealed product seek owner matches the literal shared LF six-field golden", () => {
  const options = preparedGateway();
  assert.equal(seekTargetSha256(target, options), GOLDEN);
  const digests = productSeekTargetDigests([target, second], options);
  assert.equal(digests[0], GOLDEN);
  assert.notEqual(digests[1], GOLDEN);
  assert.equal(digests[1], seekTargetSha256(second, options));
  const changed = { ...target, binding: { ...target.binding, authorityEpoch: 2 } };
  assert.notEqual(productSeekTargetDigests([changed, second], options)[0], GOLDEN);
  const incomplete = { ...target, binding: { ...target.binding } };
  delete incomplete.binding.sourceMediaSha256;
  rejects(() => productSeekTargetDigests([incomplete, second], options), "B6_SEEK_OWNER_FAILED");
});

test("one batch uses only the explicit prepared interpreter and derived sealed source root", () => {
  const options = preparedGateway(), calls = [];
  const digests = productSeekTargetDigests(Array.from({ length: 12 }, () => target), {
    ...options,
    spawnSyncImpl(command, args, settings) {
      calls.push({ command, args, settings });
      return childResult({ stdout: response(Array(12).fill(GOLDEN)) });
    },
  });
  assert.equal(digests.length, 12);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, options.preparedPythonPath);
  assert.deepEqual(calls[0].args, ["-I", "-B", PRODUCT_SEEK_SOURCE]);
  assert.equal(calls[0].settings.env.NAVIA_SEEK_RUNTIME_SOURCE_ROOT, path.join(REPO, "services/local-runtime"));
  assert.equal(calls[0].settings.env.PATH, undefined);
  assert.equal(calls[0].settings.timeout, PRODUCT_SEEK_TRANSPORT.milliseconds);
  assert.equal(calls[0].settings.killSignal, "SIGKILL");
  const request = JSON.parse(calls[0].settings.input);
  assert.equal(request.targets.length, 12);
  assert.deepEqual(request.targets[0], target);
});

test("missing authority, wrong batch size and oversized input refuse before any spawn", () => {
  const options = preparedGateway();
  let spawns = 0;
  const noSpawn = () => { spawns += 1; throw new Error("must not spawn"); };
  for (const preparedPythonPath of [null, "python3"]) {
    rejects(() => productSeekTargetDigests([target, second], { ...options, preparedPythonPath, spawnSyncImpl: noSpawn }), "B6_SEEK_OWNER_MISSING");
  }
  rejects(() => productSeekTargetDigests([target], { ...options, spawnSyncImpl: noSpawn }), "B6_SEEK_INPUT_INVALID");
  rejects(() => productSeekTargetDigests(Array(13).fill(target), { ...options, spawnSyncImpl: noSpawn }), "B6_SEEK_INPUT_INVALID");
  rejects(() => productSeekTargetDigests([target, second], { ...options, contractRoot: "/unrelated/contracts", spawnSyncImpl: noSpawn }), "B6_SEEK_OWNER_MISSING");
  rejects(() => productSeekTargetDigests([target, second], { ...options, spawnSyncImpl: noSpawn,
    transport: { ...PRODUCT_SEEK_TRANSPORT, inputBytes: 16 } }), "B6_SEEK_INPUT_INVALID");
  assert.equal(spawns, 0);
});

test("process and pipe faults cannot become successful digest batches", () => {
  for (const result of [
    childResult({ status: 1 }), childResult({ signal: "SIGKILL" }),
    childResult({ error: { code: "ETIMEDOUT" } }), childResult({ error: { code: "EPIPE" } }),
    childResult({ stdout: Buffer.alloc(PRODUCT_SEEK_TRANSPORT.outputBytes + 1) }),
    childResult({ stderr: Buffer.alloc(PRODUCT_SEEK_TRANSPORT.stderrBytes + 1) }),
  ]) {
    rejects(() => productSeekTargetDigests([target, second], { ...preparedGateway(),
      spawnSyncImpl: () => result }), "B6_SEEK_OWNER_FAILED");
  }
  rejects(() => productSeekTargetDigests([target, second], { ...preparedGateway(),
    spawnSyncImpl: () => { throw new Error("private process detail"); } }), "B6_SEEK_OWNER_FAILED");
});

test("the private child response is exact typed bounded digests, never arbitrary output", () => {
  for (const stdout of [
    Buffer.from("not json"), response([GOLDEN]), response([GOLDEN.toUpperCase(), GOLDEN]),
    Buffer.from(JSON.stringify({ version: VERSION, digests: [GOLDEN, GOLDEN], extra: "private" })),
    Buffer.from('{"version":"' + VERSION + '","digests":[],"digests":[]}'),
  ]) {
    rejects(() => productSeekTargetDigests([target, second], { ...preparedGateway(),
      spawnSyncImpl: () => childResult({ stdout }) }), "B6_SEEK_OWNER_INVALID");
  }
});

function instrumentedOwner(directory) {
  const runtime = path.join(directory, "sealed-runtime");
  const parts = ["navia_runtime", "modules", "media_companion", "display_representation"];
  let current = runtime;
  for (const part of parts) {
    current = path.join(current, part);
    fs.mkdirSync(current, { recursive: true });
    fs.writeFileSync(path.join(current, "__init__.py"), 'raise AssertionError("aggregate Runtime initializer must not run in seek transport")\n');
  }
  const source = path.join(REPO, "services/local-runtime", ...parts);
  for (const name of ["seek.py", "contracts.py"]) fs.copyFileSync(path.join(source, name), path.join(current, name));
  const marker = path.join(directory, "actual-owner-calls.jsonl");
  const seekPath = path.join(current, "seek.py");
  fs.appendFileSync(seekPath, `\nimport os as _probe_os\n_original_owner = seek_target_sha256\ndef seek_target_sha256(**kwargs):\n    with open(${JSON.stringify(marker)}, "a") as proof:\n        proof.write(str(_probe_os.getpid()) + "\\n")\n    return _original_owner(**kwargs)\n`);
  return { runtime, marker, seekPath };
}

test("actual sealed seek loading bypasses aggregate Runtime initializers", (t) => {
  const owned = instrumentedOwner(root(t));
  const digests = productSeekTargetDigests([target, second], {
    ...preparedGateway(), runtimeSourceRoot: owned.runtime,
  });
  assert.equal(digests[0], GOLDEN);
  assert.equal(fs.readFileSync(owned.marker, "utf8").trim().split("\n").length, 2);
  let packageRoot = owned.runtime;
  for (const part of ["navia_runtime", "modules", "media_companion", "display_representation"]) {
    packageRoot = path.join(packageRoot, part);
    assert.equal(fs.existsSync(path.join(packageRoot, "__pycache__")), false);
  }
});

test("capture and both rereaders batch the actual product owner with no local fallback", async (t) => {
  const directory = root(t), owned = instrumentedOwner(directory);
  const options = { ...preparedGateway(), runtimeSourceRoot: owned.runtime };
  const privateRoot = path.join(directory, "capture");
  fs.mkdirSync(privateRoot, { mode: 0o700 });
  const captured = await captureDisplayGeneration({ ...completeDisplayCaptureFixture(),
    privateRootDirectory: privateRoot, ...options });
  assert.equal(captured.ok, true, JSON.stringify(captured));
  const calls = fs.readFileSync(owned.marker, "utf8").trim().split("\n");
  const batches = new Map();
  for (const pid of calls) batches.set(pid, (batches.get(pid) ?? 0) + 1);
  assert.equal(batches.size, 4); // creation, staged reread, post-schema reread, blind reread
  assert.deepEqual([...batches.values()], [2, 2, 2, 2]);
  let packageRoot = owned.runtime;
  for (const part of ["navia_runtime", "modules", "media_companion", "display_representation"]) {
    packageRoot = path.join(packageRoot, part);
    assert.equal(fs.existsSync(path.join(packageRoot, "__pycache__")), false);
  }
  assert.equal(readDisplayBundle({ directory: captured.bundle.directory, ...options }).ok, true);
  assert.equal(readDisplayBundle({ directory: captured.bundle.directory }).ok, false);
  assert.equal((await readDisplayReviewBundle({ directory: captured.bundle.directory, ...options })).ok, true);
  fs.appendFileSync(owned.seekPath, '\ndef seek_target_sha256(**kwargs):\n    raise RuntimeError("owned product boundary fault")\n');
  assert.equal(readDisplayBundle({ directory: captured.bundle.directory, ...options }).ok, false);
  assert.equal((await readDisplayReviewBundle({ directory: captured.bundle.directory, ...options })).ok, false);
  const refused = await captureDisplayGeneration({ ...completeDisplayCaptureFixture(),
    privateRootDirectory: privateRoot, ...options });
  assert.equal(refused.ok, false);
});
