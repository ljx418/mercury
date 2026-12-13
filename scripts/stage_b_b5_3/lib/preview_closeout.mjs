import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { ACTIVE_REGISTRY_SHA256, FROZEN_PORTAL_ID } from "./registry.mjs";
import { parseStrictJson } from "./strict_json.mjs";
import { CONCEPT_OPERATION_FAILURE_CODES, projectRecordedConceptFailureDiagnostic, projectPreviewProviderTransport,
  validConceptWireViolations } from "./human_preview.mjs";
import { isPublicFailureCode } from "./stable_failure_codes.mjs";
import { privateDirectoryIdentity, sameDirectoryIdentity } from "./preview_operation_custody.mjs";
import { matchesBlockedAuthoritySourceIdentity, NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA_V2, STAGE_A_CODE,
  validatePreviewMediaTaskTerminal, validateNegativeAuthorityAcquisitionObservation, validateStageADiagnostic } from "./stage_a_diagnostics.mjs";
import { isSecondaryProducerRefusal, projectSecondaryProducerRefusal, projectSecondaryQualification,
  projectSourceProducerDiagnostic } from "./secondary_qualification.mjs";
import { projectBoundStageACancelObservation } from "./stage_a_causal_trace.mjs";

const taskPattern = /^media_task_[0-9a-f]{32}$/;
const sources = [["5", "BV1HTbi6LERi"], ["6", "BV1qM9fB8Eb2"]];
const toolIdentityFields = new Set(["node", "python", "platform", "playwright",
  "extensionDependencyTreeSha256", "extensionDependencyCount",
  "runtimeDependencyTreeSha256", "runtimeDependencyCount"]);
const toolIdentityFieldOrder = ["node", "python", "platform", "playwright",
  "extensionDependencyTreeSha256", "extensionDependencyCount",
  "runtimeDependencyTreeSha256", "runtimeDependencyCount"];
const permissionFieldOrder = ["permissionNamed", "permissionHost"];
const unavailablePermissionFields = () => permissionFieldOrder.map((field) => ({ field, outcome: "unavailable" }));
const count = value => Number.isSafeInteger(value) && value >= 0 && value <= 8 ? value : null;

// The COMBINATION profile owns its own private v3 record.  The historical
// v2 "core" record keeps its exact meaning and its own projection.
const COMBINATION_MODE = "full_primary_core_secondary";
const COMBINATION_SCHEMA = "navia-human-preview/v3";
const previewFailureClasses = ["source_unavailable", "identity_changed", "synthesis_refused",
  "display_unavailable", "cancelled", "unknown"];
const secondaryStages = new Set(["source_entry", "task_creation", "media_ready", "source_qualification",
  "synthesis", "publication", "seek"]);
const qualificationAvailability = new Set(["unavailable", "missing", "invalid", "valid"]);

export function isOrder6Refusal(value) {
  return value && typeof value === "object" && !Array.isArray(value)
    && ["category,qualificationEvidence,stage", "category,producerRefusal,qualificationEvidence,stage"]
      .includes(Object.keys(value).sort().join(","))
    && secondaryStages.has(value.stage) && previewFailureClasses.includes(value.category)
    && (value.qualificationEvidence === null || (value.stage === "source_qualification"
      && value.category === "source_unavailable" && qualificationAvailability.has(value.qualificationEvidence)))
    && (!Object.hasOwn(value, "producerRefusal") || (value.stage === "source_qualification"
      && value.category === "source_unavailable" && value.qualificationEvidence === "valid"
      && isSecondaryProducerRefusal(value.producerRefusal)));
}

function projectOrder6Refusal(preview, qualification, primaryTaskId) {
  const stage = preview?.additionalViewFailureStage;
  const category = preview?.additionalViewFailure;
  const qualificationRefusal = qualification?.schemaVersion === "navia-secondary-source-qualification/v2"
    && qualification.qualified === false && taskPattern.test(preview?.additionalViewFailureTaskId)
    && preview.additionalViewFailureTaskId !== primaryTaskId && qualification.taskId === preview.additionalViewFailureTaskId;
  const typedCategory = stage === "source_qualification" && category === "source_unavailable";
  const producerRefusal = typedCategory && qualificationRefusal ? projectSecondaryProducerRefusal(qualification) : null;
  const staged = { stage, category, qualificationEvidence: typedCategory && qualificationRefusal
    ? qualification.observationAvailability : null, ...(producerRefusal ? { producerRefusal } : {}) };
  return isOrder6Refusal(staged) ? staged : null;
}
const webpagePhases = new Set(["navigation", "action_request", "native_panel", "panel_identity",
  "session_setup", "capture", "submit", "source_binding", "summary", "question", "source_jumpback", "screenshot"]);
const webpageLocalCodes = new Set(["web_target_tab_missing", "web_native_panel_not_ready",
  "web_panel_bridge_missing", "web_bridge_refused", "web_view_not_ready", "web_deadline"]);
const webpageExceptionFamilies = Object.freeze({ Error: "error", TypeError: "type", ReferenceError: "reference",
  SyntaxError: "syntax", TimeoutError: "timeout", AbortError: "abort" });

// A phase records the last attempted effect, never successful completion.
export function projectWebpageFailure(phase, error) {
  let localCode = "unknown", exceptionFamily = "unknown";
  try {
    const message = error?.message, name = error?.name;
    if (typeof message === "string" && webpageLocalCodes.has(message)) localCode = message;
    if (typeof name === "string" && Object.hasOwn(webpageExceptionFamilies, name)) exceptionFamily = webpageExceptionFamilies[name];
  } catch { /* Diagnostic getters must not prevent the caller's cleanup. */ }
  return { schemaVersion: "navia-webpage-failure-observation/v1",
    phase: webpagePhases.has(phase) ? phase : "unknown", localCode, exceptionFamily };
}

/**
 * The NEGATIVE-ONLY acquisition observation of an EARLY authority outcome.
 *
 * It exists ONLY as the substitute of a machine row that was refused because
 * the NORMAL media task identity was absent, and it is anchored to the same
 * frozen run, order, bvid and registry as a machine row would be.
 *
 * It is never a machine row: it carries no task identity, no source identity
 * and no digest of either, and it cannot be read as a source qualification, a
 * proof or a PASS. A receipt that DOES carry a normal media task identity is
 * refused here, so the two rows can never coexist.
 *
 * The negative interpretation is bound to the BLOCKED AUTHORITY phase of the
 * SAME owned receipt and to nothing else: the receipt must carry the stable
 * blocked disposition, the stable blocked-authority failure code and an exact
 * Stage A diagnostic whose own code and phase are that blocked authority. A
 * receipt of any other phase, disposition or code — including one whose
 * diagnostic is absent, malformed or unrelated — never receives the negative
 * interpretation, and no cause and no task is ever invented here.
 */
export function projectNegativeAuthorityAcquisition(receipt, { runId }) {
  if (!receipt || typeof receipt !== "object" || Array.isArray(receipt)) return null;
  if (typeof runId !== "string" || !runId || receipt.schemaVersion !== "v3-5.10-b5-3-source-receipt/v3"
      || receipt.runId !== runId || receipt.order !== 5 || receipt.bvid !== sources[0][1]
      || receipt.registrySha256 !== ACTIVE_REGISTRY_SHA256) return null;
  // The normal media task identity must really be ABSENT. A receipt that
  // carries any task id value at all is not an early-authority receipt.
  if (receipt.taskId !== null && receipt.taskId !== undefined) return null;
  // The parent receipt must really BE a blocked authority outcome.
  const stageADiagnostic = receipt.stageADiagnostic;
  if (receipt.disposition !== "blocked" || receipt.failureCode !== STAGE_A_CODE.AUTHORITY_BLOCKED
      || !validateStageADiagnostic(stageADiagnostic).ok
      || stageADiagnostic.code !== STAGE_A_CODE.AUTHORITY_BLOCKED
      || stageADiagnostic.phase !== "authority-blocked") return null;
  const observation = receipt.authorityAcquisitionObservation;
  if (!validateNegativeAuthorityAcquisitionObservation(observation).ok) return null;
  if (observation.schemaVersion === NEGATIVE_AUTHORITY_ACQUISITION_SCHEMA_V2) {
    if (receipt.taskRevision != null) return null;
    if (observation.authorityState === "unknown") {
      if (stageADiagnostic.authorityStateClass !== "absent" || stageADiagnostic.exactIdentityMatchCount !== 0
          || receipt.sourceIdentity != null) return null;
    } else if (stageADiagnostic.authorityStateClass !== "blocked"
        || stageADiagnostic.authorityRowCount < 1 || stageADiagnostic.exactIdentityMatchCount !== 1
        || !matchesBlockedAuthoritySourceIdentity(
          receipt.sourceIdentity, { bvid: receipt.bvid, portalId: FROZEN_PORTAL_ID })) return null;
  }
  return observation;
}

// Import the registry in the actual owner, never from an enclosing controller block.
export function projectPreviewMachine(value, { runId }) {
  if (typeof runId !== "string" || !runId || value?.schemaVersion !== "v3-5.10-b5-3-source-receipt/v3"
      || value.runId !== runId || value.order !== 5 || value.bvid !== sources[0][1]
      || value.registrySha256 !== ACTIVE_REGISTRY_SHA256 || !taskPattern.test(value.taskId)
      || typeof value.sourceIdentity !== "string") return null;
  const identity = value.sourceIdentity.split(":");
  if (identity.length !== 5 || identity[0] !== "portal" || identity[1] !== "bilibili"
      || identity[2] !== sources[0][1] || !identity[3] || !identity[4]
      || !["complete", "limited", "blocked", "failed"].includes(value.disposition)
      || value.failureCode != null && !isPublicFailureCode(value.failureCode, { reviewFamily: "v2" })) return null;
  const source = projectSourceProducerDiagnostic(value.sourceProducerDiagnostic);
  const rawToolFacts = value.executionClosure?.toolIdentityDiagnostics;
  const toolIdentityDiagnostics = rawToolFacts === undefined ? [] : projectToolIdentityDiagnostics(rawToolFacts);
  if (!toolIdentityDiagnostics) return null;
  const permissionFieldDiagnostics = value.stageADiagnostic?.permissionFieldDiagnostics === undefined
    ? unavailablePermissionFields()
    : projectPermissionFieldDiagnostics(value.stageADiagnostic.permissionFieldDiagnostics);
  if (!permissionFieldDiagnostics) return null;
  return {
    runId, taskId: value.taskId, disposition: value.disposition, failureCode: value.failureCode ?? null,
    sourceProducerDiagnostic: source.diagnostic, sourceObservationAvailability: source.observationAvailability,
    toolIdentityDiagnostics,
    permissionFieldDiagnostics,
    ...(value.mediaTaskTerminal === undefined ? {} : {
      mediaTaskTerminal: validatePreviewMediaTaskTerminal(value.mediaTaskTerminal).ok ? value.mediaTaskTerminal : null,
    }),
    ...(value.disposition === "blocked" && value.failureCode === STAGE_A_CODE.MEDIA_TASK_BLOCKED
      && validatePreviewMediaTaskTerminal(value.mediaTaskTerminal).ok
      && value.mediaTaskTerminal.state === "cancelled" && value.mediaTaskTerminal.reason === "cancelled"
      ? { mediaTaskCancelObservation: projectBoundStageACancelObservation(value.mediaTaskCancelObservation, value) } : {}),
    attempted: { attemptCount: count(value.provider?.attempted?.attemptCount), requestCount: count(value.provider?.attempted?.requestCount) },
    providerTransport: projectPreviewProviderTransport(value, { runId, order: 5, bvid: sources[0][1], registrySha256: ACTIVE_REGISTRY_SHA256 }),
  };
}

function projectPermissionFieldDiagnostics(value) {
  if (!Array.isArray(value) || value.length !== permissionFieldOrder.length) return null;
  const result = [];
  for (let index = 0; index < permissionFieldOrder.length; index += 1) {
    const row = value[index];
    if (!row || typeof row !== "object" || Array.isArray(row)
        || Object.keys(row).sort().join("\n") !== ["field", "outcome"].sort().join("\n")
        || row.field !== permissionFieldOrder[index]
        || !["match", "mismatch", "unavailable"].includes(row.outcome)) return null;
    result.push({ field: row.field, outcome: row.outcome });
  }
  return result;
}

function projectToolIdentityDiagnostics(value) {
  if (!Array.isArray(value) || value.length > toolIdentityFields.size) return null;
  const seen = new Set();
  const result = [];
  for (const row of value) {
    if (!row || typeof row !== "object" || Array.isArray(row)
        || Object.keys(row).sort().join("\n") !== ["field", "outcome"].sort().join("\n")
        || !toolIdentityFields.has(row.field) || seen.has(row.field)
        || !["match", "mismatch", "unavailable"].includes(row.outcome)) return null;
    seen.add(row.field);
    result.push({ field: row.field, outcome: row.outcome });
  }
  return result;
}

export function latchToolIdentityDiagnostics(previous, current) {
  const prior = projectToolIdentityDiagnostics(previous);
  const latest = projectToolIdentityDiagnostics(current);
  if (!prior || !latest) return null;
  const byField = new Map(prior.map((fact) => [fact.field, fact]));
  for (const fact of latest) {
    const existing = byField.get(fact.field);
    if (existing?.outcome === "mismatch" || existing?.outcome === "unavailable") continue;
    byField.set(fact.field, fact);
  }
  return toolIdentityFieldOrder.filter((field) => byField.has(field)).map((field) => byField.get(field));
}

/** The CANONICAL source identity of one owned source. */
function isCanonicalSourceIdentity(value, bvid) {
  if (typeof value !== "string") return false;
  const parts = value.split(":");
  return parts.length === 5 && parts[0] === "portal" && parts[1] === "bilibili" && parts[2] === bvid
    && typeof parts[3] === "string" && parts[3].length > 0
    && typeof parts[4] === "string" && parts[4].length > 0;
}

function projectPublication(value) {
  if (value?.artifactBound !== true || !/^[0-9a-f]{64}$/.test(value.artifactSha256)
      || value.displayCleanupKnown !== true || value.displayAccountingKnown !== true
      || !Number.isSafeInteger(value.requestCount) || value.requestCount < 1 || value.requestCount > 8
      || !Number.isSafeInteger(value.taskRevision) || value.taskRevision < 1
      || !["complete", "limited"].includes(value.qualityStatus)) return null;
  return { artifactBound: true, artifactSha256: value.artifactSha256, displayCleanupKnown: true,
    displayAccountingKnown: true, requestCount: value.requestCount, taskRevision: value.taskRevision,
    qualityStatus: value.qualityStatus };
}

function projectSwitches(value, views) {
  if (!Array.isArray(value) || value.length !== 3 || views.length !== 2) return null;
  const rows = [], keys = ["shellTaskIdMatched", "workspaceCurrent", "workspaceCommitted", "seekLocated", "playerSourceMatched"];
  for (const [index, viewIndex] of [0, 1, 0].entries()) {
    const row = value[index], view = views[viewIndex];
    if (row?.order !== view.order || row.bvid !== view.bvid || row.taskId !== view.taskId
        || keys.some(key => row[key] !== true)) return null;
    // The switching is bound to the REGISTERED revision and source identity
    // of that view and not only to its task id.
    if (view.taskRevision !== undefined && row.taskRevision !== view.taskRevision) return null;
    if (view.sourceIdentity !== undefined && row.sourceIdentity !== view.sourceIdentity) return null;
    rows.push({ order: row.order, bvid: row.bvid, taskId: row.taskId, ...Object.fromEntries(keys.map(key => [key, true])),
      ...(view.taskRevision === undefined ? {} : { taskRevision: view.taskRevision }),
      ...(view.sourceIdentity === undefined ? {} : { sourceIdentity: view.sourceIdentity }) });
  }
  return rows;
}

/**
 * The projection of the COMBINATION profile.
 *
 * It is NOT a renamed legacy boolean: the readiness of the primary core
 * view, of the primary full flow, of the secondary core view, of the pair
 * and of the complete human window are SEPARATE facts and each one keeps
 * its own proof.  A missing identity, a graph overrun, a foreign graph
 * request, a duplicate task, a wrong revision and a missing A-B-A are
 * refusals; an unknown, a failure and a missing secondary are honest
 * negatives.
 */
function projectCombinationMetadata(value, { runId, machine, primaryProof }) {
  if (!machine || machine.runId !== runId || !taskPattern.test(machine.taskId)) return null;
  if (value?.schemaVersion !== COMBINATION_SCHEMA || value.previewMode !== COMBINATION_MODE
      || value.runId !== runId || value.bvid !== sources[0][1] || value.taskId !== machine.taskId
      || value.candidate !== false || value.stagePass !== false
      || value.semanticReviewPerformed !== false) return null;
  if (!(value.graphTerminal === null || ["published", "failed", "cancelled"].includes(value.graphTerminal))
      || !(value.graphFailureCode === null || value.graphFailureCode === "unknown"
        || CONCEPT_OPERATION_FAILURE_CODES.includes(value.graphFailureCode))
      || !["pending", "complete", "incomplete", "unknown"].includes(value.graphCleanupState)
      || value.graphTerminal === "published" && (value.graphFailureCode !== null
        || value.graphCleanupState !== "complete" && !(value.graphOutboundRequests === 1
          && value.graphCleanupState === "unknown" && value.graphCleanupKnown === false))
      || value.graphTerminal === "failed" && value.graphFailureCode === null
      || value.graphTerminal === "cancelled" && value.graphFailureCode !== null && value.graphFailureCode !== "unknown") return null;
  // The graph slot belongs to the PRIMARY task alone.  ZERO admitted is a
  // legitimate negative: the run failed before its graph.  The upper bound
  // stays ONE and a real full readiness needs EXACTLY ONE.
  if (value.graphRequestMaximum !== 1 || !Number.isSafeInteger(value.graphPostsAdmitted)
      || value.graphPostsAdmitted < 0 || value.graphPostsAdmitted > 1
      || !Number.isSafeInteger(value.graphPostsBlocked) || value.graphPostsBlocked < 0
      || !Number.isSafeInteger(value.foreignGraphPostsBlocked) || value.foreignGraphPostsBlocked < 0) return null;
  if (value.requestedViews !== 2 || !Array.isArray(value.views) || value.views.length > 2) return null;
  for (const field of ["allRequestedViewsReady", "layoutDragged", "layoutReopened", "graphCleanupKnown",
    "seekLocated", "primaryCoreReady", "primaryFullReady", "secondaryCoreReady", "pairReady",
    "completeMediaFeedbackReady", "primaryCoreEverReady", "primaryFullEverReady", "secondaryCoreEverReady",
    "pairEverReady", "completeMediaFeedbackEverReady"]) {
    if (typeof value[field] !== "boolean") return null;
  }
  const ids = new Set(), views = [];
  for (const [index, view] of value.views.entries()) {
    if (view?.order !== sources[index][0] || view.bvid !== sources[index][1]
        || !taskPattern.test(view.taskId) || ids.has(view.taskId)
        || index === 0 && view.taskId !== machine.taskId
        || typeof view.coreReady !== "boolean" || typeof view.seekLocated !== "boolean"
        || typeof view.switchVerified !== "boolean"
        || !Number.isSafeInteger(view.taskRevision) || view.taskRevision < 1
        || !isCanonicalSourceIdentity(view.sourceIdentity, view.bvid)) return null;
    ids.add(view.taskId);
    const publication = index === 0 && value.graphOutboundRequests === 1
      ? projectPublication({
        artifactBound: primaryProof?.artifactBound,
        artifactSha256: primaryProof?.artifactSha256,
        displayCleanupKnown: primaryProof?.displayCaptured,
        displayAccountingKnown: primaryProof?.displayAccountingKnown,
        taskRevision: primaryProof?.taskRevision,
        qualityStatus: primaryProof?.qualityStatus,
        requestCount: machine.attempted?.requestCount,
      }) : projectPublication(view.publication);
    // The REGISTERED revision is bound to the publication of THIS view: a
    // publication of another revision never becomes its publication.
    if (publication && publication.taskRevision !== view.taskRevision) return null;
    views.push({ order: view.order, bvid: view.bvid, taskId: view.taskId, taskRevision: view.taskRevision,
      sourceIdentity: view.sourceIdentity,
      lastObservedCoreReady: view.coreReady, seekLocated: view.seekLocated,
      switchVerified: view.switchVerified, publication });
  }
  const switchChecks = projectSwitches(value.switchVerification, views);
  // The SECONDARY view carries its OWN publication: a primary-only success
  // is never a pair.
  if (value.secondaryCoreEverReady === true && !views[1]?.publication) return null;
  // The HISTORICAL pair is proved by the bound A-B-A switching and by the
  // OWN proofs of each view (its seek and, for the secondary, its own
  // publication).  It never depends on the CURRENT availability: a view
  // that is closed afterwards keeps its proven history, and the history
  // never promises that the view is alive now.
  if (value.pairEverReady === true && (!switchChecks || !views[0] || !views[1]
      || !views[0].switchVerified || !views[1].switchVerified
      || !views[0].seekLocated || !views[1].seekLocated
      || !views[1].publication)) return null;
  if (value.primaryFullEverReady === true && !(value.graphPostsAdmitted === 1
      && value.layoutDragged && value.layoutReopened
      && value.graphCleanupKnown && value.graphTerminal === "published")) return null;
  if (value.completeMediaFeedbackEverReady === true
      && !(value.primaryFullEverReady && value.pairEverReady && value.graphCleanupKnown)) return null;
  // The PRIMARY publication is the machine receipt's own artifact binding:
  // it is never copied into the view and never taken from a model answer.
  if (value.completeMediaFeedbackEverReady === true && primaryProof?.artifactBound !== true) return null;
  // The PRIMARY view is bound to the revision of that machine artifact.
  if (primaryProof?.artifactBound === true && Number.isSafeInteger(primaryProof.taskRevision)
      && views[0] && views[0].taskRevision !== primaryProof.taskRevision) return null;
  // The CURRENT readiness is proved by the CURRENT facts and never by a
  // boolean alone.
  if (value.primaryCoreReady === true && !(views[0]?.lastObservedCoreReady && views[0]?.seekLocated)) return null;
  if (value.primaryFullReady === true && !(value.primaryCoreReady && value.layoutDragged
      && value.layoutReopened && value.graphTerminal === "published")) return null;
  if (value.secondaryCoreReady === true && !(views[1]?.lastObservedCoreReady
      && views[1]?.seekLocated && views[1]?.publication)) return null;
  // The CURRENT pair needs the CURRENT readiness of BOTH views: a proven
  // history alone never makes a closed window a current pair.
  if (value.pairReady === true && !(value.allRequestedViewsReady
      && value.primaryCoreReady && value.secondaryCoreReady
      && views[0]?.lastObservedCoreReady && views[0]?.seekLocated
      && views[1]?.lastObservedCoreReady && views[1]?.seekLocated)) return null;
  if (value.completeMediaFeedbackReady === true && !(value.primaryFullReady
      && value.pairReady && value.graphCleanupKnown)) return null;
  // The CURRENT facts never CONTRADICT the historical ones.
  if (value.primaryCoreReady && !value.primaryCoreEverReady) return null;
  if (value.primaryFullReady && !value.primaryFullEverReady) return null;
  if (value.secondaryCoreReady && !value.secondaryCoreEverReady) return null;
  if (value.pairReady && !value.pairEverReady) return null;
  if (value.completeMediaFeedbackReady && !value.completeMediaFeedbackEverReady) return null;
  return { schemaVersion: COMBINATION_SCHEMA, previewMode: COMBINATION_MODE,
    primaryCoreReady: value.primaryCoreReady, primaryFullReady: value.primaryFullReady,
    secondaryCoreReady: value.secondaryCoreReady, pairReady: value.pairReady,
    completeMediaFeedbackReady: value.completeMediaFeedbackReady,
    primaryCoreEverReady: value.primaryCoreEverReady, primaryFullEverReady: value.primaryFullEverReady,
    secondaryCoreEverReady: value.secondaryCoreEverReady, pairEverReady: value.pairEverReady,
    completeMediaFeedbackEverReady: value.completeMediaFeedbackEverReady,
    allRequestedViewsReady: value.allRequestedViewsReady, seekLocated: value.seekLocated,
    graphPostsAdmitted: value.graphPostsAdmitted, graphCleanupKnown: value.graphCleanupKnown,
    graphTerminal: value.graphTerminal, graphFailureCode: value.graphFailureCode,
    graphCleanupState: value.graphCleanupState,
    layoutDragged: value.layoutDragged, layoutReopened: value.layoutReopened,
    sequentialSwitchChecks: switchChecks,
    additionalViewFailure: value.additionalViewFailure == null ? null
      : previewFailureClasses.includes(value.additionalViewFailure) ? value.additionalViewFailure : "unknown",
    ...(secondaryStages.has(value.additionalViewFailureStage)
      ? { additionalViewFailureStage: value.additionalViewFailureStage } : {}),
    ...(taskPattern.test(value.additionalViewFailureTaskId) && value.additionalViewFailureTaskId !== machine.taskId
      ? { additionalViewFailureTaskId: value.additionalViewFailureTaskId } : {}),
    views,
    ...(value.graphOutboundRequests === 1 ? {
      graphOutboundRequests: 1,
      views: views.map(view => ({ ...view, order: Number(view.order) })),
      sequentialSwitchChecks: switchChecks?.map(row => ({ ...row, order: Number(row.order) })) ?? null,
      liveObservedAtUtc: value.liveObservedAtUtc,
      expiresAtUtc: value.expiresAtUtc,
      phase: value.phase,
      endReason: value.endReason,
      workspaceLinks: Array.isArray(value.workspaceLinks) ? value.workspaceLinks : [],
    } : {}),
  };
}

export function projectPreviewMetadata(value, { runId, machine, primaryProof }) {
  if (value?.schemaVersion === COMBINATION_SCHEMA) {
    return projectCombinationMetadata(value, { runId, machine, primaryProof });
  }
  // A task copied from this same preview is NOT an independent fallback identity.
  if (!machine || machine.runId !== runId || !taskPattern.test(machine.taskId)
      || value?.schemaVersion !== "navia-human-preview/v2" || value.previewMode !== "core"
      || value.runId !== runId || value.bvid !== sources[0][1] || value.taskId !== machine.taskId
      || value.fullReady !== false || value.everReady !== false
      || value.graphRequestMaximum !== 0 || value.graphPostsAdmitted !== 0
      || value.requestedViews !== 2 || !Array.isArray(value.views) || value.views.length > 2
      || typeof value.coreReady !== "boolean" || typeof value.coreEverReady !== "boolean"
      || typeof value.allRequestedViewsReady !== "boolean") return null;
  const ids = new Set(), views = [];
  for (const [index, view] of value.views.entries()) {
    if (view?.order !== sources[index][0] || view.bvid !== sources[index][1]
        || !taskPattern.test(view.taskId) || ids.has(view.taskId)
        || index === 0 && view.taskId !== machine.taskId
        || typeof view.coreReady !== "boolean" || typeof view.seekLocated !== "boolean") return null;
    ids.add(view.taskId);
    views.push({ order: view.order, bvid: view.bvid, taskId: view.taskId,
      lastObservedCoreReady: view.coreReady, seekLocated: view.seekLocated,
      publication: projectPublication(view.publication) });
  }
  const failure = previewFailureClasses;
  const sequentialSwitchChecks = projectSwitches(value.switchVerification, views);
  if (value.allRequestedViewsReady && (!sequentialSwitchChecks || !views[1]?.publication
      || views.some(view => !view.lastObservedCoreReady || !view.seekLocated))) return null;
  return { previewMode: "core", coreEverReady: value.coreEverReady, fullReady: false, everReady: false,
    allRequestedViewsReady: value.allRequestedViewsReady, graphPostsAdmitted: 0,
    sequentialSwitchChecks, graphCleanupKnown: value.graphCleanupKnown === true,
    additionalViewFailure: value.additionalViewFailure == null ? null
      : failure.includes(value.additionalViewFailure) ? value.additionalViewFailure : "unknown",
    views };
}

export function projectPreviewGraphRefusal(value, { runId, machine, primaryProof, spent, refusalAuthority }) {
  const operationId = value?.graphOperationId;
  const binding = value?.graphFailureBinding;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
  if (!machine || machine.runId !== runId || !["complete", "failed"].includes(machine.disposition)
      || !taskPattern.test(machine.taskId)
      || primaryProof?.artifactBound !== true || primaryProof.qualityStatus !== "complete"
      || primaryProof.sourceQualified !== true || !machine.sourceProducerDiagnostic
      || !(count(machine.attempted?.requestCount) > 0)
      || value?.schemaVersion !== COMBINATION_SCHEMA || value.previewMode !== COMBINATION_MODE
      || value.runId !== runId || value.bvid !== sources[0][1] || value.taskId !== machine.taskId
      || value.graphTerminal !== "failed" || value.graphFailureCode !== "CONCEPT_GRAPH_INVALID"
      || value.graphPostsAdmitted !== 1
      || Object.hasOwn(value, "graphOutboundRequests")
      || ["primaryFullReady", "primaryFullEverReady", "secondaryCoreReady", "secondaryCoreEverReady",
        "pairReady", "pairEverReady", "completeMediaFeedbackReady", "completeMediaFeedbackEverReady",
        "layoutDragged", "layoutReopened", "allRequestedViewsReady"].some(field => value[field] !== false)
      || typeof operationId !== "string" || !uuid.test(operationId)
      || binding?.taskId !== machine.taskId || binding.operationId !== operationId
      || !spent || Object.keys(spent).length !== 2 || spent.taskId !== machine.taskId
      || typeof spent.idempotencyKey !== "string" || !uuid.test(spent.idempotencyKey)
      || !refusalAuthority || Object.keys(refusalAuthority).length !== 6
      || refusalAuthority.schemaVersion !== "navia-private-preview-graph-refusal-authority/v1"
      || refusalAuthority.runId !== runId || refusalAuthority.taskId !== machine.taskId
      || refusalAuthority.operationId !== operationId || refusalAuthority.idempotencyKey !== spent.idempotencyKey
      || refusalAuthority.failureCode !== value.graphFailureCode) return null;
  const facts = projectRecordedConceptFailureDiagnostic(value, { taskId: machine.taskId, operationId });
  if (!facts?.validationStage) return null;
  return {
    bindingSha256: createHash("sha256").update(JSON.stringify([runId, machine.taskId, operationId])).digest("hex"),
    validationStage: facts.validationStage,
    failureClass: facts.failureClass,
    ...(Object.hasOwn(facts, "finishCategory") ? { finishCategory: facts.finishCategory } : {}),
    ...(facts.validationStage === "wire_validation" && facts.failureClass === "candidate_schema"
      && validConceptWireViolations(facts.violations)
      ? { wireViolations: facts.violations } : {}),
  };
}

function readOwnedJson(root, relative, returnBytes = false) {
  const rootStat = fs.lstatSync(root);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink() || fs.realpathSync(root) !== root
      || rootStat.uid !== process.getuid()) throw new Error("owned_root_invalid");
  let file = root;
  for (const part of relative.split("/")) {
    file = path.join(file, part);
    if (fs.lstatSync(file).isSymbolicLink()) throw new Error("owned_path_invalid");
  }
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.nlink !== 1 || stat.size > 1024 * 1024) throw new Error("owned_file_invalid");
    const bytes = fs.readFileSync(fd);
    return returnBytes ? bytes : parseStrictJson(bytes);
  } finally { fs.closeSync(fd); }
}

function readGraphRefusalWhileOwned(root, graphCustody, expected) {
  let directory;
  try {
    const privateRoot = path.join(root, "private");
    const owned = () => graphCustody.beforeCutoff()
      && sameDirectoryIdentity(privateDirectoryIdentity(privateRoot), graphCustody.privateIdentity);
    if (!owned()) return null;
    directory = fs.openSync(privateRoot, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fs.fstatSync(directory), graphCustody.privateIdentity)) return null;
    const read = name => {
      if (!graphCustody.beforeCutoff()) throw new Error("graph custody expired");
      const descriptor = fs.openSync(`/proc/self/fd/${directory}/${name}`,
        fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
      try {
        const stat = fs.fstatSync(descriptor);
        if (!stat.isFile() || stat.uid !== graphCustody.privateIdentity.uid || stat.nlink !== 1
            || stat.size < 1 || stat.size > 1024 * 1024) throw new Error("graph evidence invalid");
        const buffer = Buffer.alloc(stat.size + 1);
        let offset = 0;
        while (offset < buffer.length) {
          const count = fs.readSync(descriptor, buffer, offset, buffer.length - offset, null);
          if (!count) break;
          offset += count;
        }
        if (offset !== stat.size) throw new Error("graph evidence changed");
        return parseStrictJson(buffer.subarray(0, offset));
      } finally { fs.closeSync(descriptor); }
    };
    const preview = read("human-preview.json");
    const spent = read("human-preview-graph-spent.json");
    const refusalAuthority = read("human-preview-graph-refusal-authority.json");
    return owned() ? projectPreviewGraphRefusal(preview, { ...expected, spent, refusalAuthority }) : null;
  } catch { return null; }
  finally { if (directory !== undefined) fs.closeSync(directory); }
}

// Read only the two exact owned receipts before disposal; never search or infer.
export function readPreviewCloseout({ root, runId, allowLivePrimary = false, graphCustody = null }) {
  let machine = null, preview = null, primaryProof = null, graphRefusal = null;
  let negativeAuthorityAcquisition = null;
  let machineStatus = "invalid", previewStatus = "unanchored";
  let toolIdentityDiagnostics = [], toolIdentityDiagnosticStatus = "unavailable";
  try {
    const raw = readOwnedJson(root, allowLivePrimary ? "private/primary-publication-observation.json"
      : "evidence/bvid-5-BV1HTbi6LERi/b5-source-receipt.json");
    const rawToolFacts = raw.executionClosure?.toolIdentityDiagnostics;
    if (rawToolFacts !== undefined) {
      const projectedToolFacts = projectToolIdentityDiagnostics(rawToolFacts);
      if (projectedToolFacts) {
        toolIdentityDiagnostics = projectedToolFacts;
        toolIdentityDiagnosticStatus = "valid";
      } else {
        toolIdentityDiagnosticStatus = "invalid";
      }
    }
    machine = projectPreviewMachine(raw, { runId });
    if (toolIdentityDiagnosticStatus === "invalid") machine = null;
    machineStatus = machine ? "valid" : "invalid";
    // The NEGATIVE-ONLY substitute of a refused machine row. It is read ONLY
    // when the normal machine row does not exist, so it can never accompany
    // one, and it never changes the projection verdict.
    if (!machine) negativeAuthorityAcquisition = projectNegativeAuthorityAcquisition(raw, { runId });
    if (machine) {
      const diagnostic = raw.sourceProducerDiagnostic;
      primaryProof = {
        sourceQualified: diagnostic?.binding?.taskIdMatched === true && diagnostic?.binding?.sourceIdentityMatched === true
          && diagnostic?.binding?.acquisitionMatched === true
          && ["pending_proof", "mapping_finalization", "callback_dispatch", "qualification", "write_completion"]
            .every(stage => diagnostic.stages?.[stage]?.outcome === "reached" && diagnostic.stages[stage].refusal === "none"),
        artifactSha256: typeof raw.derivativeSha256 === "string" && /^[0-9a-f]{64}$/.test(raw.derivativeSha256) ? raw.derivativeSha256 : null,
        displayCaptured: raw.reviewDisplay?.status === "captured", displayAccountingKnown: raw.reviewDisplayAccountingKnown === true,
        artifactBound: false, qualityStatus: null, taskRevision: null,
      };
      try {
        const artifact = readOwnedJson(root, "evidence/bvid-5-BV1HTbi6LERi/derivative-v2.1.json", true);
        const value = parseStrictJson(artifact);
        if (createHash("sha256").update(artifact).digest("hex") === primaryProof.artifactSha256
            && value.binding?.taskId === machine.taskId && value.binding?.sourceIdentity === raw.sourceIdentity
            && value.binding?.taskRevision === raw.taskRevision && Number.isSafeInteger(raw.taskRevision) && raw.taskRevision >= 1
            && ["complete", "limited", "rejected"].includes(value.quality?.status)
            && value.receipt?.requestCount === machine.attempted.requestCount) {
          Object.assign(primaryProof, { artifactBound: true, qualityStatus: value.quality.status, taskRevision: raw.taskRevision });
        }
      } catch { /* Artifact absence never erases the independently read machine. */ }
    }
  } catch (error) {
    machine = null; primaryProof = null;
    machineStatus = error?.code === "ENOENT" ? "missing" : "invalid";
    toolIdentityDiagnostics = [];
    toolIdentityDiagnosticStatus = error?.code === "ENOENT" ? "unavailable" : "invalid";
  }
  if (machine) {
    try {
      const rawPreview = readOwnedJson(root, "private/human-preview.json");
      const expected = { runId, machine, primaryProof };
      preview = projectPreviewMetadata(rawPreview, expected);
      previewStatus = preview ? "valid" : "invalid";
      if (!allowLivePrimary && graphCustody) graphRefusal = readGraphRefusalWhileOwned(root, graphCustody, expected);
    } catch (error) { previewStatus = error?.code === "ENOENT" ? "missing" : "invalid"; }
  }
  let secondaryQualification = null, secondaryStatus = "unavailable";
  try {
    secondaryQualification = projectSecondaryQualification(readOwnedJson(root, "private/secondary-source-qualification.json"), { runId });
    secondaryStatus = secondaryQualification?.availability ?? "invalid";
  } catch (error) { secondaryStatus = error?.code === "ENOENT" ? "missing" : "invalid"; }
  const order6Refusal = projectOrder6Refusal(preview, secondaryQualification, machine?.taskId);
  return { machine, primaryProof, preview, graphRefusal, secondaryQualification, order6Refusal, toolIdentityDiagnostics,
    negativeAuthorityAcquisition,
    diagnosticAvailability: { machine: machineStatus, preview: previewStatus, secondaryQualification: secondaryStatus },
    toolIdentityDiagnosticStatus,
    projectionFailed: machineStatus !== "valid" || previewStatus !== "valid" || secondaryStatus === "invalid"
      || toolIdentityDiagnosticStatus === "invalid" };
}
