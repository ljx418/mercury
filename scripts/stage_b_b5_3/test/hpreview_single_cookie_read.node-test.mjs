import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createPreviewCookieInput, servePreviewCookieInput, realAdapters, COOKIE_FILE_ENV, COOKIE_FILE_ENV_PRODUCT,
  PREVIEW_COOKIE_ADMISSION_FAILURE } from "../lib/owned_session.mjs";
import { spawnProductionPreflight } from "../lib/candidate_flow.mjs";
import { createOwnedRunnerStopOwner, launchBoundedRunner } from "../bounded_human_preview_operation.mjs";

const session = new URL("../lib/owned_session.mjs", import.meta.url).href;
const authorization = new URL("../lib/authorization.mjs", import.meta.url).href;
const registry = new URL("../lib/registry.mjs", import.meta.url).href;
const canary = "synthetic-preview-input-canary";
const rows = [{ name: "SESSDATA", value: canary, domain: ".bilibili.com", path: "/", secure: true, httpOnly: true }];

function fixture(t, children = []) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-263-synthetic-"));
  t.after(async () => {
    for (const child of children) {
      if (child.pid && child.exitCode === null && !child.signalCode) {
        const exited = once(child, "exit");
        child.kill("SIGKILL");
        await exited;
      }
    }
    fs.rmSync(root, { recursive: true, force: true });
  });
  return root;
}

function bindInput(file) {
  const stat = fs.statSync(file, { bigint: true });
  return { pathSha256: createHash("sha256").update(file).digest("hex"),
    fileIdentity: Object.fromEntries(["dev", "ino", "size", "mtimeNs", "ctimeNs"].map(key => [key, String(stat[key])])) };
}

test("pre-claim launch refuses a missing or stale explicit Cookie binding without spending either identity", t => {
  const root = fixture(t), file = path.join(root, "synthetic-input"), store = path.join(root, "attempts");
  fs.writeFileSync(file, canary);
  fs.mkdirSync(store, { mode: 0o700 });
  const binding = bindInput(file);
  const operator = new URL("../bounded_human_preview_operation.mjs", import.meta.url).href;
  const custody = new URL("../lib/preview_operation_custody.mjs", import.meta.url).href;
  const run = (ambient, delegated = true, mayClaim = true) => {
    const source = `
      import fs from "node:fs";
      import { admitBoundedPreviewAttempt } from ${JSON.stringify(operator)};
      import { privateDirectoryIdentity } from ${JSON.stringify(custody)};
      const file = ${JSON.stringify(file)}, store = ${JSON.stringify(store)};
      const originalOpen = fs.openSync.bind(fs);
      let inputOpens = 0;
      fs.openSync = (target, ...args) => {
        if (target === file) { inputOpens++; throw Error("metadata gate must not open the input"); }
        return originalOpen(target, ...args);
      };
      const result = admitBoundedPreviewAttempt({ environment: process.env,
        binding: ${JSON.stringify(binding)}, mayClaim: () => ${mayClaim}, delegated: ${delegated},
        input: { store, storeIdentity: privateDirectoryIdentity(store), runId: "r", authorizationId: "a",
          planSha256: "1".repeat(64), deleteByUtc: "2030-01-01T00:00:00Z" }});
      console.log(JSON.stringify({ ...result, inputOpens }));
    `;
    const child = spawnSync(process.execPath, ["--input-type=module", "-e", source],
      { encoding: "utf8", timeout: 5000, env: ambient });
    assert.equal(child.status, 0, child.stderr);
    assert.ok(!child.stdout.includes(file));
    const result = JSON.parse(child.stdout);
    assert.equal(result.inputOpens, 0);
    return result;
  };
  assert.equal(run({}).code, PREVIEW_COOKIE_ADMISSION_FAILURE.MISSING);
  assert.equal(run({ [COOKIE_FILE_ENV]: file, [COOKIE_FILE_ENV_PRODUCT]: file + "-other" }).code,
    PREVIEW_COOKIE_ADMISSION_FAILURE.CONFLICT);
  assert.equal(run({ [COOKIE_FILE_ENV]: file + "-other" }).code, PREVIEW_COOKIE_ADMISSION_FAILURE.METADATA);
  assert.equal(run({ [COOKIE_FILE_ENV]: file }, true, false).ok, false);
  assert.deepEqual(fs.readdirSync(store), []);
  assert.equal(run({ [COOKIE_FILE_ENV]: file }).ok, true);
  assert.equal(fs.readdirSync(store).length, 2);
  assert.equal(run({ [COOKIE_FILE_ENV]: file }, false).ok, false);
});

test("admission/input refusal is zero reads and an attempted read failure is never retried", t => {
  const input = path.join(fixture(t), "synthetic-input");
  fs.writeFileSync(input, "synthetic");
  const binding = bindInput(input);
  let calls = 0;
  const read = () => { calls++; throw new Error(canary); };
  for (const options of [{ environment: {}, mayRead: () => true },
    { environment: { [COOKIE_FILE_ENV]: input }, mayRead: () => false },
    { environment: { [COOKIE_FILE_ENV]: input, [COOKIE_FILE_ENV_PRODUCT]: input + "-other" }, mayRead: () => true }]) {
    assert.equal(createPreviewCookieInput({ ...options, binding, read })(), null);
  }
  assert.equal(calls, 0);
  const prepare = createPreviewCookieInput({ environment: { [COOKIE_FILE_ENV]: input }, binding, mayRead: () => true, read });
  assert.equal(prepare(), null);
  assert.equal(prepare(), null);
  assert.equal(calls, 1);
});

test("replacement and links fail before the physical reader", t => {
  const root = fixture(t), file = path.join(root, "input"), other = path.join(root, "other");
  fs.writeFileSync(file, "original");
  const binding = bindInput(file);
  fs.renameSync(file, other);
  fs.writeFileSync(file, "original");
  let reads = 0;
  const read = () => { reads++; return 0; };
  const options = { environment: { [COOKIE_FILE_ENV]: file }, binding, mayRead: () => true, read };
  assert.equal(createPreviewCookieInput(options)(), null);
  assert.equal(reads, 0);
  fs.unlinkSync(file);
  fs.symlinkSync(other, file);
  assert.equal(createPreviewCookieInput(options)(), null);
  assert.equal(reads, 0);
});

test("bounded read rejects growth and accepts the existing Netscape parser format", t => {
  const file = path.join(fixture(t), "input");
  fs.writeFileSync(file, "#HttpOnly_.bilibili.com\tTRUE\t/\tTRUE\t1893456000\tSESSDATA\t" + canary + "\n");
  const binding = bindInput(file);
  const options = { environment: { [COOKIE_FILE_ENV]: file }, binding, mayRead: () => true };
  assert.deepEqual(createPreviewCookieInput(options)().cookies, realAdapters.readSuppliedCookies(file));
  let requested;
  const read = (fd, bytes, offset, length, position) => {
    requested = length;
    fs.appendFileSync(file, "ignored".repeat(10000));
    return fs.readSync(fd, bytes, offset, length, position);
  };
  assert.equal(createPreviewCookieInput({ ...options, read })(), null);
  assert.equal(requested, Number(binding.fileIdentity.size) + 1);
});

test("preflight receives only facts; the single parsed input reaches only the bound runner", { timeout: 10000 }, async t => {
  const children = [];
  const root = fixture(t, children);
  const runId = "synthetic-263";
  const input = path.join(root, "synthetic-input");
  const env = { [COOKIE_FILE_ENV]: input };
  fs.writeFileSync(input, JSON.stringify(rows));
  let pending, calls = 0;
  const read = createPreviewCookieInput({ environment: env, binding: bindInput(input), mayRead: () => true,
    read: (...args) => { calls++; return fs.readSync(...args); } });
  const prep = path.join(root, "preflight.mjs");
  fs.writeFileSync(prep, `
    import assert from "node:assert/strict";
    import fs from "node:fs";
    import { receivePreviewCookieInput, COOKIE_FILE_ENV } from ${JSON.stringify(session)};
    const facts = await receivePreviewCookieInput({ runId: ${JSON.stringify(runId)}, phase: "preflight" });
    assert.equal(process.env[COOKIE_FILE_ENV], undefined);
    assert(!JSON.stringify(facts).includes(${JSON.stringify(canary)}));
    assert.equal(facts.usableCookieCount, 1);
    fs.writeFileSync("production-preflight-receipt.json", JSON.stringify(facts));
  `);
  const result = await spawnProductionPreflight({ snapshotRoot: root, scriptPath: prep, evidenceRoot: root,
    environment: env, onChild: child => children.push(child), beforeSpawn: () => true, previewCookieInput: { runId, prepare: () => {
      pending = read(); return pending.facts;
    } } });
  assert.equal(result.ok, true);
  const script = path.join(root, "scripts/stage_b_b5_3/run_one_bvid.mjs");
  fs.mkdirSync(path.dirname(script), { recursive: true });
  fs.writeFileSync(script, `
    import assert from "node:assert/strict";
    import { receivePreviewCookieInput, COOKIE_FILE_ENV } from ${JSON.stringify(session)};
    import { verifyChildGrant } from ${JSON.stringify(authorization)};
    import { ACTIVE_REGISTRY_SHA256, FROZEN_SIX } from ${JSON.stringify(registry)};
    const grantId = process.argv.find(arg => arg.startsWith("--grant-id=")).slice(11);
    const digest = process.argv.find(arg => arg.startsWith("--authorization-digest=")).split("=")[1];
    assert.equal(process.env[COOKIE_FILE_ENV], undefined);
    assert.equal(verifyChildGrant({
      stageRoot: ${JSON.stringify(path.join(root, "stage"))}, grantId, authorizationDigest: digest,
      runId: ${JSON.stringify(runId)}, order: "5", bvid: FROZEN_SIX[4].bvid, registrySha256: ACTIVE_REGISTRY_SHA256,
      identities: FROZEN_SIX.map(({order, bvid}) => ({order: String(order), bvid})),
    }).ok, true);
    if (process.argv.includes("--slow-ipc-start")) await new Promise(resolve => setTimeout(resolve, 5250));
    if (process.argv.includes("--late-ipc-start")) await new Promise(resolve => setTimeout(resolve, 800));
    const target = process.argv.includes("--wrong-ipc-run") ? "wrong" : ${JSON.stringify(runId)};
    const received = receivePreviewCookieInput({ runId: target, phase: "runner",
      grantId: process.argv.includes("--wrong-ipc-grant") ? "wrong" : grantId });
    if (process.argv.includes("--duplicate-ipc-request")) process.send({
      type: "hpreview-cookie-request", runId: target, phase: "runner", grantId,
    }, () => {});
    const cookies = await received;
    assert.equal(cookies[0].value, ${JSON.stringify(canary)});
  `);
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  for (const variation of ["valid", "late-ipc-start", "wrong-ipc-grant", "wrong-ipc-run", "duplicate-ipc-request", "invalid-grant"]) {
    const accepted = ["valid", "duplicate-ipc-request"].includes(variation);
    let taken = 0;
    const launched = launchBoundedRunner({ snapshotRoot: root, environment: env, evidenceRoot: root, runId,
      stageRoot, authorizationId: `synthetic-263-auth-${variation}`,
      notAfterUtc: new Date(Date.now() + (variation === "late-ipc-start" ? 600 : 15000)).toISOString(),
      takePreviewCookies: () => {
        taken++; return pending.cookies;
      },
      spawnImpl(command, args, options) {
        const adjusted = variation === "valid" ? [...args, "--slow-ipc-start"]
          : variation === "late-ipc-start" ? [...args, "--late-ipc-start"]
          : ["wrong-ipc-grant", "wrong-ipc-run", "duplicate-ipc-request"].includes(variation) ? [...args, "--" + variation]
          : variation === "invalid-grant" ? args.map(arg => arg.startsWith("--grant-id=") ? "--grant-id=wrong" : arg) : args;
        return spawn(command, adjusted, { ...options, stdio: ["ignore", "pipe", "pipe", "ipc"] });
      },
    });
    assert.equal(launched.ok, true);
    children.push(launched.child);
    let outputs = "";
    const drained = [launched.child.stdout, launched.child.stderr].map(stream => {
      stream.on("data", chunk => { outputs += chunk; });
      return once(stream, "end");
    });
    assert.deepEqual(await once(launched.child, "exit"), [accepted ? 0 : 1, null]);
    await Promise.all(drained);
    assert.equal(taken, accepted ? 1 : 0);
    assert.equal(outputs.includes(canary), false);
  }
  assert.equal(calls, 1);
});

test("owned runner stop revokes the still-pending channel before signaling", { timeout: 5000 }, async t => {
  const children = [];
  const root = fixture(t, children);
  const stageRoot = path.join(root, "stage");
  fs.mkdirSync(stageRoot, { mode: 0o700 });
  let served = 0;
  const runId = "synthetic-263-stop";
  const launched = launchBoundedRunner({ snapshotRoot: root, environment: {}, evidenceRoot: root, runId, stageRoot,
    authorizationId: "synthetic-263-stop-auth", takePreviewCookies: () => { served++; return rows; },
    spawnImpl(command, _args, options) {
      return spawn(command, ["--input-type=module", "-e", `
        process.on("disconnect", () => { process.exitCode = 17; });
        process.stdout.write("ready");
      `], { ...options, stdio: ["ignore", "pipe", "pipe", "ipc"] });
    } });
  assert.equal(launched.ok, true);
  const { child } = launched;
  children.push(child);
  await once(child.stdout, "data");
  const exited = once(child, "exit");
  let connectedAtSignal;
  const owner = createOwnedRunnerStopOwner({ child, runId, killImpl: () => { connectedAtSignal = child.connected; } });
  const facts = await owner.request("synthetic-stop");
  assert.deepEqual(await exited, [17, null]);
  assert.equal(facts.terminalObserved, true);
  assert.equal(connectedAtSignal, false);
  assert.equal(served, 0);
});

test("sender expiry closes IPC but does not assert silent-child process exit", { timeout: 5000 }, async t => {
  const children = [];
  fixture(t, children);
  const child = spawn(process.execPath, ["-e", "setTimeout(() => {}, 4000);"], { stdio: ["ignore", "pipe", "pipe", "ipc"] });
  children.push(child);
  let taken = 0;
  const disconnected = once(child, "disconnect");
  servePreviewCookieInput(child, { runId: "synthetic", phase: "runner", grantId: "synthetic",
    maySend: () => true, timeoutMs: 15, take: () => { taken++; return rows; } });
  await disconnected;
  assert.equal(child.exitCode, null);
  assert.equal(child.signalCode, null);
  assert.equal(taken, 0);
});

test("malformed and oversized IPC responses are refused without exposing canary data", { timeout: 8000 }, async t => {
  const children = [];
  fixture(t, children);
  const runId = "synthetic-malformed";
  const source = `
    import { receivePreviewCookieInput } from ${JSON.stringify(session)};
    try { await receivePreviewCookieInput({ phase: "runner", runId: ${JSON.stringify(runId)}, grantId: "fixture" });
      process.exitCode = 8;
    } catch (error) { process.exitCode = error.code === "HPREVIEW_COOKIE_RECEIVER_RESPONSE_INVALID" ? 0 : 7; }
    finally { if (process.connected) process.disconnect(); }
  `;
  for (const input of [[{ ...rows[0], domain: ".example.org" }], [{ ...rows[0], value: canary.repeat(30000) }]]) {
    const child = spawn(process.execPath, ["--input-type=module", "-e", source], { stdio: ["ignore", "pipe", "pipe", "ipc"] });
    children.push(child);
    const exit = once(child, "exit");
    let output = "";
    const drained = [child.stdout, child.stderr].map(stream => {
      stream.on("data", chunk => { output += chunk; });
      return once(stream, "end");
    });
    await once(child, "message");
    child.send({ type: "hpreview-cookie-response", runId, phase: "runner", grantId: "fixture", input });
    assert.deepEqual(await exit, [0, null]);
    await Promise.all(drained);
    assert.equal(output.includes(canary), false);
  }
});

test("a connected sender that never answers yields the five-second receiver timeout enum", { timeout: 8500 }, async t => {
  const children = [];
  fixture(t, children);
  const child = spawn(process.execPath, ["--input-type=module", "-e", `
    import { receivePreviewCookieInput } from ${JSON.stringify(session)};
    try { await receivePreviewCookieInput({ phase:"runner", runId:"synthetic", grantId:"grant" }); process.exitCode = 8; }
    catch (error) { process.exitCode = error.code === "HPREVIEW_COOKIE_RECEIVER_TIMEOUT" ? 0 : 7; }
    finally { if (process.connected) process.disconnect(); }
  `], { stdio: ["ignore", "ignore", "ignore", "ipc"] });
  children.push(child);
  const exit = once(child, "exit");
  const [request] = await once(child, "message");
  assert.equal(request.type, "hpreview-cookie-request");
  assert.deepEqual(await exit, [0, null]);
});

test("late preflight and failed input do not dispatch the child", async t => {
  const root = fixture(t);
  const scriptPath = path.join(root, "inert.mjs");
  fs.writeFileSync(scriptPath, "process.exit(99);");
  for (const admission of [false, true]) {
    let calls = 0;
    const result = await spawnProductionPreflight({ snapshotRoot: root, scriptPath, evidenceRoot: root,
      beforeSpawn: () => admission, previewCookieInput: {
        runId: "synthetic-263", prepare: () => { calls++; return null; },
      }, onChild: () => assert.fail("child must not start") });
    assert.equal(result.dispatchRefused, true);
    assert.equal(calls, admission ? 1 : 0);
  }
  let admitted = true;
  const crossedCutoff = await spawnProductionPreflight({ snapshotRoot: root, scriptPath, evidenceRoot: root,
    beforeSpawn: () => admitted, previewCookieInput: {
      runId: "synthetic-263", prepare: () => { admitted = false; return { readable: true }; },
    }, onChild: () => assert.fail("child must not start after read crossed the cutoff") });
  assert.equal(crossedCutoff.dispatchRefused, true);
});
