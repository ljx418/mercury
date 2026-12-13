import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { checkPreviewAuthorityEnvelope, claimPreviewAuthorityEnvelope,
  previewAuthorityClaimMatches } from "../lib/preview_authority_envelope.mjs";
import { privateDirectoryIdentity } from "../lib/preview_operation_custody.mjs";
import { validateStandingLocalExecution, validateStandingLocalReceipt,
  validateStandingDualPredecessor } from "../lib/preview_local_standing_admission.mjs";
import { POST_V74_LOCAL_LIMITS } from "../lib/post_v74_qualification.mjs";
import { readStandingDualAuthority } from "../bounded_human_preview_operation.mjs";
import { matchesV78AttemptStore, readClosedV78PreviewBasis, readV78QualificationDelta,
  validateV78SuccessorDebit, verifyV79MappingMaterial, v78SuccessorControlMatches,
  V79_MAPPING_MATERIAL } from "../lib/preview_v78_successor.mjs";

const content = {
  decisionId: "decision_" + "a".repeat(32),
  purpose: "stage-c-hpreview",
  notBeforeUtc: "2026-12-08T00:00:00Z", expiresAtUtc: "2026-12-08T08:00:00Z",
  maximumStarts: { total: 3, localQualification: 1, dualPreview: 2 },
  allowedEffects: {
    localQualification: { browser: 1, cookie: 0, provider: 0, publicMetadata: 0, sources: [], retries: 0 },
    dualPreview: { browser: 1, cookie: 1, provider: 16, publicMetadata: 2, sources: [
      { order: 5, bvid: "BV1HTbi6LERi", mode: "full", requests: 8, graph: 1 },
      { order: 6, bvid: "BV1qM9fB8Eb2", mode: "core", requests: 8, graph: 0 },
    ], retries: 0 },
  },
};
const now = Date.parse("2026-12-08T01:00:00Z");
function fixture(effect = "dualPreview", slot = 1, effectSlot = 1, second = slot) {
  const suffix = `20261208T01000${second}Z`;
  const approvalBytes = Buffer.from(JSON.stringify({ ...content,
    schemaVersion: "navia-preview-standing-user-decision/v1", decision: "approved" }));
  const approvalSha256 = createHash("sha256").update(approvalBytes).digest("hex");
  const envelopeBytes = Buffer.from(JSON.stringify({ ...content,
    schemaVersion: "navia-preview-authority-envelope/v1", approvalSha256 }));
  return {
    envelopeBytes, expectedSha256: createHash("sha256").update(envelopeBytes).digest("hex"),
    approvalBytes, approvalSha256, previousCloseoutVerified: true, previousCloseoutSha256: String(slot).repeat(64), now,
    intent: {
      effect, slot, effectSlot, runId: `gc-b6b-${suffix}`, authorizationId: `authorization-hpreview-c3b-${suffix}`,
      planSha256: "c".repeat(64), latestStartUtc: "2026-12-08T01:02:00Z",
      sessionStopUtc: "2026-12-08T01:20:00Z", cleanupByUtc: "2026-12-08T01:22:00Z",
      deleteByUtc: "2026-12-08T01:25:00Z", effects: structuredClone(content.allowedEffects[effect]),
    },
  };
}

test("valid standing scope does not authorize wrong sources, wider effects, an expired window, or an unknown predecessor", () => {
  const f = fixture();
  assert.equal(checkPreviewAuthorityEnvelope(f).ok, true);
  for (const changed of [
    { ...f, approvalSha256: "f".repeat(64) },
    { ...f, expectedSha256: "f".repeat(64) },
    { ...f, previousCloseoutVerified: false },
    { ...f, now: Date.parse("2026-12-08T08:01:00Z") },
    { ...f, intent: { ...f.intent, slot: 4 } },
    { ...f, intent: { ...f.intent, effectSlot: 3 } },
    { ...f, intent: { ...f.intent, authorizationId: "authorization-hpreview-c3b-20261208T010005Z" } },
    { ...f, intent: { ...f.intent, effects: { ...f.intent.effects, retries: 1 } } },
    { ...f, intent: { ...f.intent, effects: { ...f.intent.effects, publicMetadata: 3 } } },
    { ...f, intent: { ...f.intent, effects: { ...f.intent.effects, sources: [...f.intent.effects.sources].reverse() } } },
    { ...f, intent: { ...f.intent, deleteByUtc: "2026-12-08T08:00:01Z" } },
    { ...f, intent: { ...f.intent, cleanupByUtc: f.intent.sessionStopUtc } },
    { ...f, intent: { ...f.intent, deleteByUtc: f.intent.cleanupByUtc } },
  ]) assert.equal(checkPreviewAuthorityEnvelope(changed).ok, false);
});

test("one approval funds separate local and real starts without reusing an identity or a slot", t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), "navia-approval-test-"));
  t.after(() => fs.rmSync(store, { recursive: true, force: true }));
  const debit = (f, extra = {}) => claimPreviewAuthorityEnvelope({ ...f, store,
    storeIdentity: privateDirectoryIdentity(store), clock: () => now, canStart: () => true, ...extra });
  assert.equal(debit(fixture(), { canStart: () => false }).code, "entry_closed");
  assert.deepEqual(fs.readdirSync(store), []);
  assert.equal(debit(fixture("localQualification")).ok, true);
  assert.equal(debit(fixture("dualPreview", 1, 1, 4)).code, "slot_spent");
  const reencoded = fixture("dualPreview", 1, 1, 4);
  const padded = bytes => Buffer.concat([bytes, Buffer.from("\n")]);
  const hash = bytes => createHash("sha256").update(bytes).digest("hex");
  reencoded.approvalBytes = padded(reencoded.approvalBytes);
  reencoded.approvalSha256 = hash(reencoded.approvalBytes);
  reencoded.envelopeBytes = Buffer.from(JSON.stringify({ ...JSON.parse(reencoded.envelopeBytes),
    approvalSha256: reencoded.approvalSha256 }));
  reencoded.expectedSha256 = hash(reencoded.envelopeBytes);
  assert.equal(debit(reencoded).code, "slot_spent", "re-encoding one user decision cannot reset the ledger");
  assert.equal(debit(fixture("dualPreview", 2)).ok, true);
  assert.equal(debit(fixture("dualPreview", 3, 2), { claimRun: () => false }).code, "spent_without_admission");
  assert.equal(debit(fixture("dualPreview", 3, 2, 6)).code, "slot_spent");
  assert.equal(fs.readdirSync(store).length, 11);
});

test("different phase slots cannot fork from one predecessor", t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), "navia-approval-linear-"));
  t.after(() => fs.rmSync(store, { recursive: true, force: true }));
  const debit = f => claimPreviewAuthorityEnvelope({ ...f, store, storeIdentity: privateDirectoryIdentity(store),
    clock: () => now, canStart: () => true });
  const first = fixture("localQualification");
  assert.equal(debit(first).ok, true);
  const fork = { ...fixture("dualPreview", 2, 2), previousCloseoutSha256: first.previousCloseoutSha256 };
  assert.equal(debit(fork).code, "spent_without_admission");
});

test("revocation during a debit keeps the reservation spent without calling the run claimant", t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), "navia-approval-revoked-"));
  t.after(() => fs.rmSync(store, { recursive: true, force: true }));
  let open = true, called = 0;
  const result = claimPreviewAuthorityEnvelope({ ...fixture(), store,
    storeIdentity: privateDirectoryIdentity(store), clock: () => now, canStart: () => open,
    onReserved: () => { open = false; }, claimRun: () => { called++; return true; },
  });
  assert.equal(called, 0);
  assert.equal(result.code, "spent_without_admission");
  assert.ok(fs.readdirSync(store).length >= 1);
});

test("qualification receipt readback binds every debit and the exact run, not a partial reservation", t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), "navia-approval-readback-"));
  t.after(() => fs.rmSync(store, { recursive: true, force: true }));
  const owner = { store, storeIdentity: privateDirectoryIdentity(store) };
  const inbound = { ...fixture("localQualification"), ...owner };
  const debit = (f, extra = {}) => claimPreviewAuthorityEnvelope({ ...f, clock: () => now, canStart: () => true, ...extra });
  assert.equal(previewAuthorityClaimMatches(inbound), false);
  assert.equal(debit(inbound).ok, true);
  assert.equal(previewAuthorityClaimMatches(inbound), true);
  assert.equal(previewAuthorityClaimMatches({ ...inbound, intent: { ...inbound.intent, planSha256: "d".repeat(64) } }), false);
  const partial = { ...fixture("dualPreview", 2), ...owner };
  assert.equal(debit(partial, { claimRun: () => false }).ok, false);
  assert.equal(previewAuthorityClaimMatches(partial), false);
});

for (const effect of ["dualPreview", "localQualification"]) {
test(`V78 closed debit funds a fresh ${effect} slot, without consuming the local basis again`, t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), "navia-v78-successor-"));
  t.after(() => fs.rmSync(store, { recursive: true, force: true }));
  const storeIdentity = privateDirectoryIdentity(store);
  const read = relative => fs.readFileSync(new URL(`../../../${relative}`, import.meta.url));
  const control = JSON.parse(read("docs/active/project/design/v3-execution-control.json"));
  const closeout = control.v78DualPreviewCloseout;
  const previousReferences = { plan: closeout.plan, terminal: closeout.previewTerminal, controller: closeout.controllerReceipt };
  const readPinnedBytes = ref => read(ref.path);
  const evidence = { closeout, previousReferences, readPinnedBytes };
  const basis = readClosedV78PreviewBasis(evidence);
  assert.ok(basis);
  assert.equal(readClosedV78PreviewBasis({ ...evidence, closeout: { ...closeout, hostMountAbsent: false } }), null);
  assert.equal(readClosedV78PreviewBasis({ ...evidence, closeout: { ...closeout, order6Started: true } }), null);
  assert.equal(readClosedV78PreviewBasis({ ...evidence, readPinnedBytes: ref => ref === previousReferences.plan
    || ref.path === closeout.plan.path ? Buffer.concat([read(ref.path), Buffer.from("\n")]) : read(ref.path) }), null);

  const prior = basis.plan.previewOperation;
  assert.equal(matchesV78AttemptStore(prior, prior), true);
  assert.equal(matchesV78AttemptStore(prior, { launcherBinding: { attemptStoreIdentity: storeIdentity } }), false);
  assert.equal(verifyV79MappingMaterial(V79_MAPPING_MATERIAL, readPinnedBytes), true);
  assert.equal(verifyV79MappingMaterial(V79_MAPPING_MATERIAL, readPinnedBytes, {}), false);
  assert.equal(verifyV79MappingMaterial(V79_MAPPING_MATERIAL, ref => ref.path.endsWith(".py")
    ? Buffer.from("drifted") : readPinnedBytes(ref)), false);
  assert.equal(v78SuccessorControlMatches(control, control, V79_MAPPING_MATERIAL), true);
  assert.equal(v78SuccessorControlMatches({ ...control, v79MappingMaterial: null }, control, V79_MAPPING_MATERIAL), false);
  assert.equal(v78SuccessorControlMatches({ ...control, v78DualPreviewCloseout: { ...closeout, rootAbsent: false } },
    control, V79_MAPPING_MATERIAL), false);
  const { envelope, approval } = prior.authoritySpend;
  const authority = { references: { envelope, approval }, envelopeBytes: read(envelope.path), expectedSha256: envelope.sha256,
    approvalBytes: read(approval.path), approvalSha256: approval.sha256 };
  const localReceiptSha256 = prior.browserQualification.receipt.sha256;
  const priorIntent = { effect: "dualPreview", slot: 2, effectSlot: 1, runId: prior.runId,
    authorizationId: prior.authorizationId, planSha256: basis.planSha256, deleteByUtc: prior.deleteByUtc,
    latestStartUtc: prior.limits.latestAdmissibleStartAtUtc, sessionStopUtc: prior.limits.sessionStopAtUtc,
    cleanupByUtc: prior.limits.parentCleanupDeadlineUtc, effects: content.allowedEffects.dualPreview };
  const newIntent = { ...priorIntent, effect, effects: content.allowedEffects[effect], slot: 3, effectSlot: 2,
    runId: "gc-b6b-20261208T090000Z",
    authorizationId: "authorization-hpreview-c3b-20261208T090000Z", planSha256: "7".repeat(64),
    latestStartUtc: "2026-12-08T09:05:00Z", sessionStopUtc: "2026-12-08T09:16:00Z",
    cleanupByUtc: "2026-12-08T09:18:00Z", deleteByUtc: "2026-12-08T09:20:00Z" };
  const replayTime = Date.parse(basis.plan.atUtc);
  const currentTime = Date.parse("2026-12-08T09:01:00Z");
  const input = { ...evidence, authority, priorIntent, newIntent, localReceiptSha256, store, storeIdentity,
    now: currentTime, preparedAtMs: currentTime - 1000 };
  assert.equal(validateV78SuccessorDebit(input), null, "public closeout alone cannot stand in for durable debit");
  const debit = (intent, predecessor, timestamp) => claimPreviewAuthorityEnvelope({ ...authority, intent,
    previousCloseoutVerified: true, previousCloseoutSha256: predecessor, store, storeIdentity,
    clock: () => timestamp, canStart: () => true });
  assert.equal(debit(priorIntent, localReceiptSha256, replayTime).ok, true);
  for (const denied of [
    { now: Date.parse(newIntent.latestStartUtc) }, { preparedAtMs: basis.finishedAtMs },
    { localReceiptSha256: "f".repeat(64) }, { priorIntent: { ...priorIntent, planSha256: "f".repeat(64) } },
    { newIntent: { ...newIntent, effectSlot: 1 } }, { newIntent: { ...newIntent, slot: 4 } },
    { newIntent: { ...newIntent, planSha256: priorIntent.planSha256 } },
    { authority: { ...authority, approvalSha256: "f".repeat(64) } },
  ]) assert.equal(validateV78SuccessorDebit({ ...input, ...denied }), null);
  const binding = validateV78SuccessorDebit(input);
  assert.deepEqual(binding, { previousCloseoutVerified: true, previousCloseoutSha256: basis.controllerSha256 });
  assert.equal(fs.readdirSync(store).length, 4, "readback must not spend the fresh slot");
  assert.equal(debit(newIntent, binding.previousCloseoutSha256, currentTime).ok, true);
  const readback = { ...authority, ...binding, store, storeIdentity, intent: newIntent, now: currentTime };
  assert.equal(previewAuthorityClaimMatches(readback), true);
  assert.equal(previewAuthorityClaimMatches({ ...readback, previousCloseoutSha256: localReceiptSha256 }), false);
  assert.equal(previewAuthorityClaimMatches({ ...readback, storeIdentity: { ...storeIdentity, ino: storeIdentity.ino + 1 } }), false);
  assert.equal(debit(newIntent, binding.previousCloseoutSha256, currentTime).code, "slot_spent");
  if (effect === "localQualification") {
    const next = { ...newIntent, effect: "dualPreview", effects: content.allowedEffects.dualPreview, slot: 4,
      runId: "gc-b6b-20261208T090100Z", authorizationId: "authorization-hpreview-c3b-20261208T090100Z",
      planSha256: "8".repeat(64) };
    const localCloseout = "9".repeat(64);
    assert.equal(debit(next, localCloseout, currentTime).ok, true);
    assert.equal(previewAuthorityClaimMatches({ ...readback, intent: next, previousCloseoutSha256: localCloseout }), true);
    assert.equal(previewAuthorityClaimMatches({ ...readback, intent: next }), false);
  }
});
}

test("V78 qualification delta permits only independent exact admission-file pins", () => {
  const old = "1".repeat(64), receipt = { path: "receipt.json", sha256: "2".repeat(64) };
  const hash = bytes => createHash("sha256").update(bytes).digest("hex");
  const paths = ["scripts/stage_b_b5_3/bounded_human_preview_operation.mjs", "scripts/verify_v3_execution_control.py",
    "scripts/verify_v3_stage_packet.py"];
  const pins = Object.fromEntries(paths.map(file => [file, old]));
  const data = Object.fromEntries(paths.map(file => [file, Buffer.from(file)]));
  const files = paths.map(file => ({ path: file, qualifiedSha256: old, currentSha256: hash(data[file]) }));
  const delta = { schemaVersion: "navia-v78-qualification-source-delta/v1", independent: true,
    result: "BROWSER_BOUNDARY_UNCHANGED", reviewerAgentId: "test-reviewer", qualificationReceipt: receipt, files };
  const verify = (record, source = data) => {
    const bytes = Buffer.from(JSON.stringify(record));
    return readV78QualificationDelta({ reference: { path: "delta.json", sha256: hash(bytes) }, receipt, pins,
      readPinnedBytes: ref => ref.path === "delta.json" ? bytes : source[ref.path] });
  };
  assert.deepEqual(verify(delta), new Map(files.map(row => [row.path, row.currentSha256])));
  for (const changed of [{ independent: false }, { qualificationReceipt: {} }, { files: [files[0], ...files.slice(0, 2)] },
    { files: [{ ...files[0], path: "scripts/stage_b_b5_3/run_one_bvid.mjs" }, ...files.slice(1)] }]) {
    assert.equal(verify({ ...delta, ...changed }), null);
  }
  assert.equal(verify(delta, { ...data, [paths[0]]: Buffer.from("drift") }), null);
});

test("standing local admission and receipt bind exact review, debit, build and observed cleanup", t => {
  const store = fs.mkdtempSync(path.join(os.tmpdir(), "navia-local-standing-test-"));
  t.after(() => fs.rmSync(store, { recursive: true, force: true }));
  const repositoryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "navia-standing-proof-"));
  t.after(() => fs.rmSync(repositoryRoot, { recursive: true, force: true }));
  const storeIdentity = privateDirectoryIdentity(store);
  const json = value => Buffer.from(JSON.stringify(value));
  const sha256 = bytes => createHash("sha256").update(bytes).digest("hex");
  const put = (relative, bytes) => {
    const file = path.join(repositoryRoot, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
    return { path: relative, sha256: sha256(bytes) };
  };
  const publicBasisPath = "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v76-standing-predecessor.json";
  const evidence = relative => fs.readFileSync(new URL(`../../../${relative}`, import.meta.url));
  const basisBytes = evidence(publicBasisPath), basis = JSON.parse(basisBytes);
  put(publicBasisPath, basisBytes);
  for (const ref of [basis.plan, basis.terminal, basis.controller, basis.stop, basis.terminalManifest, basis.stopManifest]) {
    assert.deepEqual(put(ref.path, evidence(ref.path)), ref);
  }
  const previousApproval = JSON.parse(evidence(basis.plan.path)).previewOperation.standingAttempt.changeEvidence;
  const approvalBytes = evidence(previousApproval.path);
  assert.deepEqual(put(previousApproval.path, approvalBytes), previousApproval);
  const { intent, ...authority } = fixture("localQualification");
  authority.previousCloseoutSha256 = basis.controller.sha256;
  authority.references = { envelope: put("envelope.json", authority.envelopeBytes),
    approval: put("decision.json", authority.approvalBytes) };
  const { effect, effects, planSha256: _, ...identityAndWindow } = intent;
  const plan = { schemaVersion: "navia-hpreview-standing-local-plan/v1", authority: authority.references,
    previousCloseoutSha256: authority.previousCloseoutSha256, ...identityAndWindow,
    rootBasename: "nhp-0000000000000001", browserIdentity: { transportClass: "linux_playwright", headless: false,
      executableSha256: "a".repeat(64) },
    mountBinding: { schemaVersion: "navia-hpreview-post-v74-build-mount/v1", directoryIdentity: { dev: 1, ino: 2, uid: 3 } },
    extensionManifestSha256: "b".repeat(64), backgroundJsSha256: "c".repeat(64),
    sourcePins: { "qualifier.mjs": put("qualifier.mjs", Buffer.from("fixture")).sha256 }, limits: POST_V74_LOCAL_LIMITS };
  const planBytes = json(plan), planSha256 = sha256(planBytes);
  const reviewBytes = json({ schemaVersion: "navia-hpreview-standing-local-review/v1",
    planSha256, result: "IMPLEMENTATION_REVIEW_PASS", independent: true, reviewerAgentId: "fixture-reviewer", liveActions: false });
  const gate = { planBytes, reviewBytes, planSha256, reviewSha256: sha256(reviewBytes), authority,
    previousCloseoutSha256: authority.previousCloseoutSha256, previousCloseoutVerified: true, now };
  assert.equal(validateStandingLocalExecution({ ...gate, previousCloseoutVerified: false }), null);
  assert.equal(validateStandingLocalExecution({ ...gate, reviewSha256: "0".repeat(64) }), null);
  const execution = validateStandingLocalExecution(gate);
  assert.ok(execution);
  const receipt = { schemaVersion: "navia-hpreview-standing-local-receipt/v1", runId: plan.runId, planSha256,
    envelopeSha256: authority.expectedSha256, previousCloseoutSha256: authority.previousCloseoutSha256,
    browserExecutableSha256: plan.browserIdentity.executableSha256,
    extensionManifestSha256: plan.extensionManifestSha256, backgroundJsSha256: plan.backgroundJsSha256,
    startedAtUtc: new Date(now).toISOString(), finishedAtUtc: new Date(now + 1000).toISOString(),
    exitCode: 0, launchAttempts: 1, namespaceExited: true, exitObserved: true, browserClosed: true,
    ownedRootRemoved: true, scratchRemoved: true, hostBuildUnchanged: true, muted: true,
    localPageVerified: true, exactWorkerVerified: true };
  const proofs = value => {
    const receiptBytes = json(value), receiptSha256 = sha256(receiptBytes);
    return { receiptBytes, receiptSha256, manifestBytes: Buffer.from(`${receiptSha256}  qualification.json\n`),
      execution, store, storeIdentity, now: now + 1000 };
  };
  assert.equal(validateStandingLocalReceipt(proofs(receipt)), false, "receipt without ledger is not evidence");
  assert.equal(claimPreviewAuthorityEnvelope({ ...execution.claim, store, storeIdentity,
    clock: () => now, canStart: () => true }).ok, true);
  assert.equal(validateStandingLocalReceipt(proofs(receipt)), true);
  for (const bad of [{ namespaceExited: false }, { ownedRootRemoved: false }, { launchAttempts: 2 },
    { backgroundJsSha256: "0".repeat(64) }, { envelopeSha256: "0".repeat(64) }]) {
    assert.equal(validateStandingLocalReceipt(proofs({ ...receipt, ...bad })), false);
  }
  const late = Date.parse(plan.cleanupByUtc) + 1;
  assert.equal(validateStandingLocalReceipt({ ...proofs({ ...receipt, finishedAtUtc: new Date(late).toISOString() }),
    now: late }), false, "disposal time is not the qualification-success cutoff");

  const dual = fixture("dualPreview", 2);
  const dualNow = Date.parse("2026-12-08T01:28:00Z");
  const dualIntent = { ...dual.intent, latestStartUtc: "2026-12-08T01:30:00Z",
    sessionStopUtc: "2026-12-08T01:50:00Z", cleanupByUtc: "2026-12-08T01:52:00Z",
    deleteByUtc: "2026-12-08T01:55:00Z" };
  const dualRoot = "nhp-0000000000000002";
  const input = { ...proofs(receipt), local: gate, dualIntent, dualBinding: { ...plan, rootBasename: dualRoot },
    sourcePinMatches: (relative, digest) => plan.sourcePins[relative] === digest, now: dualNow,
    preparedAtMs: dualNow - 1000 };
  const bound = validateStandingDualPredecessor(input);
  assert.deepEqual(bound, { previousCloseoutSha256: input.receiptSha256, previousCloseoutVerified: true });
  for (const bad of [
    { now: Date.parse(dualIntent.latestStartUtc) },
    { sourcePinMatches: () => false },
    { dualBinding: { ...plan, mountBinding: {} } },
    { dualBinding: plan },
    { preparedAtMs: now },
    { dualIntent: { ...dualIntent, slot: 1 } },
    { dualIntent: { ...dualIntent, runId: plan.runId, authorizationId: plan.authorizationId } },
    { ...proofs({ ...receipt, scratchRemoved: false }), now: dualNow },
  ]) assert.equal(validateStandingDualPredecessor({ ...input, ...bad }), null);
  const claim = { ...authority, ...bound, intent: dualIntent, store, storeIdentity, now: dualNow };
  const output = `docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-${plan.runId}`;
  const proof = { plan: put("local-plan.json", planBytes), review: put("local-review.json", reviewBytes),
    receipt: put(`${output}/qualification.json`, input.receiptBytes) };
  put(`${output}/PAYLOAD_MANIFEST.sha256`, input.manifestBytes);
  const control = { previewStandingAuthority: authority.references,
    v76DualPreviewCloseout: { runId: basis.runId, sharedStartNumber: basis.sharedStart,
      planSha256: basis.plan.sha256, operationSlotSpent: true, retryAllowed: false,
      controllerReceipt: basis.controller, runnerStopObservation: basis.stop, previewTerminal: basis.terminal } };
  const operation = { runId: dualIntent.runId, authorizationId: dualIntent.authorizationId,
    deleteByUtc: dualIntent.deleteByUtc, authoritySpend: { ...authority.references, slot: 2, effectSlot: 1 },
    standingAttempt: { previous: { plan: basis.plan } }, browserQualification: proof,
    rootBinding: { basename: dualRoot },
    productConfirmationPolicy: { delegation: { recipientConfigSha256: JSON.parse(approvalBytes).recipientConfigSha256 } },
    launcherBinding: { attemptStoreIdentity: storeIdentity }, browserIdentity: plan.browserIdentity,
    source: { order: 5, bvid: content.allowedEffects.dualPreview.sources[0].bvid },
    additionalSources: [{ order: "6", bvid: content.allowedEffects.dualPreview.sources[1].bvid, mode: "core" }],
    sourceBuildBinding: { buildMount: plan.mountBinding, extensionManifestSha256: plan.extensionManifestSha256,
      backgroundJsSha256: plan.backgroundJsSha256 },
    limits: { latestAdmissibleStartAtUtc: dualIntent.latestStartUtc, sessionStopAtUtc: dualIntent.sessionStopUtc,
      parentCleanupDeadlineUtc: dualIntent.cleanupByUtc, cookieReadsMaximum: 1, publicMetadataRequestsMaximum: 2,
      retryBudget: 0, totalSynthesisAndGraphRequests: 16, primarySynthesisAndGraphRequests: 8,
      secondarySynthesisRequests: 8, primaryGraphCompletions: 1, secondaryGraphCompletions: 0 } };
  const runtime = { repositoryRoot, control, plan: { atUtc: "2026-12-08T01:27:00Z", previewOperation: operation },
    planSha256: dualIntent.planSha256, nowMs: dualNow, store };
  const productionAuthority = readStandingDualAuthority(runtime);
  assert.deepEqual(productionAuthority?.intent, dualIntent);
  assert.equal(productionAuthority?.previousCloseoutSha256, input.receiptSha256);
  assert.equal(readStandingDualAuthority({ ...runtime, control: { ...control, previewStandingAuthority: null } }), null);
  const debit = () => claimPreviewAuthorityEnvelope({ ...productionAuthority, store, clock: () => dualNow, canStart: () => true });
  assert.equal(previewAuthorityClaimMatches(claim), false, "the local debit is not a dual debit");
  assert.equal(debit().ok, true);
  assert.equal(previewAuthorityClaimMatches(claim), true);
  assert.equal(debit().code, "slot_spent");
});
