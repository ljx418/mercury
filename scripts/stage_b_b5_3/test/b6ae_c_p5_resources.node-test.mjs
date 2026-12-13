// GC-B6AE-C (F4 / P5): the RESOURCE proof of the acceptance transport.
//
// The P5 duty: prove the LARGE VALID PNG bundles, the exact and the one
// over transport and resource limits, and the cleanup.  The D1 capacity
// arithmetic and the shape fixtures do NOT prove the subprocess behaviour.
//
// Every case below drives the PRODUCTION owners: the capture that builds
// the complete frozen bundle, the bounded transport that writes the
// payload, and the prepared Python child that validates the document
// against the sealed contract package with the complete Draft 2020-12
// validator.
//
// Large legal PNG bundles below are >1 MiB, not 240 MB. The separate raw
// transport boundary case sends exactly 256 MiB using legal JSON whitespace
// around the same valid bundle envelope, under the default 2 GiB/20 s child
// bounds. It is not a maximum-complexity or canonical 256 MiB bundle proof.

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { fileURLToPath } from "node:url";

import { captureDisplayGeneration } from "../lib/display_capture.mjs";
import { canonicalBytes } from "../lib/display_v2.mjs";
import { canonicalByteLength } from "../lib/strict_json.mjs";
import { crc32, decodePngRgb24 } from "../lib/png_reader.mjs";
import { isStrictPng } from "../lib/review_bundle.mjs";
import {
  SCHEMA_TRANSPORT,
  V2_SCHEMA_IDS,
  encodedBundleUpperBound,
  measureBundleParts,
  validateWithPreparedPython
} from "../lib/schema_validator.mjs";
import {
  buildNoisePng,
  captureInput,
  preparedGateway
} from "./_fixtures/display_bundle_fixture.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "../../..");
const CONTRACT_ROOT = path.join(REPO_ROOT, "docs/active/project/contracts/gc-b6ae");

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

function privateRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "b6ae-c-p5-"));
  fs.chmodSync(root, 0o700);
  return root;
}

/**
 * The METADATA of a bundle: the total UTF-8 JSON with the binary strings
 * replaced by empty strings.  It includes all the JSON framing.
 */
function metadataBytesOf(document) {
  const stripped = JSON.parse(JSON.stringify(document));
  const strip = (value) => {
    if (Array.isArray(value)) {
      for (const item of value) strip(item);
      return;
    }
    if (value && typeof value === "object") {
      for (const [key, item] of Object.entries(value)) {
        if (key.endsWith("Base64") && typeof item === "string") {
          value[key] = "";
          continue;
        }
        strip(item);
      }
    }
  };
  strip(stripped);
  return Buffer.byteLength(canonicalBytes(stripped), "utf8");
}

test("the real large legal PNG bundle passes the real prepared child", async () => {
  const root = privateRoot();
  try {
    // 1. A REAL, LARGE and DECODABLE PNG.
    const png = buildNoisePng(1024, 768, 7);
    assert.ok(png.length > 1024 * 1024, `the PNG must really be large: ${png.length}`);
    assert.equal(isStrictPng(png), true, "the PNG must be a legal PNG");
    const decoded = decodePngRgb24(png);
    assert.equal(decoded.width, 1024);
    assert.equal(decoded.height, 768);

    // 2. The COMPLETE contract self consistent bundle, built by the
    //    PRODUCTION capture owner.
    const frames = [
      {
        frameId: "00000000-0000-4000-8000-0000000000ff",
        bytes: png,
        sha256: sha256(png),
        pixelSha256: sha256(decoded.rgb),
        widthPx: decoded.width,
        heightPx: decoded.height
      },
      {
        frameId: "00000000-0000-4000-8000-0000000000fe",
        bytes: png,
        sha256: sha256(png),
        pixelSha256: sha256(decoded.rgb),
        widthPx: decoded.width,
        heightPx: decoded.height
      }
    ];
    const outcome = await captureDisplayGeneration({
      ...captureInput(frames),
      privateRootDirectory: root,
      ...preparedGateway()
    });
    assert.equal(outcome.ok, true, JSON.stringify(outcome.detail ?? outcome.receipt?.closure));
    assert.equal(outcome.receipt.status, "captured");
    assert.equal(outcome.receipt.closure.displayPixelsClosed, true);

    // 3. The REAL component bytes of the written bundle.
    const document = outcome.bundle.bundleDocument;
    const bytes = outcome.bundle.bundleDocumentBytes;
    assert.ok(bytes.length > 1024 * 1024, `the bundle document must really be large: ${bytes.length}`);
    const artifactBytes = Buffer.from(document.artifactBase64, "base64").length;
    const semanticPngBytes = document.thumbnails.map((item) => Buffer.from(item.pngBase64, "base64").length);
    const displayPngBytes = document.displayPngs.map((item) => Buffer.from(item.pngBase64, "base64").length);
    const metadataBytes = metadataBytesOf(document);
    const measurement = { metadataBytes, artifactBytes, semanticPngBytes, displayPngBytes };
    const measured = measureBundleParts(measurement);
    assert.equal(measured.ok, true, JSON.stringify(measured.problems));
    assert.ok(measured.upperBound <= SCHEMA_TRANSPORT.inputBytes);
    assert.ok(
      encodedBundleUpperBound(measurement) <= SCHEMA_TRANSPORT.inputBytes,
      "the encoded bound must stay inside the frozen input cap"
    );

    // 4. The SAME document through the bounded transport and the REAL
    //    prepared child: the raw facts of the run are recorded.
    const verdict = await validateWithPreparedPython({
      pythonPath: preparedGateway().preparedPythonPath,
      contractRoot: CONTRACT_ROOT,
      schemaId: V2_SCHEMA_IDS.reviewBundle,
      instance: document,
      measurement
    });
    assert.equal(verdict.ok, true, JSON.stringify(verdict.categories));
    assert.deepEqual(verdict.categories, []);
    assert.equal(verdict.exitCode, 0, "the child must exit zero");
    assert.equal(
      verdict.inputBytes,
      canonicalByteLength({ schemaId: V2_SCHEMA_IDS.reviewBundle, instance: document }),
      "the written payload must be the measured size"
    );
    assert.ok(verdict.outputBytes > 0 && verdict.outputBytes <= SCHEMA_TRANSPORT.outputBytes);
    assert.equal(verdict.stderrBytes, 0);
    assert.ok(
      verdict.elapsedMilliseconds < SCHEMA_TRANSPORT.milliseconds,
      "the child must answer inside the frozen budget"
    );
    // The frozen budgets are UNCHANGED.
    assert.equal(SCHEMA_TRANSPORT.inputBytes, 268435456);
    assert.equal(SCHEMA_TRANSPORT.outputBytes, 65536);
    assert.equal(SCHEMA_TRANSPORT.milliseconds, 20000);
    assert.equal(SCHEMA_TRANSPORT.workerMemoryBytes, 2147483648);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("the default raw 256 MiB cap reaches the real child and +1 never spawns", async () => {
  const root = privateRoot();
  const children = [];
  try {
    const gateway = preparedGateway();
    const png = buildNoisePng(1024, 768, 7);
    assert.ok(png.length > 1024 * 1024);
    assert.equal(isStrictPng(png), true);
    const decoded = decodePngRgb24(png);
    assert.equal(decoded.width, 1024);
    assert.equal(decoded.height, 768);
    const frames = ["ff", "fe"].map((suffix) => ({
      frameId: `00000000-0000-4000-8000-0000000000${suffix}`,
      bytes: png,
      sha256: sha256(png),
      pixelSha256: sha256(decoded.rgb),
      widthPx: decoded.width,
      heightPx: decoded.height
    }));
    const outcome = await captureDisplayGeneration({
      ...captureInput(frames),
      privateRootDirectory: root,
      ...gateway
    });
    assert.equal(outcome.ok, true, JSON.stringify(outcome.detail ?? outcome.receipt?.closure));
    assert.equal(outcome.receipt.status, "captured");
    assert.equal(outcome.receipt.closure.displayPixelsClosed, true);
    const document = outcome.bundle.bundleDocument;
    assert.ok(outcome.bundle.bundleDocumentBytes.length > 1024 * 1024);
    assert.equal(SCHEMA_TRANSPORT.inputBytes, 268435456);
    assert.equal(SCHEMA_TRANSPORT.milliseconds, 20000);
    assert.equal(SCHEMA_TRANSPORT.workerMemoryBytes, 2147483648);
    assert.equal(SCHEMA_TRANSPORT.outputBytes, 65536);

    const base = Buffer.from(canonicalBytes({ schemaId: V2_SCHEMA_IDS.reviewBundle, instance: document }), "utf8");
    assert.ok(base.length < 268435456);
    // One backing buffer; only legal trailing JSON whitespace is added.
    // rawPayload is string-only in the existing production API, so convert
    // each view at that boundary, without changing transport or child limits.
    const raw = Buffer.alloc(268435457, 0x20);
    base.copy(raw);
    assert.equal(raw[base.length], 0x20);
    assert.equal(raw[268435456], 0x20);
    const spawnImpl = (command, args, options) => {
      assert.equal(command, gateway.preparedPythonPath);
      // Observe the real production invocation; forward every OS option.
      const child = spawn(command, args, options);
      const observed = { child, finished: false, closed: false, bytesWritten: null, code: null, signal: null };
      children.push(observed);
      child.stdin.once("finish", () => {
        observed.finished = true;
        observed.bytesWritten = child.stdin.bytesWritten;
      });
      child.once("close", (code, signal) => {
        observed.closed = true;
        observed.code = code;
        observed.signal = signal;
      });
      return child;
    };
    // No transport/timeout overrides: this is the actual DEFAULT raw cap.
    const verdict = await validateWithPreparedPython({
      pythonPath: gateway.preparedPythonPath,
      contractRoot: CONTRACT_ROOT,
      schemaId: V2_SCHEMA_IDS.reviewBundle,
      instance: document,
      rawPayload: raw.subarray(0, 268435456).toString("utf8"),
      spawnImpl
    });
    assert.equal(verdict.ok, true, JSON.stringify(verdict.categories));
    assert.deepEqual(verdict.categories, []);
    assert.equal(verdict.exitCode, 0);
    assert.equal(verdict.inputBytes, 268435456);
    assert.equal(verdict.stderrBytes, 0);
    assert.ok(verdict.outputBytes > 0 && verdict.outputBytes <= 65536);
    assert.ok(verdict.elapsedMilliseconds < 20000);
    assert.equal(children.length, 1);
    assert.ok(Number.isInteger(children[0].child.pid));
    assert.equal(children[0].finished, true);
    assert.equal(children[0].child.stdin.writableFinished, true);
    assert.equal(children[0].bytesWritten, 268435456, "actual socket writes must reach the literal cap");
    assert.equal(children[0].closed, true);
    assert.equal(children[0].code, 0);
    assert.equal(children[0].signal, null);
    assert.equal(children[0].child.exitCode, 0);

    // Identical valid envelope plus one more ASCII space: the parent must
    // refuse BEFORE spawn, not rely on the child's own input-size check.
    const beforeRefusal = children.length;
    await assert.rejects(
      () => validateWithPreparedPython({
        pythonPath: gateway.preparedPythonPath,
        contractRoot: CONTRACT_ROOT,
        schemaId: V2_SCHEMA_IDS.reviewBundle,
        instance: document,
        rawPayload: raw.toString("utf8"),
        spawnImpl
      }),
      (error) => error.code === "B6_SCHEMA_INPUT_TOO_LARGE"
    );
    assert.equal(children.length, beforeRefusal, "one-over must not spawn another child");
    assert.equal(children[0].child.exitCode, 0);
  } finally {
    // Defensive test cleanup does not substitute for the success assertions
    // above: the real transport must already have observed a clean close.
    for (const { child } of children) {
      if (child.exitCode === null && child.signalCode === null) {
        await new Promise((resolve) => {
          child.once("close", resolve);
          child.kill("SIGKILL");
        });
      }
    }
    fs.rmSync(root, { recursive: true, force: true });
    assert.equal(fs.existsSync(root), false);
  }
});

test("the exact and the one over limits of the frozen caps", async () => {
  // The EXACT cap: every part sits exactly on its frozen limit.  The
  // measurement is LEGAL at the cap and REFUSED one byte or one item
  // over it.  These cases are arithmetic on the CAPS; the real bundle of
  // the first case is the separate, ACTUAL input proof.
  const exact = measureBundleParts({
    metadataBytes: SCHEMA_TRANSPORT.metadataBytes,
    artifactBytes: SCHEMA_TRANSPORT.artifactBytes,
    semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount).fill(SCHEMA_TRANSPORT.semanticPngBytesEach),
    displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(SCHEMA_TRANSPORT.displayPngBytesEach)
  });
  assert.equal(exact.ok, true, JSON.stringify(exact.problems));
  const oneOvers = {
    "the metadata": {
      metadataBytes: SCHEMA_TRANSPORT.metadataBytes + 1,
      artifactBytes: SCHEMA_TRANSPORT.artifactBytes,
      semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount).fill(SCHEMA_TRANSPORT.semanticPngBytesEach),
      displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(SCHEMA_TRANSPORT.displayPngBytesEach)
    },
    "the artifact": {
      metadataBytes: SCHEMA_TRANSPORT.metadataBytes,
      artifactBytes: SCHEMA_TRANSPORT.artifactBytes + 1,
      semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount).fill(SCHEMA_TRANSPORT.semanticPngBytesEach),
      displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(SCHEMA_TRANSPORT.displayPngBytesEach)
    },
    "the semantic thumbnail count": {
      metadataBytes: SCHEMA_TRANSPORT.metadataBytes,
      artifactBytes: SCHEMA_TRANSPORT.artifactBytes,
      semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount + 1).fill(1),
      displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(SCHEMA_TRANSPORT.displayPngBytesEach)
    },
    "the semantic thumbnail size": {
      metadataBytes: SCHEMA_TRANSPORT.metadataBytes,
      artifactBytes: SCHEMA_TRANSPORT.artifactBytes,
      semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount).fill(SCHEMA_TRANSPORT.semanticPngBytesEach + 1),
      displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(SCHEMA_TRANSPORT.displayPngBytesEach)
    },
    "the display image count": {
      metadataBytes: SCHEMA_TRANSPORT.metadataBytes,
      artifactBytes: SCHEMA_TRANSPORT.artifactBytes,
      semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount).fill(SCHEMA_TRANSPORT.semanticPngBytesEach),
      displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount + 1).fill(1)
    },
    "the display image size": {
      metadataBytes: SCHEMA_TRANSPORT.metadataBytes,
      artifactBytes: SCHEMA_TRANSPORT.artifactBytes,
      semanticPngBytes: new Array(SCHEMA_TRANSPORT.semanticPngCount).fill(SCHEMA_TRANSPORT.semanticPngBytesEach),
      displayPngBytes: new Array(SCHEMA_TRANSPORT.displayPngCount).fill(SCHEMA_TRANSPORT.displayPngBytesEach + 1)
    }
  };
  for (const [label, measurement] of Object.entries(oneOvers)) {
    const measured = measureBundleParts(measurement);
    assert.equal(measured.ok, false, `the one over of ${label} must be refused`);
    await assert.rejects(
      () => validateWithPreparedPython({
        pythonPath: preparedGateway().preparedPythonPath,
        contractRoot: CONTRACT_ROOT,
        schemaId: V2_SCHEMA_IDS.reviewBundle,
        instance: { a: 1 },
        measurement
      }),
      (error) => error.code === "B6_SCHEMA_INPUT_TOO_LARGE",
      label
    );
  }
  // The ACTUAL input proof: the real bundle of the first case is measured
  // against the real cap.  It is legal, and it is refused when the cap is
  // ONE BYTE below the payload that would really be written.
  const root = privateRoot();
  try {
    const png = buildNoisePng(512, 512, 11);
    const decoded = decodePngRgb24(png);
    const frames = [0, 1].map((index) => ({
      frameId: `00000000-0000-4000-8000-0000000000f${index === 0 ? "e" : "d"}`,
      bytes: png,
      sha256: sha256(png),
      pixelSha256: sha256(decoded.rgb),
      widthPx: decoded.width,
      heightPx: decoded.height
    }));
    const outcome = await captureDisplayGeneration({
      ...captureInput(frames),
      privateRootDirectory: root,
      ...preparedGateway()
    });
    assert.equal(outcome.ok, true, JSON.stringify(outcome.detail ?? outcome.receipt?.closure));
    const document = outcome.bundle.bundleDocument;
    const payloadBytes = Buffer.byteLength(
      canonicalBytes({ schemaId: V2_SCHEMA_IDS.reviewBundle, instance: document }),
      "utf8"
    );
    assert.ok(payloadBytes > 1024 * 1024, "the real payload must really be large");
    // The real payload is legal against the real cap.
    const accepted = await validateWithPreparedPython({
      pythonPath: preparedGateway().preparedPythonPath,
      contractRoot: CONTRACT_ROOT,
      schemaId: V2_SCHEMA_IDS.reviewBundle,
      instance: document
    });
    assert.equal(accepted.ok, true, JSON.stringify(accepted.categories));
    assert.equal(accepted.inputBytes, payloadBytes, "the written bytes are the measured bytes");
    // The SAME payload is refused when the cap is one byte below it.
    await assert.rejects(
      () => validateWithPreparedPython({
        pythonPath: preparedGateway().preparedPythonPath,
        contractRoot: CONTRACT_ROOT,
        schemaId: V2_SCHEMA_IDS.reviewBundle,
        instance: document,
        transport: { ...SCHEMA_TRANSPORT, inputBytes: payloadBytes - 1 }
      }),
      (error) => error.code === "B6_SCHEMA_INPUT_TOO_LARGE"
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

/**
 * A child that behaves the way the case needs.
 *
 * The transport spawns the REAL child with the prepared interpreter; the
 * failure cases need a child that misbehaves on purpose, so the spawn is
 * replaced by a local one and the child it returns is watched: it must be
 * GONE when the transport settles.
 */
function misbehavingSpawn(script) {
  const spawned = [];
  const spawnImpl = () => {
    const child = spawn(process.execPath, ["-e", script], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { PATH: "/usr/bin:/bin", LC_ALL: "C.UTF-8" }
    });
    spawned.push(child);
    return child;
  };
  return { spawnImpl, spawned };
}

async function expectRefusal(name, script, code, { rawPayload = null, signal } = {}) {
  const { spawnImpl, spawned } = misbehavingSpawn(script);
  let refusal = null;
  try {
    await assert.rejects(
      () => validateWithPreparedPython({
        pythonPath: "/usr/bin/true",
        contractRoot: CONTRACT_ROOT,
        schemaId: V2_SCHEMA_IDS.reviewBundle,
        instance: { a: 1 },
        rawPayload,
        spawnImpl,
        timeoutMilliseconds: 5000
      }),
      (error) => { refusal = error; return error.code === code; },
      name
    );
    for (const child of spawned) {
      if (code === "B6_SCHEMA_VALIDATOR_TIMEOUT") {
        // The request wall has ended, not an invented observed terminal.
        assert.deepEqual(refusal.childTerminal, { observed: false, exitCode: null, signal: null });
        assert.equal(child.killed, true, "the deadline must send the owned kill");
      } else {
        assert.ok(child.exitCode !== null || child.signalCode !== null,
          "a non-deadline refusal must already have observed the child terminal");
      }
    }
  } finally {
    // Separately observe cleanup under this TEST's signal, never by adding
    // a window to the production request or rewriting its UNKNOWN receipt.
    for (const child of spawned) {
      if (child.exitCode === null && child.signalCode === null) {
        child.kill("SIGKILL");
        await once(child, "close", { signal });
      }
    }
  }
  // NO CHILD LEAK: actual termination is required before this case ends.
  for (const child of spawned) {
    assert.ok(
      child.exitCode !== null || child.signalCode !== null,
      "the child of a refused request must be reaped"
    );
  }
}

test("the transport refuses every misbehaving child and leaks no child", { timeout: 20_000 }, async (context) => {
  const refuse = (name, script, code, options = {}) => expectRefusal(
    name, script, code, { ...options, signal: context.signal },
  );
  // The output limit: the child answers with more than the frozen 64 KiB.
  await refuse(
    "the output limit",
    "process.stdout.write(Buffer.alloc(70000, 0x61)); setTimeout(() => {}, 5000);",
    "B6_SCHEMA_OUTPUT_TOO_LARGE"
  );
  // The stderr limit: the child floods its stderr.
  await refuse(
    "the stderr limit",
    "process.stderr.write(Buffer.alloc(9000, 0x61)); setTimeout(() => {}, 5000);",
    "B6_SCHEMA_VALIDATOR_STDERR_TOO_LARGE"
  );
  // The deadline: the child never answers.
  await refuse(
    "the deadline",
    "setTimeout(() => {}, 60000);",
    "B6_SCHEMA_VALIDATOR_TIMEOUT"
  );
  // The broken pipe: the child closes its input before the payload is
  // written.
  await refuse(
    "the broken pipe",
    "process.stdin.destroy(); process.exit(0);",
    "B6_SCHEMA_VALIDATOR_INPUT_FAILED",
    // The payload must be LARGER than the pipe buffer: a tiny payload is
    // flushed into the pipe before the child closes its input, so the
    // broken pipe would never happen.
    { rawPayload: `{"schemaId":"x","instance":"${"a".repeat(200000)}"}` }
  );
  // The non zero exit: the child prints a PASSING verdict and exits non
  // zero.  A non zero exit is never a success, whatever the child printed.
  await refuse(
    "the non zero exit",
    "process.stdout.write(JSON.stringify({ok:true,categories:[]})); process.exit(3);",
    "B6_SCHEMA_VALIDATOR_FAILED"
  );
  // The unknown category: the child reports a category that is not
  // allowlisted.  It is never filtered into a success.
  await refuse(
    "the unknown category",
    "process.stdout.write(JSON.stringify({ok:false,categories:[\"not_allowlisted\"]}));",
    "B6_SCHEMA_VALIDATOR_UNKNOWN_CATEGORY"
  );
  // The verdict of the child is not a verdict: the child answers with
  // something that is not the contract of the child.
  await refuse(
    "the malformed verdict",
    "process.stdout.write('not json');",
    "B6_SCHEMA_VALIDATOR_INVALID"
  );
});

test("the REAL child refuses to run when it cannot apply its own memory bound", async () => {
  // The SET LIMIT FACT: the child declares the frozen 2 GiB bound and the
  // bound is FATAL when it cannot be applied.  The child never claims a
  // bound it does not have.
  const source = fs.readFileSync(
    path.join(REPO_ROOT, "scripts/stage_b_b5_3/lib/python/schema_validate.py"),
    "utf8"
  );
  assert.ok(
    source.includes("MEMORY_LIMIT_BYTES = 2147483648"),
    "the child must declare the frozen memory bound"
  );
  assert.ok(
    source.includes("raise _Refusal(\"internal_error\")"),
    "the bound must be fatal when it cannot be applied"
  );
  assert.equal(SCHEMA_TRANSPORT.workerMemoryBytes, 2147483648);

  const pythonPath = preparedGateway().preparedPythonPath;
  const request = {
    pythonPath,
    contractRoot: CONTRACT_ROOT,
    // The shared definitions schema validates a SOURCE: the normal run
    // therefore reaches its verdict and PROVES that the child started and
    // applied its own bound.
    schemaId: "https://navia.local/contracts/gc-b6ae/acceptance/definitions/v2",
    instance: {
      runId: "gc-b6b-20260101T000000Z",
      registrySha256: "9c2da2f4c4c16fc94e1e0d7dfc9362ab1177d2db53f63d4af5a81a44795c9454",
      order: "1",
      bvid: "BV11t8w6oEtP"
    }
  };
  // The SAME request with the normal environment answers normally.
  const normal = await validateWithPreparedPython(request);
  assert.equal(normal.ok, true, JSON.stringify(normal.categories));

  // The child inherits a memory limit that it cannot raise: its own
  // setrlimit then fails and the child refuses the request.  The
  // difference between the two runs is the limit itself.
  //
  // The shell chain sets BOTH the soft and the hard limit and it STOPS
  // when the limit cannot be set: a chain that ignores the failure would
  // run the child unbounded and would prove nothing.
  const LIMIT_KILOBYTES = 1572864;
  const CHAIN = `ulimit -S -v ${LIMIT_KILOBYTES} && ulimit -H -v ${LIMIT_KILOBYTES} && exec "$@"`;
  // The PROBE: the SAME chain proves that the bound is really inherited
  // before the production owner is measured.
  const probe = spawnSync("/bin/bash", ["-c", CHAIN.replace('exec "$@"', "ulimit -v"), "bash"], {
    encoding: "utf8"
  });
  assert.equal(probe.status, 0, `the limit chain must succeed: ${probe.stderr}`);
  assert.equal(
    Number(String(probe.stdout).trim()),
    LIMIT_KILOBYTES,
    "the child must inherit the declared limit"
  );
  const spawnImpl = (python, args, options) => spawn(
    "/bin/bash",
    ["-c", CHAIN, "bash", python, ...args],
    { stdio: options.stdio, env: options.env }
  );
  const limited = await validateWithPreparedPython({ ...request, spawnImpl }).catch((error) => error);
  if (limited instanceof Error) {
    assert.ok(
      ["B6_SCHEMA_VALIDATOR_FAILED", "B6_SCHEMA_VALIDATOR_INVALID"].includes(limited.code),
      `the refusal must be a stable code: ${limited.code}`
    );
  } else {
    assert.equal(limited.ok, false, "a child that cannot bound itself is never a success");
    assert.deepEqual(limited.categories, ["internal_error"]);
  }
});
