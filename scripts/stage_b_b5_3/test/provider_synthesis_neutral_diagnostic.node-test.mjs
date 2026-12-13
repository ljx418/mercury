import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import test from "node:test";
import { buildNeutralSynthesisCloseout, neutralSynthesisCloseoutAdmitsSuccessor, neutralDiagnosticClaimMatches,
  observeNeutralSynthesisChild,
  projectNeutralSynthesisChild, validateNeutralSynthesisAdmission, NEUTRAL_SYNTHESIS_GATE, NEUTRAL_SYNTHESIS_SOURCE_PINS }
  from "../provider_synthesis_neutral_diagnostic.mjs";

const plan = Object.freeze({ schemaVersion: "navia-hpreview-synthesis-neutral-plan/v1",
  diagnosticId: "hpreview-synthesis-neutral-20261206T175000Z", basisRunId: "gc-b6b-20261206T165407Z",
  successorRunId: "gc-b6b-20261206T180000Z", recipientConfigSha256: "a".repeat(64),
  notBeforeUtc: "2026-12-06T17:50:00.000Z", expiresAtUtc: "2026-12-06T17:55:00.000Z",
  sharedStartNumber: 8, requestBudget: 1, retries: 0 });
const candidate = { plan, planSha256: "b".repeat(64), basisRunId: plan.basisRunId,
  successorRunId: plan.successorRunId, currentRecipientConfigSha256: plan.recipientConfigSha256,
  predecessorClosedAtUtc: "2026-12-06T16:57:49.225Z", atUtc: "2026-12-06T18:00:00.000Z", unusedReceipt: true };
const child = { requestCount: 1, upstreamHttpStatus: 200, recipientMatched: true,
  neutralResponseValid: true, failureClass: "none" };
const resource = { started: true, exitObserved: true, exitCode: 0, signal: null,
  processGroupClosed: true, rootAbsent: true };
const closeout = (changes = {}) => buildNeutralSynthesisCloseout({ plan, planSha256: candidate.planSha256,
  child, resource, providerMetadataSha256: "e".repeat(64), finishedAtUtc: "2026-12-06T17:51:00.000Z", ...changes });

const digest = bytes => createHash("sha256").update(bytes).digest("hex");

function admissionFixture(changes = {}, changedReview = {}) {
  const future = { ...plan, authorizationId: `authorization-${plan.diagnosticId}`,
    recipientConfigSha256: "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc",
    sourcePins: Object.fromEntries(NEUTRAL_SYNTHESIS_SOURCE_PINS.map(relative => [relative, "b".repeat(64)])),
    pythonIdentity: { present: true, executable: true, binarySha256: "c".repeat(64), implementation: "cpython",
      version: "3.12.3", distributionCount: 180, distributionsSha256: "d".repeat(64), requiredMissingCount: 0 },
    claimStoreIdentity: { dev: 1, ino: 2, uid: 1000 }, ...changes };
  const planBytes = Buffer.from(JSON.stringify(future));
  const reviewBytes = Buffer.from(JSON.stringify({ schemaVersion: "navia-hpreview-synthesis-neutral-plan-review/v1",
    result: "READY_FOR_COORDINATOR_ACTIVATION", independent: true, reviewerAgentId: "independent-reviewer",
    planSha256: digest(planBytes), diagnosticId: future.diagnosticId, singleSendAndCustodyReviewed: true, ...changedReview }));
  const control = { coordinate: { stage: "Stage C", state: NEUTRAL_SYNTHESIS_GATE },
    currentAuthorization: { runId: plan.basisRunId, consumed: true },
    standingDiagnosticRetryAuthorization: { status: "active_until_v3_completion_or_user_cancellation",
      perOperationRequestBudget: 1 },
    activeDiagnosticAuthorization: { status: "authorized_unconsumed", consumed: false, candidate: false,
      sameLockedProviderRequired: true, requestBudget: 1, diagnosticId: future.diagnosticId,
      authorizationId: future.authorizationId, planSha256: digest(planBytes), reviewSha256: digest(reviewBytes) },
    nextClaudeCodeGate: { status: NEUTRAL_SYNTHESIS_GATE, kind: NEUTRAL_SYNTHESIS_GATE, owner: "Codex",
      implementationAllowed: false, visibleActionAllowed: false, standingRunStartsUsed: 7,
      claimStoreIdentity: { dev: 1, ino: 2, uid: 1000 },
      diagnosticBudget: { providerRequestsMaximum: 1, runtimeMaximum: 0, browserMaximum: 0, cookieReadsMaximum: 0,
        userMediaTasksMaximum: 0, graphRequestsMaximum: 0, publicMetadataRequestsMaximum: 0, retryBudget: 0, reserveBudget: 0 } } };
  return { control, planBytes, reviewBytes, now: Date.parse("2026-12-06T17:51:00.000Z") };
}

test("only a fresh reviewed one-shot diagnostic plan passes the dual-projection admission", () => {
  const fixture = admissionFixture();
  assert.ok(validateNeutralSynthesisAdmission(fixture));
  for (const changed of [
    admissionFixture({ retries: 1 }), admissionFixture({ requestBudget: 2 }),
    admissionFixture({ recipientConfigSha256: "a".repeat(64) }), admissionFixture({ sourcePins: {} }),
    admissionFixture({ claimStoreIdentity: { dev: 1, ino: 3, uid: 1000 } }),
    admissionFixture({}, { independent: false }), admissionFixture({}, { singleSendAndCustodyReviewed: false }),
    { ...fixture, now: Date.parse(plan.expiresAtUtc) },
    { ...fixture, control: { ...fixture.control, activeDiagnosticAuthorization: {
      ...fixture.control.activeDiagnosticAuthorization, consumed: true } } },
    { ...fixture, control: { ...fixture.control, nextClaudeCodeGate: {
      ...fixture.control.nextClaudeCodeGate, status: "offline_scoped_correction" } } },
  ]) assert.equal(validateNeutralSynthesisAdmission(changed), null);
});

test("the actual command refuses an unrelated diagnostic ID without producing a receipt", () => {
  const entry = fileURLToPath(new URL("../provider_synthesis_neutral_diagnostic.mjs", import.meta.url));
  const run = spawnSync(process.execPath, [entry, "--diagnostic=hpreview-synthesis-neutral-19700101T000000Z"],
    { encoding: "utf8", timeout: 1000 });
  assert.equal(run.status, 1, run.error?.message);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /^Neutral synthesis diagnostic not admitted\.\n$/);
});

test("the renewed slot cannot extend the spent window or authorize an extra start", () => {
  const renewed = admissionFixture({
    sharedStartNumber: 9, diagnosticId: "hpreview-synthesis-neutral-20261207T041500Z",
    authorizationId: "authorization-hpreview-synthesis-neutral-20261207T041500Z",
    successorRunId: "gc-b6b-20261207T042000Z",
    notBeforeUtc: "2026-12-07T04:15:00.000Z", expiresAtUtc: "2026-12-07T04:20:00.000Z",
  });
  renewed.now = Date.parse("2026-12-07T04:16:00.000Z");
  assert.equal(validateNeutralSynthesisAdmission(renewed), null);
  renewed.control.nextClaudeCodeGate.standingRunStartsUsed = 8;
  assert.ok(validateNeutralSynthesisAdmission(renewed));
  const wrongSuccessor = admissionFixture({ ...JSON.parse(renewed.planBytes), successorRunId: "gc-b6b-20261207T042001Z" });
  wrongSuccessor.now = renewed.now;
  wrongSuccessor.control.nextClaudeCodeGate.standingRunStartsUsed = 8;
  assert.equal(validateNeutralSynthesisAdmission(wrongSuccessor), null);
  renewed.control.nextClaudeCodeGate.standingRunStartsUsed = 9;
  assert.equal(validateNeutralSynthesisAdmission(renewed), null);
  const spent = admissionFixture();
  spent.now = renewed.now;
  assert.equal(validateNeutralSynthesisAdmission(spent), null);
});

test("v68 metadata admissibility requires the actual durable claim in the bound store", (t) => {
  const store = fs.mkdtempSync("/tmp/navia-neutral-claim-test-");
  t.after(() => fs.rmSync(store, { recursive: true, force: true }));
  const info = fs.lstatSync(store);
  const bound = { ...plan, authorizationId: `authorization-${plan.diagnosticId}`,
    claimStoreIdentity: { dev: info.dev, ino: info.ino, uid: info.uid } };
  const args = { store, plan: bound, planSha256: candidate.planSha256 };
  assert.equal(neutralDiagnosticClaimMatches(args), false);
  const runSha256 = digest("route_a_standing_window_20261206-neutral-start-8");
  const filename = path.join(store, `${runSha256}.attempt`);
  const claim = { schemaVersion: "navia-preview-attempt/v1", runSha256,
    authorizationSha256: digest(bound.authorizationId), planSha256: args.planSha256, deleteByUtc: plan.expiresAtUtc };
  fs.writeFileSync(filename, JSON.stringify({ ...claim, planSha256: "0".repeat(64) }));
  assert.equal(neutralDiagnosticClaimMatches(args), false);
  fs.writeFileSync(filename, JSON.stringify(claim));
  assert.equal(neutralDiagnosticClaimMatches(args), true);
  assert.equal(neutralDiagnosticClaimMatches({ ...args, plan: { ...bound,
    claimStoreIdentity: { ...bound.claimStoreIdentity, ino: info.ino + 1 } } }), false);
  const other = fs.mkdtempSync("/tmp/navia-neutral-replaced-store-");
  t.after(() => fs.rmSync(other, { recursive: true, force: true }));
  fs.writeFileSync(path.join(other, `${runSha256}.attempt`), JSON.stringify(claim));
  const race = { ...fs, openSync: (filename, flags) => fs.openSync(filename === store ? other : filename, flags) };
  assert.equal(neutralDiagnosticClaimMatches({ ...args, fsImpl: race }), false);
});

test("only a typed single-request closeout with observed exit and cleanup admits the designated successor", () => {
  const record = closeout();
  assert.equal(record.available, true);
  assert.equal(record.candidate, false);
  assert.equal(record.stagePass, false);
  assert.equal(neutralSynthesisCloseoutAdmitsSuccessor(record, candidate), true);
  assert.equal(closeout({ providerMetadataSha256: null }).available, false);
});

test("positive content is not inferred from HTTP 200, unknown facts or extra fields", () => {
  for (const delta of [
    { neutralResponseValid: false, failureClass: "business_refused" },
    { upstreamHttpStatus: 429, neutralResponseValid: false, failureClass: "upstream_http_refusal" },
    { upstreamHttpStatus: 503 }, { requestCount: 0 }, { requestCount: 2 },
    { recipientMatched: false }, { raw: "forbidden" }, { failureClass: "unknown" },
  ]) {
    const record = closeout({ child: { ...child, ...delta } });
    assert.equal(record.available, false, JSON.stringify(delta));
    assert.equal(neutralSynthesisCloseoutAdmitsSuccessor(record, candidate), false);
  }
  assert.equal(projectNeutralSynthesisChild({ ...child, requestCount: false }), null);
});

test("resource, admission time and single-use checks cannot be replaced with a success flag", () => {
  for (const delta of [{ processGroupClosed: false }, { rootAbsent: false }, { exitCode: 1 },
    { exitObserved: false, exitCode: null }, { exitCode: null, signal: "SIGTERM" }]) {
    const record = closeout({ resource: { ...resource, ...delta } });
    assert.equal(record.available, false);
    assert.equal(neutralSynthesisCloseoutAdmitsSuccessor({ ...record, available: true }, candidate), false);
  }
  assert.equal(closeout({ finishedAtUtc: "2026-12-06T17:55:00.001Z" }).available, false);
  assert.equal(closeout({ plan: { ...plan, sharedStartNumber: 7 } }), null);
  const record = closeout();
  for (const delta of [{ unusedReceipt: false }, { atUtc: "2026-12-06T18:21:00.001Z" },
    { atUtc: "2026-12-06T17:50:00.500Z" }, { predecessorClosedAtUtc: plan.notBeforeUtc },
    { currentRecipientConfigSha256: "0".repeat(64) }, { planSha256: "0".repeat(64) },
    { successorRunId: "gc-b6b-20261206T180001Z" }, { basisRunId: "gc-b6b-20261206T165408Z" }]) {
    assert.equal(neutralSynthesisCloseoutAdmitsSuccessor(record, { ...candidate, ...delta }), false);
  }
  assert.equal(neutralSynthesisCloseoutAdmitsSuccessor({ ...record, endpoint: "forbidden" }, candidate), false);
  const latePlan = { ...plan, notBeforeUtc: "2026-12-07T00:19:00.000Z", expiresAtUtc: "2026-12-07T00:20:12.000Z" };
  const late = closeout({ plan: latePlan, finishedAtUtc: "2026-12-07T00:19:45.000Z" });
  const lateCandidate = { ...candidate, plan: latePlan, atUtc: "2026-12-07T00:20:12.000Z" };
  assert.equal(late.available, true);
  assert.equal(neutralSynthesisCloseoutAdmitsSuccessor(late, lateCandidate), false);
  assert.equal(neutralSynthesisCloseoutAdmitsSuccessor(late, { ...lateCandidate, atUtc: "2026-12-07T00:20:11.999Z" }), true);
  assert.equal(closeout({ plan: { ...latePlan, expiresAtUtc: "2026-12-07T00:20:12.001Z" } }), null);
});

test("the child observer requires real exit and bounded, exact stdout", async () => {
  const run = (script) => {
    const owned = spawn(process.execPath, ["-e", script], { stdio: ["ignore", "pipe", "pipe"], env: {} });
    const now = Date.now();
    return observeNeutralSynthesisChild(owned, {
      stopAtMs: now + 2000, disposeAtMs: now + 4000, requestStop: (exactChild) => {
        assert.equal(exactChild, owned);
        exactChild.kill("SIGKILL");
      },
    });
  };
  const closed = await run(`process.stdout.write(${JSON.stringify(JSON.stringify(child))});`);
  assert.deepEqual(closed, { started: true, exitObserved: true, exitCode: 0, signal: null, observed: child });
  const overflow = await run("process.stdout.write('x'.repeat(8192)); setInterval(() => {}, 10000);");
  assert.deepEqual(overflow, { started: true, exitObserved: true, exitCode: null, signal: "SIGKILL", observed: null });
});

test("leader exit with inherited pipes still requests cleanup of the owned group", { skip: process.platform !== "linux" }, async (t) => {
  const script = `const {spawn}=require("node:child_process"); const c=spawn(process.execPath,
    ["-e", "setInterval(() => {}, 10000)"], {stdio: ["ignore", 1, 2]}); c.unref();
    process.stdout.write(${JSON.stringify(JSON.stringify(child))});`;
  const owned = spawn(process.execPath, ["-e", script], { detached: true, stdio: ["ignore", "pipe", "pipe"], env: {} });
  let cleanupRequested = false;
  const kill = () => {
    try { if (Number.isInteger(owned.pid)) process.kill(-owned.pid, "SIGKILL"); }
    catch (error) { if (error.code !== "ESRCH") throw error; }
  };
  t.after(() => { if (!cleanupRequested) kill(); });
  const now = Date.now();
  const observed = await observeNeutralSynthesisChild(owned, {
    stopAtMs: now + 500, disposeAtMs: now + 2500, requestStop: (exactChild) => {
      assert.equal(exactChild, owned);
      assert.equal(owned.exitCode, 0);
      kill();
      cleanupRequested = true;
    },
  });
  assert.equal(cleanupRequested, true);
  assert.deepEqual(observed, { started: true, exitObserved: true, exitCode: 0, signal: null, observed: null });
});

test("the independent custodian removes its own root after supervisor IPC disconnect", { skip: process.platform !== "linux" }, async (t) => {
  const entry = new URL("../provider_synthesis_neutral_diagnostic.mjs", import.meta.url).href;
  const guardian = spawn(process.execPath, ["--input-type=module", "-e",
    `import { runNeutralCustodian } from ${JSON.stringify(entry)};
      await runNeutralCustodian({ windowEndAtMs: Date.now() + 10000 });`],
  { detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], env: {} });
  const guardedExit = once(guardian, "exit");
  t.after(() => { if (guardian.connected) guardian.disconnect(); });
  const allocated = once(guardian, "message");
  guardian.send({ type: "allocate", cutoff: Date.now() + 7000 });
  const [allocation] = await allocated;
  assert.equal(allocation.type, "allocated");
  assert.match(allocation.root, /^\/tmp\/nnd-[A-Za-z0-9]{6}$/);
  assert.equal(fs.lstatSync(allocation.root).ino, allocation.identity.ino);
  const worker = spawn(process.execPath, ["-e", "setInterval(() => {}, 10000)"],
    { detached: true, stdio: "ignore", env: {} });
  const workerExit = once(worker, "exit");
  t.after(() => { if (worker.exitCode === null && worker.signalCode === null) worker.kill("SIGKILL"); });
  const claimed = once(guardian, "message");
  guardian.send({ type: "claim", pid: worker.pid });
  const [claim] = await claimed;
  assert.deepEqual(claim, { type: "claimed", pid: worker.pid });
  guardian.disconnect();
  assert.deepEqual(await workerExit, [null, "SIGKILL"]);
  assert.deepEqual(await guardedExit, [0, null]);
  assert.equal(fs.existsSync(allocation.root), false);
});

test("custody disconnect during metadata work waits for the owned writer", { skip: process.platform !== "linux" }, async (t) => {
  const entry = new URL("../provider_synthesis_neutral_diagnostic.mjs", import.meta.url).href;
  const guardian = spawn(process.execPath, ["--input-type=module", "-e", `
    import fs from "node:fs";
    import path from "node:path";
    import { runNeutralCustodian } from ${JSON.stringify(entry)};
    await runNeutralCustodian({ windowEndAtMs: Date.now() + 25000, copyMetadata: ({ownedRoot}) => {
      fs.writeFileSync(path.join(ownedRoot, "copy-entered"), "");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 400);
      fs.writeFileSync(path.join(ownedRoot, "copy-done"), "");
      return null;
    }});`], { detached: true, stdio: ["ignore", "ignore", "ignore", "ipc"], env: {} });
  const exited = once(guardian, "exit");
  t.after(() => { if (guardian.connected) guardian.disconnect(); });
  const allocated = once(guardian, "message");
  guardian.send({ type: "allocate", cutoff: Date.now() + 20000 });
  const [{ root }] = await allocated;
  guardian.send({ type: "metadata", diagnosticId: "synthetic", planSha256: "0".repeat(64) });
  const start = Date.now();
  while (!fs.existsSync(path.join(root, "copy-entered")) && Date.now() - start < 2000) {
    await new Promise(resolve => setTimeout(resolve, 10));
  }
  assert.equal(fs.existsSync(path.join(root, "copy-entered")), true);
  guardian.disconnect();
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(fs.existsSync(root), true);
  assert.deepEqual(await exited, [0, null]);
  assert.equal(fs.existsSync(root), false);
});
