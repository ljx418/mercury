import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { checkPreviewAuthorityEnvelope, previewAuthorityClaimMatches } from "./preview_authority_envelope.mjs";
import { parseStrictJson } from "./strict_json.mjs";

const runId = "gc-b6b-20261208T070808Z";
const authorizationId = "authorization-hpreview-c3b-20261208T070808Z";
const design = "docs/active/project/design/gc-stage-c-visual-workspace";
const evidence = "docs/active/project/evidence/v3_media_companion/v3-completion";
const sourceRoot = `${evidence}/hpreview-${runId}`;
const previous = Object.freeze({
  plan: Object.freeze({ path: `${design}/242-bounded-B-prelaunch-v78-reviewed.json`,
    sha256: "ce0c4fd46d19a65f95ef2578f30a0123fc7bd5785ca90e2cfef75a84e062dfa8" }),
  terminal: Object.freeze({ path: `${sourceRoot}/preview-terminal.json`,
    sha256: "b016fd71d5ba150a7b9edc895ad27e4195bf3ad4a3d834154e0ec8423766e48c" }),
  controller: Object.freeze({ path: `${evidence}/hpreview-controller-${runId}/controller-exit.json`,
    sha256: "111e4bc548b80528849ac4b67e05021015822bde4cfce9f270cfd6e842460eb1" }),
});
const stop = Object.freeze({ path: `${sourceRoot}/runner-stop-observation.json`,
  sha256: "7c00693ad286929ef0294f206ece494814c26975c9ccc88fba211c8e780309b9" });
const digest = bytes => createHash("sha256").update(bytes).digest("hex");
const launcher = "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs";
const qualificationDeltaPaths = new Set([launcher, "scripts/verify_v3_execution_control.py",
  "scripts/verify_v3_stage_packet.py"]);

export const isV78SecondDual = operation => operation?.standingAttempt?.ordinal === 15;
export const V79_MAPPING_MATERIAL = Object.freeze({ path: `${design}/242-hpreview-v79-mapping-material.json`,
  sha256: "e6e966d978c8ce63d51e1c926f93b7c45d65e69336abc5139ea6508165f6dba1" });

export function verifyV79MappingMaterial(reference, readPinnedBytes, sourcePins = null) {
  try {
    if (!isDeepStrictEqual(reference, V79_MAPPING_MATERIAL)) return false;
    const material = readExact(readPinnedBytes, reference);
    return Object.entries(material.sourcePins).every(([path, sha256]) => {
      const bytes = readPinnedBytes({ path, sha256 });
      const runtime = path.startsWith("services/local-runtime/navia_runtime/");
      return (!sourcePins || !runtime || sourcePins[path] === sha256) && Buffer.isBuffer(bytes) && digest(bytes) === sha256;
    });
  } catch { return false; }
}

export function v78SuccessorControlMatches(current, expected, material) {
  return isDeepStrictEqual(material, V79_MAPPING_MATERIAL)
    && isDeepStrictEqual(current?.v79MappingMaterial, V79_MAPPING_MATERIAL)
    && isDeepStrictEqual(expected?.v79MappingMaterial, V79_MAPPING_MATERIAL)
    && current.v78DualPreviewCloseout?.status === "closed_consumed_product_no_go"
    && isDeepStrictEqual(current.v78DualPreviewCloseout, expected.v78DualPreviewCloseout);
}

export function matchesV78AttemptStore(prior, operation) {
  const identity = prior?.launcherBinding?.attemptStoreIdentity;
  return exactDirectoryIdentity(identity) && isDeepStrictEqual(operation?.launcherBinding?.attemptStoreIdentity, identity);
}

function exactDirectoryIdentity(identity) {
  return identity && Object.keys(identity).length === 3 && ["dev", "ino", "uid"]
    .every(key => Number.isSafeInteger(identity[key]) && identity[key] > 0);
}

export function readV78QualificationDelta({ reference, receipt, pins, readPinnedBytes }) {
  try {
    if (!reference || !receipt || !pins) return null;
    const delta = readExact(readPinnedBytes, reference);
    if (delta.schemaVersion !== "navia-v78-qualification-source-delta/v1" || delta.independent !== true
        || delta.result !== "BROWSER_BOUNDARY_UNCHANGED" || typeof delta.reviewerAgentId !== "string" || !delta.reviewerAgentId
        || !isDeepStrictEqual(delta.qualificationReceipt, receipt) || !Array.isArray(delta.files)
        || delta.files.length !== qualificationDeltaPaths.size) return null;
    const current = new Map();
    for (const row of delta.files) {
      if (!row || Object.keys(row).length !== 3 || !qualificationDeltaPaths.has(row.path) || current.has(row.path)
          || !/^[0-9a-f]{64}$/.test(row.qualifiedSha256 ?? "") || !/^[0-9a-f]{64}$/.test(row.currentSha256 ?? "")
          || row.qualifiedSha256 !== pins[row.path] || row.qualifiedSha256 === row.currentSha256) return null;
      const bytes = readPinnedBytes({ path: row.path, sha256: row.currentSha256 });
      if (!Buffer.isBuffer(bytes) || digest(bytes) !== row.currentSha256) return null;
      current.set(row.path, row.currentSha256);
    }
    return current;
  } catch { return null; }
}

function readExact(readPinnedBytes, ref) {
  const bytes = readPinnedBytes(ref);
  if (!Buffer.isBuffer(bytes) || digest(bytes) !== ref.sha256) throw new Error("V78 evidence mismatch");
  return parseStrictJson(bytes);
}

export function readClosedV78PreviewBasis({ closeout, previousReferences, readPinnedBytes }) {
  try {
    if (!isDeepStrictEqual(previousReferences, previous) || closeout?.runId !== runId
        || closeout.authorizationId !== authorizationId || closeout.status !== "closed_consumed_product_no_go"
        || !isDeepStrictEqual(closeout.plan, previous.plan) || !isDeepStrictEqual(closeout.previewTerminal, previous.terminal)
        || !isDeepStrictEqual(closeout.controllerReceipt, previous.controller)
        || !isDeepStrictEqual(closeout.runnerStopObservation, stop)
        || !isDeepStrictEqual(closeout.ledger, { totalSlot: 2, dualEffectSlot: 1, localConsumed: 1, dualConsumed: 1 })
        || closeout.rootAbsent !== true || closeout.hostMountAbsent !== true
        || closeout.order6Started !== false || closeout.retryUnchangedAllowed !== false) return null;
    const plan = readExact(readPinnedBytes, previous.plan);
    const terminal = readExact(readPinnedBytes, previous.terminal);
    const controller = readExact(readPinnedBytes, previous.controller);
    const observer = readExact(readPinnedBytes, stop);
    const prior = plan.previewOperation;
    if (prior?.runId !== runId || prior.authorizationId !== authorizationId
        || prior.authoritySpend?.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || prior.standingAttempt?.ordinal !== 14
        || [terminal, controller, observer].some(row => row.runId !== runId || row.planSha256 !== previous.plan.sha256)
        || terminal.authorizationId !== authorizationId || terminal.operationSucceeded !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedger?.sourceAttempt !== 1 || terminal.sources?.[1]?.qualified !== false
        || terminal.sources?.[1]?.attemptCount !== null || terminal.sources?.[1]?.requestCount !== null
        || terminal.sources?.[0]?.failureCode !== "B6_DISPLAY_SOURCE_UNAVAILABLE"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || closeout.finishedAtUtc !== controller.finishedAtUtc
        || !(Date.parse(terminal.finishedAtUtc) <= Date.parse(controller.finishedAtUtc))
        || observer.terminalSha256 !== previous.terminal.sha256 || observer.terminalObserved !== true
        || observer.runnerOwnershipVerified !== true || observer.reason !== "browser_proc_entry_missing") return null;
    return { plan, planSha256: previous.plan.sha256, controllerSha256: previous.controller.sha256,
      finishedAtMs: Date.parse(controller.finishedAtUtc) };
  } catch { return null; }
}

// The verified V78 closeout starts a new ledger link; the historical local
// receipt only proves the original V78 debit, not the new one.
export function validateV78SuccessorDebit({ closeout, previousReferences, readPinnedBytes, authority,
  priorIntent, newIntent, localReceiptSha256, store, storeIdentity, preparedAtMs, now }) {
  try {
    const basis = readClosedV78PreviewBasis({ closeout, previousReferences, readPinnedBytes });
    const prior = basis?.plan.previewOperation;
    if (!prior || !Number.isFinite(preparedAtMs) || !(basis.finishedAtMs < preparedAtMs && preparedAtMs <= now)
        || prior.browserQualification?.receipt?.sha256 !== localReceiptSha256
        || !isDeepStrictEqual(prior.authoritySpend.envelope, authority.references?.envelope)
        || !isDeepStrictEqual(prior.authoritySpend.approval, authority.references?.approval)
        || authority.expectedSha256 !== prior.authoritySpend.envelope.sha256
        || authority.approvalSha256 !== prior.authoritySpend.approval.sha256
        || priorIntent?.effect !== "dualPreview" || priorIntent.slot !== 2 || priorIntent.effectSlot !== 1
        || priorIntent.runId !== runId || priorIntent.authorizationId !== authorizationId
        || priorIntent.planSha256 !== basis.planSha256
        || priorIntent.latestStartUtc !== prior.limits.latestAdmissibleStartAtUtc
        || priorIntent.sessionStopUtc !== prior.limits.sessionStopAtUtc
        || priorIntent.cleanupByUtc !== prior.limits.parentCleanupDeadlineUtc || priorIntent.deleteByUtc !== prior.deleteByUtc
        || !["dualPreview", "localQualification"].includes(newIntent?.effect) || newIntent.slot !== 3 || newIntent.effectSlot !== 2
        || newIntent.runId === runId || newIntent.authorizationId === authorizationId
        || newIntent.planSha256 === basis.planSha256) return null;
    if (!previewAuthorityClaimMatches({ ...authority, intent: priorIntent, store, storeIdentity,
      previousCloseoutVerified: true, previousCloseoutSha256: localReceiptSha256,
      now: Date.parse(basis.plan.atUtc) })) return null;
    const predecessor = { previousCloseoutVerified: true, previousCloseoutSha256: basis.controllerSha256 };
    return checkPreviewAuthorityEnvelope({ ...authority, ...predecessor, intent: newIntent, now }).ok ? predecessor : null;
  } catch { return null; }
}
