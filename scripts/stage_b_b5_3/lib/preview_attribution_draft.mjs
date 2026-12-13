import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { parseStrictJson } from "./strict_json.mjs";

const EVIDENCE = "docs/active/project/evidence/v3_media_companion/v3-completion";
const priorRun = "gc-b6b-20261207T042000Z";
const priorPlan = "e6e2c57ca6ef3995a6eeffb8f1ae43d1cdea9e7cf3ccf0e66d4ec6e55707db8d";
const hash = value => createHash("sha256").update(value).digest("hex");
const hex = /^[a-f0-9]{64}$/;
export const PREFLIGHT_SUCCESSOR_PROFILE = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-hpreview-preflight-successor-profile.json",
  sha256: "408e7a5e149399e13b0d4c1d4a9d87d0b413d239a95284ee42963028259c0a62",
  profile: "route_a_preflight_successor_once_v1",
});
export const PREFLIGHT_SUCCESSOR_APPROVAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-preflight-successor-user-approval.json";
export const PREFLIGHT_SUCCESSOR_RECIPIENT = "9a99fad9a72b7bb81362c876380c4c8f62a429f67644f40dcb32f7dbfdfe9fdc";
export const PREFLIGHT_SUCCESSOR_METADATA = "346013e8985a34b9bbc2d13a267724efa2bb58c08254853dc4e548f7979a7c24";
export const ATTRIBUTION_PREDECESSOR = Object.freeze({
  runId: priorRun, planSha256: priorPlan, sharedStart: 10,
  preflight: Object.freeze({
    path: `${EVIDENCE}/hpreview-${priorRun}/preflight-failure.json`,
    sha256: "d3a4ba537a550a555bd2acee7bec4f434d47b1fffb3201932f37a0ac07b06617",
  }),
  controller: Object.freeze({
    path: `${EVIDENCE}/hpreview-controller-${priorRun}/controller-exit.json`,
    sha256: "47bd4637b0d2b2342b9d892bd07c77d78fc7cdc823bc9273b346d305e934d3bd",
  }),
});
export const PREFLIGHT_SUCCESSOR_PREVIOUS = Object.freeze({
  preflight: ATTRIBUTION_PREDECESSOR.preflight, controller: ATTRIBUTION_PREDECESSOR.controller,
  plan: Object.freeze({ path: "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v69-reviewed.json",
    sha256: priorPlan }),
});
export const CONTROLLER_SUCCESSOR_PROFILE = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-hpreview-controller-successor-profile.json",
  sha256: "f7f9ae867cca65ab02687b711cded25dd3064bb999d358807cdb78dda22be734",
  profile: "route_a_controller_successor_once_v1",
});
const v70 = "gc-b6b-20261207T085513Z";
export const CONTROLLER_SUCCESSOR_PREVIOUS = Object.freeze({
  plan: Object.freeze({ path: "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v70-reviewed.json",
    sha256: "041ecdcb75abcfe316717b3b9dc06ee05c1a21d2662e6aaf89a556ea2e4909f1" }),
  preflight: Object.freeze({ path: `${EVIDENCE}/hpreview-${v70}/preflight-failure.json`,
    sha256: "bb51f39f0334dc5d22a37e63f93449c9d8b0607330ab30d1bfd967c957a86ded" }),
  controller: Object.freeze({ path: `${EVIDENCE}/hpreview-controller-${v70}/controller-exit.json`,
    sha256: "3c0e0a5d936514d637e073bfeca42c1e969d59cd274197e9edaf5d9f8ab5eb11" }),
});
export const CONTROLLER_SUCCESSOR_APPROVAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-controller-successor-user-approval.json";
export const MAPPING_SUCCESSOR_PROFILE = Object.freeze({
  path: "docs/active/project/design/stage-c-route-a-hpreview-mapping-successor-profile.json",
  sha256: "ace958a4a59e441617f0de03641a2be5aa5e7f04a0a1b9afc3327c59c3fe6d30",
  profile: "route_a_mapping_successor_once_v1",
});
const v71 = "gc-b6b-20261207T092058Z";
export const MAPPING_SUCCESSOR_PREVIOUS = Object.freeze({
  plan: Object.freeze({ path: "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v71-reviewed.json",
    sha256: "7d9ebcdba78831146111b99d362560348d207c75455930766c0503175ed615d4" }),
  terminal: Object.freeze({ path: `${EVIDENCE}/hpreview-${v71}/preview-terminal.json`,
    sha256: "b7c188d60303cdbf3b6c87e0359835ee82830ef97bf21ac2e562d386101384a2" }),
  controller: Object.freeze({ path: `${EVIDENCE}/hpreview-controller-${v71}/controller-exit.json`,
    sha256: "6468d78ed8fd974a8c9ac6505b4b18442b2fe369d2e7447011549940eb172148" }),
});
export const MAPPING_SUCCESSOR_APPROVAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-mapping-successor-user-approval.json";
export const MAPPING_MATERIAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-mapping-material-v72.json";
export const CANCELLATION_SUCCESSOR_PROFILE = Object.freeze({
  path: "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v72-offline-admission-proposal.json",
  sha256: "77f245018c89ff828a51a8ac31d410e06dac4791e9043234ff0092a6eea9c94f",
  profile: "route_a_cancellation_successor_once_v1",
});
const v72 = "gc-b6b-20261207T101227Z";
export const CANCELLATION_SUCCESSOR_PREVIOUS = Object.freeze({
  plan: Object.freeze({ path: "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v72-reviewed.json",
    sha256: "4a9bc7901d959534a9ab74576c11bdb1cd63648bef0cfe98113caabccaddd8f5" }),
  terminal: Object.freeze({ path: `${EVIDENCE}/hpreview-${v72}/preview-terminal.json`,
    sha256: "16587de31109a6359c962741a767ca113013d8c1ce8940107ccdc6b4fed0e8bf" }),
  controller: Object.freeze({ path: `${EVIDENCE}/hpreview-controller-${v72}/controller-exit.json`,
    sha256: "fee3cd72122105f6d2fe7722f0d7329410a6f82a0a9333bcaf4b8298ef869a17" }),
});
export const CANCELLATION_SUCCESSOR_APPROVAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-cancellation-successor-user-approval.json";
export const SUPERVISION_SUCCESSOR_PROFILE = Object.freeze({
  path: "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v73-offline-admission-proposal.json",
  sha256: "3b60cd20ab1d42e5c667f5ce32837813e2f89bb0fd0795d93bace81a58bb8562",
  profile: "route_a_supervision_successor_once_v1",
});
const v73 = "gc-b6b-20261207T111504Z";
export const SUPERVISION_SUCCESSOR_PREVIOUS = Object.freeze({
  plan: Object.freeze({ path: "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v73-reviewed.json",
    sha256: "125b6d64f03f65af97bb47c5eafac1df194548bbf2801a0f6740ba4b2879a734" }),
  terminal: Object.freeze({ path: `${EVIDENCE}/hpreview-${v73}/preview-terminal.json`,
    sha256: "f7a2871d1bf1e6f5dbe4cd2747b0bdeb4ceff092c38eece32800254093bc3002" }),
  controller: Object.freeze({ path: `${EVIDENCE}/hpreview-controller-${v73}/controller-exit.json`,
    sha256: "6422d2de85791f014f195168fab67aff144734e4cfefcf95282532dd175b8ae1" }),
  localPurge: Object.freeze({ path: `${EVIDENCE}/hpreview-${v73}/post-exit-owned-root-purge.json`,
    sha256: "36197c6eb1d75a9422f3e5bd9b664876a8665fe86ebe3845c72b65bfa2dcf751" }),
});
export const SUPERVISION_SUCCESSOR_APPROVAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-supervision-successor-user-approval.json";
export const POST_V74_SUCCESSOR_PROFILE = Object.freeze({
  path: "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-successor-material.json",
  sha256: "4bcecaace4983c67347c288a828bccb3c9a7d392160f445eca4064dd4b7d1c68",
  profile: "route_a_post_v74_successor_once_v1",
});
const v74 = "gc-b6b-20261207T122230Z";
export const POST_V74_SUCCESSOR_PREVIOUS = Object.freeze({
  plan: Object.freeze({ path: "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v74-reviewed.json",
    sha256: "eaaafb567908aea03a62f488c41f11a73fd5e5f815bab44d7ac3de60ac86647e" }),
  terminal: Object.freeze({ path: `${EVIDENCE}/hpreview-${v74}/preview-terminal.json`,
    sha256: "1d8001dff418d350ed7dfb3afc7989faf5b949d9b3e491d2ccf05ba0cd4ddc88" }),
  controller: Object.freeze({ path: `${EVIDENCE}/hpreview-controller-${v74}/controller-exit.json`,
    sha256: "adbe4b79bcf7438b32798c2fa0a2402bc9e1c87590c199b55b349c22adab501e" }),
  cancellationObservation: Object.freeze({ path: `${EVIDENCE}/hpreview-${v74}/cancellation-observation.json`,
    sha256: "bae7caaf5dd2e234ab04b95179f2b88addae700773e3be9457cff514bab1013d" }),
});
export const POST_V74_SUCCESSOR_APPROVAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-successor-user-approval.json";
export const POST_V74_CORRECTED_APPROVAL_PATH =
  "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-post-v74-corrected-user-approval.json";
const preflightPolicy = Object.freeze({ profile: PREFLIGHT_SUCCESSOR_PROFILE, prior: priorRun, previous: PREFLIGHT_SUCCESSOR_PREVIOUS,
  approvalPath: PREFLIGHT_SUCCESSOR_APPROVAL_PATH, ordinal: 8, shared: 10, closeout: "renewedDualPreviewCloseout",
  finishedAtUtc: "2026-12-07T04:26:37.603Z" });
const controllerPolicy = Object.freeze({ profile: CONTROLLER_SUCCESSOR_PROFILE, prior: v70, previous: CONTROLLER_SUCCESSOR_PREVIOUS,
  approvalPath: CONTROLLER_SUCCESSOR_APPROVAL_PATH, ordinal: 9, shared: 11, closeout: "v70DualPreviewCloseout",
  finishedAtUtc: "2026-12-07T08:57:55.550Z", reviewedStartUtc: "2026-12-07T09:11:00.000Z",
  reviewedEndUtc: "2026-12-07T21:11:00.000Z" });
const mappingPolicy = Object.freeze({ profile: MAPPING_SUCCESSOR_PROFILE, prior: v71, previous: MAPPING_SUCCESSOR_PREVIOUS,
  approvalPath: MAPPING_SUCCESSOR_APPROVAL_PATH, ordinal: 10, shared: 12, closeout: "v71DualPreviewCloseout",
  finishedAtUtc: "2026-12-07T09:25:42.041Z", reviewedStartUtc: controllerPolicy.reviewedStartUtc,
  reviewedEndUtc: controllerPolicy.reviewedEndUtc });
const cancellationPolicy = Object.freeze({ profile: CANCELLATION_SUCCESSOR_PROFILE, prior: v72,
  previous: CANCELLATION_SUCCESSOR_PREVIOUS, approvalPath: CANCELLATION_SUCCESSOR_APPROVAL_PATH,
  ordinal: 11, shared: 13, closeout: "v72DualPreviewCloseout", ownedPty: true,
  finishedAtUtc: "2026-12-07T10:16:43.656Z" });
const supervisionPolicy = Object.freeze({ profile: SUPERVISION_SUCCESSOR_PROFILE, prior: v73,
  previous: SUPERVISION_SUCCESSOR_PREVIOUS, approvalPath: SUPERVISION_SUCCESSOR_APPROVAL_PATH,
  ordinal: 12, shared: 14, closeout: "v73DualPreviewCloseout", ownedPty: true,
  finishedAtUtc: "2026-12-07T11:24:28.219Z" });
const postV74Policy = Object.freeze({ profile: POST_V74_SUCCESSOR_PROFILE, prior: v74,
  previous: POST_V74_SUCCESSOR_PREVIOUS, approvalPath: POST_V74_SUCCESSOR_APPROVAL_PATH,
  ordinal: 13, shared: 16, predecessorShared: 15, closeout: "v74DualPreviewCloseout", ownedPty: true,
  finishedAtUtc: "2026-12-07T12:29:35.192Z" });
const postV74CorrectedPolicy = Object.freeze({ ...postV74Policy, shared: 17, approvalPath: POST_V74_CORRECTED_APPROVAL_PATH });
const isPostV74Policy = policy => policy?.profile === POST_V74_SUCCESSOR_PROFILE;
export function successorPolicy(operation) {
  const profile = operation?.productConfirmationPolicy?.delegation?.profile;
  if (profile === POST_V74_SUCCESSOR_PROFILE.profile && operation.sourceBuildBinding?.qualificationSharedStart === 17) {
    return postV74CorrectedPolicy;
  }
  return [preflightPolicy, controllerPolicy, mappingPolicy, cancellationPolicy, supervisionPolicy, postV74Policy]
    .find(p => p.profile.profile === profile) ?? null;
}
export const V76_STANDING_SUCCESSOR_PROFILE = Object.freeze({
  path: "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v76-standing-predecessor.json",
  sha256: "894fb705bf620f4c2f77e1257da4ed82a0801efc9e0bdd2eec3ec37ab8a66894",
  profile: "route_a_v76_standing_successor_v1",
});
export const isV76StandingSuccessor = operation =>
  operation?.productConfirmationPolicy?.delegation?.profile === V76_STANDING_SUCCESSOR_PROFILE.profile;

export const requiresOwnedPreviewPty = operation => {
  const policy = successorPolicy(operation);
  return isV76StandingSuccessor(operation) || Boolean(policy?.reviewedStartUtc || policy?.ownedPty);
};
export const PREVIEW_REFERENCE_LIMITS = Object.freeze({
  sourceOrder: Object.freeze([5, 6]), providerRequests: Object.freeze([8, 8]),
  graphRequests: Object.freeze([1, 0]), cookieReads: 1, metadataRequests: 2,
  browsers: 1, runtimes: 1, retries: 0, reserves: 0, substitutions: 0,
  concurrentSources: false, downloads: 2, imports: 0, rawUploads: 0, audioOutput: 0, tabCapture: 0,
  sessionMs: 1800000, freeBytes: 8589934592,
});
export const ATTRIBUTION_LIMITS = Object.freeze({
  stopAfter: "preflight_scope_handshake", stopOnSuccess: true, stopOnFailure: true,
  cookiePreparation: "none", cookieReads: 0, metadataRequests: 0, browsers: 0, runtimes: 0,
  mediaTasks: 0, downloads: 0, providerRequests: 0, graphRequests: 0, retries: 0,
});
const fields = ["schemaVersion", "status", "liveAllowed", "purpose", "runId", "authorizationId",
  "shortRoot", "intendedOrdinal", "sharedStart", "preparedAtUtc", "reviewByUtc", "predecessor", "limits",
  "previewReferenceLimits"];
const utc = value => {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  return Number.isFinite(ms) && new Date(ms).toISOString() === value ? ms : NaN;
};

// Only public, frozen predecessor inputs. Never resolve a caller-selected root
// or read the predecessor's disposed custody data.
function readPinned(root, ref, maximumBytes = 8192) {
  const file = path.join(root, ref.path);
  if (fs.realpathSync(file) !== file) throw new Error("predecessor path drifted");
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > maximumBytes) throw new Error("predecessor shape refused");
    const bytes = Buffer.alloc(maximumBytes + 1);
    let count = 0;
    while (count < bytes.length) {
      const next = fs.readSync(fd, bytes, count, bytes.length - count, null);
      if (next === 0) break;
      count += next;
    }
    const content = bytes.subarray(0, count);
    if (count !== stat.size || hash(content) !== ref.sha256) throw new Error("predecessor digest refused");
    return parseStrictJson(content);
  } finally { fs.closeSync(fd); }
}

export function verifyAttributionPredecessor(repositoryRoot, policy = preflightPolicy) {
  try {
    const root = fs.realpathSync(repositoryRoot);
    const controller = readPinned(root, policy.previous.controller);
    if (policy === supervisionPolicy) {
      const terminal = readPinned(root, policy.previous.terminal);
      const purge = readPinned(root, policy.previous.localPurge);
      const priorPlan = readPinned(root, policy.previous.plan, 65536);
      const dir = path.join(root, path.dirname(policy.previous.terminal.path));
      const manifestMatches = (file, line) => fs.realpathSync(file) === file
        && fs.lstatSync(file).isFile() && fs.statSync(file).size <= 160 && fs.readFileSync(file, "utf8") === line;
      return manifestMatches(path.join(dir, "PAYLOAD_MANIFEST.sha256"),
        policy.previous.terminal.sha256 + "  preview-terminal.json\n")
        && manifestMatches(path.join(dir, "OWNED_ROOT_PURGE.sha256"),
          policy.previous.localPurge.sha256 + "  post-exit-owned-root-purge.json\n")
        && [terminal, controller, purge].every(row => row.runId === policy.prior
          && row.planSha256 === policy.previous.plan.sha256 && row.stagePass === false)
        && terminal.schemaVersion === "navia-hpreview-bounded-terminal/v6"
        && terminal.preflightPassed === true && terminal.operationSucceeded === false
        && terminal.failureCode === "HPREVIEW_OPERATION_CLEANUP_FAILED"
        && terminal.previewPredicate?.primarySourceQualified === true && terminal.previewPredicate.primaryArtifactBound === true
        && terminal.previewPredicate.primaryDisplayCaptured === true && terminal.previewPredicate.graphCleanupKnown === false
        && terminal.actionLedgerIntegrityKnown === true && terminal.actionLedger?.sourceAttempt === 1
        && terminal.ownedRootRemoved === false && terminal.ownedBrowserScratchRemoved === true
        && controller.schemaVersion === "navia-hpreview-supervisor-exit/v2"
        && controller.lastPhase === "runner_child_owned" && controller.operatorExitObserved === true
        && controller.exitCode === 1 && controller.rootAbsent === false
        && purge.schemaVersion === "navia-hpreview-owned-root-purge/v1"
        && isDeepStrictEqual(purge.terminal, policy.previous.terminal)
        && isDeepStrictEqual(purge.controller, policy.previous.controller)
        && purge.removedBeforeOriginalCutoff === true && purge.exactOwnedRootAbsent === true
        && purge.tombstoneAbsent === true && purge.ownedPidRecordsClosed === true
        && purge.processReferences === 0 && purge.ownedMounts === 0 && purge.applicationGraphCleanupKnown === false
        && purge.publicTerminalRewritten === false && purge.removedAtUtc === policy.finishedAtUtc
        && Date.parse(controller.finishedAtUtc) <= Date.parse(purge.removedAtUtc)
        && Date.parse(purge.removedAtUtc) < Date.parse(priorPlan.previewOperation.deleteByUtc);
    }
    if (isPostV74Policy(policy)) {
      const sidecar = readPinned(root, policy.previous.cancellationObservation);
      const manifest = path.join(root, path.dirname(policy.previous.terminal.path), "CANCELLATION_OBSERVATION.sha256");
      if (fs.realpathSync(manifest) !== manifest || !fs.lstatSync(manifest).isFile()
          || fs.statSync(manifest).size > 160 || fs.readFileSync(manifest, "utf8")
            !== policy.previous.cancellationObservation.sha256 + "  cancellation-observation.json\n"
          || sidecar.schemaVersion !== "navia-hpreview-cancellation-observation/v1"
          || sidecar.runId !== policy.prior || sidecar.planSha256 !== policy.previous.plan.sha256
          || sidecar.terminalSha256 !== policy.previous.terminal.sha256 || sidecar.initiator !== "unknown"
          || !isDeepStrictEqual(sidecar.observedRequests, [{ route: "projection", actor: "worker", http2xxObserved: true }])) {
        return false;
      }
    }
    if (policy === mappingPolicy || policy === cancellationPolicy || isPostV74Policy(policy)) {
      const terminal = readPinned(root, policy.previous.terminal);
      const manifest = path.join(root, path.dirname(policy.previous.terminal.path), "PAYLOAD_MANIFEST.sha256");
      return fs.realpathSync(manifest) === manifest && fs.lstatSync(manifest).isFile()
        && fs.readFileSync(manifest, "utf8") === policy.previous.terminal.sha256 + "  preview-terminal.json\n"
        && [terminal, controller].every(row => row.runId === policy.prior
          && row.planSha256 === policy.previous.plan.sha256 && row.stagePass === false)
        && terminal.schemaVersion === "navia-hpreview-bounded-terminal/v6"
        && terminal.preflightPassed === true && terminal.operationSucceeded === false
        && terminal.ownedRootRemoved === true && terminal.ownedBrowserScratchRemoved === true
        && (policy === cancellationPolicy || isPostV74Policy(policy)
          ? terminal.sources?.[0]?.order === 5 && terminal.sources[0].failureCode === "B6_STAGE_A_MEDIA_TASK_BLOCKED"
            && isDeepStrictEqual(terminal.mediaTaskTerminal, { state: "cancelled", reason: "cancelled" })
            && terminal.actionLedger?.mediaTask === 1 && terminal.actionLedger?.runtimeSynthesize === 0
          : terminal.primarySourceAttribution?.diagnostic?.stages?.mapping_finalization?.refusal === "mapping_proof_failed")
        && terminal.actionLedgerIntegrityKnown === true
        && terminal.actionLedger?.sourceAttempt === 1 && terminal.actionLedger?.providerCall === 0
        && controller.schemaVersion === "navia-hpreview-supervisor-exit/v2"
        && controller.lastPhase === "runner_child_owned" && controller.operatorExitObserved === true
        && controller.exitCode === 1 && controller.rootAbsent === true && controller.finishedAtUtc === policy.finishedAtUtc;
    }
    const preflight = readPinned(root, policy.previous.preflight);
    return [preflight, controller].every(row => row.runId === policy.prior && row.planSha256 === policy.previous.plan.sha256)
      && (policy === controllerPolicy ? preflight.schemaVersion === "navia-hpreview-preflight-failure/v2"
        && isDeepStrictEqual(preflight.diagnostic.scopeHandshake,
          { parent: "guard_refused", child: "ipc_disconnected", scopeCheck: "failed" })
        : preflight.schemaVersion === "navia-hpreview-preflight-failure/v1")
      && preflight.diagnostic.childExitObserved === true && preflight.diagnostic.exitCode === 1
      && isDeepStrictEqual(preflight.diagnostic.failedCheckIds, ["metadata.previewScope", "preflight.unhandled"])
      && preflight.cleanup.rootRemoved === true && preflight.cleanup.scratchRemoved === true
      && controller.schemaVersion === "navia-hpreview-supervisor-exit/v2"
      && controller.lastPhase === "preflight_child_owned" && controller.operatorExitObserved === true
      && controller.exitCode === 1 && controller.rootAbsent === true && controller.productTerminal === false
      && controller.stagePass === false && controller.finishedAtUtc === policy.finishedAtUtc;
  } catch { return false; }
}

// This is intentionally not an operation plan and grants no launch authority.
// Its time bound is for offline review, not an authorization lease.
export function validateAttributionDraft(draft, { repositoryRoot, nowMs = Date.now() } = {}) {
  if (!draft || !isDeepStrictEqual(Object.keys(draft).sort(), [...fields].sort())
      || draft.schemaVersion !== "navia-hpreview-attribution-offline-draft/v1"
      || draft.status !== "offline_only" || draft.liveAllowed !== false
      || draft.purpose !== "single_preflight_attribution"
      || draft.intendedOrdinal !== 8 || draft.sharedStart !== 11
      || !isDeepStrictEqual(draft.predecessor, ATTRIBUTION_PREDECESSOR)
      || !isDeepStrictEqual(draft.limits, ATTRIBUTION_LIMITS)
      || !isDeepStrictEqual(draft.previewReferenceLimits, PREVIEW_REFERENCE_LIMITS)
      || !/^nhp-[a-f0-9]{16}$/.test(draft.shortRoot ?? "")) return false;
  const identity = typeof draft.runId === "string" && /^gc-b6b-(\d{8}T\d{6}Z)$/.exec(draft.runId);
  const prepared = utc(draft.preparedAtUtc), reviewBy = utc(draft.reviewByUtc);
  const expectedIdentity = Number.isFinite(prepared)
    ? new Date(prepared).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z") : null;
  return Boolean(identity && identity[1] === expectedIdentity && draft.runId !== priorRun
    && draft.authorizationId === `authorization-hpreview-c3b-${identity[1]}`
    && prepared > Date.parse("2026-12-07T04:26:37.603Z") && prepared <= nowMs && nowMs < reviewBy
    && reviewBy - prepared <= 12 * 60 * 60 * 1000 && hex.test(draft.predecessor.planSha256)
    && verifyAttributionPredecessor(repositoryRoot));
}

// Pure pre-claim comparison for the temporary-store rehearsal; does not open a store.
export function attributionRehearsalClaimMatches({ draftBytes, claim, repositoryRoot, nowMs }) {
  try {
    if (!Buffer.isBuffer(draftBytes)) return false;
    const draft = parseStrictJson(draftBytes);
    return validateAttributionDraft(draft, { repositoryRoot, nowMs })
      && draft.runId === claim?.runId && draft.authorizationId === claim.authorizationId
      && draft.intendedOrdinal === claim.ordinal && draft.reviewByUtc === claim.deleteByUtc
      && hash(draftBytes) === claim.planSha256;
  } catch { return false; }
}

export function preflightSuccessorTimingValid(plan, nowMs) {
  const operation = plan?.previewOperation, limits = operation?.limits;
  const policy = successorPolicy(operation);
  const times = [plan?.atUtc, limits?.latestAdmissibleStartAtUtc, limits?.sessionStopAtUtc,
    limits?.parentCleanupDeadlineUtc, operation?.deleteByUtc].map(value => utc(
    typeof value === "string" ? value.replace(/(?<!\.\d{3})Z$/, ".000Z") : value));
  const [prepared, latest, stop, cleanup, disposal] = times;
  return Boolean(policy && times.every(Number.isFinite) && prepared > Date.parse(policy.finishedAtUtc)
    && prepared <= nowMs && nowMs < latest && latest < stop && stop <= cleanup && cleanup <= disposal
    && disposal - prepared <= PREVIEW_REFERENCE_LIMITS.sessionMs);
}

export function preflightSuccessorApprovalMatches(approval, plan, atMs) {
  const operation = plan?.previewOperation;
  const policy = successorPolicy(operation);
  const fields = ["schemaVersion", "decision", "runId", "authorizationId", "shortRoot", "ordinal",
    "previousSharedStart", "notBeforeUtc", "expiresAtUtc", "providerEvidencePolicy",
    "recipientConfigSha256", "providerMetadataSha256", "limits"];
  if (requiresOwnedPreviewPty(operation)) fields.push("controllerTransport");
  if (policy === mappingPolicy || policy === cancellationPolicy || policy === supervisionPolicy) fields.push("materialVerificationSha256");
  if (isPostV74Policy(policy)) fields.push("materialVerificationSha256", "localQualification");
  if (!policy || !approval || !isDeepStrictEqual(Object.keys(approval).sort(), fields.sort())
      || approval.schemaVersion !== "navia-hpreview-preflight-successor-approval/v1"
      || approval.decision !== (isPostV74Policy(policy) ? "user_approved_local_qualification_then_one_full_preview"
        : policy === supervisionPolicy ? "user_approved_one_full_preview_after_supervision_no_go"
        : policy === cancellationPolicy ? "user_approved_one_full_preview_after_cancellation_no_go"
        : policy === mappingPolicy ? "user_approved_one_full_preview_after_mapping_no_go"
        : "user_approved_one_full_preview_after_preflight_no_go")
      || approval.runId !== operation?.runId || approval.runId === policy.prior
      || approval.authorizationId !== operation?.authorizationId || approval.shortRoot !== operation?.rootBinding?.basename
      || approval.ordinal !== policy.ordinal || approval.previousSharedStart !== policy.shared
      || approval.providerEvidencePolicy !== "first_request_inside_candidate_only"
      || approval.recipientConfigSha256 !== PREFLIGHT_SUCCESSOR_RECIPIENT
      || approval.recipientConfigSha256 !== operation?.productConfirmationPolicy?.delegation?.recipientConfigSha256
      || approval.providerMetadataSha256 !== PREFLIGHT_SUCCESSOR_METADATA
      || (policy === mappingPolicy && (operation.sourceBuildBinding?.mappingMaterialVerification?.path !== MAPPING_MATERIAL_PATH
        || !hex.test(approval.materialVerificationSha256 ?? "")
        || approval.materialVerificationSha256 !== operation.sourceBuildBinding.mappingMaterialVerification.sha256))
      || (policy === cancellationPolicy && (operation.sourceBuildBinding?.cancellationMaterialVerification?.path
        !== CANCELLATION_SUCCESSOR_PROFILE.path
        || operation.sourceBuildBinding.cancellationMaterialVerification.sha256 !== CANCELLATION_SUCCESSOR_PROFILE.sha256
        || approval.materialVerificationSha256 !== CANCELLATION_SUCCESSOR_PROFILE.sha256))
      || (policy === supervisionPolicy && !isDeepStrictEqual(operation.sourceBuildBinding?.supervisionMaterialVerification,
        { path: SUPERVISION_SUCCESSOR_PROFILE.path, sha256: SUPERVISION_SUCCESSOR_PROFILE.sha256 }))
      || (policy === supervisionPolicy && approval.materialVerificationSha256 !== SUPERVISION_SUCCESSOR_PROFILE.sha256)
      || (isPostV74Policy(policy) && (
        approval.materialVerificationSha256 !== POST_V74_SUCCESSOR_PROFILE.sha256
        || !hex.test(operation.sourceBuildBinding?.qualificationIntentSha256 ?? "")
        || !isDeepStrictEqual(approval.localQualification, {
          intentSha256: operation.sourceBuildBinding.qualificationIntentSha256, browserStarts: 1,
          realSiteVisits: 0, cookieReads: 0, providerRequests: 0, runtimeStarts: 0, mediaTasks: 0, retries: 0,
          ...(policy.shared === 17 ? { sharedStart: 17 } : {}),
        })))
      || !isDeepStrictEqual(approval.limits, PREVIEW_REFERENCE_LIMITS)) return false;
  const start = utc(approval.notBeforeUtc), end = utc(approval.expiresAtUtc);
  return preflightSuccessorTimingValid(plan, atMs) && Number.isFinite(start) && Number.isFinite(end)
    && start <= Date.parse(plan.atUtc) && Date.parse(operation.deleteByUtc) <= end
    && (!requiresOwnedPreviewPty(operation) || approval.controllerTransport === "owned_pty")
    && ((policy !== cancellationPolicy && policy !== supervisionPolicy && !isPostV74Policy(policy))
      || end - start <= PREVIEW_REFERENCE_LIMITS.sessionMs)
    && (!policy.reviewedStartUtc || (approval.controllerTransport === "owned_pty"
      && start >= Date.parse(policy.reviewedStartUtc) && end <= Date.parse(policy.reviewedEndUtc)))
    && end - start <= 12 * 60 * 60 * 1000;
}

export function preflightSuccessorAuthorizationMatches(binding, operation, planSha256) {
  const approval = operation?.standingAttempt?.changeEvidence;
  const policy = successorPolicy(operation);
  return Boolean(policy && approval?.path === policy.approvalPath && hex.test(approval.sha256 ?? "")
    && hex.test(planSha256 ?? "") && isDeepStrictEqual(binding, {
      schemaVersion: "navia-hpreview-preflight-successor-authority/v1",
      status: "approved_one_use", runId: operation.runId, authorizationId: operation.authorizationId,
      approvalSha256: approval.sha256, planSha256,
    }));
}
