import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough, Writable } from "node:stream";
import { fileURLToPath } from "node:url";
import test from "node:test";

import { makeTempRoot, removeTempRoot } from "../lib/temp_roots.mjs";
import { buildPregrantedFixture } from "../lib/extension_fixture.mjs";
import { acceptsOrder6PublicViewHeaders, classifyOrder6PublicViewIdentity, exchangeOrder6RuntimeReady,
  CHROMIUM, ORDER6_PUBLIC_VIEW_OUTCOMES, ORDER6_SUPPLEMENT_01_SLOT, ORDER6_SUPPLEMENT_02_SLOT,
  ORDER6_SUPPLEMENT_03_SLOT, ORDER6_TREE_READS, ORDER6_WORKSPACE_OUTCOMES, order6BrowserRootVerdict,
  order6DescendantVerdict,
  observeOrder6RuntimeStartupCode, order6PublicViewRequestOptions, qualificationSessionRoute,
  runOfflineOrder6Controller, runOrder6TransportDiagnostic, runOrder6WorkspaceStep, startOrder6Runtime,
  validOrder6QualificationReceipt, validOrder6RealDebit, validOrder6RealPlanFields } from "../order6_transport_diagnostic.mjs";
import { parseStrictJson, StrictJsonError } from "../lib/strict_json.mjs";

const RUNTIME_ID = `runtime_${"e".repeat(32)}`;
const LEASE_ID = `pcl_${"f".repeat(32)}`;
const effects = () => ({
  runtimeStarts: 0, browserStarts: 0, publicIdentityRequests: 0, brokerRequests: 0, privateClaims: 0,
  providerRequests: 0, graphRequests: 0, publications: 0, uploads: 0, videoNavigations: 0,
  ordinaryAcquisitions: 0, asrRequests: 0, retries: 0,
});
const identity = { bvid: "BV1qM9fB8Eb2", cid: "123", partIndex: 1, partCount: 1, durationSeconds: 2.0 };
const publicViewPayload = { code: 0, data: { bvid: identity.bvid, videos: 2, cid: 123, duration: 9, title: "unused",
  pages: [{ page: 1, cid: 123, duration: 2 }, { page: 2, cid: 456, duration: 7 }] } };
const publicViewText = JSON.stringify(publicViewPayload);
// Replace the (index + 1)th occurrence of a needle in the public view bytes.
const publicViewAt = (needle, replacement, index = 0) => {
  let at = -1;
  for (let i = 0; i <= index; i += 1) at = publicViewText.indexOf(needle, at + 1);
  assert.notEqual(at, -1);
  return Buffer.from(publicViewText.slice(0, at) + replacement + publicViewText.slice(at + needle.length));
};
// Insert text before the first occurrence of a needle in the public view bytes.
const publicViewInsert = (needle, addition) => {
  const at = publicViewText.indexOf(needle);
  assert.notEqual(at, -1);
  return Buffer.from(publicViewText.slice(0, at) + addition + publicViewText.slice(at));
};
// The numeric tokens whose exact value the public view reader cannot use.
const unusableTokens = ["9007199254740993", "1e999", "-0", "-0.0", "-0e0", "1e-999"];
// The unconsumed places of the public view document.
const unconsumedSites = [
  token => publicViewAt('"title":"unused"', `"noise":${token}`),
  token => publicViewInsert('"data":{', `"extra":${token},`),
  token => publicViewAt('"cid":456', `"cid":${token}`),
];
// The consumed identity places of the public view document.
const consumedSites = [
  token => publicViewAt('"code":0', `"code":${token}`),
  token => publicViewAt('"videos":2', `"videos":${token}`),
  token => publicViewAt('"cid":123', `"cid":${token}`),
  token => publicViewAt('"cid":123', `"cid":${token}`, 1),
  token => publicViewAt('"page":1', `"page":${token}`),
  token => publicViewAt('"duration":2', `"duration":${token}`),
];
// The numeric tokens that carry MORE precision than the double they round to.
const roundedTokens = ["123.00000000000000000001", "1.00000000000000000001",
  "0.1000000000000000000000001", "2.00000000000000000001"];
// The spellings that denote EXACTLY the value already at that place.
const equivalentSpellings = [
  ['"code":0', '"code":0.0'], ['"code":0', '"code":0e0'],
  ['"videos":2', '"videos":2.0'], ['"videos":2', '"videos":2e0'],
  ['"cid":123', '"cid":123.0'], ['"cid":123', '"cid":1.23e2'],
  ['"page":1', '"page":1.0'], ['"page":1', '"page":1e0'],
  ['"duration":2', '"duration":2.0'],
];
const fixtureReceipt = () => ({
  schemaVersion: "navia-order6-diagnostic/internal-v1", phase: "transport_failed_after_permit",
  diagnostic: {
    parentSelection: "permit_sent",
    requestFacts: { candidateSubmitted: true, permitAccepted: true, metadataSends: 2, mediaSends: 1, railsCompleted: 0 },
    transport: "http_failed", observation: "not_entered", childExitObserved: true, leaseCredentialsReleased: true,
  },
  taskCleanupProved: true,
});

function frame(document) {
  const body = Buffer.from(JSON.stringify(document));
  const result = Buffer.alloc(4 + body.length);
  result.writeUInt32BE(body.length);
  body.copy(result, 4);
  return result;
}

const startupCommon = { schemaVersion: "navia-order6-controller/internal-v1", runId: "offline-startup",
  nonce: "a".repeat(32), taskId: `media_task_${"b".repeat(32)}`, buildSha256: "c".repeat(64) };

test("Order-6 startup FD accepts only one complete closed ASCII line at EOF", async () => {
  const input = new PassThrough();
  const startup = observeOrder6RuntimeStartupCode(input);
  input.write(Buffer.from("NAVIA_ORDER6_STARTUP:ready_"));
  input.write(Buffer.from("sent\n"));
  assert.equal(startup.code(), null);
  input.end();
  await startup.ended;
  assert.equal(startup.code(), "ready_sent");

  for (const payload of ["", "NAVIA_ORDER6_STARTUP:ready_sent", "NAVIA_ORDER6_STARTUP:ready_sent\r\n",
    "NAVIA_ORDER6_STARTUP:private_path\n", "NAVIA_ORDER6_STARTUP:ready_sent\n\n", "x".repeat(129),
    "NAVIA_ORDER6_STARTUP:ready_sent\nNAVIA_ORDER6_STARTUP:ready_sent\n",
    Buffer.concat([Buffer.from("NAVIA_ORDER6_STARTUP:ready_sent\n"), Buffer.from([0xff])])]) {
    const stream = new PassThrough();
    const observation = observeOrder6RuntimeStartupCode(stream);
    stream.end(Buffer.from(payload));
    await observation.ended;
    assert.equal(observation.code(), null);
  }
});

test("Order-6 startup distinguishes parent bootstrap and ready boundaries", async () => {
  const bootstrap = { ...startupCommon, kind: "bootstrap" };
  const valid = { ...startupCommon, kind: "ready", runtimeInstanceId: RUNTIME_ID };
  const exchange = async (reply, failure, signal = new AbortController().signal) => {
    const readable = new PassThrough();
    const writable = new Writable({ write(bytes, _, done) {
      assert.deepEqual(bytes, frame(bootstrap));
      done(failure ? new Error("not evidence") : undefined);
      if (reply) reply(readable);
    } });
    writable.on("error", () => {});
    readable.on("error", () => {});
    try { return await exchangeOrder6RuntimeReady({ readable, writable }, bootstrap, signal); }
    finally { readable.destroy(); writable.destroy(); }
  };
  assert.equal((await exchange(stream => stream.end(frame(valid)))).runtimeInstanceId, RUNTIME_ID);
  await assert.rejects(exchange(null, true), { code: "bootstrap_write_failed" });
  await assert.rejects(exchange(stream => stream.end()), { code: "ready_eof" });
  await assert.rejects(exchange(stream => stream.destroy(new Error("not evidence"))), { code: "ready_ipc_lost" });
  await assert.rejects(exchange(stream => stream.end(frame({ ...valid, nonce: "d".repeat(32) }))),
    { code: "ready_invalid" });
  await assert.rejects(exchange(stream => stream.end(Buffer.from([0, 0, 0, 0]))), { code: "ready_invalid" });
  const cancelled = new AbortController();
  await assert.rejects(exchange(() => setImmediate(() => cancelled.abort()), false, cancelled.signal),
    { code: "ready_aborted" });
  const timed = new AbortController();
  await assert.rejects(exchange(() => setImmediate(() => timed.abort(new DOMException("deadline", "TimeoutError"))),
    false, timed.signal), { code: "ready_deadline" });
});

const inheritedStartup = ["LISTENER_FD", "LISTENER_COOKIE", "YTDLP", "PYTHON"]
  .map(key => process.env[`NAVIA_ORDER6_TEST_${key}`]);

// The external test owner provides the already-contained process and listener.
// This fixture does not launch a browser, send a claim, or exercise the broker.
test("physical Order-6 Runtime startup uses the production Node spawn and frame path", {
  skip: inheritedStartup.every(value => value === undefined),
}, async t => {
  const [listenerNumber, cookie, ytDlpPath, pythonPath] = inheritedStartup;
  assert.ok(inheritedStartup.every(Boolean));
  assert.match(listenerNumber, /^[1-9][0-9]{0,8}$/);
  assert.match(cookie, /^[a-f0-9]{16}$/);
  assert.equal(process.platform, "linux");
  assert.notEqual(process.getuid(), 0);
  const status = fs.readFileSync("/proc/self/status", "ascii");
  for (const name of ["CapEff", "CapPrm", "CapAmb"]) assert.match(status, new RegExp(`^${name}:\\s+0+$`, "m"));
  assert.match(status, /^NoNewPrivs:\s+1$/m);
  const listenerFd = Number(listenerNumber);
  assert.ok(listenerFd >= 3);
  const listener = fs.fstatSync(listenerFd, { bigint: true });
  assert.equal(listener.isSocket(), true);
  const source = fileURLToPath(new URL("../../../services/local-runtime/", import.meta.url));
  const acquisition = path.join(source, "navia_runtime/modules/media_companion/acquisition");
  const files = ["order6_diagnostic.py", "coordinator.py", "selected_download.py", "../processing_handoff.py",
    "downloaders/yt_dlp.py"].map(name => path.join(acquisition, name)).concat(ytDlpPath, "/usr/bin/ffmpeg");
  const hash = value => createHash("sha256").update(value).digest("hex");
  const buildSha256 = hash(["navia-order6-diagnostic/internal-v1", ...files.map(file => hash(fs.readFileSync(file)))].join("\n"));
  const parentStat = fs.readFileSync("/proc/self/stat", "ascii");
  const parent = { pid: process.pid, start: parentStat.slice(parentStat.lastIndexOf(")") + 2).split(" ")[19] };
  const code = `
import asyncio, os, sys
from pathlib import Path
sys.path.insert(0, sys.argv[1])
expected_root, expected_run = Path(sys.argv[4]), sys.argv[5]
os.set_inheritable(5, False)
def publish(code):
    os.write(5, ('NAVIA_ORDER6_STARTUP:' + code + '\\n').encode('ascii'))
try:
    from navia_runtime.modules.media_companion.acquisition.order6_diagnostic import _run_inherited_order6_local_qualification
except Exception:
    publish('runtime_import_failed')
    sys.exit(1)
def verify_bootstrap(boot):
    return (boot.root == expected_root and boot.common['runId'] == expected_run
            and boot.identity.playback_unit_id == '123' and boot.identity.part_count == 2
            and boot.identity.duration_seconds == 2.0)
def unexpected_claim(_):
    os._exit(90)
result = asyncio.run(_run_inherited_order6_local_qualification(
    3, 4, yt_dlp_path=Path(sys.argv[2]), expected_listener_cookie=bytes.fromhex(sys.argv[3]),
    verify_bootstrap=verify_bootstrap, claim_qualification=unexpected_claim, startup_observer=publish))
sys.exit(0 if result else 1)
`;
  const waitBounded = (promise, ms) => {
    let timer;
    return Promise.race([promise, new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("startup fixture teardown expired")), ms);
    })]).finally(() => clearTimeout(timer));
  };
  for (const wrongInode of [true, false]) {
    await t.test(wrongInode ? "wrong listener inode refuses before App" : "real Runtime publishes bound ready", async row => {
      const root = fs.realpathSync(fs.mkdtempSync(path.join(tmpdir(), "navia-order6-startup-")));
      const rootStat = fs.statSync(root, { bigint: true });
      const bootstrap = { ...startupCommon, kind: "bootstrap", buildSha256, root, parent,
        nonce: randomBytes(16).toString("hex"), taskId: `media_task_${randomBytes(16).toString("hex")}`,
        rootIdentity: { device: String(rootStat.dev), inode: String(rootStat.ino) },
        listenerIdentity: { device: String(listener.dev), inode: String(listener.ino + (wrongInode ? 1n : 0n)) },
        extensionId: "a".repeat(32), identity: { ...identity, partCount: 2 }, deadlineEpochMs: Date.now() + 10_000 };
      const launch = startOrder6Runtime({ pythonPath,
        args: ["-c", code, source, ytDlpPath, cookie, root, bootstrap.runId], listenerFd,
        env: { PATH: "/usr/bin:/bin", HOME: root, TMPDIR: root, LC_ALL: "C" } });
      let ready, rootState, startup;
      try {
        await waitBounded(launch.started, 2_000);
        ready = await exchangeOrder6RuntimeReady(launch.channel, bootstrap, AbortSignal.timeout(10_000))
          .catch(() => null);
        rootState = { untouched: fs.readdirSync(root).length === 0,
          databaseCreated: fs.existsSync(path.join(root, "navia.sqlite3")) };
      } finally {
        launch.channel.readable?.destroy();
        try {
          await waitBounded(Promise.all([launch.terminal, launch.startupEnded]), 3_000);
        } catch (error) {
          launch.child?.kill("SIGKILL");
          await waitBounded(launch.terminal, 2_000);
          throw error;
        } finally {
          startup = launch.startupFacts();
          row.diagnostic(JSON.stringify(startup));
          if (startup.spawnFailed || startup.terminal.observed) fs.rmSync(root, { recursive: true });
        }
      }
      assert.equal(fs.existsSync(root), false);
      if (wrongInode) {
        assert.equal(ready, null);
        assert.equal(rootState.untouched, true);
        assert.ok(["ready_eof", "ready_ipc_lost"].includes(startup.parentCode));
      } else {
        assert.match(ready?.runtimeInstanceId ?? "", /^runtime_[a-f0-9]{32}$/);
        assert.equal(rootState.databaseCreated, true);
      }
      assert.deepEqual(startup, { spawnObserved: true, spawnFailed: false, bootstrapSent: true,
        readyAccepted: !wrongInode, parentCode: wrongInode ? startup.parentCode : null,
        childCode: wrongInode ? "listener_refused" : "ready_sent",
        terminal: { observed: true, exitCode: 1, signal: null } });
    });
  }
});

function extensionInput(root, name, manifestBytes, sealed) {
  const source = path.join(root, name);
  const assets = path.join(source, "assets");
  fs.mkdirSync(assets, { recursive: true });
  const manifest = path.join(source, "manifest.json");
  const payload = path.join(assets, "bytes.bin");
  const bytes = Buffer.from([0, 27, 255]);
  fs.writeFileSync(manifest, manifestBytes);
  fs.writeFileSync(payload, bytes);
  if (sealed) {
    for (const target of [manifest, payload, assets, source]) fs.chmodSync(target, 0o555);
  }
  const snapshot = () => [source, assets, manifest, payload].map(target => ({
    mode: fs.lstatSync(target).mode & 0o777,
    bytes: [manifest, payload].includes(target) ? fs.readFileSync(target) : null,
  }));
  return { source, assets, manifest, bytes, snapshot };
}

test("pregranted fixture preserves sealed and writable sources and builds identical manifests", t => {
  const root = makeTempRoot("navia-order6-fixture-");
  const parents = path.join(root, "copies");
  const manifest = Buffer.from(JSON.stringify({
    manifest_version: 3, permissions: ["storage"], optional_permissions: ["cookies", "tabs"],
    host_permissions: ["https://existing.invalid/*"],
    optional_host_permissions: ["https://existing.invalid/*", "https://fixture.invalid/*"],
  }));
  const sealed = extensionInput(root, "sealed", manifest, true);
  const writable = extensionInput(root, "writable", manifest, false);
  const copies = [];
  t.after(() => {
    for (const directory of [sealed.source, sealed.assets, ...copies]) fs.chmodSync(directory, 0o700);
    assert.equal(removeTempRoot(root), true);
  });
  const snapshots = [sealed.snapshot(), writable.snapshot()];
  const first = buildPregrantedFixture(sealed.source, parents);
  copies.push(path.join(first.fixturePath, "assets"));
  const second = buildPregrantedFixture(writable.source, parents);
  const copied = built => fs.readFileSync(path.join(built.fixturePath, "manifest.json"));
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  assert.deepEqual(copied(first), copied(second));
  for (const [built, source] of [[first, sealed], [second, writable]]) {
    assert.equal(built.originalSha, sha(manifest));
    assert.equal(built.modifiedSha, sha(copied(built)));
    assert.deepEqual(built.merged, ["https://existing.invalid/*", "https://fixture.invalid/*"]);
    assert.deepEqual(JSON.parse(copied(built)), {
      manifest_version: 3, permissions: ["storage", "cookies"], optional_permissions: ["tabs"],
      host_permissions: built.merged,
    });
    assert.deepEqual(fs.readdirSync(built.fixturePath).sort(), ["assets", "manifest.json"]);
    assert.deepEqual(fs.readFileSync(path.join(built.fixturePath, "assets", "bytes.bin")), source.bytes);
    assert.equal(fs.statSync(path.join(built.fixturePath, "manifest.json")).mode & 0o777,
      fs.statSync(source.manifest).mode & 0o777);
  }
  assert.deepEqual([sealed.snapshot(), writable.snapshot()], snapshots);
});

test("pregranted fixture cleans only its failed copy for invalid and undeclared manifests", t => {
  const root = makeTempRoot("navia-order6-fixture-refusal-");
  const parent = path.join(root, "copies");
  const sibling = path.join(parent, "sibling");
  fs.mkdirSync(sibling, { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(sibling, "kept"), "unchanged");
  const invalid = extensionInput(root, "invalid", "{", true);
  const undeclared = extensionInput(root, "undeclared",
    JSON.stringify({ permissions: ["storage"], optional_permissions: ["tabs"] }), true);
  t.after(() => {
    for (const input of [invalid, undeclared]) {
      for (const directory of [input.source, input.assets]) fs.chmodSync(directory, 0o700);
    }
    assert.equal(removeTempRoot(root), true);
  });
  for (const [input, reason] of [[invalid, SyntaxError], [undeclared, /does not declare cookies/]]) {
    fs.chmodSync(input.assets, 0o700);
    fs.symlinkSync(sibling, path.join(input.assets, "outside"));
    fs.chmodSync(input.assets, 0o555);
    const before = input.snapshot();
    assert.throws(() => buildPregrantedFixture(input.source, parent), reason);
    assert.deepEqual(fs.readdirSync(parent), ["sibling"]);
    assert.equal(fs.readFileSync(path.join(sibling, "kept"), "utf8"), "unchanged");
    assert.equal(fs.statSync(sibling).mode & 0o777, 0o700);
    assert.deepEqual(input.snapshot(), before);
    assert.equal(fs.readlinkSync(path.join(input.assets, "outside")), sibling);
  }
});

function fixture(t, changes = {}) {
  const now = Date.now();
  const plan = {
    runId: "synthetic-order6", nonce: "a".repeat(32), buildSha256: "b".repeat(64),
    taskId: `media_task_${"c".repeat(32)}`, extensionId: "d".repeat(32),
    deadlineEpochMs: now + 4_000, cleanupDeadlineEpochMs: now + 6_000,
    identity: changes.query ? null : identity, allowPublicIdentityQuery: Boolean(changes.query),
  };
  const calls = [], wire = [], ledger = effects();
  let root = null, revoked = null;
  const fromParent = new PassThrough(), fromRuntime = new PassThrough();
  const instanceId = changes.readyRuntimeId ?? RUNTIME_ID;
  const base = {
    schemaVersion: "navia-order6-controller/internal-v1", runId: plan.runId,
    nonce: plan.nonce, buildSha256: plan.buildSha256, taskId: plan.taskId,
  };
  let buffer = Buffer.alloc(0);
  fromParent.on("data", chunk => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 4 && buffer.length >= 4 + buffer.readUInt32BE()) {
      const length = buffer.readUInt32BE();
      const decoded = JSON.parse(buffer.subarray(4, 4 + length));
      buffer = buffer.subarray(4 + length);
      wire.push(decoded);
      calls.push(decoded.kind);
      if (decoded.kind === "bootstrap" && !changes.parentDisconnect) {
        const ready = frame({ ...base, kind: "ready", runtimeInstanceId: instanceId, ...changes.ready });
        if (changes.duplicateReady) fromRuntime.write(Buffer.concat([ready, ready]));
        else fromRuntime.write(ready);
      }
      if (decoded.kind === "claim") ledger.privateClaims += 1;
    }
    if (changes.parentDisconnect) fromRuntime.end();
  });
  fromParent.on("end", () => {
    calls.push("claim_eof");
    if (changes.missingResult) {
      fromRuntime.end();
      return;
    }
    const result = frame({
      ...base, kind: "result", runtimeInstanceId: instanceId, receipt: changes.receipt ?? fixtureReceipt(),
      ...changes.result,
    });
    fromRuntime.end(changes.duplicateResult ? Buffer.concat([result, result]) : result);
  });
  t.after(() => {
    fromParent.destroy();
    fromRuntime.destroy();
    if (root !== null) removeTempRoot(root);
  });
  const owners = {
    async verifyPrerequisites() {
      calls.push("preflight");
      return {
        admissionVerified: true, buildVerified: true, fixedPortAvailable: true, freshRootVerified: true,
        browserTreeIsolated: true, workerEgressBlocked: true, prefetchEgressBlocked: true,
        credentialInputVerified: true, ...changes.prerequisites,
      };
    },
    consumeAdmission() {
      calls.push("debit");
      return changes.debit !== false;
    },
    async queryPublicIdentity(bvid) {
      calls.push("identity");
      assert.equal(bvid, identity.bvid);
      ledger.publicIdentityRequests += 1;
      if (changes.lookupIdentity) return changes.lookupIdentity();
      return changes.identity ?? identity;
    },
    allocateOwned() {
      calls.push("allocate");
      root = makeTempRoot("navia-order6-controller-");
      const stat = fs.statSync(root);
      const rootIdentity = { device: String(stat.dev), inode: String(stat.ino) };
      return {
        root, rootIdentity, listenerIdentity: { device: "2", inode: "10" },
        parent: { pid: process.pid, start: "123" },
        channel: {
          writable: fromParent, readable: fromRuntime,
          close() {
            calls.push("channel_close");
            fromParent.destroy();
            fromRuntime.destroy();
            return changes.channelClose !== false;
          },
        },
        runtime: {
          start() { calls.push("runtime_start"); ledger.runtimeStarts += 1; },
          stop() { calls.push("runtime_exit"); return changes.runtimeExit !== false; },
        },
        browser: {
          start() { calls.push("browser_start"); ledger.browserStarts += 1; },
          ...(changes.offlineReal && changes.isolation !== "missing" ? {
            async verifyIsolation() {
              calls.push("browser_verify");
              if (typeof changes.isolation === "function") await changes.isolation();
              return changes.isolation !== false;
            },
          } : {}),
          openTrustedWorkspace(url) {
            calls.push("workspace");
            if (!changes.offlineReal) ledger.browserStarts += 1;
            assert.equal(url, `chrome-extension://${plan.extensionId}/workspace.html`);
            // The workspace owner has an independently authored session ID.
            return { url, runtimeInstanceId: changes.workspaceRuntimeId ?? RUNTIME_ID };
          },
          close() { calls.push("browser_exit"); return changes.browserExit !== false; },
        },
        broker: {
          issue(binding) {
            calls.push("broker");
            ledger.brokerRequests += 1;
            assert.deepEqual(binding, { taskId: plan.taskId, runtimeInstanceId: RUNTIME_ID });
            return {
              leaseId: LEASE_ID,
              expiresAt: new Date(Date.now() + (changes.expired ? -1 : 15_000)).toISOString(),
              ...changes.lease,
            };
          },
          revokeIssued(lease) { calls.push("revoke"); revoked = lease; return changes.revoke !== false; },
        },
        removeRoot() { calls.push("remove"); return removeTempRoot(root); },
        effectFacts() { calls.push("accounting"); return changes.effectFacts === null ? null : { ...ledger }; },
      };
    },
  };
  return {
    plan, owners, calls, wire, get root() { return root; }, get revoked() { return revoked; },
  };
}

test("the operator entry is unarmed and ignores test or live overrides", () => {
  const hostile = new Proxy({}, { get() { assert.fail("the unarmed path inspected caller options"); } });
  assert.deepEqual(runOrder6TransportDiagnostic(hostile), {
    schemaVersion: "navia-order6-controller-result/v1", status: "unarmed", phase: "prerequisites",
    blockers: ["browser_tree_isolation_unproved", "shared_egress_policy_unproved",
      "admission_adapter_unavailable", "credential_input_unproved"],
    externalEffects: 0,
  });
});

test("real order-6 plan and one-shot debit reject old and unbound authority", () => {
  const pathSha256 = "a".repeat(64), planSha256 = "b".repeat(64), runId = "fresh-real-order6";
  const fileIdentity = { dev: "1", ino: "2", size: "123", mtimeNs: "4", ctimeNs: "5" };
  const plan = { schemaVersion: "navia-order6-real-transport-plan/v1", cookiePathSha256: pathSha256,
    cookieBinding: { pathSha256, fileIdentity }, egressPolicy: "shared-runtime-downloader-app-only/v1" };
  assert.equal(validOrder6RealPlanFields(plan), true);
  for (const change of [{ cookiePathSha256: planSha256 }, { cookieBinding: { ...plan.cookieBinding, path: "/private" } },
    { egressPolicy: "host-unrestricted" }, { schemaVersion: "navia-order6-local-qualification-plan/v1" }]) {
    assert.equal(validOrder6RealPlanFields({ ...plan, ...change }), false);
  }
  const reservedEffects = { providerRequestsMaximum: 0, graphRequestsMaximum: 0, cookieReadsMaximum: 1,
    browserMaximum: 1, syntheticHeadlessBrowserMaximum: 0, userMediaTasksMaximum: 1, downloadsMaximum: 1,
    importsMaximum: 0, audioOutputMaximum: 0, tabCaptureMaximum: 0, retryBudget: 0, reserveBudget: 0,
    runtimeMaximum: 1, publicMetadataRequestsMaximum: 1 };
  const debit = { schemaVersion: "navia-order6-real-transport-debit/v2", runId, planSha256,
    order6AttemptsMaximum: 1,
    standingAuthorizationSha256: ORDER6_SUPPLEMENT_02_SLOT.authorizationSha256,
    packageId: ORDER6_SUPPLEMENT_02_SLOT.packageId, reservedEffects };
  assert.equal(validOrder6RealDebit(debit, runId, planSha256), true);
  for (const change of [{ runId: "spent-order6" }, { planSha256: pathSha256 }, { order6AttemptsMaximum: 2 },
    { schemaVersion: "navia-order6-real-transport-debit/v1" },
    { schemaVersion: "navia-order6-local-debit/v1" }, { syntheticChromiumStartsMaximum: 1 },
    { standingAuthorizationSha256: "c".repeat(64) }, { packageId: "otherPackage" },
    { standingAuthorizationSha256: "73d6467d43326d4f6269b3d8f037bbbb0fe6a450ca0edef9dcfcb6f7b15d503c" },
    { packageId: "order6TransportDiagnostic" },
    { reservedEffects: { ...reservedEffects, browserMaximum: 2 } },
    { reservedEffects: { ...reservedEffects, retryBudget: 1 } },
    { reservedEffects: { ...reservedEffects, extraCounter: 0 } }]) {
    assert.equal(validOrder6RealDebit({ ...debit, ...change }, runId, planSha256), false);
  }
  // A reserved counter that is missing is refused too.
  const { browserMaximum, ...withoutBrowser } = reservedEffects;
  assert.equal(validOrder6RealDebit({ ...debit, reservedEffects: withoutBrowser }, runId, planSha256), false);
});

test("real order-6 public lookup pins a single native GET and the prior preflight User-Agent", () => {
  const signal = new AbortController().signal;
  assert.deepEqual(order6PublicViewRequestOptions(signal), {
    hostname: "api.bilibili.com", port: 443, method: "GET", path: `/x/web-interface/view?bvid=${identity.bvid}`,
    agent: false, autoSelectFamily: false, signal,
    headers: { Accept: "application/json", "Accept-Encoding": "identity", "User-Agent": "navia-b5-preflight/1" },
  });
  const headers = { "content-type": "application/json; charset=utf-8" };
  assert.equal(acceptsOrder6PublicViewHeaders(200, headers), true);
  for (const [status, fields] of [[302, { ...headers, location: "https://fixture.invalid/" }], [429, headers],
    [200, { ...headers, "content-encoding": "gzip" }], [200, { "content-type": "text/html" }]]) {
    assert.equal(acceptsOrder6PublicViewHeaders(status, fields), false);
  }
});

test("real order-6 public lookup classifies a public view refusal before resource allocation", async t => {
  const payload = publicViewPayload;
  const encode = value => Buffer.from(JSON.stringify(value));
  const body = data => encode({ ...payload, data: { ...payload.data, ...data } });
  assert.deepEqual(classifyOrder6PublicViewIdentity(encode(payload)), {
    outcome: "accepted", identity: { ...identity, partCount: 2 },
  });
  const refusals = [
    ["size_refused", Buffer.alloc(512 * 1024 + 1)],
    ["size_refused", Buffer.alloc(0)],
    ["encoding_refused", Buffer.concat([Buffer.from('{"code":0,"a":"'), Buffer.from([0xff]), Buffer.from('"}')])],
    ["syntax_refused", Buffer.from('{"code":0,"data":')],
    ["syntax_refused", Buffer.from(encode(payload).toString() + "x")],
    ["syntax_refused", Buffer.from('{"code":NaN,"data":{}}')],
    ["syntax_refused", Buffer.from('{"code":Infinity,"data":{}}')],
    ["duplicate_key_refused", Buffer.from('{"code":0,"code":0}')],
    ["duplicate_key_refused", Buffer.from('{"code":0,"\\u0063ode":0}')],
    ["unicode_refused", Buffer.from('{"code":0,"x":"\\ud800"}')],
    ["depth_refused", publicViewInsert('"title":"unused"', `"deep":${"[".repeat(70)}0${"]".repeat(70)},`)],
    ["value_range_refused", publicViewAt('"code":0', '"code":1e999')],
    ["value_range_refused", publicViewAt('"videos":2', '"videos":9007199254740993')],
    ["value_range_refused", publicViewAt('"cid":123', '"cid":-0')],
    ["value_range_refused", publicViewAt('"cid":123', '"cid":1e999', 1)],
    ["value_range_refused", publicViewAt('"page":1', '"page":9007199254740993')],
    ["value_range_refused", publicViewAt('"duration":2', '"duration":1e999')],
    ["api_refused", encode({ ...payload, code: -1, message: "ignored response code text" })],
    ["source_refused", body({ bvid: "BV1wrongSite" })],
    ["parts_refused", body({ videos: 1 })],
    ["parts_refused", body({ pages: undefined })],
    ["parts_refused", body({ pages: payload.data.pages.toReversed() })],
    ["cid_refused", body({ cid: 456 })],
    ["cid_refused", body({ pages: [{ ...payload.data.pages[0], cid: "123" }, payload.data.pages[1]] })],
    ["duration_refused", body({ pages: [{ ...payload.data.pages[0], duration: 0 }, payload.data.pages[1]] })],
  ];
  for (const [outcome, bytes] of refusals) {
    assert.deepEqual(classifyOrder6PublicViewIdentity(bytes), { outcome, identity: null });
    assert.equal(ORDER6_PUBLIC_VIEW_OUTCOMES.includes(outcome), true);
    const run = realFixture(t, { query: true, lookupIdentity: () => classifyOrder6PublicViewIdentity(bytes).identity });
    const result = await runOfflineOrder6Controller(run.plan, run.owners, offlineRealOptions);
    assert.equal(result.status, "refused");
    assert.equal(result.phase, "identity");
    assert.deepEqual(run.calls, ["preflight", "debit", "identity"]);
    assert.equal(run.root, null);
    assert.deepEqual(run.wire, []);
  }
});

test("public view projection keeps the identity of a document with an unusable unconsumed number", () => {
  const clean = classifyOrder6PublicViewIdentity(Buffer.from(publicViewText));
  assert.deepEqual(clean, { outcome: "accepted", identity: { ...identity, partCount: 2 } });
  for (const token of unusableTokens) {
    for (const site of unconsumedSites) {
      const projected = classifyOrder6PublicViewIdentity(site(token));
      assert.deepEqual(projected, clean);
      assert.equal(projected.outcome, "accepted");
    }
  }
  // A document that stays inside the nesting bound is still accepted.
  const shallow = publicViewInsert('"title":"unused"', `"deep":${"[".repeat(60)}0${"]".repeat(60)},`);
  assert.deepEqual(classifyOrder6PublicViewIdentity(shallow), clean);
});

test("public view projection refuses an unusable number that reaches a consumed identity field", () => {
  for (const token of unusableTokens) {
    for (const site of consumedSites) {
      assert.deepEqual(classifyOrder6PublicViewIdentity(site(token)), { outcome: "value_range_refused", identity: null });
    }
  }
  // The marker never acts as a null and never as an ordinary number.
  assert.deepEqual(classifyOrder6PublicViewIdentity(publicViewAt('"code":0', '"code":1e-999')),
    { outcome: "value_range_refused", identity: null });
});

test("public view projection refuses a consumed identity number whose precision was rounded away", () => {
  for (const token of roundedTokens) {
    for (const site of consumedSites) {
      assert.deepEqual(classifyOrder6PublicViewIdentity(site(token)), { outcome: "value_range_refused", identity: null });
    }
  }
  // The app code is not allowed to be a distinct numeral that names zero.
  assert.deepEqual(classifyOrder6PublicViewIdentity(publicViewAt('"code":0', '"code":-0')),
    { outcome: "value_range_refused", identity: null });
  assert.deepEqual(classifyOrder6PublicViewIdentity(publicViewAt('"code":0', '"code":0.00000000000000000001')),
    { outcome: "api_refused", identity: null });
});

test("public view projection keeps the identity when a rounded number stays outside the consumed identity", () => {
  const clean = classifyOrder6PublicViewIdentity(Buffer.from(publicViewText));
  for (const token of roundedTokens) {
    for (const site of unconsumedSites) {
      assert.deepEqual(classifyOrder6PublicViewIdentity(site(token)), clean);
    }
  }
});

test("public view projection accepts an equivalent spelling of a consumed identity number", () => {
  const clean = classifyOrder6PublicViewIdentity(Buffer.from(publicViewText));
  for (const [needle, replacement] of equivalentSpellings) {
    const projected = classifyOrder6PublicViewIdentity(publicViewAt(needle, replacement));
    assert.deepEqual(projected, clean);
    assert.equal(projected.outcome, "accepted");
  }
});

test("the strict reader keeps its own rules on the same public view bytes", () => {
  const strictCases = [
    ["unsafe_integer", publicViewAt('"title":"unused"', '"noise":9007199254740993')],
    ["non_finite", publicViewAt('"title":"unused"', '"noise":1e999')],
    ["negative_zero", publicViewAt('"title":"unused"', '"noise":-0')],
    ["duplicate_key", Buffer.from('{"code":0,"code":0}')],
    ["duplicate_key", Buffer.from('{"code":0,"\\u0063ode":0}')],
    ["invalid_json", Buffer.from('{"code":0,"data":')],
    ["invalid_json", Buffer.from(publicViewText + "x")],
    ["non_finite", Buffer.from('{"code":NaN,"data":{}}')],
    ["invalid_utf8", Buffer.concat([Buffer.from('{"code":0,"a":"'), Buffer.from([0xff]), Buffer.from('"}')])],
    ["lone_surrogate", Buffer.from('{"code":0,"x":"\\ud800"}')],
  ];
  for (const [code, bytes] of strictCases) {
    assert.throws(() => parseStrictJson(bytes), error => error instanceof StrictJsonError && error.code === code);
  }
  // The old reader has no nesting bound: the deep document still parses there.
  const deep = publicViewInsert('"title":"unused"', `"deep":${"[".repeat(70)}0${"]".repeat(70)},`);
  assert.doesNotThrow(() => parseStrictJson(deep));
  // The old reader has no precision rule either: it still rounds the same bytes.
  const rounded = parseStrictJson(publicViewAt('"cid":123', '"cid":123.00000000000000000001'));
  assert.equal(rounded.data.cid, 123);
});

test("local qualification receipt requires real diagnostic and precise release facts", () => {
  const result = { schemaVersion: "navia-order6-qualification/internal-v1", phase: "fixture_consumed",
    leaseMatched: true, fixtureMatched: true, diagnosticReached: true,
    leaseCredentialsReleased: true, taskCleanupProved: true };
  assert.equal(validOrder6QualificationReceipt(result), true);
  for (const key of ["leaseMatched", "fixtureMatched", "diagnosticReached", "leaseCredentialsReleased", "taskCleanupProved"]) {
    assert.equal(validOrder6QualificationReceipt({ ...result, [key]: null }), false);
    assert.equal(validOrder6QualificationReceipt({ ...result, [key]: false }), false);
  }
  assert.equal(validOrder6QualificationReceipt({ ...result, cookie: "not-public" }), false);
  assert.equal(validOrder6QualificationReceipt(fixtureReceipt()), false);
  assert.equal(validOrder6QualificationReceipt({ ...result, phase: "cleanup_incomplete", taskCleanupProved: false }), true);
});

test("qualification route suppresses auto bootstrap and strips one private bootstrap marker", async () => {
  const { contentType, handle } = qualificationSessionRoute("a".repeat(32));
  const seen = [];
  const call = (headers, method = "POST") => handle({
    request: () => ({ url: () => "http://127.0.0.1:17861/v1/companion/sessions",
      method: () => method, headers: () => headers }),
    abort: () => seen.push("blocked"),
    continue: options => seen.push(options ? options.headers : "options"),
  });
  const origin = "chrome-extension://" + "a".repeat(32);
  await call({ origin }); // LocalRuntimeAccess's unmarked automatic POST.
  await call({ origin, "content-type": contentType, authorization: "synthetic-rejected-header" });
  await call({ origin }, "OPTIONS");
  await call({ origin, "content-type": contentType });
  await call({ origin, "content-type": contentType });
  await call({ origin });
  assert.deepEqual(seen, ["blocked", "blocked", "options", { origin }, "blocked", "blocked"]);
});

test("offline controller debits once, then hands off one formal lease to the ready Runtime and closes", async t => {
  const run = fixture(t, { query: true });
  const result = await runOfflineOrder6Controller(run.plan, run.owners);
  assert.equal(result.status, "closed");
  assert.deepEqual(result.runtimeResult, fixtureReceipt());
  assert.equal(Object.hasOwn(result, "observedRequests"), false);
  assert.equal(Object.hasOwn(result, "runtimeEgressPolicy"), false);
  assert.deepEqual(run.calls, ["preflight", "debit", "identity", "allocate", "runtime_start", "bootstrap",
    "workspace", "broker", "claim", "claim_eof", "revoke", "channel_close", "browser_exit",
    "runtime_exit", "remove", "accounting"]);
  assert.equal(run.wire[0].root, run.root);
  assert.deepEqual(run.wire[0].identity, identity);
  assert.deepEqual(Object.keys(run.wire[1]).sort(), [
    "buildSha256", "kind", "leaseExpiresAt", "leaseId", "nonce", "runId", "runtimeInstanceId", "schemaVersion", "taskId",
  ]);
  assert.equal(run.wire[1].leaseId, LEASE_ID);
  assert.equal(run.wire[1].runtimeInstanceId, RUNTIME_ID);
  assert.equal(run.revoked, LEASE_ID);
  assert.deepEqual(result.cleanup, {
    channelClosed: true, browserExited: true, runtimeExited: true, lease: "revoked", rootRemoved: true,
  });
  assert.deepEqual(result.effects, {
    ...effects(), runtimeStarts: 1, browserStarts: 1, publicIdentityRequests: 1, brokerRequests: 1, privateClaims: 1,
  });
  assert.equal(fs.existsSync(run.root), false);
  for (const privateValue of [run.root, LEASE_ID, RUNTIME_ID, run.plan.taskId]) {
    assert.equal(JSON.stringify(result).includes(privateValue), false);
  }
});

const offlineRealOptions = { mode: "offline-real" };
const sharedEgressPolicy = {
  name: "shared-runtime-downloader-app-only/v1", fixedTransportVerified: true,
  diagnosticRoutesOnly: true, browserLoopbackOnly: true, kernelExclusive: false,
};
const unknownRequests = { metadataSends: null, mediaSends: null };
const realFixture = (t, changes = {}) => fixture(t, {
  offlineReal: true, ...changes, prerequisites: { runtimeEgressPolicy: sharedEgressPolicy, ...changes.prerequisites },
});

test("offline-real controller waits for owned browser proof before Runtime and accepts only the bound lease result", async t => {
  let finishProof, observeProof;
  const proving = new Promise(resolve => { observeProof = resolve; });
  const run = realFixture(t, { query: true, isolation: () => new Promise(resolve => {
    finishProof = resolve;
    observeProof();
  }) });
  const running = runOfflineOrder6Controller(run.plan, run.owners, offlineRealOptions);
  await proving;
  assert.deepEqual(run.calls, ["preflight", "debit", "identity", "allocate", "browser_start", "browser_verify"]);
  assert.deepEqual(run.wire, []);
  finishProof();
  const result = await running;
  assert.equal(result.status, "closed");
  assert.equal(result.refusal, null);
  assert.deepEqual(result.runtimeResult, fixtureReceipt());
  assert.deepEqual(result.runtimeEgressPolicy, { name: sharedEgressPolicy.name, kernelExclusive: false, basis: "offline-authored" });
  assert.deepEqual(result.observedRequests, { metadataSends: 2, mediaSends: 1 });
  assert.equal(result.effects.publicIdentityRequests, 1);
  assert.deepEqual(run.calls.slice(6), ["runtime_start", "bootstrap", "workspace", "broker", "claim", "claim_eof",
    "revoke", "channel_close", "browser_exit", "runtime_exit", "remove", "accounting"]);
  assert.deepEqual(run.wire[0].identity, identity);
  assert.equal(run.wire[1].runtimeInstanceId, RUNTIME_ID);
  assert.equal(run.wire[1].leaseId, LEASE_ID);
  assert.equal(run.revoked, LEASE_ID);
  assert.equal(result.cleanup.rootRemoved, true);
  assert.equal(fs.existsSync(run.root), false);
});

test("offline-real controller refuses missing authority and wrong-source identity before any launch", async t => {
  const cases = [
    [fixture(t, { offlineReal: true, query: true }), "prerequisites", "shared_egress_policy_unproved", ["preflight"]],
    [fixture(t, { offlineReal: true, query: true, prerequisites: { runtimeEgressVerified: true } }),
      "prerequisites", "shared_egress_policy_unproved", ["preflight"]],
    [realFixture(t, { query: true, prerequisites: { credentialInputVerified: false } }), "prerequisites", null, ["preflight"]],
    [realFixture(t, { query: true, debit: false }), "admission", null, ["preflight", "debit"]],
    [realFixture(t, { query: true, identity: { ...identity, bvid: "BV1wrongSite" } }), "identity", null,
      ["preflight", "debit", "identity"]],
  ];
  for (const [run, phase, refusal, calls] of cases) {
    const result = await runOfflineOrder6Controller(run.plan, run.owners, offlineRealOptions);
    assert.equal(result.status, "refused");
    assert.equal(result.phase, phase);
    assert.equal(result.refusal, refusal);
    assert.equal(result.debited, phase === "identity");
    assert.deepEqual(result.observedRequests, unknownRequests);
    assert.deepEqual(run.calls, calls);
    assert.deepEqual(run.wire, []);
  }
  const unsupported = realFixture(t);
  for (const mode of ["preadmitted-qualification", "preadmitted-real"]) {
    const result = await runOfflineOrder6Controller(unsupported.plan, unsupported.owners, { mode });
    assert.equal(result.status, "refused");
  }
  assert.deepEqual(unsupported.calls, []);
});

test("offline-real controller refuses a misbound shared-egress policy before debit", async t => {
  for (const change of [
    { name: "unbound-host-egress/v1" }, { fixedTransportVerified: false }, { diagnosticRoutesOnly: false },
    { browserLoopbackOnly: false }, { kernelExclusive: true }, { unexpectedKey: true },
  ]) {
    const run = realFixture(t, { prerequisites: { runtimeEgressPolicy: { ...sharedEgressPolicy, ...change } } });
    const result = await runOfflineOrder6Controller(run.plan, run.owners, offlineRealOptions);
    assert.equal(result.status, "refused");
    assert.equal(result.phase, "prerequisites");
    assert.equal(result.refusal, "shared_egress_policy_unproved");
    assert.equal(result.runtimeEgressPolicy, null);
    assert.deepEqual(result.observedRequests, unknownRequests);
    assert.equal(result.debited, false);
    assert.deepEqual(run.calls, ["preflight"]);
    assert.deepEqual(run.wire, []);
  }
});

test("offline-real controller closes a browser with missing proof and never bootstraps Runtime", async t => {
  for (const isolation of ["missing", false]) {
    const run = realFixture(t, { isolation });
    const result = await runOfflineOrder6Controller(run.plan, run.owners, offlineRealOptions);
    assert.equal(result.status, "refused");
    assert.equal(result.phase, "isolation");
    assert.equal(result.refusal, "browser_tree_isolation_unproved");
    assert.equal(result.cleanup.browserExited, true);
    assert.equal(result.cleanup.runtimeExited, null);
    assert.equal(result.cleanup.rootRemoved, true);
    assert.equal(result.effects.runtimeStarts, 0);
    assert.deepEqual(result.observedRequests, unknownRequests);
    assert.deepEqual(run.wire, []);
    assert.ok(!run.calls.includes("runtime_start"));
  }
});

test("offline-real controller rejects foreign ready before workspace and retains unproved post-claim cleanup", async t => {
  const foreign = realFixture(t, { ready: { buildSha256: "1".repeat(64) } });
  const refused = await runOfflineOrder6Controller(foreign.plan, foreign.owners, offlineRealOptions);
  assert.equal(refused.status, "refused");
  assert.equal(refused.phase, "runtime");
  assert.deepEqual(foreign.wire.map(message => message.kind), ["bootstrap"]);
  assert.ok(!foreign.calls.includes("workspace") && !foreign.calls.includes("broker"));
  assert.equal(refused.cleanup.rootRemoved, true);

  const missing = realFixture(t, { missingResult: true });
  const unproved = await runOfflineOrder6Controller(missing.plan, missing.owners, offlineRealOptions);
  assert.equal(unproved.status, "cleanup_unproved");
  assert.equal(unproved.runtimeResult, null);
  assert.deepEqual(unproved.observedRequests, unknownRequests);
  assert.equal(unproved.cleanup.runtimeExited, true);
  assert.equal(unproved.cleanup.rootRemoved, false);
  assert.equal(fs.existsSync(missing.root), true);
});

test("offline-real counts pre-permit metadata and remux attempts from the typed terminal, not phase or lookup", async t => {
  const beforePermit = fixtureReceipt();
  beforePermit.phase = "pre_permit_transport_refused";
  beforePermit.diagnostic.parentSelection = "no_candidate";
  beforePermit.diagnostic.requestFacts = { candidateSubmitted: false, permitAccepted: false,
    metadataSends: 3, mediaSends: 0, railsCompleted: 0 };
  const remux = fixtureReceipt();
  remux.phase = "remux_failed";
  remux.diagnostic.transport = "remux_failed";
  remux.diagnostic.requestFacts = { ...remux.diagnostic.requestFacts, mediaSends: 2, railsCompleted: 2 };
  const noFacts = fixtureReceipt();
  noFacts.phase = "unknown";
  noFacts.diagnostic.requestFacts = null;
  for (const [receipt, observedRequests, status = "closed"] of [
    [beforePermit, { metadataSends: 3, mediaSends: 0 }],
    [remux, { metadataSends: 2, mediaSends: 2 }],
    [noFacts, unknownRequests],
    [{ ...fixtureReceipt(), phase: "cancelled" }, { metadataSends: 2, mediaSends: 1 }],
    [{ ...fixtureReceipt(), phase: "cleanup_incomplete", taskCleanupProved: false },
      { metadataSends: 2, mediaSends: 1 }, "cleanup_unproved"],
  ]) {
    const run = realFixture(t, { receipt });
    const result = await runOfflineOrder6Controller(run.plan, run.owners, offlineRealOptions);
    assert.equal(result.status, status);
    assert.deepEqual(result.runtimeResult, receipt);
    assert.deepEqual(result.observedRequests, observedRequests);
  }
});

test("offline-real rejects malformed, contradictory or trailing request evidence without inventing zeros", async t => {
  const remux = fixtureReceipt();
  remux.phase = "remux_failed";
  remux.diagnostic.transport = "remux_failed";
  remux.diagnostic.requestFacts.railsCompleted = 1;
  const forgedPhase = { ...fixtureReceipt(), phase: "pre_permit_transport_refused" };
  const malformed = fixtureReceipt();
  malformed.diagnostic.requestFacts.metadataSends = "0";
  const invalidStage = fixtureReceipt();
  invalidStage.diagnostic.requestFacts = { candidateSubmitted: false, permitAccepted: false,
    metadataSends: 0, mediaSends: 0, railsCompleted: 0 };
  const unobservedExit = fixtureReceipt();
  unobservedExit.diagnostic.childExitObserved = false;
  const earlyPhases = ["binding_refused", "lease_refused", "candidate_ranking_refused", "candidate_validated_without_permit",
    "permit_not_sent", "ipc_frame_refused", "cleanup_incomplete"].map(phase => ({ receipt: { ...fixtureReceipt(), phase } }));
  for (const changes of [{ receipt: remux }, { receipt: forgedPhase }, { receipt: malformed }, { receipt: invalidStage },
    { receipt: unobservedExit }, { duplicateResult: true }, ...earlyPhases]) {
    const run = realFixture(t, changes);
    const result = await runOfflineOrder6Controller(run.plan, run.owners, offlineRealOptions);
    assert.equal(result.status, "cleanup_unproved");
    assert.equal(result.runtimeResult, null);
    assert.deepEqual(result.observedRequests, unknownRequests);
    assert.equal(result.cleanup.rootRemoved, false);
  }
});

test("missing isolation, occupied port, or refused debit cannot launch or query", async t => {
  for (const change of [{ prerequisites: { workerEgressBlocked: false } },
    { prerequisites: { fixedPortAvailable: false } }, { debit: false }]) {
    const run = fixture(t, { query: true, ...change });
    const result = await runOfflineOrder6Controller(run.plan, run.owners);
    assert.equal(result.status, "refused");
    assert.equal(result.debited, false);
    assert.deepEqual(run.calls, change.debit === false ? ["preflight", "debit"] : ["preflight"]);
  }
});

test("malformed readiness, disconnect and foreign session ID refuse before the broker", async t => {
  for (const change of [
    { duplicateReady: true }, { parentDisconnect: true }, { ready: { buildSha256: "1".repeat(64) } },
    { readyRuntimeId: "e".repeat(32) }, { workspaceRuntimeId: `runtime_${"1".repeat(32)}` },
  ]) {
    const run = fixture(t, change);
    const result = await runOfflineOrder6Controller(run.plan, run.owners);
    assert.equal(result.status, "refused");
    assert.equal(result.effects.brokerRequests, 0);
    assert.equal(result.effects.privateClaims, 0);
    assert.equal(result.cleanup.rootRemoved, true);
  }
});

test("late or non-public lease receipt cannot reach inherited claim and broker still owns revoke", async t => {
  for (const change of [{ expired: true }, { lease: { revocationToken: "synthetic-private-canary" } }]) {
    const run = fixture(t, change);
    const result = await runOfflineOrder6Controller(run.plan, run.owners);
    assert.equal(result.status, "refused");
    assert.equal(result.effects.brokerRequests, 1);
    assert.equal(result.effects.privateClaims, 0);
    assert.equal(result.cleanup.lease, "revoked");
    assert.equal(run.revoked, null);
    assert.doesNotMatch(JSON.stringify(result), /synthetic-private-canary/);
  }
});

test("bound result requires one matching frame and rejects false observation", async t => {
  const contradiction = fixtureReceipt();
  contradiction.phase = "observation_complete";
  contradiction.diagnostic = {
    ...contradiction.diagnostic, transport: "complete", observation: "complete",
    requestFacts: { ...contradiction.diagnostic.requestFacts, railsCompleted: 1 }, leaseCredentialsReleased: false,
  };
  for (const change of [
    { duplicateResult: true }, { missingResult: true },
    { result: { taskId: `media_task_${"0".repeat(32)}` } }, { receipt: contradiction },
  ]) {
    const run = fixture(t, change);
    const result = await runOfflineOrder6Controller(run.plan, run.owners);
    assert.equal(result.status, "cleanup_unproved");
    assert.equal(result.runtimeResult, null);
    assert.equal(result.effects.privateClaims, 1);
    assert.equal(result.cleanup.runtimeExited, true);
    assert.equal(result.cleanup.rootRemoved, false);
    assert.equal(fs.existsSync(run.root), true);
    assert.ok(!run.calls.includes("remove"));
  }
});

test("post-debit phase refusal and failed cleanup retain the root and unknown accounting", async t => {
  const run = fixture(t, { expired: true, runtimeExit: false, revoke: false, effectFacts: null });
  const result = await runOfflineOrder6Controller(run.plan, run.owners);
  assert.equal(result.status, "cleanup_unproved");
  assert.equal(result.phase, "broker");
  assert.equal(result.debited, true);
  assert.equal(result.effects, null);
  assert.deepEqual(result.cleanup, {
    channelClosed: true, browserExited: true, runtimeExited: false, lease: "unknown", rootRemoved: false,
  });
  assert.equal(fs.existsSync(run.root), true);
  assert.ok(!run.calls.includes("remove"));
  assert.ok(run.calls.includes("accounting"));
});

test("Runtime cleanup failure retains the root after the outer Runtime exits", async t => {
  const receipt = { ...fixtureReceipt(), phase: "cleanup_incomplete", taskCleanupProved: false };
  const run = fixture(t, { receipt });
  const result = await runOfflineOrder6Controller(run.plan, run.owners);
  assert.equal(result.status, "cleanup_unproved");
  assert.deepEqual(result.runtimeResult, receipt);
  assert.equal(result.cleanup.runtimeExited, true);
  assert.equal(result.cleanup.rootRemoved, false);
  assert.equal(fs.existsSync(run.root), true);
  assert.equal(result.effects.privateClaims, 1);
});

// The real late claim of the order-6 diagnostic.
//
// The Runtime clears the environment before the App is imported, so the two
// launcher plan pins are GONE when the claim arrives. The supervisor must
// still approve the eligible claim with the startup binding alone, and must
// still fail closed for every changed authority. The fixture is synthetic,
// private and small: it reads no real plan, no real Cookie and no root, and
// it never starts a browser, a Runtime or a Provider.
test("the real late claim approves only the eligible branch without the scrubbed launcher keys", () => {
  const supervisor = fileURLToPath(new URL("../order6_local_qualification.py", import.meta.url));
  const python = `
import datetime as dt
import hashlib
import importlib.util
import inspect
import json
import os
import shutil
import sys
import tempfile
import time
from pathlib import Path
from types import SimpleNamespace

supervisor_path = Path(sys.argv[1]).resolve()
spec = importlib.util.spec_from_file_location("order6_local_qualification", supervisor_path)
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

facts = {"launcherKeysBeforeScrub": "NAVIA_ORDER6_LOCAL_PLAN_PATH" in os.environ}

# The Runtime clears the environment before the App is imported.
os.environ.clear()
facts["launcherKeysAfterScrub"] = "NAVIA_ORDER6_LOCAL_PLAN_PATH" in os.environ

root = Path(tempfile.mkdtemp(prefix="navia-order6-claim-")).resolve()
try:
    def dump(value):
        return json.dumps(value, sort_keys=True, separators=(",", ":")).encode("ascii")

    def write(name, data):
        (root / name).write_bytes(data)

    budget = dict(module.REAL_LIVE_BUDGET)
    deadline = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(seconds=300)).strftime("%Y-%m-%dT%H:%M:%SZ")
    plan = {"schemaVersion": module.REAL_SCHEMA, "runId": "synthetic-order6-late-claim",
            "deadlineUtc": deadline, "sourcePins": {}, "browserPath": "/opt/synthetic/chrome",
            "browserSha256": "0" * 64, "browserBytes": 1, "ytDlpPath": "/opt/synthetic/yt-dlp",
            "ytDlpSha256": "1" * 64, "pythonPath": "/usr/bin/python3", "nodePath": "/usr/bin/node",
            "registration": {"path": "registration.json", "sha256": "2" * 64},
            "cookiePathSha256": "3" * 64,
            "cookieBinding": {"pathSha256": "3" * 64,
                              "fileIdentity": {"dev": "1", "ino": "2", "size": "3", "mtimeNs": "4", "ctimeNs": "5"}},
            "egressPolicy": module.REAL_EGRESS}
    plan_bytes = dump(plan)
    write("plan.json", plan_bytes)
    plan_sha = hashlib.sha256(plan_bytes).hexdigest()
    plan_ref = {"path": "plan.json", "sha256": plan_sha}
    review = {"schemaVersion": "navia-order6-real-transport-review/v1", "plan": plan_ref, "independent": True,
              "reviewerAgentId": "synthetic-reviewer", "result": "READY", "externalActionsMaximum": 0}
    review_bytes = dump(review)
    write("review.json", review_bytes)
    review_ref = {"path": "review.json", "sha256": hashlib.sha256(review_bytes).hexdigest()}
    coordinate = {"stage": "Stage C", "release": "H-PREVIEW"}

    def authorities(gate_changes=None, plan_reference=None, authorization_override=None):
        reference = plan_reference or plan_ref
        gate = {"id": module.REAL_GATE, "kind": "bounded_real_diagnostic", "status": "bounded_real_diagnostic",
                "owner": "Codex", "entrypoint": module.SUPERVISOR.relative_to(module.ROOT).as_posix(),
                "contractPolicy": "none", "visibleActionAllowed": False, "implementationAllowed": False,
                "fullGatesAllowed": False, module.REAL_PLAN_REF: reference, module.REAL_REVIEW_REF: review_ref}
        gate.update(budget)
        gate.update(gate_changes or {})
        authorization = authorization_override or {"path": "supplement.json",
                                                   "sha256": module.REAL_AUTHORIZATION_SHA256}
        control = {"nextClaudeCodeGate": gate,
                   module.REAL_AUTHORIZATION_KEY: authorization,
                   "coordinate": coordinate}
        packet = {"status": "bounded_real_diagnostic", "contractPolicy": "none", "coordinate": coordinate,
                  "previewOperationBudget": dict(budget), module.REAL_PLAN_REF: reference,
                  module.REAL_REVIEW_REF: review_ref, module.REAL_AUTHORIZATION_KEY: authorization,
                  "visibleActionAllowed": False,
                  "implementationAllowed": False, "fullGatesAllowed": False}
        return dump(control), dump(packet)

    control, packet = authorities()
    write("control.json", control)
    write("packet.json", packet)
    startup_plan, startup_sha = module.bound_real_plan(root=root, control_path=root / "control.json",
                                                       packet_path=root / "packet.json",
                                                       plan_path=root / "plan.json", review_path=root / "review.json")
    debit_bytes = module.debit_payload(startup_plan["runId"], startup_sha, real=True)
    write("debit.json", debit_bytes)

    identity = {"bvid": module.REAL_BVID, "cid": "123", "partIndex": 1, "partCount": 2, "durationSeconds": 2.0}
    task_id = "media_task_" + "a" * 32
    build_sha256 = "b" * 64
    admission = SimpleNamespace(root=root, task_id=task_id, build_sha256=build_sha256,
                                identity=identity, deadline=1234.5)
    binding = {"taskId": task_id, "buildSha256": build_sha256}
    boot = SimpleNamespace(identity=identity, deadline=admission.deadline)

    def authority():
        return module.real_claim_authority_holds(startup_plan, startup_sha, root=root,
                                                 control_path=root / "control.json",
                                                 packet_path=root / "packet.json",
                                                 plan_path=root / "plan.json",
                                                 review_path=root / "review.json",
                                                 debit_path=root / "debit.json")

    def bound():
        try:
            return module.bound_real_plan(root=root, control_path=root / "control.json",
                                          packet_path=root / "packet.json",
                                          plan_path=root / "plan.json", review_path=root / "review.json")
        except Exception:
            return None

    def make_claim(browser=True, admitted=boot):
        return module.real_claim_callback(plan=startup_plan, sha=startup_sha, root=root, binding=binding,
                                          admitted_boot=lambda: admitted, browser_bound=lambda: browser,
                                          authority_holds=authority)

    first = make_claim()
    facts["eligibleApproved"] = first(admission) is True
    facts["secondClaimRefused"] = first(admission) is False
    facts["browserUnboundRefused"] = make_claim(browser=False)(admission) is False
    wrong = SimpleNamespace(root=root, task_id="media_task_" + "c" * 32, build_sha256=build_sha256,
                            identity=identity, deadline=admission.deadline)
    facts["wrongAdmissionRefused"] = make_claim()(wrong) is False

    write("plan.json", dump(dict(plan, runId="synthetic-order6-changed-plan")))
    facts["changedPlanRefused"] = make_claim()(admission) is False
    write("plan.json", plan_bytes)

    write("debit.json", b"{}")
    facts["changedDebitRefused"] = make_claim()(admission) is False
    write("debit.json", debit_bytes)

    control, packet = authorities(gate_changes={"id": "STAGE-C-HPREVIEW-ORDER6-RUNTIME-CLAIM-OFFLINE"})
    write("control.json", control)
    write("packet.json", packet)
    facts["revokedGateRefused"] = make_claim()(admission) is False

    control, packet = authorities(gate_changes={"entrypoint": "scripts/stage_b_b5_3/other_entry.py"})
    write("control.json", control)
    write("packet.json", packet)
    facts["wrongEntryPinRefused"] = make_claim()(admission) is False

    expired = dict(plan, deadlineUtc=(dt.datetime.now(dt.timezone.utc) - dt.timedelta(seconds=30)).strftime("%Y-%m-%dT%H:%M:%SZ"))
    expired_bytes = dump(expired)
    write("plan.json", expired_bytes)
    control, packet = authorities(plan_reference={"path": "plan.json", "sha256": hashlib.sha256(expired_bytes).hexdigest()})
    write("control.json", control)
    write("packet.json", packet)
    facts["expiredAuthorityRefused"] = make_claim()(admission) is False

    write("plan.json", plan_bytes)
    control, packet = authorities()
    write("control.json", control)
    write("packet.json", packet)
    facts["restoredAuthorityApproved"] = make_claim()(admission) is True

    # The spent slot's own standing authorization is refused, and a control
    # whose packet counterpart is missing is refused too.
    control, packet = authorities(authorization_override={
        "path": "standing.json",
        "sha256": "73d6467d43326d4f6269b3d8f037bbbb0fe6a450ca0edef9dcfcb6f7b15d503c"})
    write("control.json", control)
    write("packet.json", packet)
    facts["oldStandingAuthorizationRefused"] = bound() is None
    facts["oldStandingAuthorityRefused"] = make_claim()(admission) is False

    control, packet = authorities()
    packet_record = json.loads(packet)
    packet_record.pop(module.REAL_AUTHORIZATION_KEY)
    write("control.json", control)
    write("packet.json", dump(packet_record))
    facts["missingPacketAuthorizationRefused"] = bound() is None
    facts["missingPacketAuthorityRefused"] = make_claim()(admission) is False

    control, packet = authorities()
    write("control.json", control)
    write("packet.json", packet)

    facts["decisionApproved"] = module.claim_authority_current(
        startup_plan=startup_plan, startup_sha=startup_sha, current_plan=startup_plan, current_sha=startup_sha,
        debit_bytes=debit_bytes, expected_debit_bytes=debit_bytes, deadline_limit=time.time() + 300,
        now=time.time()) is True
    facts["decisionExpiredRefused"] = module.claim_authority_current(
        startup_plan=startup_plan, startup_sha=startup_sha, current_plan=startup_plan, current_sha=startup_sha,
        debit_bytes=debit_bytes, expected_debit_bytes=debit_bytes, deadline_limit=time.time() - 30,
        now=time.time()) is False
    facts["decisionChangedDebitRefused"] = module.claim_authority_current(
        startup_plan=startup_plan, startup_sha=startup_sha, current_plan=startup_plan, current_sha=startup_sha,
        debit_bytes=b"{}", expected_debit_bytes=debit_bytes, deadline_limit=time.time() + 300,
        now=time.time()) is False
    facts["decisionChangedPlanRefused"] = module.claim_authority_current(
        startup_plan=startup_plan, startup_sha=startup_sha, current_plan=dict(startup_plan, runId="other"),
        current_sha=startup_sha, debit_bytes=debit_bytes, expected_debit_bytes=debit_bytes,
        deadline_limit=time.time() + 300, now=time.time()) is False

    late = (inspect.getsource(module.real_claim_authority_holds) + inspect.getsource(module.real_claim_approved)
            + inspect.getsource(module.real_claim_callback))
    facts["lateClaimReadsNoEnvironment"] = "os.environ" not in late
    facts["launcherPinsOnlyAtStartup"] = "os.environ" in inspect.getsource(module.worker_binding)
    facts["realEntryCapturesPlanAndSha"] = "worker_binding(real=True)" in inspect.getsource(module.run_runtime_real)
    facts["realEntryAvoidsWorkerPlan"] = "worker_plan(" not in inspect.getsource(module.run_runtime_real)

    print(json.dumps(facts, sort_keys=True))
finally:
    shutil.rmtree(root, ignore_errors=True)
`;
  const result = spawnSync("/usr/bin/python3", ["-I", "-B", "-c", python, supervisor], {
    encoding: "utf8",
    env: { ...process.env, NAVIA_ORDER6_LOCAL_PLAN_PATH: "/synthetic/plan.json",
      NAVIA_ORDER6_LOCAL_PLAN_SHA256: "d".repeat(64) },
  });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    launcherKeysBeforeScrub: true,
    launcherKeysAfterScrub: false,
    eligibleApproved: true,
    secondClaimRefused: true,
    browserUnboundRefused: true,
    wrongAdmissionRefused: true,
    changedPlanRefused: true,
    changedDebitRefused: true,
    revokedGateRefused: true,
    wrongEntryPinRefused: true,
    expiredAuthorityRefused: true,
    restoredAuthorityApproved: true,
    oldStandingAuthorizationRefused: true,
    oldStandingAuthorityRefused: true,
    missingPacketAuthorizationRefused: true,
    missingPacketAuthorityRefused: true,
    decisionApproved: true,
    decisionExpiredRefused: true,
    decisionChangedDebitRefused: true,
    decisionChangedPlanRefused: true,
    lateClaimReadsNoEnvironment: true,
    launcherPinsOnlyAtStartup: true,
    realEntryCapturesPlanAndSha: true,
    realEntryAvoidsWorkerPlan: true,
  });
});

// The second supplemental slot of the order-6 real diagnostic.
//
// The slot owns its prefix, gate, references and authorization. The control
// and the stage packet must both name the same supplemental authorization,
// and the Python owner must carry the very same identity. The check is
// read-only: it reads no private root, no credential and no spent slot.
test("the supplement-03 slot binds its own prefix, gate, references and authorization in both owners", () => {
  assert.deepEqual(ORDER6_SUPPLEMENT_03_SLOT, {
    prefix: "242-hpreview-order6-supplement-03-live-",
    gate: "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-03-LIVE",
    planRef: "order6Supplement03Live",
    reviewRef: "order6Supplement03LiveReview",
    authorizationKey: "order6SupplementAuthorization",
    authorizationSha256: "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42",
    packageId: "order6TransportDiagnosticSupplement",
  });
  // The spent slots keep their own bytes as history.
  assert.deepEqual(ORDER6_SUPPLEMENT_02_SLOT, {
    prefix: "242-hpreview-order6-supplement-02-live-",
    gate: "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-02-LIVE",
    planRef: "order6Supplement02Live",
    reviewRef: "order6Supplement02LiveReview",
    authorizationKey: "order6SupplementAuthorization",
    authorizationSha256: "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42",
    packageId: "order6TransportDiagnosticSupplement",
  });
  // The spent first slot keeps its own bytes as history.
  assert.deepEqual(ORDER6_SUPPLEMENT_01_SLOT, {
    prefix: "242-hpreview-order6-supplement-01-live-",
    gate: "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-01-LIVE",
    planRef: "order6Supplement01Live",
    reviewRef: "order6Supplement01LiveReview",
    authorizationKey: "order6SupplementAuthorization",
    authorizationSha256: "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42",
    packageId: "order6TransportDiagnosticSupplement",
  });
  const repo = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
  const authorization = {
    path: "docs/active/project/design/v3-order6-five-additional-diagnostics-2026-12-13.json",
    sha256: ORDER6_SUPPLEMENT_03_SLOT.authorizationSha256,
  };
  const control = JSON.parse(fs.readFileSync(path.join(repo, "docs/active/project/design/v3-execution-control.json"), "utf8"));
  const packet = JSON.parse(fs.readFileSync(path.join(repo,
    "docs/active/project/stage-packets/v3-stage-b-closeout-2026-10-31/stage-control.json"), "utf8"));
  assert.deepEqual(control.order6SupplementAuthorization, authorization);
  assert.deepEqual(packet.order6SupplementAuthorization, authorization);
  const raw = fs.readFileSync(path.join(repo, authorization.path));
  assert.equal(createHash("sha256").update(raw).digest("hex"), authorization.sha256);

  const supervisor = fileURLToPath(new URL("../order6_local_qualification.py", import.meta.url));
  const python = `
import importlib.util
import json
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("order6_local_qualification", Path(sys.argv[1]).resolve())
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)
print(json.dumps({
    "prefix": module.REAL_PREFIX,
    "gate": module.REAL_GATE,
    "planRef": module.REAL_PLAN_REF,
    "reviewRef": module.REAL_REVIEW_REF,
    "authorizationKey": module.REAL_AUTHORIZATION_KEY,
    "authorizationSha256": module.REAL_AUTHORIZATION_SHA256,
    "packageId": module.REAL_PACKAGE_ID,
    "debitSchema": module.REAL_DEBIT_SCHEMA,
    "custodyPrefix": module.CUSTODY_PREFIX,
    "planName": module.REAL_PLAN.name,
    "reviewName": module.REAL_REVIEW.name,
    "debitName": module.REAL_DEBIT.name,
    "registrationName": module.REAL_PLAN.with_name(module.REAL_PREFIX + "registration.json").name,
}, sort_keys=True))
`;
  const result = spawnSync("/usr/bin/python3", ["-I", "-B", "-c", python, supervisor], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    prefix: "242-hpreview-order6-supplement-03-live-",
    gate: "STAGE-C-HPREVIEW-ORDER6-SUPPLEMENT-03-LIVE",
    planRef: "order6Supplement03Live",
    reviewRef: "order6Supplement03LiveReview",
    authorizationKey: "order6SupplementAuthorization",
    authorizationSha256: "6218e944b7b54d075969ce78d38d14d2dc1701a6cbb241fee11613d1d1375a42",
    packageId: "order6TransportDiagnosticSupplement",
    debitSchema: "navia-order6-real-transport-debit/v2",
    custodyPrefix: "navia-order6-supplement-03-custody-",
    planName: "242-hpreview-order6-supplement-03-live-plan.json",
    reviewName: "242-hpreview-order6-supplement-03-live-review.json",
    debitName: "242-hpreview-order6-supplement-03-live-debit.json",
    registrationName: "242-hpreview-order6-supplement-03-live-registration.json",
  });
  // The Node owner checks the same authorization in both controls.
  const source = fs.readFileSync(path.join(repo, "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"), "utf8");
  assert.ok(source.includes("packet[REAL_AUTHORIZATION_KEY]"));
  assert.ok(source.includes("authorization.sha256 !== REAL_AUTHORIZATION_SHA256"));
});

// The private custody receipt of the owned root.
//
// The receipt is written once, outside the repository, with operator-only
// permissions, and it binds the absolute owned root with its device, inode
// and owner plus the run identity. The fixture is synthetic, private and
// small: it opens no credential, no real root and no spent slot, and it
// leaves no artifact behind.
test("the production custody receipt is exclusive, operator-only and binds the owned root", () => {
  const supervisor = fileURLToPath(new URL("../order6_local_qualification.py", import.meta.url));
  const python = `
import importlib.util
import inspect
import json
import os
import shutil
import stat
import sys
import tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location("order6_local_qualification", Path(sys.argv[1]).resolve())
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

facts = {}
run_id = "synthetic-order6-custody"
plan_sha = "a" * 64
root = Path(tempfile.mkdtemp(prefix="n6local-"))
receipts = []

def refuses(target, run):
    try:
        module.write_custody_receipt(target, run, plan_sha)
        return False
    except ValueError:
        return True

try:
    target = module.write_custody_receipt(root, run_id, plan_sha)
    receipts.append(target)
    facts["exactPath"] = str(target) == "/tmp/navia-order6-supplement-03-custody-" + run_id + ".json"
    facts["operatorOnly"] = stat.S_IMODE(os.stat(target).st_mode) == 0o600
    raw = target.read_text()
    record = json.loads(raw)
    info = root.lstat()
    facts["bindsRoot"] = record == {
        "schemaVersion": module.CUSTODY_SCHEMA, "slot": module.REAL_PREFIX, "runId": run_id,
        "planSha256": plan_sha, "root": str(root), "rootDev": str(info.st_dev),
        "rootIno": str(info.st_ino), "rootUid": str(info.st_uid)}
    facts["outsideRepository"] = str(target).startswith("/tmp/") and not str(target).startswith(str(module.ROOT))
    facts["noCredential"] = "cookie" not in raw.lower()
    facts["exclusive"] = refuses(root, run_id)

    wrong_mode = Path(tempfile.mkdtemp(prefix="n6local-mode-"))
    os.chmod(wrong_mode, 0o755)
    facts["wrongModeRefused"] = refuses(wrong_mode, "synthetic-order6-custody-mode")
    shutil.rmtree(wrong_mode, ignore_errors=True)

    plain = Path("/tmp/navia-order6-custody-file-synthetic")
    plain.write_text("x")
    facts["notADirectoryRefused"] = refuses(plain, "synthetic-order6-custody-file")
    plain.unlink(missing_ok=True)

    link = Path("/tmp/navia-order6-custody-link-synthetic")
    link.symlink_to(root)
    facts["symlinkRefused"] = refuses(link, "synthetic-order6-custody-link")
    link.unlink(missing_ok=True)

    outside = Path(tempfile.mkdtemp(prefix="navia-order6-outside-")) / "root"
    outside.mkdir(mode=0o700)
    facts["foreignParentRefused"] = refuses(outside, "synthetic-order6-custody-outside")
    shutil.rmtree(outside.parent, ignore_errors=True)

    synthetic = module.public_supervisor_result(schema="navia-order6-local-supervisor-result/v1",
        run_id=run_id, debited=False, node_exited=True, keeper_exited=True, owned_root_removed=True,
        owned_namespace_empty=None, owned_mount_unmounted=None, failure_phase=None, operation={})
    facts["syntheticKeysUnchanged"] = list(synthetic.keys()) == ["schemaVersion", "runId", "debited",
        "nodeExited", "keeperExited", "ownedRootRemoved", "failurePhase", "operation"]
    real = module.public_supervisor_result(schema="navia-order6-real-transport-supervisor-result/v1",
        run_id=run_id, debited=True, node_exited=True, keeper_exited=True, owned_root_removed=False,
        owned_namespace_empty=True, owned_mount_unmounted=False, failure_phase=None, operation={})
    facts["realFactsSeparate"] = list(real.keys()) == ["schemaVersion", "runId", "debited", "nodeExited",
        "keeperExited", "ownedRootRemoved", "ownedNamespaceEmpty", "ownedMountUnmounted", "failurePhase",
        "operation"]
    facts["publicResultCarriesNoPath"] = (str(root) not in json.dumps(real) and str(target) not in json.dumps(real)
        and "/tmp/" not in json.dumps(real))

    source = inspect.getsource(module.run_contained)
    facts["custodyBeforeCredentialUse"] = (source.index("write_custody_receipt")
        < source.index("verify_real_cookie_metadata"))
    facts["custodyBeforeMount"] = source.index("write_custody_receipt") < source.index("mount_pins")
    facts["releaseDecisionUnchanged"] = ("released = no_owned_processes and unmounted"
        " and (not node_started or safe_cleanup)") in source
    facts["realRootReleaseChecksIdentity"] = "same_root_identity(root, root_dev, root_ino)" in source
    facts["syntheticFactsOmitted"] = "owned_namespace_empty=no_owned_processes if real else None" in source
    print(json.dumps(facts, sort_keys=True))
finally:
    for receipt in receipts:
        Path(receipt).unlink(missing_ok=True)
    shutil.rmtree(root, ignore_errors=True)
`;
  const result = spawnSync("/usr/bin/python3", ["-I", "-B", "-c", python, supervisor], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), {
    exactPath: true,
    operatorOnly: true,
    bindsRoot: true,
    outsideRepository: true,
    noCredential: true,
    exclusive: true,
    wrongModeRefused: true,
    notADirectoryRefused: true,
    symlinkRefused: true,
    foreignParentRefused: true,
    syntheticKeysUnchanged: true,
    realFactsSeparate: true,
    publicResultCarriesNoPath: true,
    custodyBeforeCredentialUse: true,
    custodyBeforeMount: true,
    releaseDecisionUnchanged: true,
    realRootReleaseChecksIdentity: true,
    syntheticFactsOmitted: true,
  });
});

// The typed workspace step of the order-6 real diagnostic.
//
// The step is the actual adapter path of the real run, extracted so that
// every refusal boundary can be proven offline with injected failures and
// successes. The fixture is synthetic and private: it opens no credential,
// no browser, no network and no private root, it reads no spent slot and it
// leaves no artifact behind.
const workspaceFixture = (options = {}) => {
  const facts = { cookieReadAttempts: 0, brokerRequests: 0, addedCookies: 0, routes: [], navigations: [] };
  const page = {
    url: () => (options.pageUrl === undefined ? "about:blank" : options.pageUrl),
    route: async target => {
      facts.routes.push(target);
      if (options.routeRefused) throw new Error("route refused");
    },
    goto: async destination => {
      facts.navigations.push(destination);
      if (options.navigationRefused) throw new Error("navigation refused");
    },
  };
  const context = {
    pages: () => (options.pageMissing ? [] : [page]),
    newPage: async () => {
      if (options.pageUnavailable) throw new Error("page unavailable");
      return page;
    },
    addCookies: async () => { facts.addedCookies += 1; },
  };
  const permit = () => {
    if (options.permitThrows) throw new Error("permit refused");
    return options.permitOpen !== false;
  };
  const readCookies = () => {
    if (options.readerThrows) throw new Error("reader refused");
    if (!permit()) return null;                    // the reader's first guard
    if (options.metadataRefused) return null;     // the refusal before the counted read
    facts.cookieReadAttempts += 1;                // the counted byte read
    if (options.parseRefused) return null;        // the refusal after the counted read
    return { facts: {}, cookies: [{ name: "SESSDATA", value: "fixture" }] };
  };
  const connectSession = async () => {
    if (options.sessionRefused) throw new Error("session refused");
    return { evaluate: async () => {
      if (options.identityRefused) throw new Error("identity refused");
      return RUNTIME_ID;
    } };
  };
  const sink = { outcome: null, page: null, session: null };
  const deadlineEpochMs = options.deadlinePassed ? Date.now() - 1 : Date.now() + 60_000;
  return {
    facts, sink,
    step: {
      url: "chrome-extension://fixture/workspace.html",
      signal: { aborted: options.aborted === true },
      context, proof: options.proof !== false, controllerPlan: { deadlineEpochMs, nonce: "fixture" },
      sessionRoute: { handle: () => {}, contentType: "application/json" },
      real: options.real !== false,
      isolation: () => {
        if (options.isolationRefused) throw new Error("isolation refused");
        return true;
      },
      readCookies, permit, connectSession,
      localCookie: { name: "SESSDATA", value: "fixture" },
      sink,
    },
  };
};

const runWorkspaceStep = async (options) => {
  const fixture = workspaceFixture(options);
  let code = null;
  let error = null;
  try {
    const result = await runOrder6WorkspaceStep(fixture.step);
    code = result.outcome;
  } catch (caught) {
    error = caught;
    code = caught?.workspaceOutcome ?? null;
  }
  return { code, error, facts: fixture.facts, sink: fixture.sink };
};

test("the workspace step reports one closed code for every refusal boundary", async () => {
  const cases = [
    ["isolation_unproved", { isolationRefused: true }],
    ["isolation_unproved", { proof: false }],
    ["read_isolation_unproved", { readerThrows: true }],
    ["page_unavailable", { pageMissing: true, pageUnavailable: true }],
    ["page_not_blank", { pageUrl: "chrome-extension://other/page.html" }],
    ["route_refused", { routeRefused: true }],
    ["navigation_refused", { navigationRefused: true }],
    ["deadline_refused", { navigationRefused: true, deadlinePassed: true }],
    ["permit_refused", { permitOpen: false }],
    ["input_refused", { metadataRefused: true }],
    ["session_refused", { sessionRefused: true }],
  ];
  for (const [expected, options] of cases) {
    const run = await runWorkspaceStep(options);
    assert.equal(run.code, expected, expected);
    assert.ok(ORDER6_WORKSPACE_OUTCOMES.includes(expected));
    assert.equal(run.error?.message, expected);
    // The projected code carries no browser error text, URL, credential
    // detail or private path.
    assert.ok(!/chrome-extension|bilibili|SESSDATA|cookie|\/tmp\//i.test(run.error?.message ?? ""));
    // Every pre-read refusal stays before the counted Cookie byte read, the
    // browser cookie write and the broker.
    if (!["input_refused", "session_refused"].includes(expected)) {
      assert.equal(run.facts.cookieReadAttempts, 0, expected);
      assert.equal(run.facts.addedCookies, 0, expected);
    }
    assert.equal(run.facts.brokerRequests, 0, expected);
  }
});

test("the workspace step establishes the owned session with the unchanged navigation", async () => {
  const run = await runWorkspaceStep({});
  assert.equal(run.code, "established");
  assert.equal(run.error, null);
  assert.equal(run.sink.outcome, "established");
  assert.equal(run.sink.session !== null, true);
  assert.equal(run.facts.cookieReadAttempts, 1);
  assert.equal(run.facts.addedCookies, 1);
  // The navigation is unchanged: the exact trusted extension destination and
  // the exact session route of the owned Runtime.
  assert.deepEqual(run.facts.navigations, ["chrome-extension://fixture/workspace.html#/media/current"]);
  assert.deepEqual(run.facts.routes, ["http://127.0.0.1:17861/v1/companion/sessions"]);
});

test("a refusal after the counted byte read stays an input refusal and never a permit refusal", async () => {
  const run = await runWorkspaceStep({ parseRefused: true });
  assert.equal(run.code, "input_refused");
  assert.equal(run.facts.cookieReadAttempts, 1);
  assert.equal(run.facts.addedCookies, 0);
});

test("the synthetic workspace step reads no credential and keeps the local fixture cookie", async () => {
  const run = await runWorkspaceStep({ real: false });
  assert.equal(run.code, "established");
  assert.equal(run.facts.cookieReadAttempts, 0);
  assert.equal(run.facts.addedCookies, 1);
});

test("the worker receipt accepts one workspace code for the real run and keeps the synthetic shape", () => {
  const supervisor = fileURLToPath(new URL("../order6_local_qualification.py", import.meta.url));
  const python = `
import importlib.util
import json
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("order6_local_qualification", Path(sys.argv[1]).resolve())
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

def raw(payload):
    return (json.dumps(payload, sort_keys=True) + "\\n").encode("ascii")

synthetic = {
    "schemaVersion": "navia-order6-local-qualification-worker/v1",
    "status": "refused", "phase": "workspace",
    "ownedProcessesClosed": True, "browserIsolationProved": True, "brokerRuntimeBound": False,
    "runtimeResult": None, "effects": None, "runtimeStartup": None,
}
real = {
    "schemaVersion": "navia-order6-real-transport-worker/v1",
    "status": "refused", "phase": "workspace",
    "ownedProcessesClosed": True, "browserIsolationProved": True, "brokerRuntimeBound": False,
    "runtimeResult": None,
    "effects": {**{key: 0 for key in module.REAL_EFFECTS}, "publicIdentityRequests": 1},
    "runtimeStartup": None, "publicIdentityOutcome": "accepted",
    "workspaceOutcome": "input_refused",
    "observedRequests": {"metadataSends": None, "mediaSends": None},
}
without = {key: value for key, value in real.items() if key != "workspaceOutcome"}
print(json.dumps({
    "syntheticAccepted": module.worker_receipt(raw(synthetic), real=False) is not None,
    "syntheticWorkspaceRefused": module.worker_receipt(raw({**synthetic, "workspaceOutcome": "established"}), real=False) is None,
    "realAccepted": module.worker_receipt(raw(real), real=True) is not None,
    "realReadCodeAccepted": module.worker_receipt(raw({**real, "workspaceOutcome": "read_isolation_unproved"}), real=True) is not None,
    "realInvalidCodeRefused": module.worker_receipt(raw({**real, "workspaceOutcome": "boom"}), real=True) is None,
    "realEarlyPhaseRefused": module.worker_receipt(raw({**real, "phase": "runtime"}), real=True) is None,
    "realMissingCodeRefused": module.worker_receipt(raw(without), real=True) is None,
    "realClosedWithoutEstablishedRefused": module.worker_receipt(raw({**real, "status": "closed"}), real=True) is None,
    "vocabulary": sorted(module.WORKSPACE_OUTCOMES),
}, sort_keys=True))
`;
  const result = spawnSync("/usr/bin/python3", ["-I", "-B", "-c", python, supervisor], { encoding: "utf8" });
  assert.equal(result.status, 0, result.stderr);
  const facts = JSON.parse(result.stdout);
  assert.deepEqual({ ...facts, vocabulary: undefined }, {
    syntheticAccepted: true,
    syntheticWorkspaceRefused: true,
    realAccepted: true,
    realReadCodeAccepted: true,
    realInvalidCodeRefused: true,
    realEarlyPhaseRefused: true,
    realMissingCodeRefused: true,
    realClosedWithoutEstablishedRefused: true,
    vocabulary: undefined,
  });
  // Both owners carry the very same closed vocabulary.
  assert.deepEqual(facts.vocabulary, [...ORDER6_WORKSPACE_OUTCOMES].sort());
  assert.deepEqual(facts.vocabulary, [
    "deadline_refused", "established", "input_refused", "isolation_unproved", "navigation_refused",
    "page_not_blank", "page_unavailable", "permit_refused", "read_isolation_unproved", "route_refused",
    "session_refused",
  ]);
});

test("the real worker receipt carries exactly one workspace code and the synthetic shape is unchanged", () => {
  const repo = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
  const source = fs.readFileSync(path.join(repo, "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"), "utf8");
  assert.ok(source.includes("workspaceOutcome: null, observedRequests:"));
  assert.ok(source.includes("runtimeStartup, publicIdentityOutcome, workspaceOutcome, observedRequests:"));
  const synthetic = source.slice(source.indexOf("function qualificationOutput"), source.indexOf("function realOutput"));
  assert.ok(!synthetic.includes("workspaceOutcome"));
});

// The scoped observation of the owned browser tree.
//
// The proof is offline and private: it starts no browser, no Runtime and no
// network, it opens no credential and it reads no private root. The only
// processes it owns are its own synthetic children, and every one of them is
// reaped before the test ends.
const treeKeeper = () => ({
  netns: ORDER6_TREE_READS.namespace(process.pid, "net"),
  userns: ORDER6_TREE_READS.namespace(process.pid, "user"),
});

test("the browser tree verdict accepts a live descendant and refuses a foreign parent", async () => {
  const keeper = treeKeeper();
  // A live descendant of this process, with no new privileges.
  const child = spawn("/usr/bin/setpriv", ["--no-new-privs", process.execPath, "-e", "setTimeout(() => {}, 30000)"],
    { stdio: "ignore" });
  try {
    await new Promise((resolve, reject) => {
      child.once("spawn", resolve);
      child.once("error", reject);
    });
    let verdict = "refused";
    for (let attempt = 0; attempt < 50 && verdict !== "confined"; attempt += 1) {
      verdict = order6DescendantVerdict(child.pid, process.pid, keeper);
      if (verdict !== "confined") await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.equal(verdict, "confined");
    // The same live descendant under a different enumerated parent refuses.
    assert.equal(order6DescendantVerdict(child.pid, process.pid + 1, keeper), "refused");
  } finally {
    child.kill("SIGKILL");
  }
});

test("the browser tree proof accepts a real terminal descendant and refuses an unproven one", async () => {
  // The helper forks a child that exits and keeps it unreaped, so the node
  // owner observes the real terminal shape of this kernel.
  const python = `
import json
import os
import sys

pid = os.fork()
if pid == 0:
    os._exit(0)
os.waitid(os.P_PID, pid, os.WEXITED | os.WNOWAIT)
with open("/proc/%d/stat" % pid) as handle:
    raw = handle.read()
state = raw.rsplit(") ", 1)[1].split()[0]
try:
    os.readlink("/proc/%d/ns/net" % pid)
    netns = "readable"
except OSError as error:
    netns = "errno:%d" % error.errno
print(json.dumps({"pid": pid, "ppid": os.getpid(), "state": state, "netns": netns}), flush=True)
sys.stdin.readline()
os.waitpid(pid, 0)
`;
  const helper = spawn("/usr/bin/python3", ["-I", "-B", "-c", python], { stdio: ["pipe", "pipe", "inherit"] });
  const line = await new Promise((resolve, reject) => {
    let buffer = "";
    helper.stdout.on("data", (chunk) => {
      buffer += chunk;
      if (buffer.includes("\n")) resolve(buffer.trim());
    });
    helper.once("error", reject);
    helper.once("exit", (code) => reject(new Error(`helper exited ${code}`)));
  });
  const facts = JSON.parse(line);
  try {
    // The kernel fact on this host: the exited child stays a zombie and its
    // namespace links are gone, so the plain confinement read cannot prove
    // anything about it.
    assert.equal(facts.state, "Z");
    assert.equal(facts.netns, "errno:2");
    const keeper = treeKeeper();
    // The production read of that real terminal descendant.
    assert.equal(order6DescendantVerdict(facts.pid, facts.ppid, keeper), "terminal");
    // The same descendant under a different enumerated parent refuses.
    assert.equal(order6DescendantVerdict(facts.pid, facts.ppid + 1, keeper), "refused");
  } finally {
    helper.stdin.write("done\n");
    await new Promise((resolve) => helper.once("exit", resolve));
  }
});

test("the browser tree verdict refuses every unproven, reused, reparented or violating descendant", () => {
  const keeper = { netns: "net:[4026531833]", userns: "user:[4026531837]" };
  const live = (ppid = 5, start = "100") => ({ state: "S", ppid, start });
  const terminal = (ppid = 5, start = "100") => ({ state: "Z", ppid, start });
  const namespaces = (pid, kind) => (kind === "net" ? keeper.netns : keeper.userns);
  // The terminal positive: two stable reads of the same identity.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => terminal(), namespace: () => null,
  }), "terminal");
  // A reused pid: the start time drifts between the two reads.
  const drift = [terminal(5, "100"), terminal(5, "101")];
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => drift.shift() ?? terminal(5, "101"), namespace: () => null,
  }), "refused");
  // A reparented descendant.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => terminal(6), namespace: () => null,
  }), "refused");
  // A missing process that is not proven terminal.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => { throw new Error("gone"); }, namespace: () => null,
  }), "refused");
  // An opaque live process.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => live(), namespace: () => null,
  }), "refused");
  // A live descendant outside the keeper namespaces.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => live(), namespace: () => "net:[4026532999]", privileged: () => true,
  }), "refused");
  // A live descendant with capabilities.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => live(), namespace: namespaces, privileged: () => false,
  }), "refused");
  // A live descendant whose capabilities cannot be read.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => live(), namespace: namespaces, privileged: () => { throw new Error("gone"); },
  }), "refused");
  // A confined live descendant.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => live(), namespace: namespaces, privileged: () => true,
  }), "confined");
  // A descendant that is reused during the live proof refuses.
  const reused = [live(5, "100"), live(5, "101")];
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => reused.shift() ?? live(5, "101"), namespace: namespaces, privileged: () => true,
  }), "refused");
  // A descendant that is reparented during the live proof refuses.
  const reparented = [live(5, "100"), live(6, "100")];
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => reparented.shift() ?? live(6, "100"), namespace: namespaces, privileged: () => true,
  }), "refused");
  // An opaque namespace read is an error, never the terminal shortcut.
  assert.equal(order6DescendantVerdict(10, 5, keeper, {
    identity: () => terminal(),
    namespace: () => { throw Object.assign(new Error("denied"), { code: "EACCES" }); },
  }), "refused");
});

test("the browser root verdict keeps its identity, namespace, capability and route requirements", () => {
  const keeper = { netns: "net:[4026531833]", userns: "user:[4026531837]" };
  const browser = { pid: 4242, start: "100" };
  const confined = {
    identity: () => ({ state: "S", ppid: process.pid, start: "100" }),
    executable: () => CHROMIUM,
    namespace: (pid, kind) => (kind === "net" ? keeper.netns : keeper.userns),
    privileged: () => true,
    loopback: () => true,
  };
  assert.equal(order6BrowserRootVerdict(browser, keeper, confined), "confined");
  // A changed identity refuses.
  assert.equal(order6BrowserRootVerdict(browser, keeper, {
    ...confined, identity: () => ({ state: "S", ppid: process.pid, start: "101" }),
  }), "refused");
  // A foreign parent refuses.
  assert.equal(order6BrowserRootVerdict(browser, keeper, {
    ...confined, identity: () => ({ state: "S", ppid: process.pid + 1, start: "100" }),
  }), "refused");
  // A foreign executable refuses.
  assert.equal(order6BrowserRootVerdict(browser, keeper, { ...confined, executable: () => "/bin/other" }), "refused");
  // A namespace violation refuses.
  assert.equal(order6BrowserRootVerdict(browser, keeper, {
    ...confined, namespace: (pid, kind) => (kind === "net" ? "net:[4026532999]" : keeper.userns),
  }), "refused");
  // A capability violation refuses.
  assert.equal(order6BrowserRootVerdict(browser, keeper, { ...confined, privileged: () => false }), "refused");
  // A non-loopback route refuses.
  assert.equal(order6BrowserRootVerdict(browser, keeper, { ...confined, loopback: () => false }), "refused");
  // A terminal root is never exempt: the namespace links of a zombie read null.
  assert.equal(order6BrowserRootVerdict(browser, keeper, { ...confined, namespace: () => null }), "refused");
  // A root that is reused during its own proof refuses.
  const rootReused = [{ state: "S", ppid: process.pid, start: "100" }, { state: "S", ppid: process.pid, start: "101" }];
  assert.equal(order6BrowserRootVerdict(browser, keeper, {
    ...confined, identity: () => rootReused.shift() ?? rootReused[1],
  }), "refused");
  // A root that is reparented during its own proof refuses.
  const rootReparented = [{ state: "S", ppid: process.pid, start: "100" }, { state: "S", ppid: process.pid + 1, start: "100" }];
  assert.equal(order6BrowserRootVerdict(browser, keeper, {
    ...confined, identity: () => rootReparented.shift() ?? rootReparented[1],
  }), "refused");
  // An opaque namespace read of the root is an error, never a shortcut.
  assert.equal(order6BrowserRootVerdict(browser, keeper, {
    ...confined, namespace: () => { throw Object.assign(new Error("denied"), { code: "EACCES" }); },
  }), "refused");
});

test("the browser tree proof keeps one enumeration snapshot and no shared tracker change", () => {
  const repo = path.resolve(fileURLToPath(new URL("../../..", import.meta.url)));
  const source = fs.readFileSync(path.join(repo, "scripts/stage_b_b5_3/order6_transport_diagnostic.mjs"), "utf8");
  const start = source.indexOf("function checkBrowserTree(");
  const tree = source.slice(start, source.indexOf("\n}\n", start));
  // The tree proof reads the system table exactly once and adds no scan.
  assert.equal((tree.match(/processTable\(/g) ?? []).length, 1);
  // The tree proof never uses the cleanup closure or the ancestry proof.
  assert.ok(!tree.includes("keeperTreeGone"));
  // The cleanup closure keeps its own terminal and concealment handling.
  const cleanup = source.slice(source.indexOf("function keeperTreeGone("), source.indexOf("export function qualificationSessionRoute"));
  assert.ok(cleanup.includes('if (procFields(pid)[0] !== "Z") return false;'));
  assert.ok(cleanup.includes("uid === process.getuid()"));
  // The shared tracker and the shared session reader keep their own entries.
  assert.ok(source.includes('import { descendantPids, processTable } from "./lib/process_ownership.mjs";'));
  assert.ok(source.includes("createPreviewCookieInput"));
  // Only a missing namespace link is a missing link: an opaque read refuses.
  assert.ok(source.includes('if (error?.code === "ENOENT" || error?.code === "ESRCH") return null;'));
  const tracker = fs.readFileSync(path.join(repo, "scripts/stage_b_b5_3/lib/process_ownership.mjs"), "utf8");
  assert.ok(tracker.includes("export function processTable()"));
  assert.ok(tracker.includes("export function descendantPids(rootPid, table = processTable())"));
});
