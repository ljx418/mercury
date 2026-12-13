import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { privateDirectoryIdentity } from "../lib/preview_operation_custody.mjs";
import { desktopDeliveryCoverage, readOwnedDesktopCapture, stageDesktopPreviewDelivery } from "../lib/preview_desktop_delivery.mjs";
import { finalizePreviewDesktopHandoff, previewOperationResult } from "../bounded_human_preview_operation.mjs";
import { collectStandingPreviewDelivery } from "../bounded_human_preview_bridge.mjs";
import { V76_STANDING_SUCCESSOR_PROFILE } from "../lib/preview_attribution_draft.mjs";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const sha = data => createHash("sha256").update(data).digest("hex");
const runId = "gc-b6b-20261206T140000Z";
const terminal = { runId, previewReadyObserved: true, ownedRootRemoved: true, ownedBrowserScratchRemoved: true };

function setup(t) {
  const privateRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-test-desktop-private-"));
  const desktopRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-test-desktop-destination-"));
  for (const root of [privateRoot, desktopRoot]) t.after(() => fs.rmSync(root, { recursive: true }));
  const captureRoot = path.join(privateRoot, "async-workspace-capture");
  fs.mkdirSync(captureRoot, { mode: 0o700 });
  const manifest = { schemaVersion: "navia-hpreview-private-workspace-capture/v1", runId, cases: [] };
  const save = () => fs.writeFileSync(path.join(captureRoot, "manifest.json"), JSON.stringify(manifest), { mode: 0o600 });
  const entry = (id, count) => {
    const frames = Array.from({ length: count }, (_, index) => {
      const file = `${id}-0${index}.png`;
      fs.writeFileSync(path.join(captureRoot, file), PNG, { mode: 0o600, flag: "wx" });
      return { file, elapsedMs: index * 350, bytes: PNG.length, sha256: sha(PNG) };
    });
    manifest.cases.push({ id, status: "captured", reason: null, frames });
    save();
  };
  const identity = privateDirectoryIdentity(privateRoot);
  return { entry, manifest, save, captureRoot, desktopRoot, privateRoot,
    read: options => readOwnedDesktopCapture({ privateRoot, privateIdentity: identity, runId, ...options }) };
}

test("owned real-format capture is exported after cleanup; no raw root or IDs enter HTML", t => {
  const f = setup(t);
  for (const [id, frames] of [["c0-return", 1], ["c1-order5", 1], ["c1-order6", 1], ["c1-evidence5", 1],
    ["c1-evidence6", 1], ["c2-order5", 3], ["c2-order6", 3], ["c3-layout", 3], ["c3-reopened", 1],
    ["c4-narrow", 1], ["c4-restored", 1]]) f.entry(id, frames);
  const capture = f.read();
  assert.ok(capture);
  const exportFor = value => stageDesktopPreviewDelivery({ capture, terminal: value, desktopRoot: f.desktopRoot });
  assert.equal(exportFor({ ...terminal, ownedRootRemoved: false }), null);
  assert.equal(exportFor({ ...terminal, previewReadyObserved: false }), null);
  assert.equal(exportFor({ ...terminal, runId: "other" }), null);
  assert.deepEqual(fs.readdirSync(f.desktopRoot), []);
  const saved = exportFor(terminal);
  assert.equal(saved.complete, true);
  assert.equal(fs.existsSync(saved.indexPath), false, "a staged index is not a published report");
  assert.deepEqual(finalizePreviewDesktopHandoff({ operationOk: true, desktopDelivery: saved }), { desktopDelivery: saved });
  assert.deepEqual(saved.cases.map(c => c.verified), [true, true, true, true, true]);
  const html = fs.readFileSync(saved.indexPath, "utf8");
  for (const marker of ['lang="zh-CN"', 'id="C0"', 'id="C4"', "播放采样", "不是连续录屏"]) assert.ok(html.includes(marker));
  assert.equal(html.includes(f.privateRoot), false);
  const base = path.dirname(saved.indexPath);
  for (const line of fs.readFileSync(path.join(base, "PAYLOAD_MANIFEST.sha256"), "utf8").trim().split("\n")) {
    const [hash, name] = line.split("  ");
    assert.equal(sha(fs.readFileSync(path.join(base, name))), hash);
  }
  assert.equal(exportFor(terminal), null);
  assert.equal(fs.readFileSync(saved.indexPath, "utf8"), html);
});

test("missing evidence remains unverified and does not yield a complete delivery", t => {
  const f = setup(t);
  f.entry("c0-return", 1);
  const capture = f.read();
  assert.deepEqual(desktopDeliveryCoverage(capture, terminal).map(c => c.verified), [true, false, false, false, false]);
  const result = stageDesktopPreviewDelivery({ capture, terminal, desktopRoot: f.desktopRoot });
  assert.equal(result.complete, false);
  assert.equal(fs.existsSync(result.indexPath), false);
  assert.deepEqual(finalizePreviewDesktopHandoff({ operationOk: true, desktopDelivery: result }),
    { desktopDelivery: null, desktopRollbackOk: true });
});

test("public terminal failure withholds HTML and desktop rollback removes only this run", t => {
  const f = setup(t);
  for (const [id, frames] of [["c0-return", 1], ["c1-order5", 1], ["c1-order6", 1], ["c1-evidence5", 1],
    ["c1-evidence6", 1], ["c2-order5", 3], ["c2-order6", 3], ["c3-layout", 3], ["c3-reopened", 1],
    ["c4-narrow", 1], ["c4-restored", 1]]) f.entry(id, frames);
  const previous = path.join(f.desktopRoot, "earlier-user-delivery");
  fs.mkdirSync(previous);
  const delivery = stageDesktopPreviewDelivery({ capture: f.read(), terminal, desktopRoot: f.desktopRoot });
  assert.equal(delivery.complete, true);
  assert.equal(fs.existsSync(delivery.indexPath), false);
  const result = previewOperationResult({ flowOk: true, flowExitCode: 0, lockWritten: true,
    cleanupOk: true, terminalPublished: false, previewReady: true });
  assert.deepEqual(finalizePreviewDesktopHandoff({ operationOk: result.ok, desktopDelivery: delivery }),
    { desktopDelivery: null, desktopRollbackOk: true });
  assert.equal(fs.existsSync(delivery.indexPath), false);
  assert.deepEqual(fs.readdirSync(f.desktopRoot), ["earlier-user-delivery"]);
});

test("desktop mid-write failure rolls back its own directory", t => {
  const f = setup(t);
  f.entry("c0-return", 1);
  const capture = f.read(), original = fs.writeFileSync;
  t.mock.method(fs, "writeFileSync", (target, ...args) => {
    if (String(target).endsWith(".index.pending")) throw new Error("synthetic disk fault");
    return original(target, ...args);
  });
  const stage = () => stageDesktopPreviewDelivery({ capture, terminal, desktopRoot: f.desktopRoot });
  assert.deepEqual(finalizePreviewDesktopHandoff({ operationOk: false, desktopDelivery: stage() }),
    { desktopDelivery: null, desktopRollbackOk: true });
  assert.deepEqual(fs.readdirSync(f.desktopRoot), []);
  const remove = fs.rmSync;
  const removeMock = t.mock.method(fs, "rmSync", (target, ...args) => {
    if (String(target).startsWith(f.desktopRoot + path.sep)) throw new Error("synthetic rollback fault");
    return remove(target, ...args);
  });
  assert.deepEqual(finalizePreviewDesktopHandoff({ operationOk: false, desktopDelivery: stage() }),
    { desktopDelivery: null, desktopRollbackOk: false });
  removeMock.mock.restore();
});

test("desktop commit refuses drift or a replacement index and preserves the replacement", t => {
  const f = setup(t);
  for (const [id, frames] of [["c0-return", 1], ["c1-order5", 1], ["c1-order6", 1], ["c1-evidence5", 1],
    ["c1-evidence6", 1], ["c2-order5", 3], ["c2-order6", 3], ["c3-layout", 3], ["c3-reopened", 1],
    ["c4-narrow", 1], ["c4-restored", 1]]) f.entry(id, frames);
  const stage = () => stageDesktopPreviewDelivery({ capture: f.read(), terminal, desktopRoot: f.desktopRoot });
  let delivery = stage();
  const finish = value => finalizePreviewDesktopHandoff({ operationOk: true, desktopDelivery: value });
  fs.appendFileSync(path.join(path.dirname(delivery.indexPath), "frames/c0-return-00.png"), "drift");
  assert.deepEqual(finish(delivery), { desktopDelivery: null, desktopRollbackOk: true });
  delivery = stage();
  fs.writeFileSync(delivery.indexPath, "replacement", { flag: "wx" });
  assert.deepEqual(finish(delivery), { desktopDelivery: null, desktopRollbackOk: false });
  assert.equal(fs.readFileSync(delivery.indexPath, "utf8"), "replacement");
});

test("standing desktop report is exposed only by the bridge after the controller receipt", t => {
  const f = setup(t);
  for (const [id, frames] of [["c0-return", 1], ["c1-order5", 1], ["c1-order6", 1], ["c1-evidence5", 1],
    ["c1-evidence6", 1], ["c2-order5", 3], ["c2-order6", 3], ["c3-layout", 3], ["c3-reopened", 1],
    ["c4-narrow", 1], ["c4-restored", 1]]) f.entry(id, frames);
  const planSha256 = "f".repeat(64);
  const operation = { runId, boundPlanSha256: planSha256,
    productConfirmationPolicy: { delegation: V76_STANDING_SUCCESSOR_PROFILE } };
  for (const scenario of ["receipt missing", "digest drift", "controller released", "terminal write failed",
    "truncated trailing stdout", "extra stdout record", "success"]) {
    const stage = stageDesktopPreviewDelivery({ capture: f.read(), terminal, desktopRoot: f.desktopRoot });
    const handoff = finalizePreviewDesktopHandoff({ operationOk: true, desktopDelivery: stage, deferToBridge: true });
    assert.equal(handoff.desktopDelivery, null);
    assert.equal(fs.existsSync(stage.indexPath), false);
    if (scenario === "digest drift") fs.appendFileSync(path.join(path.dirname(stage.indexPath), ".index.pending"), "corrupt");
    const out = [], durable = [];
    const bridge = collectStandingPreviewDelivery({ operation, desktopRoot: f.desktopRoot,
      output: data => out.push(JSON.parse(data)), publish: row => {
        if (row.operationSucceeded && scenario === "terminal write failed") return { ok: false };
        durable.push(row);
        return { ok: true, terminalSha256: sha(Buffer.from(JSON.stringify(row))) };
      } });
    const finalRow = ready => ({ runId, planSha256, operationSucceeded: ready, previewReadyObserved: ready });
    bridge.push(Buffer.from(JSON.stringify({ ...handoff, runId, planSha256, ok: true, exitCode: 0,
      previewReady: true, cleanupOk: true, publicTerminalWritten: false,
      pendingTerminal: { success: finalRow(true), refusal: finalRow(false) } }) + "\n"));
    if (scenario === "truncated trailing stdout") bridge.push(Buffer.from('{"truncated":'));
    if (scenario === "extra stdout record") bridge.push(Buffer.from("{}\n"));
    assert.deepEqual(durable, [], "the machine terminal is not published while the child is active");
    const succeeded = scenario === "success";
    assert.equal(bridge.finish({ result: { exitObserved: true, code: 0 }, recorded: scenario !== "receipt missing",
      rootAbsent: true, controllerReleased: scenario === "controller released" }), succeeded ? 0 : 1);
    assert.equal(out[0].desktopStage, undefined);
    assert.equal(out[0].pendingTerminal, undefined);
    assert.deepEqual(durable, [finalRow(succeeded)]);
    assert.equal(fs.existsSync(stage.indexPath), succeeded);
    if (!succeeded) {
      assert.equal(out[0].desktopDelivery, null);
      assert.equal(out[0].desktopRollbackOk, true);
      assert.deepEqual(fs.readdirSync(f.desktopRoot), []);
    } else assert.equal(out[0].desktopDelivery.indexPath, stage.indexPath);
  }
});

test("capture reader refuses wrong ownership, foreign manifest, traversal, drift and symlink", t => {
  const f = setup(t);
  f.entry("c0-return", 1);
  assert.equal(f.read({ privateIdentity: { uid: process.getuid(), dev: 0, ino: 0 } }), null);
  f.manifest.runId = "gc-b6b-20261206T140001Z"; f.save();
  assert.equal(f.read(), null);
  f.manifest.runId = runId;
  const frame = f.manifest.cases[0].frames[0];
  const original = { ...frame };
  frame.file = "../index.png"; f.save();
  assert.equal(f.read(), null);
  Object.assign(frame, original, { sha256: "a".repeat(64) }); f.save();
  assert.equal(f.read(), null);
  const file = path.join(f.captureRoot, original.file);
  const invalid = Buffer.concat([PNG, Buffer.from("fixture-secret")]);
  fs.writeFileSync(file, invalid);
  Object.assign(frame, original, { bytes: invalid.length, sha256: sha(invalid) }); f.save();
  assert.equal(f.read(), null);
  Object.assign(frame, original); f.save();
  fs.unlinkSync(file);
  const alternate = path.join(f.privateRoot, "foreign.png");
  fs.writeFileSync(alternate, PNG); fs.symlinkSync(alternate, file);
  assert.equal(f.read(), null);
});
