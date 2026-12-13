import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { claimPreviewAttempt, createPreviewPhaseTemp, previewPhaseTempForChild,
  previewPhaseClosureProved, privateDirectoryIdentity, removePreviewPhaseAllocation } from "../lib/preview_operation_custody.mjs";
import { PREVIEW_OPERATION_FAILURE, createBoundPlanPreflight, createOwnedPreviewPreflight,
  removeExactOwnedRoot, ownedPtyControllerParent, PREVIEW_BRIDGE_PLAN_ENV,
  reviewedPreviewBridge } from "../bounded_human_preview_operation.mjs";
import { collectPreviewControlPhase, disposePreviewHandoff, publishPreviewControllerExit,
  collectStandingPreviewDelivery, supervisePreviewOperator } from "../bounded_human_preview_bridge.mjs";
import { CONTROLLER_SUCCESSOR_PROFILE } from "../lib/preview_attribution_draft.mjs";
import { runOfficialCandidateFlow, spawnProductionPreflight } from "../lib/candidate_flow.mjs";
import { PassThrough } from "node:stream";

const bridge = fileURLToPath(new URL("../bounded_human_preview_bridge.mjs", import.meta.url));
const custody = new URL("../lib/preview_operation_custody.mjs", import.meta.url).href;
const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

test("standing bridge withholds desktop success until exact child exit and controller receipt", () => {
  const operation = { runId: "gc-b6b-20261208T010000Z", boundPlanSha256: "f".repeat(64) };
  const ready = { runId: operation.runId, planSha256: operation.boundPlanSha256, ok: true,
    exitCode: 0, previewReady: true, cleanupOk: true, publicTerminalWritten: true,
    desktopDelivery: { complete: true, indexPath: "/fixture/index.html" }, preview: { ready: true } };
  const observed = { result: { exitObserved: true, code: 0 }, recorded: true, rootAbsent: true };
  for (const [result, closeout, good] of [
    [ready, observed, true], [ready, { ...observed, recorded: false }, false],
    [ready, { ...observed, rootAbsent: false }, false],
    [ready, { ...observed, result: { exitObserved: true, code: null, signal: "SIGTERM" } }, false],
    [{ ...ready, planSha256: "e".repeat(64) }, observed, false],
  ]) {
    const output = [];
    const delivery = collectStandingPreviewDelivery({ operation, output: line => output.push(JSON.parse(line)) });
    delivery.push(Buffer.from(JSON.stringify({ event: "H_PREVIEW_WINDOW_OPEN", runId: operation.runId }) + "\n"));
    const final = Buffer.from(JSON.stringify(result) + "\n");
    delivery.push(final.subarray(0, 14));
    delivery.push(final.subarray(14));
    assert.equal(output.length, 1, "only the live status may be forwarded before closeout");
    assert.equal(delivery.finish(closeout), good ? 0 : 1);
    assert.equal(output[1].ok, good);
    assert.equal(output[1].preview.ready, good);
    assert.deepEqual(output[1].desktopDelivery, good ? ready.desktopDelivery : null);
  }
});

test("PTY-only successor checks the exact outer controller and refuses a pipe or foreign parent", () => {
  const root = "--owned-root=/tmp/nhp-0123456789abcdef";
  const spec = { node: "/usr/bin/node", bridge, procRoot: "/proc" };
  const pid = 42001;
  const fixture = (fd, args = ["node", bridge, root, ""]) => ({
    ...spec, fsImpl: {
      readFileSync: () => args.join("\0"), realpathSync: () => spec.node, readlinkSync: () => fd,
      statSync: () => ({ isCharacterDevice: () => true }),
    },
  });
  assert.equal(ownedPtyControllerParent(pid, root, fixture("/dev/pts/7")), true);
  assert.equal(ownedPtyControllerParent(pid, root, fixture("pipe:[1234]")), false);
  assert.equal(ownedPtyControllerParent(pid, root, fixture("/dev/pts/7", ["node", bridge, "--supervisor", root, ""])), false);
  assert.equal(ownedPtyControllerParent(pid, root, fixture("/dev/pts/7", ["node", bridge, "--owned-root=/tmp/other", ""])), false);
});

test("preclaim bridge check refuses activation during an unbound or pipe-backed dispatch", () => {
  const ownedRoot = "/tmp/nhp-0123456789abcdef", rootArg = `--owned-root=${ownedRoot}`;
  const node = process.execPath, planSha256 = "a".repeat(64);
  const entrypoint = path.relative(repoRoot, bridge);
  const operation = { launcherBinding: { profile: "owned_ipc_bridge_v1", entrypoint,
    entrypointSha256: createHash("sha256").update(fs.readFileSync(bridge)).digest("hex"), attemptStoreIdentity: {} },
  productConfirmationPolicy: { delegation: CONTROLLER_SUCCESSOR_PROFILE } };
  const inspect = (outerFd, inheritedPlan) => reviewedPreviewBridge({ repositoryRoot: repoRoot, operation,
    ownedRoot, planSha256, processState: { ppid: 42001, connected: true, execPath: node,
      env: { [PREVIEW_BRIDGE_PLAN_ENV]: inheritedPlan } }, fsImpl: {
      readFileSync: file => ({ "/proc/42001/cmdline": [node, bridge, "--supervisor", rootArg, ""].join("\0"),
        "/proc/42001/status": "Name:\tnode\nPPid:\t42002\n", "/proc/42002/cmdline": ["node", bridge, rootArg, ""].join("\0")
      })[file] ?? fs.readFileSync(file),
      realpathSync: () => node, readlinkSync: () => outerFd, statSync: () => ({ isCharacterDevice: () => true }),
    } });
  assert.equal(inspect("/dev/pts/7", ""), false);
  assert.equal(inspect("/dev/pts/7", "b".repeat(64)), false);
  assert.equal(inspect("pipe:[1234]", planSha256), false);
  assert.equal(inspect("/dev/pts/7", planSha256), true);
});

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "navia-preview-258-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const store = path.join(root, "claims");
  fs.mkdirSync(store, { mode: 0o700 });
  return { root, claim: { store, storeIdentity: privateDirectoryIdentity(store),
    runId: "synthetic-run", authorizationId: "synthetic-authorization",
    planSha256: "a".repeat(64), deleteByUtc: "2030-01-01T00:00:00Z" } };
}

test("an attempt remains refused after private disposal without a terminal", t => {
  const { root, claim } = fixture(t);
  const owned = path.join(root, "owned");
  fs.mkdirSync(owned);
  assert.equal(claimPreviewAttempt(claim), true);
  fs.rmdirSync(owned);
  assert.equal(claimPreviewAttempt(claim), false);
  assert.equal(claimPreviewAttempt({ ...claim, authorizationId: "other-authorization" }), false);
  assert.equal(claimPreviewAttempt({ ...claim, runId: "other-run" }), false);
});

test("two independent contenders can authorize exactly one inert dispatch for the same attempt", { timeout: 5_000 }, async t => {
  const { claim } = fixture(t);
  const source = `import { claimPreviewAttempt } from ${JSON.stringify(custody)};
    process.exitCode = claimPreviewAttempt(${JSON.stringify(claim)}) ? 0 : 1;`;
  const workers = [0, 1].map(() => spawn(process.execPath, ["--input-type=module", "-e", source], { stdio: "ignore" }));
  t.after(() => workers.forEach(child => { if (child.exitCode === null && !child.signalCode) child.kill(); }));
  const exits = await Promise.all(workers.map(child => once(child, "exit")));
  assert.deepEqual(exits.map(([code]) => code).sort(), [0, 1]);
});

test("a partial claim or replaced store never admits dispatch", t => {
  const { claim } = fixture(t);
  const partial = { ...claim, fsImpl: { ...fs, writeFileSync() { throw new Error("injected persistence failure"); } } };
  assert.equal(claimPreviewAttempt(partial), false);
  assert.equal(claimPreviewAttempt(claim), false, "ambiguous persistence retains the exclusive lock");
  assert.equal(claimPreviewAttempt({ ...claim, authorizationId: "other-authorization" }), false);
  assert.equal(claimPreviewAttempt({ ...claim, runId: "other-run" }), false);
  fs.renameSync(claim.store, claim.store + "-old");
  fs.mkdirSync(claim.store, { mode: 0o700 });
  assert.equal(claimPreviewAttempt(claim), false, "replacement of the bound store is refused");
});

test("phase temporary binding refuses the wrong phase and a replaced root", t => {
  const { root } = fixture(t);
  const env = createPreviewPhaseTemp(root, "preflight", "2030-01-01T00:00:00Z");
  assert.equal(previewPhaseTempForChild("preflight", env), env.TMPDIR);
  assert.throws(() => previewPhaseTempForChild("runner", env), /identity changed/);
  fs.renameSync(env.TMPDIR, env.TMPDIR + "-old");
  fs.mkdirSync(env.TMPDIR, { mode: 0o700 });
  assert.throws(() => previewPhaseTempForChild("preflight", env), /identity changed/);
});

test("phase owner never deletes an unproved, expired or replaced allocation", t => {
  const { root } = fixture(t);
  const env = createPreviewPhaseTemp(root, "runner", new Date(2000).toISOString());
  const directory = fs.mkdtempSync(path.join(env.TMPDIR, "profile-"));
  const request = { phase: "runner", env, directory, identity: privateDirectoryIdentity(directory),
    now: () => 1000, descendantsClosed: true };
  assert.equal(removePreviewPhaseAllocation({ ...request, descendantsClosed: false }), false);
  assert.equal(removePreviewPhaseAllocation({ ...request, now: () => 2000 }), false);
  assert.equal(fs.existsSync(directory), true);
  fs.renameSync(directory, directory + "-old");
  fs.mkdirSync(directory, { mode: 0o700 });
  assert.equal(removePreviewPhaseAllocation(request), false);
  assert.equal(fs.existsSync(directory), true);
});

test("non-regular claim and phase receipt paths refuse without blocking", t => {
  const { root, claim } = fixture(t);
  const env = createPreviewPhaseTemp(root, "runner", "2030-01-01T00:00:00Z");
  assert.equal(spawnSync("mkfifo", [path.join(claim.store, "a".repeat(64) + ".attempt"),
    path.join(env.TMPDIR, "owner-closed.json")]).status, 0);
  assert.equal(claimPreviewAttempt(claim), false);
  assert.equal(previewPhaseClosureProved("runner", claim.runId, env), false);
});

test("actual bridge and operator refuse on the closed live gate without allocating a root", { timeout: 8_000 }, async t => {
  const { root } = fixture(t);
  const owned = path.join(root, "must-not-exist");
  const child = spawn(process.execPath, [bridge, `--owned-root=${owned}`], {
    cwd: repoRoot, stdio: ["pipe", "pipe", "pipe"],
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
  });
  t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill(); });
  let stdout = "";
  child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
  assert.deepEqual(await once(child, "close"), [1, null]);
  assert.equal(JSON.parse(stdout).failureCode, PREVIEW_OPERATION_FAILURE.GATE);
  assert.equal(fs.existsSync(owned), false);
});

test("bridge EOF disconnects the exact IPC operator without signaling and observes exit", { timeout: 5_000 }, async t => {
  const operator = new URL("../bounded_human_preview_operation.mjs", import.meta.url).href;
  const source = `import { bindPreviewController } from ${JSON.stringify(operator)};
    const attached = bindPreviewController();
    process.once("disconnect", () => { process.exitCode = attached() ? 8 : 0; });
    process.send(attached());`;
  const child = spawn(process.execPath, ["--input-type=module", "-e", source],
    { detached: true, stdio: ["ignore", "pipe", "pipe", "ipc"] });
  t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill(); });
  const controller = new PassThrough();
  const finished = supervisePreviewOperator({ controller, child });
  assert.deepEqual((await once(child, "message")).slice(0, 1), [true]);
  controller.end();
  assert.deepEqual(await finished, { exitObserved: true, code: 0, signal: null });
});

test("plan deadlines are numeric at preflight dispatch; malformed deadlines never dispatch", async () => {
  const limits = { latestAdmissibleStartAtUtc: "2030-01-01T00:01:00Z",
    sessionStopAtUtc: "2030-01-01T00:02:00Z", parentCleanupDeadlineUtc: "2030-01-01T00:03:00Z" };
  const operation = { limits, deleteByUtc: "2030-01-01T00:04:00Z" };
  let dispatches = 0;
  const options = { now: () => Date.parse(limits.latestAdmissibleStartAtUtc),
    spawnPreflight: async () => { dispatches++; return { ok: true }; } };
  const former = createOwnedPreviewPreflight({ ...options, stopAt: new Date(limits.sessionStopAtUtc),
    cleanupBy: new Date(limits.parentCleanupDeadlineUtc), disposeBy: new Date(operation.deleteByUtc) });
  assert.equal((await former.run({})).dispatchRefused, true);
  assert.equal(dispatches, 0);
  assert.equal(createBoundPlanPreflight({ ...operation, deleteByUtc: limits.sessionStopAtUtc }, options), null);
  const bound = createBoundPlanPreflight(operation, options);
  assert.equal(bound.cleanupBy, Date.parse(limits.parentCleanupDeadlineUtc));
  assert.equal((await bound.preflightOwner.run({})).ok, true);
  assert.equal(dispatches, 1);
});

test("supervisor records observed exit without claiming child absence or a product terminal", t => {
  const { root } = fixture(t);
  const runId = "gc-b6b-20300101T000000Z";
  const base = path.join(root, "docs/active/project/evidence/v3_media_companion/v3-completion");
  fs.mkdirSync(base, { recursive: true });
  const stream = new PassThrough();
  const lastPhase = collectPreviewControlPhase(stream, runId);
  stream.write(JSON.stringify({ runId, phase: "prepared" }) + "\n");
  stream.end(JSON.stringify({ runId, phase: "entering_preflight" }) + "\n");
  const input = { repositoryRoot: root, runId, phase: lastPhase(), result: { exitObserved: true, code: 1 }, removed: null };
  assert.equal(publishPreviewControllerExit(input), true);
  assert.equal(publishPreviewControllerExit(input), false);
  const receipt = JSON.parse(fs.readFileSync(path.join(base, `hpreview-controller-${runId}/controller-exit.json`)));
  assert.equal(receipt.reason, "operator_nonzero_before_recorded_preflight_child");
  assert.equal(receipt.exitCode, 1);
  assert.equal(receipt.custodyDisposal, "no_bridge_disposal");
  assert.equal(receipt.productTerminal, false);
  assert.equal(receipt.stagePass, false);
  const invalid = new PassThrough();
  const rejected = collectPreviewControlPhase(invalid, runId);
  invalid.end(JSON.stringify({ runId: "foreign", phase: "runner_child_owned" }) + "\n");
  assert.equal(rejected(), null);
});

test("standing reservation exit record binds plan and time without claiming product terminal", t => {
  const { root } = fixture(t);
  const runId = "gc-b6b-20300101T000001Z", planSha256 = "c".repeat(64);
  const base = path.join(root, "docs/active/project/evidence/v3_media_companion/v3-completion");
  fs.mkdirSync(base, { recursive: true });
  const input = { repositoryRoot: root, runId, phase: "attempt_reserved",
    result: { exitObserved: true, code: 1 }, removed: null };
  assert.equal(publishPreviewControllerExit({ ...input, standing: { planSha256 } }), false);
  const before = Date.now();
  assert.equal(publishPreviewControllerExit({ ...input, standing: { planSha256, rootAbsent: true } }), true);
  const receipt = JSON.parse(fs.readFileSync(path.join(base, `hpreview-controller-${runId}/controller-exit.json`)));
  assert.equal(receipt.schemaVersion, "navia-hpreview-supervisor-exit/v2");
  assert.equal(receipt.planSha256, planSha256);
  assert.equal(receipt.rootAbsent, true);
  assert.ok(Date.parse(receipt.finishedAtUtc) >= before);
  assert.equal(receipt.lastPhase, "attempt_reserved");
  assert.equal(receipt.productTerminal, false);
});

test("official flow cleans a proved preflight non-start but retains a started child without closure", async t => {
  const { root } = fixture(t);
  const scriptPath = path.join(root, "inert-preflight.mjs");
  fs.writeFileSync(scriptPath, "process.exitCode = 1;\n");
  for (const started of [false, true]) {
    const scratch = fs.mkdtempSync(path.join(root, "inert-scratch-"));
    const runRoot = fs.mkdtempSync(path.join(root, "inert-operation-"));
    let acquired = false, custody = null, closed = false;
    const flow = await runOfficialCandidateFlow({
      repoRoot, privateRoot: runRoot, evidenceRoot: runRoot, stageRoot: runRoot, environment: {},
      prepare: () => ({ ok: true, snapshotRoot: runRoot, manifestPath: path.join(runRoot, "closure.json"),
        batch: { root: scratch, pathDigest: "a".repeat(64) } }),
      onPreflightCustody: state => { custody = state; },
      onActiveChild: child => { if (child) acquired = true; },
      provePreflightPhaseClosed: () => false,
      closeBatch: () => {
        closed = true;
        fs.rmdirSync(scratch);
        return { ok: true, removed: true };
      },
      launchSequencer: () => assert.fail("failed preflight cannot start the runner"),
      runPreflight: options => spawnProductionPreflight({ ...options, scriptPath,
        nodeExecutable: started ? process.execPath : path.join(root, "missing-node") }),
    });
    assert.equal(flow.ok, false);
    assert.equal(acquired, started);
    assert.equal(custody, started ? "dispatched" : "not_dispatched");
    assert.equal(closed, !started);
    assert.equal(flow.cleanup.removed, !started);
    assert.equal(fs.existsSync(scratch), started);
  }
});

for (const phase of ["preflight", "runner"]) {
  test(`controller EOF stops the real inert ${phase} child through the operator owner`, { timeout: 8_000 }, async t => {
    const { root } = fixture(t);
    const operator = new URL("../bounded_human_preview_operation.mjs", import.meta.url).href;
    const flow = new URL("../lib/candidate_flow.mjs", import.meta.url).href;
    const runId = "synthetic-supervisor";
    const script = path.join(root, "scripts/stage_b_b5_3/run_one_bvid.mjs");
    fs.mkdirSync(path.dirname(script), { recursive: true });
    fs.writeFileSync(script, `
      const until = setTimeout(() => process.exit(10), 3000);
      process.once("SIGTERM", () => { clearTimeout(until); process.exit(17); });
      process.stdout.write("installed\\n");
    `);
    const source = `
      import path from "node:path";
      import { once } from "node:events";
      import { createBoundPlanPreflight, createOwnedRunnerStopOwner, launchBoundedRunner, bindPreviewController,
        startOperationDiskReserveWatchdog, stopActivePreviewChild } from ${JSON.stringify(operator)};
      import { spawnProductionPreflight } from ${JSON.stringify(flow)};
      const root = ${JSON.stringify(root)}, runId = ${JSON.stringify(runId)}, phase = ${JSON.stringify(phase)};
      let active;
      const onChild = child => {
        active = child;
        child.stdout.once("data", () => process.send("inert child ready"));
      };
      const attached = bindPreviewController(), expires = Date.now() + 4000;
      const iso = time => new Date(Math.floor(time / 1000) * 1000).toISOString().replace(".000Z", "Z");
      const { preflightOwner } = createBoundPlanPreflight({
        limits: { latestAdmissibleStartAtUtc: iso(expires - 5000), sessionStopAtUtc: iso(expires),
          parentCleanupDeadlineUtc: iso(expires + 1000) }, deleteByUtc: iso(expires + 2000),
      }, { spawnPreflight: options => spawnProductionPreflight({ ...options, scriptPath: ${JSON.stringify(script)} }) });
      let pending, activeRunnerChild, runnerStopOwner;
      if (phase === "preflight") {
        pending = preflightOwner.run({ snapshotRoot: root, evidenceRoot: root, onChild });
      } else {
        const launched = launchBoundedRunner({ snapshotRoot: root, stageRoot: path.join(root, "stage"), evidenceRoot: root,
          environment: {}, runId, authorizationId: "synthetic-auth", onChild,
          spawnImpl: (executable, args, options) => {
            return process.getBuiltinModule("node:child_process").spawn(executable, args,
              { ...options, stdio: ["ignore", "pipe", "pipe"] });
          } });
        activeRunnerChild = launched.child;
        runnerStopOwner = createOwnedRunnerStopOwner({ child: active, runId, cleanupDeadlineMs: expires,
          graceMs: 500, finalWaitMs: 500 });
        pending = once(active, "exit").then(([exitCode]) => ({ exitCode, childExitObserved: true }));
      }
      const watch = startOperationDiskReserveWatchdog({ filesystemPath: root, reserveBytes: 1, intervalMs: 10,
        statfsImpl: () => ({bsize: 1, bavail: 100}),
        pollAbortReason: () => attached() ? null : "controller_disconnect",
        onBreach: reason => stopActivePreviewChild({ child: active, activeRunnerChild, runnerStopOwner, preflightOwner,
          preflightCustody: phase === "preflight" ? "dispatched" : "terminal_proved" }, reason) });
      const terminal = await pending;
      const result = await watch.stop();
      process.exitCode = result.reason === "controller_disconnect" && terminal.childExitObserved === true
        && terminal.exitCode === 17 ? 0 : 6;
    `;
    const child = spawn(process.execPath, ["--input-type=module", "-e", source],
      { detached: true, stdio: ["ignore", "pipe", "inherit", "ipc"] });
    t.after(() => { if (child.exitCode === null && !child.signalCode) child.kill(); });
    const controller = new PassThrough();
    const result = supervisePreviewOperator({ controller, child });
    assert.deepEqual((await once(child, "message")).slice(0, 1), ["inert child ready"]);
    controller.end();
    assert.deepEqual(await result, { exitObserved: true, code: 0, signal: null });
  });
}

test("fallback removes only an exact relinquished root after exit and before the original expiry", t => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "navia-preview-handoff-"));
  const unrelated = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "navia-preview-unrelated-"));
  t.after(() => { for (const owned of [root, unrelated]) fs.rmSync(owned, { recursive: true, force: true }); });
  const operation = { runId: "synthetic-run", deleteByUtc: new Date(2_000).toISOString(),
    rootBinding: { basename: path.basename(root) } };
  const receipt = { schemaVersion: "navia-preview-custody-handoff/v1", runId: operation.runId,
    deleteByUtc: operation.deleteByUtc, operatorPid: 4242, childrenTerminalProved: true,
    rootIdentity: privateDirectoryIdentity(root), retainedName: null };
  const facts = { root, operation, childPid: 4242, exitObserved: true };
  assert.equal(disposePreviewHandoff(null, facts, () => 1000), null);
  assert.equal(disposePreviewHandoff(receipt, { ...facts, exitObserved: false }, () => 1000), null);
  assert.equal(disposePreviewHandoff(receipt, { ...facts, childPid: 4243 }, () => 1000), null);
  assert.equal(disposePreviewHandoff(receipt, facts, () => 2000), null);
  assert.equal(disposePreviewHandoff({ ...receipt, rootIdentity: privateDirectoryIdentity(unrelated) }, facts, () => 1000), null);
  assert.equal(fs.existsSync(root), true);
  assert.equal(disposePreviewHandoff(receipt, facts, () => 1000), true);
  assert.equal(disposePreviewHandoff(receipt, facts, () => 1000), null);
  assert.equal(fs.existsSync(unrelated), true);
});

test("a post-rename removal failure transfers only the verified tombstone", t => {
  const root = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "navia-preview-tombstone-"));
  let retainedName;
  const identity = privateDirectoryIdentity(root);
  t.after(() => {
    fs.rmSync(root, { recursive: true, force: true });
    if (retainedName) fs.rmSync(path.join(path.dirname(root), retainedName), { recursive: true, force: true });
  });
  assert.equal(removeExactOwnedRoot(root, identity, {
    fsImpl: { ...fs, rmSync() { throw new Error("synthetic write failure after rename"); } },
    onRetainedTombstone: name => { retainedName = name; },
  }), false);
  assert.equal(fs.existsSync(root), false);
  assert.ok(retainedName);
  fs.mkdirSync(root, { mode: 0o700 });
  const operation = { runId: "synthetic-run", deleteByUtc: new Date(2000).toISOString(),
    rootBinding: { basename: path.basename(root) } };
  const facts = { root, operation, childPid: 4242, exitObserved: true };
  const handoff = { schemaVersion: "navia-preview-custody-handoff/v1", operatorPid: 4242, runId: operation.runId,
    deleteByUtc: operation.deleteByUtc, childrenTerminalProved: true, rootIdentity: identity, retainedName };
  assert.equal(disposePreviewHandoff(handoff, facts, () => 1000, {
    ...fs, rmSync() { throw new Error("synthetic fallback removal failure"); },
  }), false);
  assert.equal(fs.existsSync(path.join(path.dirname(root), retainedName)), true);
  assert.equal(disposePreviewHandoff(handoff, facts, () => 1000), true);
  assert.equal(fs.existsSync(root), true, "the replacement at the original path was not removed");
});
