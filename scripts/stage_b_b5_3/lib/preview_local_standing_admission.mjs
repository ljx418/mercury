import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { POST_V74_LOCAL_LIMITS } from "./post_v74_qualification.mjs";
import { checkPreviewAuthorityEnvelope, previewAuthorityClaimMatches } from "./preview_authority_envelope.mjs";
import { parseStrictJson } from "./strict_json.mjs";
import { V76_STANDING_SUCCESSOR_PROFILE } from "./preview_attribution_draft.mjs";

const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const digest = value => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const facts = ["namespaceExited", "exitObserved", "browserClosed", "ownedRootRemoved",
  "scratchRemoved", "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"];
const effect = { browser: 1, cookie: 0, provider: 0, publicMetadata: 0, sources: [], retries: 0 };

export function readClosedV76PreviewBasis({ previous, previousPlan, readPinnedBytes }) {
  try {
    const { path, sha256 } = V76_STANDING_SUCCESSOR_PROFILE;
    const basis = parseStrictJson(readPinnedBytes({ path, sha256 }));
    if (!isDeepStrictEqual(previousPlan, basis.plan)
        || !isDeepStrictEqual(previous.previewTerminal, basis.terminal)
        || !isDeepStrictEqual(previous.controllerReceipt, basis.controller)
        || !isDeepStrictEqual(previous.runnerStopObservation, basis.stop)
        || previousPlan.sha256 !== previous.planSha256 || previous.runId !== basis.runId
        || previous.sharedStartNumber !== basis.sharedStart || previous.operationSlotSpent !== true
        || previous.retryAllowed !== false
        || readPinnedBytes(basis.terminalManifest).toString() !== `${basis.terminal.sha256}  preview-terminal.json\n`
        || readPinnedBytes(basis.stopManifest).toString() !== `${basis.stop.sha256}  runner-stop-observation.json\n`) return null;
    const [plan, terminal, controller, stop] = [basis.plan, basis.terminal, basis.controller, basis.stop]
      .map(ref => parseStrictJson(readPinnedBytes(ref)));
    if (plan.previewOperation.runId !== previous.runId
        || plan.previewOperation.standingAttempt.ordinal !== basis.ordinal
        || ![terminal, controller, stop].every(row => row.runId === previous.runId
          && row.planSha256 === previous.planSha256)
        || terminal.operationSucceeded !== false || terminal.ownedRootRemoved !== true
        || terminal.ownedBrowserScratchRemoved !== true || controller.operatorExitObserved !== true
        || terminal.graphOutcome?.failureCode !== "CONCEPT_GRAPH_INVALID"
        || controller.rootAbsent !== true || controller.exitCode !== 1
        || stop.reason !== "browser_proc_entry_missing" || stop.terminalSha256 !== basis.terminal.sha256) return null;
    const priorApproval = parseStrictJson(readPinnedBytes(plan.previewOperation.standingAttempt.changeEvidence));
    if (priorApproval.runId !== basis.runId
        || !digest(priorApproval.recipientConfigSha256) || !digest(priorApproval.providerMetadataSha256)
        || priorApproval.recipientConfigSha256 !== plan.previewOperation.productConfirmationPolicy.delegation.recipientConfigSha256) return null;
    const rootBasename = plan.previewOperation.rootBinding?.basename;
    if (!/^nhp-[a-f0-9]{16}$/.test(rootBasename ?? "")) return null;
    return { controllerSha256: basis.controller.sha256, runId: basis.runId, rootBasename,
      recipientConfigSha256: priorApproval.recipientConfigSha256,
      providerMetadataSha256: priorApproval.providerMetadataSha256 };
  } catch { return null; }
}

export function validateStandingLocalExecution({ planBytes, reviewBytes, authority, planSha256, reviewSha256,
  previousCloseoutSha256, previousCloseoutVerified, now }) {
  try {
    if (!Buffer.isBuffer(planBytes) || !Buffer.isBuffer(reviewBytes)
        || hash(planBytes) !== planSha256 || hash(reviewBytes) !== reviewSha256) return null;
    const plan = parseStrictJson(planBytes), review = parseStrictJson(reviewBytes);
    if (!exact(plan, ["schemaVersion", "authority", "previousCloseoutSha256", "runId", "authorizationId",
      "slot", "effectSlot", "rootBasename", "latestStartUtc", "sessionStopUtc", "cleanupByUtc", "deleteByUtc",
      "sourcePins", "browserIdentity", "mountBinding", "extensionManifestSha256", "backgroundJsSha256", "limits"])
        || plan.schemaVersion !== "navia-hpreview-standing-local-plan/v1"
        || !isDeepStrictEqual(plan.limits, POST_V74_LOCAL_LIMITS)
        || !isDeepStrictEqual(plan.authority, authority.references)
        || plan.previousCloseoutSha256 !== previousCloseoutSha256
        || !/^nhp-[a-f0-9]{16}$/.test(plan.rootBasename ?? "")
        || plan.browserIdentity?.transportClass !== "linux_playwright" || plan.browserIdentity?.headless !== false
        || !exact(plan.mountBinding, ["schemaVersion", "directoryIdentity"])
        || plan.mountBinding.schemaVersion !== "navia-hpreview-post-v74-build-mount/v1"
        || !exact(plan.mountBinding.directoryIdentity, ["dev", "ino", "uid"])
        || !Object.values(plan.mountBinding.directoryIdentity).every(value => Number.isSafeInteger(value) && value > 0)
        || ![plan.browserIdentity?.executableSha256, plan.extensionManifestSha256,
          plan.backgroundJsSha256].every(digest)
        || !plan.sourcePins || !Object.keys(plan.sourcePins).length || !Object.values(plan.sourcePins).every(digest)
        || !exact(review, ["schemaVersion", "planSha256", "result", "independent", "reviewerAgentId", "liveActions"])
        || review.schemaVersion !== "navia-hpreview-standing-local-review/v1" || review.planSha256 !== planSha256
        || review.result !== "IMPLEMENTATION_REVIEW_PASS" || review.independent !== true || review.liveActions !== false
        || typeof review.reviewerAgentId !== "string" || !review.reviewerAgentId) return null;
    const intent = {
      effect: "localQualification", slot: plan.slot, effectSlot: plan.effectSlot,
      runId: plan.runId, authorizationId: plan.authorizationId, planSha256,
      latestStartUtc: plan.latestStartUtc, sessionStopUtc: plan.sessionStopUtc,
      cleanupByUtc: plan.cleanupByUtc, deleteByUtc: plan.deleteByUtc, effects: effect,
    };
    const claim = { ...authority, intent, previousCloseoutSha256, previousCloseoutVerified, now };
    return checkPreviewAuthorityEnvelope(claim).ok ? { plan, claim } : null;
  } catch { return null; }
}

function readStandingLocalReceiptDebit({ receiptBytes, manifestBytes, receiptSha256, execution, store,
  storeIdentity, now }) {
  try {
    if (!execution || !Buffer.isBuffer(receiptBytes) || !Buffer.isBuffer(manifestBytes)
        || hash(receiptBytes) !== receiptSha256
        || manifestBytes.toString("utf8") !== `${receiptSha256}  qualification.json\n`) return null;
    const receipt = parseStrictJson(receiptBytes), { claim, plan } = execution;
    if (!exact(receipt, ["schemaVersion", "runId", "planSha256", "envelopeSha256", "previousCloseoutSha256",
      "browserExecutableSha256", "extensionManifestSha256", "backgroundJsSha256", "startedAtUtc",
      "finishedAtUtc", "exitCode", "launchAttempts", ...facts])
        || receipt.schemaVersion !== "navia-hpreview-standing-local-receipt/v1"
        || receipt.runId !== plan.runId || receipt.planSha256 !== claim.intent.planSha256
        || receipt.envelopeSha256 !== claim.expectedSha256
        || receipt.previousCloseoutSha256 !== claim.previousCloseoutSha256
        || receipt.browserExecutableSha256 !== plan.browserIdentity.executableSha256
        || receipt.extensionManifestSha256 !== plan.extensionManifestSha256
        || receipt.backgroundJsSha256 !== plan.backgroundJsSha256 || receipt.exitCode !== 0
        || receipt.launchAttempts !== 1 || !facts.every(key => receipt[key] === true)) return null;
    const begin = Date.parse(receipt.startedAtUtc), end = Date.parse(receipt.finishedAtUtc);
    if (!([begin, end, now].every(Number.isFinite)
      && new Date(begin).toISOString() === receipt.startedAtUtc && new Date(end).toISOString() === receipt.finishedAtUtc
      && begin <= end && end <= now && end <= Date.parse(plan.cleanupByUtc) && end < Date.parse(plan.deleteByUtc))) return null;
    return () => previewAuthorityClaimMatches({ ...claim, now: begin, store, storeIdentity });
  } catch { return null; }
}

export function validateStandingLocalReceipt(input) {
  return readStandingLocalReceiptDebit(input)?.() === true;
}

// The local start window need not remain open when the real plan is admitted.
// The historical debit is checked at its recorded start; the dual intent has
// its own current window, and cannot consume the same predecessor twice.
export function prepareStandingDualPredecessor({ local, receiptBytes, manifestBytes, receiptSha256,
  dualIntent, dualBinding, sourcePinMatches, store, storeIdentity, now, preparedAtMs }) {
  try {
    if (dualIntent?.effect !== "dualPreview" || typeof sourcePinMatches !== "function"
        || !Buffer.isBuffer(receiptBytes) || hash(receiptBytes) !== receiptSha256) return null;
    const receipt = parseStrictJson(receiptBytes);
    if (!Number.isFinite(preparedAtMs) || Date.parse(receipt.finishedAtUtc) > preparedAtMs || preparedAtMs > now) return null;
    const execution = validateStandingLocalExecution({ ...local, now: Date.parse(receipt.startedAtUtc) });
    const readDebit = readStandingLocalReceiptDebit({ receiptBytes, manifestBytes, receiptSha256,
      execution, store, storeIdentity, now });
    if (!readDebit) return null;
    const { plan, claim } = execution;
    if (dualIntent.slot <= plan.slot || dualIntent.runId === plan.runId
        || dualIntent.authorizationId === plan.authorizationId
        || !/^nhp-[a-f0-9]{16}$/.test(dualBinding?.rootBasename ?? "") || dualBinding.rootBasename === plan.rootBasename
        || !["browserIdentity", "mountBinding", "extensionManifestSha256", "backgroundJsSha256"]
          .every(key => isDeepStrictEqual(dualBinding?.[key], plan[key]))
        || !Object.entries(plan.sourcePins).every(([relative, sha256]) => sourcePinMatches(relative, sha256) === true)) return null;
    const predecessor = { previousCloseoutSha256: receiptSha256, previousCloseoutVerified: true };
    return checkPreviewAuthorityEnvelope({ ...claim, ...predecessor, intent: dualIntent, now }).ok
      ? { predecessor, readDebit } : null;
  } catch { return null; }
}

export function validateStandingDualPredecessor(input) {
  const proof = prepareStandingDualPredecessor(input);
  return proof?.readDebit() === true ? proof.predecessor : null;
}
