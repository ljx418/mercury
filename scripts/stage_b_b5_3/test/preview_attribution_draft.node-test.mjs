import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { ATTRIBUTION_PREDECESSOR, attributionRehearsalClaimMatches, validateAttributionDraft, verifyAttributionPredecessor }
  from "../lib/preview_attribution_draft.mjs";
import { PREFLIGHT_SUCCESSOR_APPROVAL_PATH, PREFLIGHT_SUCCESSOR_PREVIOUS, PREFLIGHT_SUCCESSOR_PROFILE,
  PREFLIGHT_SUCCESSOR_RECIPIENT, PREFLIGHT_SUCCESSOR_METADATA, PREVIEW_REFERENCE_LIMITS,
  CONTROLLER_SUCCESSOR_APPROVAL_PATH, CONTROLLER_SUCCESSOR_PREVIOUS, CONTROLLER_SUCCESSOR_PROFILE,
  CANCELLATION_SUCCESSOR_PROFILE, SUPERVISION_SUCCESSOR_PROFILE, SUPERVISION_SUCCESSOR_PREVIOUS,
  requiresOwnedPreviewPty, successorPolicy }
  from "../lib/preview_attribution_draft.mjs";
import { claimStandingPreviewAttempt, standingClaimsMatch, PREVIEW_RENEWED_WINDOW, standingWindowTimingValid }
  from "../lib/preview_standing_window.mjs";
import { privateDirectoryIdentity } from "../lib/preview_operation_custody.mjs";
import { readPreflightSuccessorApproval, validatePreviewOperationAdmission, v66EffectiveRunnerPin, V66_PRODUCT_SOURCE_PINS }
  from "../bounded_human_preview_operation.mjs";
import { makeTempRoot, removeTempRoot } from "../lib/temp_roots.mjs";

const root = fileURLToPath(new URL("../../..", import.meta.url));
const read = relative => JSON.parse(fs.readFileSync(path.join(root, relative), "utf8"));
test("V66 reuse after V72 requires the exact current runner, continuation and owned PTY", () => {
  const reference = { path: "docs/active/project/design/gc-stage-c-visual-workspace/242-v66-browser-runner-equivalence.json",
    sha256: "4e07945a0042cccd689404cf3c689261dcb68323843b6e849e3d0f7d50e111cb" };
  const eq = read(reference.path);
  const operation = { standingAttempt: { ordinal: 10 }, browserQualification: eq.historicalQualification,
    productConfirmationPolicy: { delegation: { profile: "route_a_mapping_successor_once_v1" } },
    sourceBuildBinding: { browserRunnerEquivalence: reference } };
  assert.equal(v66EffectiveRunnerPin(root, operation), null);
  const { path: relative, sha256, profile } = CANCELLATION_SUCCESSOR_PROFILE;
  const cancellation = {
    ...operation, standingAttempt: { ordinal: 11 }, productConfirmationPolicy: { delegation: { profile } },
    sourceBuildBinding: { browserRunnerEquivalence: reference,
      cancellationMaterialVerification: { path: relative, sha256 } },
  };
  assert.equal(v66EffectiveRunnerPin(root, cancellation),
    read(relative).evidence.browserEquivalenceContinuation.currentRunnerSha256);
  assert.equal(requiresOwnedPreviewPty(cancellation), true);
  assert.equal(verifyAttributionPredecessor(root, successorPolicy(cancellation)), true);
  assert.equal(v66EffectiveRunnerPin(root, { ...cancellation, standingAttempt: { ordinal: 10 } }), null);
  assert.equal(v66EffectiveRunnerPin(root, { ...cancellation, sourceBuildBinding: {} }), null);
  assert.equal(v66EffectiveRunnerPin(root, { ...cancellation, browserQualification: {} }), null);
  assert.equal(v66EffectiveRunnerPin(root, { ...cancellation, sourceBuildBinding: {
    ...cancellation.sourceBuildBinding, cancellationMaterialVerification: { path: relative, sha256: "a".repeat(64) } } }), null);
});
const draftBytes = fs.readFileSync(path.join(root,
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-attribution-offline-draft.json"));
const draft = JSON.parse(draftBytes);
const nowMs = Date.parse(draft.preparedAtUtc) + 1000;
const validate = (record, { clock = nowMs, repositoryRoot = root } = {}) =>
  validateAttributionDraft(record, { repositoryRoot, nowMs: clock });

test("post-V73 authority requires the original negative terminal and the independent local purge", t => {
  const repo = makeTempRoot("navia-v74-predecessor-");
  t.after(() => assert.equal(removeTempRoot(repo), true));
  const profile = SUPERVISION_SUCCESSOR_PROFILE.profile;
  const policy = successorPolicy({ productConfirmationPolicy: { delegation: { profile } } });
  const relatives = Object.values(SUPERVISION_SUCCESSOR_PREVIOUS).map(value => value.path);
  const evidence = path.dirname(SUPERVISION_SUCCESSOR_PREVIOUS.terminal.path);
  for (const file of [...relatives, `${evidence}/PAYLOAD_MANIFEST.sha256`, `${evidence}/OWNED_ROOT_PURGE.sha256`]) {
    const destination = path.join(repo, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(path.join(root, file), destination);
  }
  assert.equal(verifyAttributionPredecessor(repo, policy), true);
  fs.unlinkSync(path.join(repo, SUPERVISION_SUCCESSOR_PREVIOUS.localPurge.path));
  assert.equal(verifyAttributionPredecessor(repo, policy), false);
  fs.copyFileSync(path.join(root, SUPERVISION_SUCCESSOR_PREVIOUS.localPurge.path),
    path.join(repo, SUPERVISION_SUCCESSOR_PREVIOUS.localPurge.path));
  const terminal = path.join(repo, SUPERVISION_SUCCESSOR_PREVIOUS.terminal.path);
  const mutated = JSON.parse(fs.readFileSync(terminal));
  fs.writeFileSync(terminal, JSON.stringify({ ...mutated, ownedRootRemoved: true }));
  assert.equal(verifyAttributionPredecessor(repo, policy), false);
});

test("fresh offline draft binds the spent public predecessor and frozen boundaries", () => {
  assert.equal(validate(draft), true);
  for (const changes of [
    { liveAllowed: true }, { status: "authorized" }, { purpose: "retry" }, { intendedOrdinal: 7 },
    { runId: ATTRIBUTION_PREDECESSOR.runId }, { authorizationId: "authorization-hpreview-c3b-20261207T042000Z" },
    { shortRoot: "../old-root" }, { predecessor: { ...draft.predecessor, planSha256: "f".repeat(64) } },
    { limits: { ...draft.limits, retries: 1 } }, { limits: { ...draft.limits, stopOnSuccess: false } },
    { limits: { ...draft.limits, cookiePreparation: "read" } }, { limits: { ...draft.limits, providerRequests: 1 } },
    { previewReferenceLimits: { ...draft.previewReferenceLimits, sourceOrder: [6, 5] } },
    { previewReferenceLimits: { ...draft.previewReferenceLimits, providerRequests: [9, 8] } },
    { previewReferenceLimits: { ...draft.previewReferenceLimits, rawUploads: 1 } },
    { reviewByUtc: "2027-01-01T00:00:00.000Z" },
  ]) assert.equal(validate({ ...draft, ...changes }), false, JSON.stringify(changes));
  assert.equal(validate(draft, { clock: Date.parse(draft.preparedAtUtc) - 1 }), false);
  assert.equal(validate(draft, { clock: Date.parse(draft.reviewByUtc) }), false);
});

test("predecessor custody or digest cannot be asserted by the proposed candidate", t => {
  const repo = makeTempRoot("navia-attribution-public-test-");
  t.after(() => assert.equal(removeTempRoot(repo), true));
  for (const ref of [draft.predecessor.preflight, draft.predecessor.controller]) {
    fs.mkdirSync(path.dirname(path.join(repo, ref.path)), { recursive: true });
    fs.copyFileSync(path.join(root, ref.path), path.join(repo, ref.path));
  }
  assert.equal(validate(draft, { repositoryRoot: repo }), true);
  const controller = path.join(repo, draft.predecessor.controller.path);
  const value = JSON.parse(fs.readFileSync(controller, "utf8"));
  fs.writeFileSync(controller, JSON.stringify({ ...value, rootAbsent: false }));
  assert.equal(verifyAttributionPredecessor(repo), false);
  assert.equal(validate(draft, { repositoryRoot: repo }), false);
});

test("same production claim owner refuses a duplicate, swapped run and crossed ordinal", t => {
  const store = makeTempRoot("navia-attribution-claim-test-");
  t.after(() => {
    assert.equal(removeTempRoot(store), true);
    assert.equal(fs.existsSync(store), false);
  });
  const input = { store, storeIdentity: privateDirectoryIdentity(store), runId: draft.runId,
    authorizationId: draft.authorizationId, deleteByUtc: draft.reviewByUtc,
    planSha256: createHash("sha256").update(draftBytes).digest("hex") };
  const attempt = { input, ordinal: draft.intendedOrdinal, mayClaim: () => validate(draft),
    previousCloseoutVerified: verifyAttributionPredecessor(root) };
  assert.equal(claimStandingPreviewAttempt({ ...attempt, previousCloseoutVerified: false }), false);
  assert.equal(claimStandingPreviewAttempt({ ...attempt, mayClaim: () => validate(draft,
    { clock: Date.parse(draft.reviewByUtc) }) }), false);
  const rehearse = ({ attemptedInput = input, ordinal = attempt.ordinal } = {}) =>
    attributionRehearsalClaimMatches({ draftBytes, repositoryRoot: root, nowMs,
      claim: { ...attemptedInput, ordinal } })
      && claimStandingPreviewAttempt({ ...attempt, input: attemptedInput, ordinal });
  for (const changes of [
    { attemptedInput: { ...input, runId: "gc-b6b-20991231T235959Z" } },
    { attemptedInput: { ...input, authorizationId: "authorization-hpreview-c3b-20991231T235959Z" } },
    { attemptedInput: { ...input, planSha256: "f".repeat(64) } },
    { attemptedInput: { ...input, deleteByUtc: draft.preparedAtUtc } },
    { ordinal: PREVIEW_RENEWED_WINDOW.ordinal },
  ]) {
    assert.equal(rehearse(changes), false);
    assert.deepEqual(fs.readdirSync(store), []);
  }
  assert.deepEqual(fs.readdirSync(store), []);
  assert.equal(rehearse(), true);
  assert.equal(standingClaimsMatch(input, attempt.ordinal), true);
  assert.equal(standingClaimsMatch(input, PREVIEW_RENEWED_WINDOW.ordinal), false);
  assert.equal(rehearse(), false);
  assert.equal(claimStandingPreviewAttempt({ ...attempt, input: { ...input,
    runId: "gc-b6b-20991231T235959Z", authorizationId: "authorization-hpreview-c3b-20991231T235959Z" } }), false);
  assert.equal(standingClaimsMatch({ ...input, planSha256: "f".repeat(64) }, attempt.ordinal), false);
});

test("offline draft cannot activate the real gate or use the spent window", () => {
  const control = { coordinate: { stage: "Stage C", state: "offline_design_required" },
    nextClaudeCodeGate: { status: "offline_design_required", visibleActionAllowed: false, providerRequestsMaximum: 0 } };
  assert.equal(validatePreviewOperationAdmission({ control, plan: draft }).ok, false);
  const pretending = { coordinate: { stage: "Stage C", state: "bounded_preview_operation" },
    nextClaudeCodeGate: { status: "bounded_preview_operation", kind: "bounded_user_preview",
      visibleActionAllowed: true, implementationAllowed: false, fullGatesAllowed: false, semanticReviewAllowed: false,
      routeAProposalSha256: PREVIEW_RENEWED_WINDOW.sha256 } };
  assert.equal(validatePreviewOperationAdmission({ control: pretending, plan: draft,
    planBytes: JSON.stringify(draft), now: new Date(nowMs) }).ok, false);
  assert.equal(standingWindowTimingValid({ ordinal: draft.intendedOrdinal, approvedAtUtc: draft.preparedAtUtc,
    latestStartUtc: new Date(nowMs + 1000).toISOString(), sessionStopUtc: new Date(nowMs + 2000).toISOString(),
    cleanupByUtc: new Date(nowMs + 3000).toISOString(), deleteByUtc: new Date(nowMs + 4000).toISOString(),
  }, nowMs, PREVIEW_RENEWED_WINDOW), false);
});

for (const controller of [false, true]) test(`formal successor binds the same new User approval in Node and Python (${controller ? "owned PTY" : "preflight"})`, t => {
  const staging = makeTempRoot("navia-successor-approval-test-");
  t.after(() => assert.equal(removeTempRoot(staging), true));
  const prior = controller ? CONTROLLER_SUCCESSOR_PREVIOUS : PREFLIGHT_SUCCESSOR_PREVIOUS;
  const profile = controller ? CONTROLLER_SUCCESSOR_PROFILE : PREFLIGHT_SUCCESSOR_PROFILE;
  const approvalPath = controller ? CONTROLLER_SUCCESSOR_APPROVAL_PATH : PREFLIGHT_SUCCESSOR_APPROVAL_PATH;
  const ordinal = controller ? 9 : 8, shared = controller ? 11 : 10;
  const closeout = controller ? "v70DualPreviewCloseout" : "renewedDualPreviewCloseout";
  const version = controller ? "v71" : "v70";
  for (const ref of [prior.preflight, prior.controller]) {
    fs.mkdirSync(path.dirname(path.join(staging, ref.path)), { recursive: true });
    fs.copyFileSync(path.join(root, ref.path), path.join(staging, ref.path));
  }
  const control = read("docs/active/project/design/v3-execution-control.json");
  const fixture = read(prior.plan.path);
  const operation = fixture.previewOperation;
  const before = controller ? "2026-12-07T09:12:00Z" : "2099-01-01T12:00:00Z";
  const at = (delta, precise = false) => {
    const value = new Date(Date.parse(before) + delta * 60_000).toISOString();
    return precise ? value : value.replace(".000Z", "Z");
  };
  fixture.atUtc = before;
  const newId = at(1).replace(/[-:]/g, "");
  operation.runId = `gc-b6b-${newId}`;
  operation.authorizationId = `authorization-hpreview-c3b-${newId}`;
  operation.rootBinding.basename = "nhp-abcdef1234567890";
  operation.deleteByUtc = at(29);
  Object.assign(operation.limits, { latestAdmissibleStartAtUtc: at(20),
    sessionStopAtUtc: at(27), parentCleanupDeadlineUtc: at(28) });
  operation.productConfirmationPolicy.delegation = { ...profile,
    recipientConfigSha256: PREFLIGHT_SUCCESSOR_RECIPIENT };
  operation.sourceBuildBinding.sourcePinCount = 34;
  operation.launcherBinding.entrypointSha256 = createHash("sha256")
    .update(fs.readFileSync(path.join(root, operation.launcherBinding.entrypoint))).digest("hex");
  operation.runnerInvocation.argv = operation.runnerInvocation.argv.map(arg => arg.startsWith("--run-id=")
    ? `--run-id=${operation.runId}` : arg);
  const approval = { schemaVersion: "navia-hpreview-preflight-successor-approval/v1",
    decision: "user_approved_one_full_preview_after_preflight_no_go",
    runId: operation.runId, authorizationId: operation.authorizationId, shortRoot: operation.rootBinding.basename,
    ordinal, previousSharedStart: shared, notBeforeUtc: at(0, true), expiresAtUtc: at(60, true),
    providerEvidencePolicy: "first_request_inside_candidate_only", recipientConfigSha256: PREFLIGHT_SUCCESSOR_RECIPIENT,
    providerMetadataSha256: PREFLIGHT_SUCCESSOR_METADATA, limits: PREVIEW_REFERENCE_LIMITS,
    ...(controller ? { controllerTransport: "owned_pty" } : {}) };
  const filename = path.join(staging, approvalPath);
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const stamp = Date.parse(at(1.5));
  const put = record => {
    const bytes = JSON.stringify(record);
    fs.writeFileSync(filename, bytes);
    operation.standingAttempt = { ordinal, previous: prior,
      changeEvidence: { path: approvalPath, sha256: createHash("sha256").update(bytes).digest("hex") } };
    const planSha256 = createHash("sha256").update(JSON.stringify(fixture)).digest("hex");
    control.nextClaudeCodeGate.operationPlanSha256 = planSha256;
    control.activePreflightSuccessorAuthorization = { schemaVersion: "navia-hpreview-preflight-successor-authority/v1",
      status: "approved_one_use", runId: operation.runId, authorizationId: operation.authorizationId,
      approvalSha256: operation.standingAttempt.changeEvidence.sha256, planSha256 };
  };
  const pythonResult = (clock = new Date(stamp).toISOString()) => spawnSync("python3", ["-B", "-c", `
import hashlib, json, pathlib, sys
from datetime import datetime
sys.path.insert(0, 'scripts')
import verify_v3_execution_control as verifier
data, plan, staging, clock = json.load(sys.stdin)
verifier.utc_now = lambda: datetime.fromisoformat(clock)
def read(path, digest, label):
    base = pathlib.Path(staging) if label == 'fresh USER approval' else pathlib.Path('.')
    result = (base / path).read_bytes()
    if hashlib.sha256(result).hexdigest() != digest:
        raise ValueError('digest drift')
    return result
verifier.validate_preflight_successor_binding(data, plan, read)
`], { cwd: root, input: JSON.stringify([control, fixture, staging, clock]), encoding: "utf8", timeout: 10_000 });
  put(approval);
  assert.ok(readPreflightSuccessorApproval(staging, fixture, stamp));
  let python = pythonResult();
  assert.equal(python.status, 0, python.stderr);
  const prepareAdmission = () => {
    const planBytes = JSON.stringify(fixture), reviewedPlanSha256 = createHash("sha256").update(planBytes).digest("hex");
    const reviewBytes = "{}", review = { independent: true, result: "IMPLEMENTATION_REVIEW_PASS", implementationReady: true,
      stagePass: false, graphDelegationReviewed: true, reviewedPlanSha256, reviewedStandingAttempt: operation.standingAttempt };
    const prepared = { ...control, coordinate: { stage: "Stage C", state: "bounded_preview_operation" },
      nextClaudeCodeGate: { status: "bounded_preview_operation", kind: "bounded_user_preview", visibleActionAllowed: true,
        implementationAllowed: false, fullGatesAllowed: false, semanticReviewAllowed: false, operationProfile: "risk_v1",
        routeAProposalSha256: profile.sha256, publicMetadataRequestsMaximum: 2, standingRunStartsUsed: shared,
        browserQualification: operation.browserQualification, graphDelegation: operation.productConfirmationPolicy.delegation,
        standingAttempt: operation.standingAttempt, operationRunId: operation.runId, operationAuthorizationId: operation.authorizationId,
        operationPlanSha256: reviewedPlanSha256, operationReviewSha256: createHash("sha256").update(reviewBytes).digest("hex"),
        operationPlanPath: `docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-${version}-reviewed.json`,
        operationReviewPath: `docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-${version}-independent-review.json` } };
    return { control: prepared, plan: fixture, planBytes, review, reviewBytes, now: new Date(stamp) };
  };
  const admission = prepareAdmission();
  assert.deepEqual(validatePreviewOperationAdmission(admission).ok, true);
  assert.equal(validatePreviewOperationAdmission({ ...admission, now: new Date(operation.limits.latestAdmissibleStartAtUtc) }).ok, false);
  assert.equal(pythonResult(operation.limits.latestAdmissibleStartAtUtc).status, 1);
  assert.equal(validatePreviewOperationAdmission({ ...admission, control: { ...admission.control,
    [closeout]: { ...control[closeout], operationSlotSpent: false } } }).ok, false);
  assert.equal(validatePreviewOperationAdmission({ ...admission, control }).ok, false);
  const active = control.activePreflightSuccessorAuthorization;
  delete control.activePreflightSuccessorAuthorization;
  assert.equal(pythonResult().status, 1);
  assert.equal(validatePreviewOperationAdmission({ ...admission, control: { ...admission.control,
    activePreflightSuccessorAuthorization: undefined } }).ok, false);
  control.activePreflightSuccessorAuthorization = active;
  for (const delta of [
    { runId: draft.predecessor.runId }, { authorizationId: "authorization-hpreview-c3b-20990101T120200Z" },
    { ordinal: 7 }, { recipientConfigSha256: "f".repeat(64) }, { providerMetadataSha256: "a".repeat(64) },
    { limits: { ...approval.limits, retries: 1 } },
    { expiresAtUtc: at(1, true) }, { decision: "draft_only" },
    ...(controller ? [{ controllerTransport: "pipe" }, { expiresAtUtc: "2026-12-07T21:11:01.000Z" }] : []),
  ]) {
    put({ ...approval, ...delta });
    assert.equal(readPreflightSuccessorApproval(staging, fixture, stamp), null, JSON.stringify(delta));
    python = pythonResult();
    assert.equal(python.status, 1, JSON.stringify(delta));
  }
  put(approval);
  const writeStage = (relative, bytes) => {
    const target = path.join(staging, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
    return createHash("sha256").update(bytes).digest("hex");
  };
  const copyStage = relative => writeStage(relative, fs.readFileSync(path.join(root, relative)));
  const stageHashMap = files => Object.fromEntries(files.map(file => [file, copyStage(file)]));
  const source = read(operation.sourceBuildBinding.sourceReview);
  const newPins = ["scripts/stage_b_b5_3/lib/preview_attribution_draft.mjs",
    "scripts/stage_b_b5_3/test/preview_attribution_draft.node-test.mjs"];
  source.sourcePins = stageHashMap([...Object.keys(source.sourcePins), ...newPins]);
  operation.sourceBuildBinding.sourceReview = "docs/active/project/design/gc-stage-c-visual-workspace/242-preview-package-source-freeze-2099-01-01-r27.json";
  operation.sourceBuildBinding.sourceReviewSha256 = writeStage(operation.sourceBuildBinding.sourceReview, JSON.stringify(source));
  for (const p of [profile.path, prior.plan.path, operation.browserQualification.path,
    path.posix.join(path.posix.dirname(operation.browserQualification.path), "PAYLOAD_MANIFEST.sha256"),
    "docs/active/project/design/stage-c-route-a-v66-chromium-qualification-plan.json",
    "docs/active/project/design/stage-c-route-a-v66-chromium-approval.json", ...Object.keys(V66_PRODUCT_SOURCE_PINS)]) copyStage(p);
  const reviewed = prepareAdmission(), gate = reviewed.control.nextClaudeCodeGate;
  Object.assign(gate, { sourceReview: operation.sourceBuildBinding.sourceReview,
    sourceReviewSha256: operation.sourceBuildBinding.sourceReviewSha256 });
  const previousReview = read(prior.plan.path.replace("-reviewed", "-independent-review"));
  const review = { ...previousReview, reviewedPlan: gate.operationPlanPath,
    reviewedPlanSha256: gate.operationPlanSha256, reviewedStandingAttempt: operation.standingAttempt,
    reviewedImplementationSha256: copyStage(previousReview.reviewedImplementation),
    reviewedTestsSha256: copyStage(previousReview.reviewedTests),
    reviewedSupportingFiles: stageHashMap([...Object.keys(previousReview.reviewedSupportingFiles), ...newPins]),
    reviewedGateCode: stageHashMap(Object.keys(previousReview.reviewedGateCode)),
    reviewedControlFacts: { ...previousReview.reviewedControlFacts, operationRunId: operation.runId,
      operationAuthorizationId: operation.authorizationId, operationPlanSha256: gate.operationPlanSha256 },
  };
  writeStage(gate.operationPlanPath, reviewed.planBytes);
  gate.operationReviewSha256 = writeStage(gate.operationReviewPath, JSON.stringify(review));
  reviewed.control.activePreflightSuccessorAuthorization = { ...control.activePreflightSuccessorAuthorization,
    planSha256: gate.operationPlanSha256 };
  const pythonFull = (clock = new Date(stamp).toISOString(), stagedControl = reviewed.control) =>
    spawnSync("python3", ["-B", "-c", `
import json, pathlib, sys
from datetime import datetime
sys.path.insert(0, 'scripts')
import verify_v3_execution_control as verifier
control, staging, clock = json.load(sys.stdin)
verifier.utc_now = lambda: datetime.fromisoformat(clock)
verifier.validate_prepared_preview_binding(control['nextClaudeCodeGate'], control, pathlib.Path(staging))
`], { cwd: root, encoding: "utf8", input: JSON.stringify([stagedControl, staging, clock]), timeout: 10_000 });
  const full = pythonFull();
  const browserPlan = read("docs/active/project/design/stage-c-route-a-v66-chromium-qualification-plan.json");
  const runner = "scripts/stage_b_b5_3/run_one_bvid.mjs";
  if (source.sourcePins[runner] === browserPlan.sourcePins[runner]) {
    assert.equal(full.status, 0, full.stderr);
  } else {
    // Reusing an immutable browser qualification against a changed runner
    // must not be treated as successful full admission.
    assert.equal(full.status, 1, full.stdout);
    assert.match(full.stderr, /short root geometry differs from qualified stack/);
  }
  assert.equal(pythonFull(operation.limits.latestAdmissibleStartAtUtc).status, 1);
  assert.equal(pythonFull(undefined, { ...reviewed.control, activePreflightSuccessorAuthorization: null }).status, 1);
  fs.unlinkSync(filename);
  assert.equal(readPreflightSuccessorApproval(staging, fixture, stamp), null);
  assert.equal(pythonResult().status, 1);
});
